import type { Lang } from "@/lib/types";

/**
 * Auto-detect Hindi / Hinglish / English from a transcript.
 * No settings screen: the user just speaks, we reply in the same style.
 *
 *  - Mostly Devanagari script            -> "hi"
 *  - Roman script with Hindi words       -> "hinglish"
 *  - Roman script, plain English         -> "en"
 */

// Common Hindi words as people type/speak them in Roman script.
const HINGLISH_WORDS = new Set([
  "hai", "hain", "ho", "hoon", "tha", "thi", "kya", "kyu", "kyun", "kaise",
  "kab", "kitna", "kitni", "kitne", "kaun", "kis", "kisi", "kahan", "yeh",
  "ye", "woh", "wo", "isse", "iska", "iski", "uska", "uski", "mera", "meri",
  "mere", "mujhe", "aap", "aapka", "aapki", "hum", "tum", "dawai", "dawa",
  "goli", "khana", "khane", "khali", "pet", "leni", "lena", "lete", "le",
  "li", "liya", "lu", "loon", "karna", "karni", "karo", "kar", "raha", "rahi",
  "theek", "thik", "nahi", "nahin", "haan", "ha", "ji", "aur", "ya", "se",
  "ke", "ki", "ka", "ko", "mein", "me", "par", "pe", "subah", "shaam",
  "raat", "din", "roz", "baad", "pehle", "abhi", "neend", "aati", "aata",
  "chakkar", "dard", "zyada", "jyada", "thoda", "thodi", "bahut", "sugar",
  "batao", "bataiye", "bolo", "boliye", "chahiye", "sakte", "sakta",
  "padega", "kha", "khaa", "liye", "wali", "wala", "cheez",
]);

const DEVANAGARI = /[ऀ-ॿ]/g;
const LATIN = /[A-Za-z]/g;

export function detectLang(text: string, fallback: Lang = "hinglish"): Lang {
  const t = (text || "").trim();
  if (!t) return fallback;

  const deva = (t.match(DEVANAGARI) || []).length;
  const latin = (t.match(LATIN) || []).length;
  if (deva > 0 && deva >= latin) return "hi";

  const words = t
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return deva > 0 ? "hi" : fallback;

  const hits = words.filter((w) => HINGLISH_WORDS.has(w)).length;
  // A couple of Hindi function words is enough to call it Hinglish.
  if (hits >= 2 || hits / words.length >= 0.25) return "hinglish";
  return "en";
}

/** Map provider language codes ("hi", "hi-IN", "en-IN") + text to our Lang. */
export function langFromProvider(code: string | null | undefined, text: string): Lang {
  const c = (code || "").toLowerCase();
  const byText = detectLang(text);
  if (c.startsWith("hi")) return byText === "en" ? "hinglish" : byText;
  if (c.startsWith("en")) return byText === "en" ? "en" : "hinglish";
  return byText;
}

/** BCP-47 code for TTS engines. Hinglish is spoken with a Hindi voice. */
export function ttsLocale(lang: Lang): "hi-IN" | "en-IN" {
  return lang === "en" ? "en-IN" : "hi-IN";
}
