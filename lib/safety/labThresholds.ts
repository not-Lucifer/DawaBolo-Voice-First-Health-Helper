import type { LabFinding, LabValue, Severity, Tri } from "@/lib/types";
import { tri } from "./phrases";

/**
 * Deterministic lab-value triage. The LLM never decides whether something
 * is critical: these thresholds do. Ranges are conservative adult values;
 * "critical" means "talk to your doctor today".
 *
 * A rule only applies when the test name AND the unit fit. Anything we are
 * not sure about falls back to the printed reference range and can at most
 * be "watch" — never "critical".
 */

type Dir = "high" | "low" | "ok";

interface Rule {
  match: RegExp;
  /** names that look similar but are different tests */
  exclude?: RegExp;
  /** accepted units (lowercased, spaces removed); empty unit is accepted */
  units?: RegExp;
  /** convert other known units into the rule's unit */
  convert?: (v: number, unit: string) => number | null;
  name: Tri;
  judge: (v: number) => { sev: Severity; dir: Dir };
}

const band =
  (opts: { low?: number; high?: number; critLow?: number; critHigh?: number }) =>
  (v: number): { sev: Severity; dir: Dir } => {
    if (opts.critHigh !== undefined && v >= opts.critHigh) return { sev: "critical", dir: "high" };
    if (opts.critLow !== undefined && v <= opts.critLow) return { sev: "critical", dir: "low" };
    if (opts.high !== undefined && v > opts.high) return { sev: "watch", dir: "high" };
    if (opts.low !== undefined && v < opts.low) return { sev: "watch", dir: "low" };
    return { sev: "normal", dir: "ok" };
  };

const NOT_BLOOD = /urine|urinary|csf|clearance|ratio|vitamin|stool/i;
const MGDL = /^(mg\/dl|mg%|mgdl)$/;
const glucoseConvert = (v: number, unit: string) => (/mmol/.test(unit) ? v * 18 : null);

const RULES: Rule[] = [
  {
    match: /hba1c|glycated|glycosylated|\ba1c\b/i,
    units: /^%$/,
    // IFCC mmol/mol → NGSP %
    convert: (v, unit) => (/mmol\/mol/.test(unit) ? v / 10.929 + 2.15 : null),
    name: tri("तीन महीने की औसत शुगर (HbA1c)", "teen mahine ki average sugar (HbA1c)", "3-month average sugar (HbA1c)"),
    judge: band({ high: 5.6, critHigh: 10 }),
  },
  {
    match: /((fasting|\bfbs\b|\bfbg\b|\bfpg\b).*(glucose|sugar|plasma))|((glucose|sugar).*fasting)|^\s*(fbs|fbg|fpg)\b/i,
    exclude: NOT_BLOOD,
    units: MGDL,
    convert: glucoseConvert,
    name: tri("खाली पेट शुगर", "khaali pet sugar", "fasting sugar"),
    judge: band({ low: 70, high: 100, critLow: 55, critHigh: 250 }),
  },
  {
    match: /((post ?prandial|\bpp\b|\bppbs\b|after (meal|food)|2 ?h(ou)?rs?).*(glucose|sugar|plasma))|((glucose|sugar).*(\bpp\b|post))|^\s*ppbs\b/i,
    exclude: NOT_BLOOD,
    units: MGDL,
    convert: glucoseConvert,
    name: tri("खाने के बाद की शुगर", "khane ke baad ki sugar", "after-meal sugar"),
    judge: band({ low: 70, high: 140, critLow: 55, critHigh: 300 }),
  },
  {
    match: /(random.*(glucose|sugar))|\brbs\b|^\s*(blood |plasma |serum )?(glucose|sugar)\s*$/i,
    exclude: NOT_BLOOD,
    units: MGDL,
    convert: glucoseConvert,
    name: tri("शुगर", "sugar", "sugar"),
    judge: band({ low: 70, high: 140, critLow: 55, critHigh: 300 }),
  },
  {
    match: /^\s*(serum |s\.? ?)?creatinine\b/i,
    exclude: NOT_BLOOD,
    units: MGDL,
    name: tri("किडनी की जाँच (क्रिएटिनिन)", "kidney ki jaanch (creatinine)", "kidney test (creatinine)"),
    judge: band({ high: 1.3, critHigh: 3 }),
  },
  {
    match: /^\s*(serum |s\.? ?)?potassium\b|^\s*k\+?\s*$/i,
    exclude: NOT_BLOOD,
    units: /^(mmol\/l|meq\/l)$/,
    name: tri("पोटैशियम", "potassium", "potassium"),
    judge: band({ low: 3.5, high: 5.1, critLow: 3.0, critHigh: 6.0 }),
  },
  {
    match: /^\s*(serum |s\.? ?)?sodium\b|^\s*na\+?\s*$/i,
    exclude: NOT_BLOOD,
    units: /^(mmol\/l|meq\/l)$/,
    name: tri("सोडियम (नमक)", "sodium (namak)", "sodium (salt)"),
    judge: band({ low: 135, high: 145, critLow: 125, critHigh: 155 }),
  },
  {
    match: /^\s*(ha?emoglobin|hb|hgb)\b(?!\s*a1c)/i,
    exclude: /a1c|glycated|urine/i,
    units: /^(g\/dl|gm\/dl|gm%|g%)$/,
    name: tri("खून (हीमोग्लोबिन)", "khoon (hemoglobin)", "blood (hemoglobin)"),
    judge: band({ low: 12, high: 17.5, critLow: 7 }),
  },
  {
    match: /\btsh\b|thyroid stimulating/i,
    units: /^(µiu\/ml|uiu\/ml|miu\/l|μiu\/ml|iu\/ml)$/,
    name: tri("थायराइड (TSH)", "thyroid (TSH)", "thyroid (TSH)"),
    judge: band({ low: 0.4, high: 4.5, critLow: 0.05, critHigh: 20 }),
  },
  {
    match: /\bldl\b/i,
    exclude: /ratio/i,
    units: MGDL,
    name: tri("बुरा कोलेस्ट्रॉल (LDL)", "bura cholesterol (LDL)", "bad cholesterol (LDL)"),
    judge: band({ high: 130 }),
  },
  {
    match: /^\s*(total |serum )?cholesterol\b/i,
    exclude: /ratio|hdl|ldl|vldl/i,
    units: MGDL,
    name: tri("कोलेस्ट्रॉल", "cholesterol", "cholesterol"),
    judge: band({ high: 200 }),
  },
  {
    match: /triglyceride/i,
    units: MGDL,
    name: tri("ट्राइग्लिसराइड (चर्बी)", "triglyceride (charbi)", "triglycerides"),
    judge: band({ high: 150, critHigh: 1000 }),
  },
  {
    match: /platelet/i,
    // judged in thousands per µL; convert lakh and per-µL values
    convert: (v, unit) => {
      if (/lakh|lac/.test(unit)) return v * 100;
      if (v > 5000) return v / 1000;
      return null;
    },
    units: /^(10\^3\/µl|10\^3\/ul|x10\^3\/ul|thou\/µl|thou\/ul|k\/ul|10³\/µl|×10³\/µl|\/cumm|\/µl|\/ul|cells\/cumm)$/,
    name: tri("प्लेटलेट", "platelet", "platelets"),
    judge: band({ low: 150, high: 450, critLow: 50 }),
  },
];

/** Parse "70-100", "<140", "> 40" from a printed reference range. */
function parseRange(r?: string): { lo?: number; hi?: number } | null {
  if (!r) return null;
  const s = r.replace(/,/g, "");
  const m = s.match(/(-?\d+(?:\.\d+)?)\s*(?:-|–|to)\s*(-?\d+(?:\.\d+)?)/i);
  if (m) return { lo: parseFloat(m[1]), hi: parseFloat(m[2]) };
  const lt = s.match(/[<≤]\s*(\d+(?:\.\d+)?)/);
  if (lt) return { hi: parseFloat(lt[1]) };
  const gt = s.match(/[>≥]\s*(\d+(?:\.\d+)?)/);
  if (gt) return { lo: parseFloat(gt[1]) };
  return null;
}

const STATUS: Record<Dir, Record<Severity, Tri>> = {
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

function fromRange(v: LabValue): { sev: Severity; dir: Dir } {
  const range = parseRange(v.refRange);
  if (range?.hi !== undefined && v.value > range.hi) return { sev: "watch", dir: "high" };
  if (range?.lo !== undefined && v.value < range.lo) return { sev: "watch", dir: "low" };
  return { sev: "normal", dir: "ok" };
}

export function evaluateLab(v: LabValue): LabFinding {
  const unit = (v.unit ?? "").toLowerCase().replace(/\s+/g, "");
  const rule = RULES.find((r) => r.match.test(v.test) && !(r.exclude && r.exclude.test(v.test)));
  let name: Tri = tri(v.test, v.test, v.test);
  let res: { sev: Severity; dir: Dir };

  if (rule) {
    name = rule.name;
    const converted = rule.convert?.(v.value, unit);
    const unitOk = !unit || !rule.units || rule.units.test(unit);
    if (converted != null) res = rule.judge(converted);
    else if (unitOk) res = rule.judge(v.value);
    else res = fromRange(v); // unknown unit → never critical
  } else {
    res = fromRange(v); // unknown test → never critical
  }

  const st = STATUS[res.dir][res.sev];
  return {
    test: v.test,
    value: v.value,
    unit: v.unit,
    severity: res.sev,
    dir: res.dir,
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

/** Direction of the worst critical finding (for "very high" vs "very low" wording). */
export function criticalDir(f: LabFinding[]): "high" | "low" | null {
  const c = f.find((x) => x.severity === "critical");
  return c?.dir === "low" ? "low" : c ? "high" : null;
}
