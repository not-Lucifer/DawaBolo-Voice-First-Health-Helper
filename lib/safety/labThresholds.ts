import type { LabFinding, LabValue, Severity, Tri } from "@/lib/types";
import { tri } from "./phrases";

/**
 * Deterministic lab-value triage. The LLM never decides whether something
 * is critical: these thresholds do. Ranges are conservative adult values;
 * "critical" means "talk to your doctor today".
 */

interface Rule {
  match: RegExp;
  name: Tri;
  /** returns severity + direction for a value in the rule's usual unit */
  judge: (v: number) => { sev: Severity; dir: "high" | "low" | "ok" };
}

const band =
  (opts: { low?: number; high?: number; critLow?: number; critHigh?: number }) =>
  (v: number): { sev: Severity; dir: "high" | "low" | "ok" } => {
    if (opts.critHigh !== undefined && v >= opts.critHigh) return { sev: "critical", dir: "high" };
    if (opts.critLow !== undefined && v <= opts.critLow) return { sev: "critical", dir: "low" };
    if (opts.high !== undefined && v > opts.high) return { sev: "watch", dir: "high" };
    if (opts.low !== undefined && v < opts.low) return { sev: "watch", dir: "low" };
    return { sev: "normal", dir: "ok" };
  };

const RULES: Rule[] = [
  {
    match: /hba1c|glycated|glycosylated|a1c/i,
    name: tri("तीन महीने की औसत शुगर (HbA1c)", "teen mahine ki average sugar (HbA1c)", "3-month average sugar (HbA1c)"),
    judge: band({ high: 5.6, critHigh: 10 }),
  },
  {
    match: /(fasting|fbs|fbg|\bf\.?b\.?s\b).*(glucose|sugar)?|(glucose|sugar).*fasting/i,
    name: tri("खाली पेट शुगर", "khaali pet sugar", "fasting sugar"),
    judge: band({ low: 70, high: 100, critLow: 55, critHigh: 250 }),
  },
  {
    match: /(post ?prandial|\bpp\b|ppbs|after (meal|food)|2 ?h(ou)?r).*|(glucose|sugar).*(pp|post)/i,
    name: tri("खाने के बाद की शुगर", "khane ke baad ki sugar", "after-meal sugar"),
    judge: band({ low: 70, high: 140, critLow: 55, critHigh: 300 }),
  },
  {
    match: /random.*(glucose|sugar)|\brbs\b|(glucose|sugar)/i,
    name: tri("शुगर", "sugar", "sugar"),
    judge: band({ low: 70, high: 140, critLow: 55, critHigh: 300 }),
  },
  {
    match: /creatinine/i,
    name: tri("किडनी की जाँच (क्रिएटिनिन)", "kidney ki jaanch (creatinine)", "kidney test (creatinine)"),
    judge: band({ high: 1.3, critHigh: 3 }),
  },
  {
    match: /potassium|\bk\+?\b/i,
    name: tri("पोटैशियम", "potassium", "potassium"),
    judge: band({ low: 3.5, high: 5.1, critLow: 3.0, critHigh: 6.0 }),
  },
  {
    match: /sodium|\bna\+?\b/i,
    name: tri("सोडियम (नमक)", "sodium (namak)", "sodium (salt)"),
    judge: band({ low: 135, high: 145, critLow: 125, critHigh: 155 }),
  },
  {
    match: /ha?emoglobin|\bhb\b|\bhgb\b/i,
    name: tri("खून (हीमोग्लोबिन)", "khoon (hemoglobin)", "blood (hemoglobin)"),
    judge: band({ low: 12, high: 17.5, critLow: 7 }),
  },
  {
    match: /\btsh\b|thyroid stimulating/i,
    name: tri("थायराइड (TSH)", "thyroid (TSH)", "thyroid (TSH)"),
    judge: band({ low: 0.4, high: 4.5, critLow: 0.05, critHigh: 20 }),
  },
  {
    match: /ldl/i,
    name: tri("बुरा कोलेस्ट्रॉल (LDL)", "bura cholesterol (LDL)", "bad cholesterol (LDL)"),
    judge: band({ high: 130 }),
  },
  {
    match: /cholesterol/i,
    name: tri("कोलेस्ट्रॉल", "cholesterol", "cholesterol"),
    judge: band({ high: 200 }),
  },
  {
    match: /triglyceride/i,
    name: tri("ट्राइग्लिसराइड (चर्बी)", "triglyceride (charbi)", "triglycerides"),
    judge: band({ high: 150, critHigh: 1000 }),
  },
  {
    match: /platelet/i,
    name: tri("प्लेटलेट", "platelet", "platelets"),
    // in thousands/µL; values > 1000 are normalised below
    judge: band({ low: 150, high: 450, critLow: 50 }),
  },
];

/** Parse "70-100", "<140", "> 40" from a printed reference range. */
function parseRange(r?: string): { lo?: number; hi?: number } | null {
  if (!r) return null;
  const s = r.replace(/,/g, "");
  const m = s.match(/(-?\d+(?:\.\d+)?)\s*[-–to]+\s*(-?\d+(?:\.\d+)?)/i);
  if (m) return { lo: parseFloat(m[1]), hi: parseFloat(m[2]) };
  const lt = s.match(/[<≤]\s*(\d+(?:\.\d+)?)/);
  if (lt) return { hi: parseFloat(lt[1]) };
  const gt = s.match(/[>≥]\s*(\d+(?:\.\d+)?)/);
  if (gt) return { lo: parseFloat(gt[1]) };
  return null;
}

const STATUS: Record<"high" | "low" | "ok", Record<Severity, Tri>> = {
  high: {
    critical: tri("बहुत ज़्यादा है", "bahut zyada hai", "is very high"),
    watch: tri("थोड़ी ज़्यादा है", "thodi zyada hai", "is a little high"),
    normal: tri("ठीक है", "theek hai", "is fine"),
  },
  low: {
    critical: tri("बहुत कम है", "bahut kam hai", "is very low"),
    watch: tri("थोड़ी कम है", "thodi kam hai", "is a little low"),
    normal: tri("ठीक है", "theek hai", "is fine"),
  },
  ok: {
    critical: tri("ठीक है", "theek hai", "is fine"),
    watch: tri("ठीक है", "theek hai", "is fine"),
    normal: tri("ठीक है", "theek hai", "is fine"),
  },
};

export function evaluateLab(v: LabValue): LabFinding {
  const rule = RULES.find((r) => r.match.test(v.test));
  let value = v.value;
  let sev: Severity = "normal";
  let dir: "high" | "low" | "ok" = "ok";
  let name: Tri = tri(v.test, v.test, v.test);

  if (rule) {
    if (/platelet/i.test(v.test) && value > 1000) value = value / 1000;
    ({ sev, dir } = rule.judge(value));
    name = rule.name;
  } else {
    // Unknown test: only flag "watch" from the printed range, never critical.
    const range = parseRange(v.refRange);
    if (range?.hi !== undefined && value > range.hi) {
      sev = "watch";
      dir = "high";
    } else if (range?.lo !== undefined && value < range.lo) {
      sev = "watch";
      dir = "low";
    }
  }

  const st = STATUS[dir][sev];
  return {
    test: v.test,
    value: v.value,
    unit: v.unit,
    severity: sev,
    label: {
      hi: `${name.hi} ${st.hi}`,
      hinglish: `${name.hinglish} ${st.hinglish}`,
      en: `${name.en} ${st.en}`,
    },
  };
}

export function evaluateLabs(values: LabValue[]): LabFinding[] {
  return (values || [])
    .filter((v) => v && typeof v.value === "number" && Number.isFinite(v.value))
    .map(evaluateLab);
}

export function worstSeverity(f: LabFinding[]): Severity {
  if (f.some((x) => x.severity === "critical")) return "critical";
  if (f.some((x) => x.severity === "watch")) return "watch";
  return "normal";
}
