"use client";

import { useCallback, useEffect, useState } from "react";
import type { DoseAction, NotifyResponse, Reminder } from "@/lib/types";

const LS_KEY = "dawabol.reminders";
const FIRED_PREFIX = "dawabol.fired.";

type NewReminder = Omit<Reminder, "id" | "createdAt">;

function readLocal(): Reminder[] {
  try {
    const raw = localStorage.getItem(LS_KEY);
    const v = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(v) ? (v as Reminder[]) : [];
  } catch {
    return [];
  }
}

function writeLocal(list: Reminder[]) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  try {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator))
      return null;
    return await navigator.serviceWorker.register("/sw.js");
  } catch {
    return null;
  }
}

function urlBase64ToUint8Array(b64: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Call from a user gesture (tap). */
export async function enablePush(): Promise<"granted" | "denied" | "unsupported"> {
  try {
    if (
      typeof window === "undefined" ||
      !("Notification" in window) ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window)
    )
      return "unsupported";
    const perm = await Notification.requestPermission();
    if (perm !== "granted") return "denied";
    await registerServiceWorker();
    const reg = await navigator.serviceWorker.ready;
    const { publicKey } = (await (await fetch("/api/push/key")).json()) as {
      publicKey: string;
    };
    if (!publicKey) return "unsupported";
    const sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      }));
    await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sub.toJSON()),
    });
    return "granted";
  } catch {
    return "unsupported";
  }
}

export async function createReminder(r: NewReminder): Promise<Reminder | null> {
  try {
    const res = await fetch("/api/reminders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(r),
    });
    if (!res.ok) throw new Error("bad");
    const { reminder } = (await res.json()) as { reminder: Reminder };
    const list = readLocal().filter(
      (x) => !(x.medicineLabel === reminder.medicineLabel && x.time === reminder.time),
    );
    list.push(reminder);
    writeLocal(list);
    return reminder;
  } catch {
    // Offline / server down: keep a local-only reminder so client timers still work.
    const local: Reminder = {
      ...r,
      id: `local_${Date.now().toString(36)}`,
      createdAt: new Date().toISOString(),
    };
    const list = readLocal().filter(
      (x) => !(x.medicineLabel === local.medicineLabel && x.time === local.time),
    );
    list.push(local);
    writeLocal(list);
    return local;
  }
}

export async function listReminders(): Promise<Reminder[]> {
  try {
    const res = await fetch("/api/reminders", { cache: "no-store" });
    if (!res.ok) throw new Error("bad");
    const { reminders } = (await res.json()) as { reminders: Reminder[] };
    writeLocal(reminders);
    return reminders;
  } catch {
    return readLocal();
  }
}

export async function deleteReminder(id: string): Promise<boolean> {
  writeLocal(readLocal().filter((x) => x.id !== id));
  try {
    const res = await fetch(`/api/reminders?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function sendDoseAction(
  id: string,
  action: DoseAction,
): Promise<NotifyResponse | null> {
  try {
    const res = await fetch("/api/reminders/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action }),
    });
    if (!res.ok) return null;
    const { notice } = (await res.json()) as { notice?: NotifyResponse };
    return notice ?? null;
  } catch {
    return null;
  }
}

export async function triggerDemoReminder(): Promise<Reminder | null> {
  try {
    const res = await fetch("/api/reminders/trigger", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    if (!res.ok) return null;
    const { reminder } = (await res.json()) as { reminder: Reminder };
    const list = readLocal().filter((x) => x.id !== reminder.id);
    list.push(reminder);
    writeLocal(list);
    return reminder;
  } catch {
    return null;
  }
}

const p2 = (n: number) => String(n).padStart(2, "0");

export function useDoseAlerts(): { due: Reminder | null; clear: () => void } {
  const [due, setDue] = useState<Reminder | null>(null);
  const clear = useCallback(() => setDue(null), []);

  useEffect(() => {
    // 1. SW messages
    const onMsg = (e: MessageEvent) => {
      const d = e.data as
        | { type?: string; reminder?: Reminder; id?: string }
        | undefined;
      if (!d) return;
      if (d.type === "dose" && d.reminder) setDue(d.reminder);
      else if (d.type === "dose-action") setDue((cur) => (cur && (!d.id || cur.id === d.id) ? null : cur));
    };
    let hasSW = false;
    try {
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.addEventListener("message", onMsg);
        hasSW = true;
      }
    } catch {
      /* ignore */
    }

    // 2. ?reminder=<id> on load
    try {
      const url = new URL(window.location.href);
      const rid = url.searchParams.get("reminder");
      if (rid) {
        const found = readLocal().find((r) => r.id === rid);
        if (found) setDue(found);
        else
          void listReminders().then((l) => {
            const f = l.find((r) => r.id === rid);
            if (f) setDue(f);
          });
        url.searchParams.delete("reminder");
        window.history.replaceState(null, "", url.pathname + url.search + url.hash);
      }
    } catch {
      /* ignore */
    }

    // 3. client-side check, works without push
    const check = () => {
      try {
        const now = new Date();
        const hhmm = `${p2(now.getHours())}:${p2(now.getMinutes())}`;
        const day = `${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())}`;
        for (const r of readLocal()) {
          if (r.time !== hhmm) continue;
          const key = `${FIRED_PREFIX}${r.id}.${day}`;
          if (localStorage.getItem(key)) continue;
          localStorage.setItem(key, "1");
          setDue(r);
          break;
        }
      } catch {
        /* ignore */
      }
    };
    check();
    const t = setInterval(check, 20_000);

    return () => {
      clearInterval(t);
      if (hasSW) navigator.serviceWorker.removeEventListener("message", onMsg);
    };
  }, []);

  return { due, clear };
}
