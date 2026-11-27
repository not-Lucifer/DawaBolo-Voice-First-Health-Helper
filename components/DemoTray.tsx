"use client";

import { useState } from "react";

export interface DemoTrayProps {
  demos: { id: string; label: string; emoji: string; image: string }[];
  activeDemoId: string | null;
  onPickDemo: (id: string | null) => void;
  onReminderDemo: () => void;
}

export function DemoTray({
  demos,
  activeDemoId,
  onPickDemo,
  onReminderDemo,
}: DemoTrayProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="flex items-center gap-2 bg-ink-2 px-3 py-1.5">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="min-h-11 shrink-0 rounded-full bg-white/15 px-4 text-base font-bold text-white"
      >
        🎬 Demo {open ? "✕" : ""}
      </button>
      {open && (
        <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto pb-0.5">
          {demos.map((d) => {
            const active = d.id === activeDemoId;
            return (
              <button
                key={d.id}
                type="button"
                aria-pressed={active}
                onClick={() => onPickDemo(active ? null : d.id)}
                className={`min-h-11 shrink-0 whitespace-nowrap rounded-full px-4 text-base font-semibold ${
                  active
                    ? "bg-saffron text-ink"
                    : "bg-white/10 text-white"
                }`}
              >
                {d.emoji} {d.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onReminderDemo}
            className="min-h-11 shrink-0 whitespace-nowrap rounded-full bg-teal px-4 text-base font-semibold text-white"
          >
            ⏰ Reminder abhi bajao
          </button>
        </div>
      )}
    </div>
  );
}
