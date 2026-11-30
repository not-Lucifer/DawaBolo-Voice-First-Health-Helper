import { config } from "@/lib/config";
import { ttsLocale } from "@/lib/lang/detect";
import type { Lang, TtsProvider } from "@/lib/types";
import { isHealthy, markBroken } from "./health";

export function ttsProvider(): TtsProvider {
  if (config.sarvamKey && isHealthy("sarvam")) return "sarvam";
  if (config.elevenKey && isHealthy("elevenlabs")) return "elevenlabs";
  return "browser";
}

type Audio = { audio: Buffer; mime: string };

const CACHE_MAX = 60;
const cache = new Map<string, Audio>();

async function timedFetch(url: string, init: RequestInit, ms = 15_000): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

/** Last vendor failure (status + vendor error code only, never the key or body). */
let lastError = "";
export const lastTtsError = () => lastError;

async function sarvamCall(key: string, body: Record<string, unknown>): Promise<Response> {
  return timedFetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST",
    headers: { "api-subscription-key": key, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function sarvam(text: string, lang: Lang): Promise<Audio | null> {
  const key = config.sarvamKey;
  if (!key) return null;
  const base = { text: text.slice(0, 2400), language_code: ttsLocale(lang), model: "bulbul:v3" };
  try {
    let res = await sarvamCall(key, {
      ...base,
      speaker: config.sarvamSpeaker,
      pace: 0.85,
      speech_sample_rate: 24000,
      output_audio_codec: "mp3",
    });
    if (res.status === 400) {
      // e.g. a speaker name that this model does not have: retry with model defaults
      lastError = `sarvam:400:${await errCode(res)}`;
      console.warn("[dawabol:tts]", lastError, "retrying with defaults");
      res = await sarvamCall(key, { ...base, pace: 0.85 });
    }
    if (!res.ok) {
      lastError = `sarvam:${res.status}:${await errCode(res)}`;
      console.warn("[dawabol:tts]", lastError);
      markBroken("sarvam", res.status);
      return null;
    }
    const d = (await res.json()) as { audios?: string[] };
    const b64 = d.audios?.[0];
    if (!b64) {
      lastError = "sarvam:empty";
      return null;
    }
    lastError = "";
    const buf = Buffer.from(b64, "base64");
    // default codec is wav; mp3 when we asked for it
    const mime = buf.subarray(0, 4).toString("ascii") === "RIFF" ? "audio/wav" : "audio/mpeg";
    return { audio: buf, mime };
  } catch (e) {
    lastError = `sarvam:${e instanceof Error ? e.name : "error"}`;
    console.warn("[dawabol:tts]", lastError);
    return null;
  }
}

async function errCode(res: Response): Promise<string> {
  try {
    const j = (await res.json()) as { error?: { code?: string; message?: string } };
    return String(j?.error?.code ?? "").slice(0, 60) || "unknown";
  } catch {
    return "unknown";
  }
}

async function eleven(text: string): Promise<Audio | null> {
  const key = config.elevenKey;
  if (!key) return null;
  try {
    const voice = config.elevenVoice ?? "21m00Tcm4TlvDq8ikWAM";
    const res = await timedFetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
        body: JSON.stringify({
          text: text.slice(0, 2400),
          model_id: "eleven_multilingual_v2",
          voice_settings: { stability: 0.6, similarity_boost: 0.75, speed: 0.9 },
        }),
      },
    );
    if (!res.ok) {
      console.warn("[dawabol:tts]", "elevenlabs HTTP", res.status);
      markBroken("elevenlabs", res.status);
      return null;
    }
    return { audio: Buffer.from(await res.arrayBuffer()), mime: "audio/mpeg" };
  } catch (e) {
    console.warn("[dawabol:tts]", "elevenlabs failed", e instanceof Error ? e.name : "");
    return null;
  }
}

export async function synthesize(text: string, lang: Lang): Promise<Audio | null> {
  const provider = ttsProvider();
  if (provider === "browser") return null;
  const key = `${provider}|${lang}|${text}`;
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  let out: Audio | null = null;
  if (config.sarvamKey && isHealthy("sarvam")) out = await sarvam(text, lang);
  if (!out && config.elevenKey && isHealthy("elevenlabs")) out = await eleven(text);
  if (out) {
    cache.set(key, out);
    if (cache.size > CACHE_MAX) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
  }
  return out;
}
