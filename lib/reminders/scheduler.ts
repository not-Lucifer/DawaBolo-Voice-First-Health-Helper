import * as webpush from "web-push";
import { config } from "@/lib/config";
import { sendCaregiverUpdate } from "@/lib/adapters/whatsapp";
import type {
  DoseAction,
  DoseSlot,
  NotifyResponse,
  Reminder,
} from "@/lib/types";
import {
  getStore,
  getVapid,
  localDay,
  localHHMM,
  removeSubscription,
  type PendingState,
} from "./store";

const MIN = 60_000;
const SNOOZE_MS = 10 * MIN;
const MISS_MS = 30 * MIN;
const MAX_SNOOZES = 3;

const SLOT_HI: Record<DoseSlot, string> = {
  morning: "सुबह",
  afternoon: "दोपहर",
  night: "रात",
};
const SLOT_HING: Record<DoseSlot, string> = {
  morning: "subah",
  afternoon: "dopahar",
  night: "raat",
};

let vapidReady = false;
function ensureVapid() {
  if (vapidReady) return;
  try {
    const v = getVapid();
    webpush.setVapidDetails(config.vapidSubject, v.publicKey, v.privateKey);
    vapidReady = true;
  } catch (e) {
    console.error("[reminders] VAPID setup failed", e);
  }
}

async function pushAll(payload: unknown): Promise<void> {
  ensureVapid();
  if (!vapidReady) return;
  const body = JSON.stringify(payload);
  const subs = [...getStore().subs];
  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(sub, body, {
          TTL: 600,
          urgency: "high",
        });
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410 || code === 401 || code === 403) removeSubscription(sub.endpoint);
        else console.error("[reminders] push failed", code ?? e);
      }
    }),
  );
}

/** An unresolved state still counts as current across midnight until it is missed. */
function isLive(st: PendingState | undefined, now = Date.now()): st is PendingState {
  if (!st || st.resolved) return false;
  return st.day === localDay() || now - st.firedAt < st.missAfterMs;
}

function freshState(missAfterMs: number): PendingState {
  return {
    day: localDay(),
    firedAt: Date.now(),
    snoozeCount: 0,
    nextAt: null,
    resolved: false,
    missAfterMs,
    missed: false,
  };
}

export async function fireReminder(
  id: string,
  opts?: { demoMissAfterMs?: number },
): Promise<boolean> {
  const s = getStore();
  const reminder = s.reminders.get(id);
  if (!reminder) return false;
  const prev = s.pending.get(id);
  const state =
    isLive(prev) ? prev
      : freshState(opts?.demoMissAfterMs ?? MISS_MS);
  state.nextAt = null;
  s.pending.set(id, state);
  await pushAll({
    type: "dose",
    reminder,
    title: "💊 दवा का समय",
    body: `${config.patientName}, ${SLOT_HI[reminder.slot]} की ${reminder.medicineLabel} का समय हो गया। ${reminder.foodText}`,
  });
  return true;
}

async function markMissed(
  reminder: Reminder,
  st: PendingState,
): Promise<NotifyResponse | undefined> {
  if (st.missed) return undefined;
  st.missed = true;
  st.resolved = true;
  st.nextAt = null;
  getStore().events.push({
    reminderId: reminder.id,
    action: "missed",
    at: new Date().toISOString(),
  });
  try {
    return await sendCaregiverUpdate({
      kind: "dose_missed",
      message: `${config.patientName} ne abhi tak ${SLOT_HING[reminder.slot]} ki ${reminder.medicineLabel} nahi li. Ek baar call kar lijiye.`,
    });
  } catch (e) {
    console.error("[reminders] caregiver update failed", e);
    return undefined;
  }
}

export async function recordAction(
  id: string,
  action: DoseAction,
): Promise<NotifyResponse | undefined> {
  const s = getStore();
  const reminder = s.reminders.get(id);
  if (!reminder) return undefined;
  s.events.push({ reminderId: id, action, at: new Date().toISOString() });
  if (s.events.length > 500) s.events.splice(0, s.events.length - 500);
  let st = s.pending.get(id);
  if (!st || (st.day !== localDay() && !isLive(st))) {
    st = freshState(MISS_MS);
    s.pending.set(id, st);
  }
  if (action === "taken") {
    st.resolved = true;
    st.nextAt = null;
    try {
      return await sendCaregiverUpdate({
        kind: "dose_taken",
        message: `${config.patientName} ne ${SLOT_HING[reminder.slot]} ki ${reminder.medicineLabel} le li ✅`,
      });
    } catch (e) {
      console.error("[reminders] caregiver update failed", e);
      return undefined;
    }
  }
  if (action === "snooze") {
    st.snoozeCount++;
    st.nextAt = Date.now() + SNOOZE_MS;
    return undefined;
  }
  return markMissed(reminder, st);
}

async function tick(): Promise<void> {
  const s = getStore();
  const now = new Date();
  const nowMs = now.getTime();
  const hhmm = localHHMM(now);
  const day = localDay(now);
  for (const reminder of [...s.reminders.values()]) {
    const st = s.pending.get(reminder.id);
    try {
      if (st && (st.day === day || (!st.resolved && !st.missed))) {
        if (st.resolved) continue;
        const exhausted =
          st.snoozeCount >= MAX_SNOOZES &&
          st.nextAt !== null &&
          nowMs >= st.nextAt;
        if (nowMs - st.firedAt >= st.missAfterMs || exhausted) {
          await markMissed(reminder, st);
        } else if (st.nextAt !== null && nowMs >= st.nextAt) {
          await fireReminder(reminder.id);
        }
        continue;
      }
      if (reminder.time === hhmm) await fireReminder(reminder.id);
    } catch (e) {
      console.error("[reminders] tick error", e);
    }
  }
}

export function startScheduler(): void {
  const gg = globalThis as unknown as { __dawabolScheduler?: boolean };
  if (gg.__dawabolScheduler) return;
  gg.__dawabolScheduler = true;
  try {
    ensureVapid();
    const t = setInterval(() => void tick(), 20_000);
    (t as unknown as { unref?: () => void }).unref?.();
  } catch (e) {
    console.error("[reminders] scheduler start failed", e);
  }
}
