"use client";

export interface DemoTrayProps {
  demos: { id: string; label: string; emoji: string; image: string }[];
  activeDemoId: string | null;
  onPickDemo: (id: string | null) => void;
  onReminderDemo: () => void;
}

/**
 * Sample strips sit right under the viewfinder, always visible: if the
 * camera is off or there's no strip at hand, this is the obvious next step.
 */
export function DemoTray({ demos, activeDemoId, onPickDemo, onReminderDemo }: DemoTrayProps) {
  return (
    <div className="flex items-center gap-2">
      <span className="shrink-0 pl-1 text-[16px] font-medium text-white/75">नमूना:</span>
      <div className="no-scrollbar flex min-w-0 flex-1 gap-2 overflow-x-auto px-2 py-0.5 [mask-image:linear-gradient(to_right,transparent,black_10px,black_calc(100%-16px),transparent)]">
        {activeDemoId && (
          <button
            type="button"
            onClick={() => onPickDemo(null)}
            className="min-h-11 shrink-0 rounded-full border-2 border-white/40 px-4 text-[17px] font-semibold text-white"
          >
            📷 कैमरा
          </button>
        )}
        {demos.map((d) => {
          const active = d.id === activeDemoId;
          return (
            <button
              key={d.id}
              type="button"
              aria-pressed={active}
              onClick={() => onPickDemo(active ? null : d.id)}
              className={`min-h-11 shrink-0 whitespace-nowrap rounded-full px-4 text-[17px] font-semibold ${
                active ? "bg-haldi text-ink" : "bg-white/12 text-white ring-1 ring-white/25"
              }`}
            >
              <span aria-hidden>{d.emoji}</span> {d.label}
            </button>
          );
        })}
        <button
          type="button"
          onClick={onReminderDemo}
          className="min-h-11 shrink-0 whitespace-nowrap rounded-full bg-white/12 px-4 text-[17px] font-semibold text-white ring-1 ring-white/25"
        >
          <span aria-hidden>⏰</span> दवा का अलार्म
        </button>
      </div>
    </div>
  );
}
