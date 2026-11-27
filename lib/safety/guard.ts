import type { Lang, MatchedMedicine } from "@/lib/types";

/**
 * Post-generation guard for LLM replies. If anything looks like a dose
 * instruction, a stop/change instruction or a prescription, the reply is
 * rejected and the caller falls back to a deterministic template.
 */

// JS `\b` ignores Devanagari, so Hindi patterns use Unicode-aware lookarounds.
const B = "(?<![\\p{L}\\p{M}\\p{N}])";
const E = "(?![\\p{L}\\p{M}\\p{N}])";
const u = (s: string) => new RegExp(s, "iu");

const FORBIDDEN: RegExp[] = [
  // dose amounts / counts (Roman + Devanagari)
  u(`${B}\\d+(\\.\\d+)?\\s*(goli|goliyan|tablet|tablets|tab|capsule|dose|doses|bar|baar|times|गोली|गोलियाँ|गोलियां|टैबलेट|बार|खुराक)${E}`),
  u(`${B}(ek|do|teen|char|aadhi|one|two|three|four|half|एक|दो|तीन|चार|आधी)\\s+(goli|goliyan|tablet|tablets|capsule|गोली|गोलियाँ|गोलियां|टैबलेट)${E}`),
  u(`${B}(ek|do|teen|din mein do|din me do|एक|दो|तीन)\\s+(baar|bar|बार)${E}`),
  u(`(दिन में|रोज़|रोज)\\s*.{0,8}\\s*(एक|दो|तीन|\\d)\\s*(बार|गोली)`),
  u(`${B}(twice|thrice|bd|tds|od|qid|once a day|two times)${E}`),
  // change / stop / start instructions
  u(`${B}(band kar ?(do|dein|de|dijiye)|chhod ?(do|dein|dijiye)|stop taking|discontinue|double (the )?dose|dose (badha|kam|increase|decrease)|increase (the|your) dose|reduce (the|your) dose|skip (the|your) dose)${E}`),
  u(`(बंद कर दें|बंद कर दीजिए|बंद कर दो|छोड़ दें|छोड़ दीजिए|छोड़ दो|डोज़ बढ़ा|डोज़ कम|दोगुनी|ज़्यादा ले लें|कम कर दें)`),
  // prescribing
  u(`${B}(aap .{0,20} le (lijiye|lo|sakte hain)|you (can|should) take|i recommend|i suggest (taking|you take)|start taking)${E}`),
  u(`(ले लीजिए|लेना शुरू करें|ले सकते हैं)`),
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
const TODAY_WORDS = /(today|right away|immediately|aaj|abhi|turant|आज|अभी|तुरंत)/i;

export function mentionsDoctor(text: string): boolean {
  return DOCTOR_WORDS.test(text);
}

/** Critical results must say "doctor" AND "today/right away". */
export function urgesDoctorToday(text: string): boolean {
  return DOCTOR_WORDS.test(text) && TODAY_WORDS.test(text);
}

/** Very rough script sanity check: hi replies must be in Devanagari. */
export function scriptMatches(text: string, lang: Lang): boolean {
  const deva = (text.match(/[ऀ-ॿ]/g) || []).length;
  const latin = (text.match(/[A-Za-z]/g) || []).length;
  if (lang === "hi") return deva > latin;
  return latin >= deva;
}
