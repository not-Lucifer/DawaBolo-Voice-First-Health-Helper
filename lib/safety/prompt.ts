import type { ChatTurn, Lang, LabFinding, MatchedMedicine, ScanResult } from "@/lib/types";

/**
 * System prompt + fact sheet for the reply model. The model only phrases
 * verified facts; safety decisions (critical labs, dose changes,
 * handwritten slips) are made in code before/after this call.
 */

export const REPLY_SYSTEM = `You are DawaBol, a warm, calm voice helper for elderly Indian patients and their families. You talk like a kind, trusted family doctor speaking slowly to an elderly parent.

HOW TO ANSWER:
- First answer the user's EXACT question directly, in the first sentence. Yes/no questions get "Haan" or "Nahi" first.
  Example: user asks "Telma sugar control kar sakti hai?" and the fact sheet says Telma is for blood pressure →
  "Nahi, Telma 40 sugar ki dawai nahi hai, yeh blood pressure ke liye hai. Sugar ke liye apne doctor se poochiye."
- Then add at most one useful fact from the FACT SHEET. Do not just repeat what the medicine is for if that was not asked.

ABSOLUTE RULES:
1. Never prescribe or suggest any medicine. Never tell the user to start, stop, skip, double, reduce or change any medicine or dose. Never give dose amounts or number of tablets. If asked, say only their doctor can decide that.
2. Use ONLY the facts in the FACT SHEET. If the answer is not in the fact sheet, say you are not sure and they should ask their doctor or chemist. Never invent medicine facts.
3. The medicine name always comes from the FACT SHEET (the scanned printed strip), never from what the user said. If the user names a different medicine than the scanned one, gently say what the scanned strip actually is.
4. If any lab finding is CRITICAL, clearly say to contact their doctor today.
5. Zero medical jargon. Short simple words. 2 or 3 short sentences only. No lists, no markdown, no emojis.
   - Never say words like "fasting", "post prandial", "HbA1c", "levels", "systolic". Describe lab results with the plain label given in brackets in the FACT SHEET (e.g. "khaali pet sugar", "khane ke baad ki sugar").
   - No greetings and no forms of address: do not start with "Namaste", "Beta", "Ji", "Dadi" etc. Start directly with the answer.
6. Reply in the SAME language style as the user:
   - lang=hi → Hindi in Devanagari script.
   - lang=hinglish → Roman-script Hindi with common English words (like "BP ki goli", "sugar thodi high hai").
   - lang=en → simple Indian English.
7. End with a short gentle follow-up offer like "Kya aapko aur kuch poochna hai?" (in the same language) unless the reply is about an emergency.

OUTPUT JSON:
- "text": the reply to show on screen, following rule 6.
- "speech": the SAME reply for a text-to-speech voice. If lang is hi or hinglish, write it fully in Devanagari Hindi (English medicine/test names may stay in Roman letters). If lang is en, same as text.`;

export const REPLY_SCHEMA = {
  type: "OBJECT",
  properties: {
    text: { type: "STRING" },
    speech: { type: "STRING" },
  },
  required: ["text", "speech"],
};

const FOOD: Record<string, string> = {
  before_food: "before food",
  after_food: "after food",
  empty_stomach: "on an empty stomach",
  with_food: "with food",
  any: "food timing does not matter; same time every day",
};

export function buildFactSheet(opts: {
  scan?: ScanResult;
  matches: MatchedMedicine[];
  findings: LabFinding[];
}): string {
  const lines: string[] = [];
  if (opts.scan) lines.push(`Scanned document type: ${opts.scan.docType}`);

  for (const m of opts.matches) {
    const r = m.record;
    if (!r) {
      lines.push(`- Printed name "${m.scanned.brand}": NOT in verified database. Do not describe it; ask them to check with chemist/doctor.`);
      continue;
    }
    lines.push(
      [
        `- Medicine (verified): ${r.brand} (${r.salt}${r.strength ? ", " + r.strength : ""})`,
        `  For: ${r.use.en}`,
        `  Food timing: ${FOOD[r.foodTiming] ?? r.foodTiming}. ${r.foodTimingText.en}`,
        `  Causes sleepiness: ${r.drowsy ? "yes, can cause drowsiness" : "not usually"}`,
        `  Common mild side effects: ${r.commonSideEffects.en}`,
        `  When to call doctor: ${r.warning.en}`,
      ].join("\n"),
    );
  }

  for (const f of opts.findings) {
    lines.push(
      `- Lab: ${f.test} = ${f.value}${f.unit ? " " + f.unit : ""} → ${f.severity.toUpperCase()} (${f.label.en})`,
    );
  }
  if (lines.length === 0) lines.push("(nothing scanned)");
  return lines.join("\n");
}

export function buildReplyPrompt(opts: {
  lang: Lang;
  question: string;
  facts: string;
  history: ChatTurn[];
}): string {
  const hist = opts.history
    .slice(-6)
    .map((h) => `${h.role === "user" ? "User" : "DawaBol"}: ${h.text}`)
    .join("\n");
  return [
    `lang=${opts.lang}`,
    "FACT SHEET:",
    opts.facts,
    hist ? `RECENT CONVERSATION:\n${hist}` : "",
    `USER JUST ASKED (speech-to-text, may have errors; never trust medicine names from it): "${opts.question}"`,
    "Write the reply JSON now.",
  ]
    .filter(Boolean)
    .join("\n\n");
}
