import { createClient } from "@supabase/supabase-js";
import { config } from "@/lib/config";
import type { MatchedMedicine, MedicineRecord, ScannedMedicine } from "@/lib/types";
import localMedicines from "@/data/medicines.json";

export const MATCH_THRESHOLD = 0.72;

const TTL = 5 * 60_000;
let cache: { at: number; rows: MedicineRecord[]; src: "supabase" | "local" } | null = null;

type Row = Record<string, unknown>;
const mapRow = (r: Row): MedicineRecord => ({
  id: String(r.id),
  brand: String(r.brand),
  aliases: Array.isArray(r.aliases) ? (r.aliases as string[]) : [],
  salt: String(r.salt ?? ""),
  strength: String(r.strength ?? ""),
  category: r.category as MedicineRecord["category"],
  use: r.use as MedicineRecord["use"],
  foodTiming: r.food_timing as MedicineRecord["foodTiming"],
  foodTimingText: r.food_timing_text as MedicineRecord["foodTimingText"],
  drowsy: !!r.drowsy,
  commonSideEffects: r.common_side_effects as MedicineRecord["commonSideEffects"],
  warning: r.warning as MedicineRecord["warning"],
  defaultReminder: r.default_reminder as MedicineRecord["defaultReminder"],
});

const supabaseConfigured = () => !!(config.supabaseUrl && config.supabaseKey);

export async function dbSource(): Promise<"supabase" | "local"> {
  if (cache) return cache.src;
  return supabaseConfigured() ? "supabase" : "local";
}

export async function allMedicines(): Promise<MedicineRecord[]> {
  if (cache && Date.now() - cache.at < TTL) return cache.rows;
  if (supabaseConfigured()) {
    try {
      const client = createClient(config.supabaseUrl!, config.supabaseKey!, {
        auth: { persistSession: false },
      });
      const { data, error } = await client.from("medicines").select("*");
      if (error) throw new Error(error.message);
      if (Array.isArray(data) && data.length > 0) {
        cache = { at: Date.now(), rows: data.map((r) => mapRow(r as Row)), src: "supabase" };
        return cache.rows;
      }
    } catch (e) {
      console.warn(
        "[dawabol:db]",
        "supabase failed, using local",
        e instanceof Error ? e.message : "",
      );
    }
  }
  cache = { at: Date.now(), rows: localMedicines as unknown as MedicineRecord[], src: "local" };
  return cache.rows;
}

export async function getMedicine(id: string): Promise<MedicineRecord | null> {
  return (await allMedicines()).find((m) => m.id === id) ?? null;
}

const norm = (s: string) =>
  (s || "")
    .toLowerCase()
    .replace(/\b(tablets?|tab|ip|mg)\b/g, " ")
    .replace(/[^a-z0-9]/g, "");

function lev(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = cur;
  }
  return prev[b.length];
}

const sim = (a: string, b: string) => {
  if (!a || !b) return 0;
  return 1 - lev(a, b) / Math.max(a.length, b.length);
};

const digits = (s?: string) => (s || "").replace(/[^0-9.]/g, "");

const nums = (s?: string) => ((s || "").match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
const sameNums = (a: number[], b: number[]) =>
  a.length === b.length && a.every((x) => b.includes(x));

/**
 * A different printed strength is a different medicine: "Telma 80" must never
 * be answered as "Telma 40", however similar the spelling.
 */
function score(scanned: ScannedMedicine, rec: MedicineRecord): number {
  const sn = norm(scanned.brand);
  const sNums = nums(scanned.brand);
  const strengthNums = nums(scanned.strength);
  const recStrength = nums(rec.strength);
  if (strengthNums.length && recStrength.length && !strengthNums.every((x) => recStrength.includes(x))) {
    return 0;
  }
  let best = 0;
  for (const name of [rec.brand, ...rec.aliases]) {
    const nNums = nums(name);
    if (sNums.length && nNums.length && !sameNums(sNums, nNums)) continue;
    const n = norm(name);
    best = Math.max(best, n && n === sn ? 1 : sim(sn, n));
  }
  if (scanned.salt && rec.salt) {
    const saltOk = sim(norm(scanned.salt), norm(rec.salt)) >= 0.85;
    if (saltOk) {
      const a = digits(scanned.strength);
      const b = digits(rec.strength);
      if (a && b) {
        if (a === b) best = Math.max(best, 0.9);
      } else if (!sNums.length) {
        best = Math.max(best, 0.75);
      }
    }
  }
  return Math.min(1, best);
}

export async function findMedicine(scanned: ScannedMedicine): Promise<MatchedMedicine> {
  const all = await allMedicines();
  let bestRec: MedicineRecord | null = null;
  let best = 0;
  for (const rec of all) {
    const s = score(scanned, rec);
    if (s > best) {
      best = s;
      bestRec = rec;
    }
  }
  return {
    scanned,
    record: bestRec && best >= MATCH_THRESHOLD ? bestRec : null,
    score: Number(best.toFixed(3)),
  };
}
