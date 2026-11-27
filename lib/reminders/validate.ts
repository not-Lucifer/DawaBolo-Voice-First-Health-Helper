import type { DoseSlot, Lang, Reminder } from "@/lib/types";

export type ReminderInput = Omit<Reminder, "id" | "createdAt">;

const SLOTS: DoseSlot[] = ["morning", "afternoon", "night"];
const LANGS: Lang[] = ["hi", "hinglish", "en"];

export function parseReminderInput(x: unknown): ReminderInput | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  if (typeof o.medicineLabel !== "string" || !o.medicineLabel.trim()) return null;
  if (typeof o.time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(o.time))
    return null;
  if (!SLOTS.includes(o.slot as DoseSlot)) return null;
  return {
    medicineId: typeof o.medicineId === "string" ? o.medicineId : undefined,
    medicineLabel: o.medicineLabel.trim().slice(0, 120),
    slot: o.slot as DoseSlot,
    time: o.time,
    foodText: typeof o.foodText === "string" ? o.foodText.slice(0, 160) : "",
    lang: LANGS.includes(o.lang as Lang) ? (o.lang as Lang) : "hinglish",
  };
}
