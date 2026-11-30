import { config } from "@/lib/config";
import { langFromProvider } from "@/lib/lang/detect";
import type { SttProvider, SttResponse } from "@/lib/types";
import { isHealthy, markBroken } from "./health";

export function sttProvider(): SttProvider {
  if (config.wisprKey && isHealthy("wispr")) return "wispr";
  if (config.sarvamKey && isHealthy("sarvam")) return "sarvam";
  return "browser";
}

async function timedFetch(url: string, init: RequestInit, ms = 15_000): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

async function wispr(wavB64: string): Promise<SttResponse | null> {
  const key = config.wisprKey;
  if (!key) return null;
  try {
    const res = await timedFetch("https://platform-api.wisprflow.ai/api/v1/dash/api", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        audio: wavB64,
        language: ["hi", "en"],
        context: { app: { type: "ai" }, dictionary_context: [] },
      }),
    });
    if (!res.ok) {
      console.warn("[dawabol:stt]", "wispr HTTP", res.status);
      markBroken("wispr", res.status);
      return null;
    }
    const d = (await res.json()) as { text?: string; detected_language?: string };
    const transcript = (d.text ?? "").trim();
    return {
      ok: transcript.length > 0,
      transcript,
      lang: transcript ? langFromProvider(d.detected_language, transcript) : undefined,
      provider: "wispr",
    };
  } catch (e) {
    console.warn("[dawabol:stt]", "wispr failed", e instanceof Error ? e.name : "");
    return null;
  }
}

/** Last vendor failure (status + vendor error code only). */
let lastError = "";
export const lastSttError = () => lastError;

function sniff(bytes: Buffer): { type: string; name: string } {
  const head = bytes.subarray(0, 4).toString("ascii");
  if (head === "RIFF") return { type: "audio/wav", name: "audio.wav" };
  if (head.startsWith("ID3") || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)) return { type: "audio/mpeg", name: "audio.mp3" };
  if (head === "OggS") return { type: "audio/ogg", name: "audio.ogg" };
  if (bytes[0] === 0x1a && bytes[1] === 0x45) return { type: "audio/webm", name: "audio.webm" };
  return { type: "audio/wav", name: "audio.wav" };
}

async function sarvam(wavB64: string): Promise<SttResponse | null> {
  const key = config.sarvamKey;
  if (!key) return null;
  try {
    const bytes = Buffer.from(wavB64, "base64");
    const form = new FormData();
    const kind = sniff(bytes);
    form.append("file", new Blob([new Uint8Array(bytes)], { type: kind.type }), kind.name);
    form.append("model", "saaras:v4");
    form.append("mode", "codemix");
    form.append("language_code", "unknown");
    const res = await timedFetch("https://api.sarvam.ai/speech-to-text", {
      method: "POST",
      headers: { "api-subscription-key": key },
      body: form,
    });
    if (!res.ok) {
      let code = "unknown";
      try {
        const j = (await res.json()) as { error?: { code?: string } };
        code = String(j?.error?.code ?? "unknown").slice(0, 60);
      } catch {}
      lastError = `sarvam:${res.status}:${code}`;
      markBroken("sarvam", res.status);
      console.warn("[dawabol:stt]", lastError);
      return null;
    }
    lastError = "";
    const d = (await res.json()) as { transcript?: string; language_code?: string };
    const transcript = (d.transcript ?? "").trim();
    return {
      ok: transcript.length > 0,
      transcript,
      lang: transcript ? langFromProvider(d.language_code, transcript) : undefined,
      provider: "sarvam",
    };
  } catch (e) {
    lastError = `sarvam:${e instanceof Error ? e.name : "error"}`;
    console.warn("[dawabol:stt]", lastError);
    return null;
  }
}

export async function transcribe(wavB64: string): Promise<SttResponse | null> {
  if (config.wisprKey) {
    const r = await wispr(wavB64);
    if (r) return r;
  }
  if (config.sarvamKey) {
    const r = await sarvam(wavB64);
    if (r) return r;
  }
  return null;
}
