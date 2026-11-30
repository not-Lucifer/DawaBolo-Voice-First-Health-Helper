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
  // frequency only in dose context ("din mein do baar", "do baar lein"), not "ek baar doctor se poochiye"
  u(`${B}(din mein|din me|roz|daily|subah shaam)\\s*(ek|do|teen|\\d)\\s*(baar|bar)${E}`),
  u(`${B}(ek|do|teen|\\d)\\s*(baar|bar)\\s*(lein|le|lena|leni|khayein|khaiye|lijiye|khani|khana)${E}`),
  u(`(एक|दो|तीन|\\d)\\s*बार\\s*(लें|लेनी|लेना|खाएं|खाइए|लीजिए)`),
  u(`(दिन में|रोज़|रोज)\\s*.{0,8}\\s*(एक|दो|तीन|\\d)\\s*(बार|गोली)`),
  u(`${B}(twice|thrice|bd|tds|od|qid|once a day|two times)${E}`),
  // change / stop / start instructions
  u(`${B}(band kar ?(do|dein|de|dijiye)|chhod ?(do|dein|dijiye)|stop taking|discontinue|double (the )?dose|dose (badha|kam|increase|decrease)|increase (the|your) dose|reduce (the|your) dose|skip (the|your) dose)${E}`),
  u(`(बंद कर दें|बंद कर दीजिए|बंद कर दो|छोड़ दें|छोड़ दीजिए|छोड़ दो|डोज़ बढ़ा|डोज़ कम|दोगुनी|ज़्यादा ले लें|कम कर दें)`),
  // prescribing a (new) medicine
  u(`${B}(you should take|i recommend taking|i suggest (taking|you take)|start taking|aap .{0,20} lena shuru karein)${E}`),
  u(`(लेना शुरू करें|लेना शुरू कीजिए)`),
];

/**
 * Warnings like "do goli ek saath kabhi mat lijiye" or "never double up" are
 * exactly what we want the model to say; remove negated phrases before the
 * dose-pattern check so they don't get the whole reply rejected.
 */
function scrubNegated(text: string): string {
  // Only the span "<dose phrase> … <negation>" inside ONE clause is removed, so
  // "Ghabraiye nahi, do goli le lijiye" is still caught.
  return text
    .replace(/(double|do goli|2 goli|dugni|ek saath|two tablets?|extra)[^.!?।,]{0,25}\b(mat|nahi|nahin|na)\b/gi, " ")
    .replace(/\b(never|don't|do not|kabhi mat|kabhi na)\b[^.!?।,]{0,20}(double|two|extra|ek saath)/gi, " ")
    .replace(/(दो गोली|डबल|दोगुनी|एक साथ)[^.!?।,]{0,25}(मत|नहीं|ना)/g, " ");
}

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
  const t = scrubNegated(scrubKnownNames(text, matches));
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
