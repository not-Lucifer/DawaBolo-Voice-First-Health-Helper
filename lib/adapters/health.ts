import { config } from "@/lib/config";

/**
 * Vendor health. A wrong, revoked or out-of-credit key (401/402/403) is not
 * going to fix itself on the next request, so we take that vendor out of the
 * chain for a while and let the free browser fallback do the work. Status
 * reports the provider that will actually be used, so the client picks the
 * right speech path from the start.
 */

type Vendor = "sarvam" | "wispr" | "elevenlabs";
const BROKEN_MS = 10 * 60_000;

const g = globalThis as unknown as {
  __dawabolBroken?: Map<Vendor, number>;
  __dawabolProbe?: { at: number; done: Promise<void> | null };
};
const broken = (g.__dawabolBroken ??= new Map<Vendor, number>());

export function markBroken(v: Vendor, status: number) {
  if (status === 401 || status === 402 || status === 403) {
    broken.set(v, Date.now() + BROKEN_MS);
    console.warn("[dawabol:health]", v, "disabled for 10 min after HTTP", status);
  }
}

export function isHealthy(v: Vendor): boolean {
  const until = broken.get(v);
  if (!until) return true;
  if (Date.now() > until) {
    broken.delete(v);
    return true;
  }
  return false;
}

/** One cheap Sarvam call (a 2-character TTS) to learn whether the key works. */
async function probeSarvam(): Promise<void> {
  const key = config.sarvamKey;
  if (!key) return;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 4000);
  try {
    const res = await fetch("https://api.sarvam.ai/text-to-speech", {
      method: "POST",
      headers: { "api-subscription-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({ text: "जी", language_code: "hi-IN", model: "bulbul:v3" }),
      signal: ctrl.signal,
    });
    if (!res.ok) markBroken("sarvam", res.status);
  } catch {
    // network hiccup: don't disable, just try again later
  } finally {
    clearTimeout(t);
  }
}

/** Probe configured vendors at most once per 10 minutes. */
export async function probeVendors(): Promise<void> {
  const p = (g.__dawabolProbe ??= { at: 0, done: null });
  if (p.done && Date.now() - p.at < BROKEN_MS) return p.done;
  p.at = Date.now();
  p.done = probeSarvam();
  return p.done;
}
