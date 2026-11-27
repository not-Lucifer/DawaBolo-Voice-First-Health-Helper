import * as webpush from "web-push";
import { config } from "@/lib/config";
import type { DoseAction, Reminder } from "@/lib/types";

export interface DoseEvent {
  reminderId: string;
  action: DoseAction;
  at: string;
}

export interface PendingState {
  day: string; // YYYY-MM-DD local
  firedAt: number;
  snoozeCount: number;
  nextAt: number | null;
  resolved: boolean;
  /** ms after firedAt when the dose is considered missed */
  missAfterMs: number;
  missed: boolean;
}

interface Store {
  reminders: Map<string, Reminder>;
  subs: webpush.PushSubscription[];
  events: DoseEvent[];
  pending: Map<string, PendingState>;
  vapid: { publicKey: string; privateKey: string } | null;
}

const g = globalThis as unknown as { __dawabolReminders?: Store };

export function getStore(): Store {
  if (!g.__dawabolReminders) {
    g.__dawabolReminders = {
      reminders: new Map(),
      subs: [],
      events: [],
      pending: new Map(),
      vapid: null,
    };
  }
  return g.__dawabolReminders;
}

export function getVapid(): { publicKey: string; privateKey: string } {
  const s = getStore();
  if (s.vapid) return s.vapid;
  const pub = config.vapidPublic;
  const priv = config.vapidPrivate;
  s.vapid =
    pub && priv
      ? { publicKey: pub, privateKey: priv }
      : webpush.generateVAPIDKeys();
  return s.vapid;
}

export function addSubscription(sub: webpush.PushSubscription): void {
  const s = getStore();
  s.subs = s.subs.filter((x) => x.endpoint !== sub.endpoint);
  s.subs.push(sub);
}

export function removeSubscription(endpoint: string): void {
  const s = getStore();
  s.subs = s.subs.filter((x) => x.endpoint !== endpoint);
}

export function newId(): string {
  return `r_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Same medicineLabel + time replaces the old reminder. */
export function upsertReminder(
  r: Omit<Reminder, "id" | "createdAt">,
): Reminder {
  const s = getStore();
  for (const [id, old] of [...s.reminders]) {
    if (old.medicineLabel === r.medicineLabel && old.time === r.time) {
      // Identical re-post (client resync): keep id and pending state.
      if (
        old.slot === r.slot &&
        old.foodText === r.foodText &&
        old.lang === r.lang &&
        old.medicineId === r.medicineId
      )
        return old;
      s.reminders.delete(id);
      s.pending.delete(id);
    }
  }
  const reminder: Reminder = {
    ...r,
    id: newId(),
    createdAt: new Date().toISOString(),
  };
  s.reminders.set(reminder.id, reminder);
  return reminder;
}

export function deleteReminderById(id: string): boolean {
  const s = getStore();
  s.pending.delete(id);
  return s.reminders.delete(id);
}

const p2 = (n: number) => String(n).padStart(2, "0");

export function localDay(d = new Date()): string {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}

export function localHHMM(d = new Date()): string {
  return `${p2(d.getHours())}:${p2(d.getMinutes())}`;
}
