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
        className={`min-h-11 whitespace-nowrap rounded-full px-3 text-sm font-bold leading-tight ${
          demo ? "bg-[#ffd98a] text-[#4a2b00]" : "bg-[#b9f3c9] text-[#06381a]"
        }`}
      >
        {demo ? (
          <span className="flex flex-col items-center">
            <span>Demo mode</span>
            <span className="text-[11px] font-semibold opacity-80">key not set</span>
          </span>
        ) : (
          "● Live"
        )}
      </button>
      {open && (
        <div
          role="dialog"
          className="absolute right-0 top-12 z-50 w-[min(88vw,22rem)] rounded-2xl bg-white p-4 text-base text-text shadow-2xl"
        >
          <ul className="space-y-2">
            {rows.map((r) => (
              <li key={r.name} className="flex justify-between gap-3">
                <span className="font-semibold">{r.name}</span>
                <span
                  className={`text-right ${r.ok ? "text-[#0a6a2c]" : "text-[#8a4a00]"}`}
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
