import type { Lang, MatchedMedicine } from "@/lib/types";

/**
 * Post-generation guard for LLM replies. If anything looks like a dose
 * instruction, a stop/change instruction or a prescription, the reply is
 * rejected and the caller falls back to a deterministic template.
 */

const FORBIDDEN: RegExp[] = [
  // dose amounts / counts
  /\b(\d+(\.\d+)?)\s*(goli|goliyan|tablet|tablets|tab|capsule|dose|doses|bar|baar|times|गोली|गोलियाँ|बार)\b/i,
  /\b(ek|do|teen|char|one|two|three|four|एक|दो|तीन|चार)\s+(goli|goliyan|tablet|tablets|capsule|गोली|गोलियाँ)\b/i,
  /\b(twice|thrice|bd|tds|od|qid)\b/i,
  // change / stop / start instructions
  /\b(band kar ?(do|dein|de|dijiye)|chhod ?(do|dein|dijiye)|stop taking|discontinue|double (the )?dose|dose (badha|kam|increase|decrease)|increase (the|your) dose|reduce (the|your) dose|skip (the|your) dose)\b/i,
  /(बंद कर दें|बंद कर दीजिए|छोड़ दें|छोड़ दीजिए|डोज़ बढ़ा|डोज़ कम|दोगुनी)/,
  // prescribing
  /\b(aap .{0,20} le (lijiye|lo|sakte hain)|you (can|should) take|i recommend|i suggest (taking|you take)|start taking)\b/i,
  /(ले लीजिए|लेना शुरू करें)/,
];

/** Remove brand names / strengths from text so "Telma 40" isn't flagged as a dose. */
function scrubKnownNames(text: string, matches: MatchedMedicine[]): string {
  let out = text;
  for (const m of matches) {
    const names = [m.scanned.brand, m.scanned.strength, m.record?.brand, m.record?.strength, ...(m.record?.aliases ?? [])];
    for (const n of names) {
      if (!n) continue;
      const esc = n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      out = out.replace(new RegExp(esc, "gi"), " ");
    }
  }
  // strengths like "40 mg", "500mg", "50 mcg" are info, not dose instructions
  return out.replace(/\b\d+(\.\d+)?\s*(mg|mcg|µg|ml|iu|%)\b/gi, " ");
}

export function isUnsafeReply(text: string, matches: MatchedMedicine[] = []): boolean {
  const t = scrubKnownNames(text, matches);
  return FORBIDDEN.some((p) => p.test(t));
}

/** Keep replies short: at most `max` sentences (Hindi danda aware). */
export function clampSentences(text: string, max = 3): string {
  const parts = text
    .replace(/\s+/g, " ")
    .trim()
    .match(/[^.!?।]+[.!?।]+|[^.!?।]+$/g);
  if (!parts) return text.trim();
  return parts
    .slice(0, max)
    .map((s) => s.trim())
    .join(" ");
}

const DOCTOR_WORDS = /(doctor|डॉक्टर|डाक्टर)/i;

export function mentionsDoctor(text: string): boolean {
  return DOCTOR_WORDS.test(text);
}

/** Very rough script sanity check: hi replies must be in Devanagari. */
export function scriptMatches(text: string, lang: Lang): boolean {
  const deva = (text.match(/[ऀ-ॿ]/g) || []).length;
  const latin = (text.match(/[A-Za-z]/g) || []).length;
  if (lang === "hi") return deva > latin;
  return latin >= deva;
}
