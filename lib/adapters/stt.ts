import { config } from "@/lib/config";
import { langFromProvider } from "@/lib/lang/detect";
import type { SttProvider, SttResponse } from "@/lib/types";

export function sttProvider(): SttProvider {
  if (config.wisprKey) return "wispr";
  if (config.sarvamKey) return "sarvam";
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

async function sarvam(wavB64: string): Promise<SttResponse | null> {
  const key = config.sarvamKey;
  if (!key) return null;
  try {
    const bytes = Buffer.from(wavB64, "base64");
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(bytes)], { type: "audio/wav" }), "audio.wav");
    form.append("model", "saaras:v4");
    form.append("mode", "codemix");
    form.append("language_code", "unknown");
    const res = await timedFetch("https://api.sarvam.ai/speech-to-text", {
      method: "POST",
      headers: { "api-subscription-key": key },
      body: form,
    });
    if (!res.ok) {
      console.warn("[dawabol:stt]", "sarvam HTTP", res.status);
      return null;
    }
    const d = (await res.json()) as { transcript?: string; language_code?: string };
    const transcript = (d.transcript ?? "").trim();
    return {
      ok: transcript.length > 0,
      transcript,
      lang: transcript ? langFromProvider(d.language_code, transcript) : undefined,
      provider: "sarvam",
    };
  } catch (e) {
    console.warn("[dawabol:stt]", "sarvam failed", e instanceof Error ? e.name : "");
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
