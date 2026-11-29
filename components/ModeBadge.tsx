"use client";

import { useState } from "react";
import type { ServiceStatus } from "@/lib/types";

export interface ModeBadgeProps {
  status: ServiceStatus | null;
}

const NOKEY = "key not set — demo fallback";

export function ModeBadge({ status }: ModeBadgeProps) {
  const [open, setOpen] = useState(false);
  if (!status) return null;
  const demo = status.demoMode;

  const rows: { name: string; value: string; ok: boolean }[] = [
    {
      name: "Gemini (scan + reply)",
      value: status.gemini ? "✓" : NOKEY,
      ok: status.gemini,
    },
    {
      name: "Speech-to-text",
      value: status.stt === "browser" ? `browser — ${NOKEY}` : `✓ ${status.stt}`,
      ok: status.stt !== "browser",
    },
    {
      name: "Voice (TTS)",
      value: status.tts === "browser" ? `browser — ${NOKEY}` : `✓ ${status.tts}`,
      ok: status.tts !== "browser",
    },
    {
      name: "Medicine DB",
      value: status.db === "supabase" ? "✓ supabase" : "local",
      ok: status.db === "supabase",
    },
    {
      name: "WhatsApp",
      value: status.whatsapp ? "✓" : NOKEY,
      ok: status.whatsapp,
    },
    { name: "Reminders (push)", value: status.push ? "✓" : NOKEY, ok: status.push },
  ];

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="सेवाओं की स्थिति"
        className={`min-h-11 whitespace-nowrap rounded-full px-3 text-[16px] font-bold leading-tight ${
          demo ? "bg-haldi text-ink" : "bg-white/15 text-white ring-1 ring-white/30"
        }`}
      >
        {demo ? "डेमो" : "लाइव"}
      </button>
      {open && (
        <div
          role="dialog"
          className="absolute right-0 top-12 z-50 w-[min(88vw,22rem)] rounded-2xl bg-white p-4 text-[16px] text-ink shadow-2xl"
        >
          <p className="mb-2 text-[15px] text-ink-soft">
            {demo ? "Demo mode: key not set. Each service falls back to a free demo version." : "Services in use"}
          </p>
          <ul className="space-y-2">
            {rows.map((r) => (
              <li key={r.name} className="flex justify-between gap-3">
                <span className="font-semibold">{r.name}</span>
                <span
                  className={`text-right ${r.ok ? "text-chemist" : "text-amber"}`}
                >
                  {r.value}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
