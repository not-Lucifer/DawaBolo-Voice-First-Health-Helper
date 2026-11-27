"use client";

import { useEffect, useState } from "react";
import type { DoseSlot, Reminder } from "@/lib/types";

const SLOT_HI: Record<DoseSlot, string> = {
  morning: "सुबह",
  afternoon: "दोपहर",
  night: "रात",
};

export interface ReminderAlertProps {
  reminder: Reminder;
  patientName: string;
  ringing: boolean;
  listening: boolean;
  level: number;
  onTaken: () => void;
  onSnooze: () => void;
}

export function ReminderAlert({
  reminder,
  patientName,
  ringing,
  listening,
  level,
  onTaken,
  onSnooze,
}: ReminderAlertProps) {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  // Soft chime + vibration while ringing.
  useEffect(() => {
    if (!ringing) return;
    let ctx: AudioContext | null = null;
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AC) ctx = new AC();
    } catch {
      ctx = null;
    }
    const tone = (freq: number, start: number) => {
      if (!ctx) return;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = freq;
      const t0 = ctx.currentTime + start;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.18, t0 + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.7);
      o.connect(g).connect(ctx.destination);
      o.start(t0);
      o.stop(t0 + 0.75);
    };
    const chime = () => {
      if (ctx && ctx.state === "suspended") void ctx.resume().catch(() => {});
      tone(660, 0);
      tone(880, 0.35);
    };
    const buzz = () => {
      try {
        navigator.vibrate?.([600, 200, 600]);
      } catch {
        /* ignore */
      }
    };
    chime();
    buzz();
    const a = setInterval(chime, 2500);
    const b = setInterval(buzz, 4000);
    return () => {
      clearInterval(a);
      clearInterval(b);
      try {
        navigator.vibrate?.(0);
      } catch {
        /* ignore */
      }
      void ctx?.close().catch(() => {});
    };
  }, [ringing]);

  const slotWord = SLOT_HI[reminder.slot];
  const pct = Math.max(0, Math.min(1, level)) * 100;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-live="assertive"
      aria-label="दवा का समय"
      className="fixed inset-0 z-50 flex flex-col items-center justify-between overflow-y-auto px-5 py-8 text-white"
      style={{
        background:
          "radial-gradient(120% 90% at 50% 20%, #4338ca 0%, #1e1b4b 55%, #0f0d2e 100%)",
      }}
    >
      <style>{`
        @keyframes dawabol-ring { 0% { transform: scale(1); opacity: .55 } 100% { transform: scale(1.7); opacity: 0 } }
        @media (prefers-reduced-motion: reduce) { .dawabol-ring { animation: none !important; } }
      `}</style>

      <div className="text-center">
        <p className="text-2xl font-bold tracking-wide text-amber-300">
          💊 दवा का समय
        </p>
        <p className="mt-1 text-xl text-indigo-200">{reminder.time}</p>
      </div>

      <div className="flex w-full max-w-xl flex-col items-center gap-5 text-center">
        <div className="relative flex h-36 w-36 items-center justify-center">
          {!reduced && ringing && (
            <>
              <span
                className="dawabol-ring absolute inset-0 rounded-full bg-amber-300/60"
                style={{ animation: "dawabol-ring 1.8s ease-out infinite" }}
              />
              <span
                className="dawabol-ring absolute inset-0 rounded-full bg-amber-300/60"
                style={{ animation: "dawabol-ring 1.8s ease-out .9s infinite" }}
              />
            </>
          )}
          <span className="relative flex h-32 w-32 items-center justify-center rounded-full bg-amber-400 text-6xl shadow-2xl">
            <span aria-hidden>💊</span>
          </span>
        </div>

        <h1 className="text-[40px] font-extrabold leading-tight">
          {reminder.medicineLabel}
        </h1>
        <p className="text-2xl text-indigo-100">
          {slotWord}
          {reminder.foodText ? ` · ${reminder.foodText}` : ""}
        </p>
        <p className="text-xl text-indigo-200">
          {patientName}, {slotWord} की दवा का समय हो गया
        </p>

        {listening && (
          <div
            className="flex items-center gap-3 rounded-full bg-white/10 px-5 py-2 text-lg"
            aria-live="polite"
          >
            <span aria-hidden>🎤</span>
            <span className="h-2 w-24 overflow-hidden rounded-full bg-white/20">
              <span
                className="block h-full bg-emerald-400 transition-[width] duration-100"
                style={{ width: `${pct}%` }}
              />
            </span>
            <span>बोलिए: &apos;ले ली&apos;</span>
          </div>
        )}
      </div>

      <div className="flex w-full max-w-xl flex-col gap-4">
        <button
          type="button"
          onClick={onTaken}
          className="min-h-[88px] w-full rounded-3xl bg-emerald-500 text-3xl font-extrabold text-white shadow-xl active:scale-[0.98] active:bg-emerald-600"
        >
          ✅ ले ली
        </button>
        <button
          type="button"
          onClick={onSnooze}
          className="min-h-[80px] w-full rounded-3xl bg-slate-500/70 text-2xl font-bold text-white shadow-lg active:scale-[0.98] active:bg-slate-600"
        >
          ⏰ 10 मिनट बाद
        </button>
      </div>
    </div>
  );
}
