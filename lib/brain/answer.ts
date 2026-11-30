import type {
  AnalyzeRequest,
  AnalyzeResponse,
  LabFinding,
  Lang,
  MatchedMedicine,
  MedicineRecord,
  Reply,
  ReplyKind,
  ScanResult,
  SessionContext,
  Severity,
  Tri,
} from "@/lib/types";
import { config } from "@/lib/config";
import { detectLang } from "@/lib/lang/detect";
import {
  isDoseChange,
  isEmergency,
  conditionAsked,
  isPrescribeRequest,
  questionTopic,
} from "@/lib/lang/intents";
import { PHRASES, pick, joinTri, type PhraseKey } from "@/lib/safety/phrases";
import { criticalDir, evaluateLabs, worstSeverity } from "@/lib/safety/labThresholds";
import { clampSentences, isUnsafeReply, scriptMatches, urgesDoctorToday } from "@/lib/safety/guard";
import { REPLY_SCHEMA, REPLY_SYSTEM, buildFactSheet, buildReplyPrompt } from "@/lib/safety/prompt";
import { geminiEnabled, geminiJSON } from "@/lib/adapters/gemini";
import { getDemoScan, readDocument } from "@/lib/adapters/vision";
import { findMedicine } from "@/lib/adapters/db";
import {
  familySummary,
  foodShort,
  labTemplate,
  medicineLabel,
  medicineTemplate,
  notFoundTemplate,
} from "./templates";

const MIN_SCAN_CONFIDENCE = 0.5;
const MAX_HISTORY = 8;

function fromTri(
  t: Tri,
  lang: Lang,
  kind: ReplyKind,
  severity: Severity = "normal",
  source: Reply["source"] = "template",
): Reply {
  const { text, speech } = pick(t, lang);
  return { lang, text, speech, kind, severity, source };
}

const fixed = (key: PhraseKey, lang: Lang, kind: ReplyKind, sev: Severity = "normal") =>
  fromTri(PHRASES[key], lang, kind, sev);

function withHistory(ctx: SessionContext, question: string, reply: Reply): SessionContext {
  const history = [...(ctx.history ?? [])];
  if (question) history.push({ role: "user", text: question });
  history.push({ role: "assistant", text: reply.text });
  return { ...ctx, history: history.slice(-MAX_HISTORY) };
}

/** Phrase verified facts with Gemini; null if unavailable or unsafe. */
async function llmReply(opts: {
  lang: Lang;
  question: string;
  scan?: ScanResult;
  matches: MatchedMedicine[];
  findings: LabFinding[];
  ctx: SessionContext;
}): Promise<{ text: string; speech: string } | null> {
  if (!geminiEnabled()) return null;
  const facts = buildFactSheet({ scan: opts.scan, matches: opts.matches, findings: opts.findings });
  const out = await geminiJSON<{ text: string; speech: string }>({
    system: REPLY_SYSTEM,
    schema: REPLY_SCHEMA,
    temperature: 0.4,
    parts: [{ text: buildReplyPrompt({ lang: opts.lang, question: opts.question, facts, history: opts.ctx.history ?? [] }) }],
  });
  if (!out || typeof out.text !== "string" || !out.text.trim()) {
    console.warn("[dawabol:llm] no reply from model");
    return null;
  }

  const text = clampSentences(out.text, 3);
  const speech = clampSentences(typeof out.speech === "string" && out.speech.trim() ? out.speech : out.text, 3);
  if (isUnsafeReply(text, opts.matches) || isUnsafeReply(speech, opts.matches)) {
    console.warn("[dawabol:guard] rejected LLM reply:", text.slice(0, 160));
    return null;
  }
  // Asked in Devanagari but the model wrote Roman text: its Devanagari speech line is the answer.
  if (!scriptMatches(text, opts.lang) && opts.lang === "hi" && scriptMatches(speech, "hi")) {
    return { text: speech, speech };
  }
  if (!scriptMatches(text, opts.lang)) {
    console.warn("[dawabol:guard] script mismatch for", opts.lang, ":", text.slice(0, 80));
    return null;
  }
  return { text, speech };
}

/** Force the doctor line on critical lab results, whatever the LLM wrote. */
function enforceCritical(r: Reply, findings: LabFinding[]): Reply {
  if (r.severity !== "critical" || (urgesDoctorToday(r.text) && urgesDoctorToday(r.speech))) return r;
  const p = pick(criticalDir(findings) === "low" ? PHRASES.criticalLabLow : PHRASES.criticalLab, r.lang);
  return { ...r, text: `${p.text} ${r.text}`, speech: `${p.speech} ${r.speech}` };
}

async function resolveScan(req: AnalyzeRequest): Promise<{ scan?: ScanResult; fresh: boolean; failed?: "no_key" | "unreadable" }> {
  if (req.demoId) {
    const s = getDemoScan(req.demoId);
    if (s) return { scan: s, fresh: req.context?.scan?.demoId !== req.demoId };
  }
  if (req.image) {
    if (!geminiEnabled()) return { scan: req.context?.scan, fresh: false, failed: "no_key" };
    const s = await readDocument(req.image);
    const prev = req.context?.scan;
    // Follow-up while the strip is no longer in view: keep talking about the last scan.
    // (A handwritten slip is always respected, never overridden.)
    if (prev && (!s || (s.docType === "unclear" && prev.docType !== "handwritten"))) {
      return { scan: prev, fresh: false };
    }
    if (!s) return { scan: undefined, fresh: true, failed: "unreadable" };
    const sig = (x: ScanResult) =>
      JSON.stringify([x.docType, x.medicines.map((m) => m.brand.toLowerCase()), x.labValues.map((l) => l.value)]);
    const same = !!prev && sig(prev) === sig(s);
    return { scan: s, fresh: !same };
  }
  return { scan: req.context?.scan, fresh: false };
}

export async function answer(req: AnalyzeRequest): Promise<AnalyzeResponse> {
  const question = (req.transcript || "").trim().slice(0, 500);
  const lang: Lang = detectLang(question, req.lang ?? "hinglish");
  const prev: SessionContext = { history: req.context?.history ?? [], scan: req.context?.scan };

  const done = (reply: Reply, ctx: SessionContext): AnalyzeResponse => ({
    reply,
    context: withHistory(ctx, question, reply),
  });

  // 1. Misheard / empty audio: never a technical error, just ask again.
  if (question.replace(/[^\p{L}\p{N}]/gu, "").length < 2) {
    return { reply: fixed("unclearAudio", lang, "unclear_audio"), context: prev };
  }

  // 2. Safety intents decided in code, before any model call.
  if (isEmergency(question)) return done(fixed("emergency", lang, "critical", "critical"), prev);
  if (isDoseChange(question)) return done(fixed("doseChange", lang, "answer"), prev);
  if (isPrescribeRequest(question)) return done(fixed("prescribe", lang, "answer"), prev);

  // 3. What is in front of the camera?
  const { scan, fresh, failed } = await resolveScan(req);
  if (failed === "no_key") return done(fixed("demoNoKey", lang, "no_scan"), prev);
  if (failed === "unreadable") return done(fixed("unclearScan", lang, "unclear_scan"), { history: prev.history });
  if (!scan) {
    // "Yeh dawai…" with nothing scanned → ask for the strip. A general question
    // ("Normal BP kitna hota hai?") gets a plain-language answer.
    const aboutThis = /(\byeh\b|\bye\b|\bis\b|\biska\b|\biski\b|\bthis\b|\bit\b|यह|ये|इस|इसका|इसकी)/i.test(question);
    if (!aboutThis) {
      const llm = await llmReply({ lang, question, matches: [], findings: [], ctx: prev });
      if (llm) return done({ lang, text: llm.text, speech: llm.speech, kind: "answer", severity: "normal", source: "gemini" }, prev);
    }
    return done(fixed("noScan", lang, "no_scan"), prev);
  }

  if (scan.docType === "handwritten") {
    // Never guess from handwriting. Drop it from context so follow-ups don't use it.
    return done(fixed("handwritten", lang, "handwritten", "watch"), { history: prev.history });
  }
  if (scan.docType === "unclear" || scan.confidence < MIN_SCAN_CONFIDENCE) {
    return done(fixed("unclearScan", lang, "unclear_scan"), { history: prev.history });
  }

  // 4. Verify against the medicine DB + deterministic lab triage (recomputed server-side every turn).
  const matches = (await Promise.all((scan.medicines ?? []).map((m) => findMedicine(m)))).map((m) => {
    // Matched through an alias (e.g. "Crocin 500" → the paracetamol 500 record):
    // talk about it by the name printed on the strip the user is holding.
    if (!m.record) return m;
    const n = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, "");
    return n(m.record.brand) === n(m.scanned.brand) ? m : { ...m, record: { ...m.record, brand: m.scanned.brand } };
  });
  const findings = evaluateLabs(scan.labValues ?? []);
  const ctx: SessionContext = { ...prev, scan, matches, labFindings: findings };
  const verified = matches.filter((m) => m.record);

  if (scan.docType !== "lab" && matches.length > 0 && verified.length === 0) {
    return done(fromTri(notFoundTemplate(matches[0].scanned.brand, matches[0].scanned.salt), lang, "not_found"), ctx);
  }
  if (matches.length === 0 && findings.length === 0) {
    return done(fixed("unclearScan", lang, "unclear_scan"), { history: prev.history });
  }

  // 5. Compose: LLM phrasing over verified facts, else deterministic template.
  const severity: Severity = findings.length ? worstSeverity(findings) : "normal";
  const kind: ReplyKind = severity === "critical" ? "critical" : "answer";
  const topic = findings.length && verified.length === 0 ? "lab" : questionTopic(question);

  const llm = await llmReply({ lang, question, scan, matches: verified, findings, ctx });
  let reply: Reply;
  if (llm) {
    reply = { lang, text: llm.text, speech: llm.speech, kind, severity, source: "gemini" };
  } else {
    const t = findings.length && verified.length === 0 ? labTemplate(findings) : medicineTemplate(verified, topic, conditionAsked(question));
    reply = fromTri(t, lang, kind, severity);
  }
  reply = enforceCritical(reply, findings);

  // 6. Offer a daily reminder for a single freshly scanned strip.
  const dailyOk = (r: MedicineRecord) =>
    // as-needed medicines (pain, cold) and weekly sachets never get a *daily* reminder
    !["pain", "cough_cold", "stomach"].includes(r.category) &&
    !/60\s?k|60,?000/i.test(`${r.brand} ${r.strength}`);
  if (fresh && scan.docType === "strip" && verified.length === 1 && dailyOk(verified[0].record!)) {
    const r = verified[0].record!;
    const ask = pick(PHRASES.reminderAsk, lang);
    const askMore = pick(PHRASES.askMore, lang);
    const ANY_ELSE = /(anything else|aur kuch|और कुछ|kuch aur|कुछ और)[^.!?।]*[?？]\s*$/i;
    const strip = (s: string, tail: string) => {
      let out = s.endsWith(tail) ? s.slice(0, -tail.length).trim() : s.trim();
      // remove a trailing "anything else?" sentence the model added itself
      const parts = out.match(/[^.!?।]+[.!?।]+|[^.!?।]+$/g) ?? [out];
      if (parts.length > 1 && ANY_ELSE.test(parts[parts.length - 1])) out = parts.slice(0, -1).join(" ").trim();
      return out;
    };
    reply = {
      ...reply,
      text: `${strip(reply.text, askMore.text)} ${ask.text}`,
      speech: `${strip(reply.speech, askMore.speech)} ${ask.speech}`,
      offerReminder: {
        medicineId: r.id,
        medicineLabel: medicineLabel(r),
        slot: r.defaultReminder.slot,
        time: r.defaultReminder.time,
        foodText: foodShort(r),
      },
    };
  }

  // 7. Caregiver one-liner, only once per new scan.
  if (fresh) reply.familySummary = familySummary(config.patientName, verified, findings);

  return done(reply, ctx);
}

/** Used by the reminder/voice layer for fixed confirmations. */
export function fixedReply(key: PhraseKey, lang: Lang): Reply {
  return fixed(key, lang, key === "taken" || key === "snooze" ? "reminder_set" : "answer");
}

export { joinTri };
