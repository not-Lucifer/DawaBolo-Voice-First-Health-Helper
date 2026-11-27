import { config } from "@/lib/config";
import { ttsLocale } from "@/lib/lang/detect";
import type { Lang, TtsProvider } from "@/lib/types";

export function ttsProvider(): TtsProvider {
  if (config.sarvamKey) return "sarvam";
  if (config.elevenKey) return "elevenlabs";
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

async function sarvam(text: string, lang: Lang): Promise<Audio | null> {
  const key = config.sarvamKey;
  if (!key) return null;
  try {
    const res = await timedFetch("https://api.sarvam.ai/text-to-speech", {
      method: "POST",
      headers: { "api-subscription-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        text: text.slice(0, 2400),
        language_code: ttsLocale(lang),
        model: "bulbul:v3",
        speaker: config.sarvamSpeaker,
        pace: 0.85,
        speech_sample_rate: 24000,
        output_audio_codec: "mp3",
      }),
    });
    if (!res.ok) {
      console.warn("[dawabol:tts]", "sarvam HTTP", res.status);
      return null;
    }
    const d = (await res.json()) as { audios?: string[] };
    const b64 = d.audios?.[0];
    if (!b64) return null;
    return { audio: Buffer.from(b64, "base64"), mime: "audio/mpeg" };
  } catch (e) {
    console.warn("[dawabol:tts]", "sarvam failed", e instanceof Error ? e.name : "");
    return null;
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
  if (config.sarvamKey) out = await sarvam(text, lang);
  if (!out && config.elevenKey) out = await eleven(text);
  if (out) {
    cache.set(key, out);
    if (cache.size > CACHE_MAX) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
  }
  return out;
}
