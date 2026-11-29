"use client";

/**
 * The whole app is three steps. Showing them — with the current one lit —
 * answers "what do I do now?" without any instructions screen.
 */
export type Step = 1 | 2 | 3;

const STEPS: { n: Step; label: string }[] = [
  { n: 1, label: "पत्ता दिखाइए" },
  { n: 2, label: "दबाकर पूछिए" },
  { n: 3, label: "जवाब सुनिए" },
];

export function StepRail({ current }: { current: Step }) {
  return (
    <ol className="grid grid-cols-3" aria-label="तीन कदम">
      {STEPS.map((s, i) => {
        const done = s.n < current;
        const active = s.n === current;
        return (
          <li
            key={s.n}
            className="relative flex flex-col items-center gap-0.5"
            aria-current={active ? "step" : undefined}
          >
            {i > 0 && (
              <span
                aria-hidden
                className={`absolute right-1/2 top-[15px] h-[3px] w-full -translate-x-4 rounded ${
                  s.n <= current ? "bg-chemist/40" : "bg-foil"
                }`}
                style={{ width: "calc(100% - 32px)" }}
              />
            )}
            <span
              className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full text-[17px] font-bold ${
                active
                  ? "bg-chemist text-white ring-4 ring-chemist-soft"
                  : done
                    ? "bg-chemist-soft text-chemist"
                    : "bg-foil text-ink-soft"
              }`}
            >
              {done ? "✓" : s.n}
            </span>
            <span
              className={`text-center text-[16px] leading-tight ${
                active ? "font-bold text-ink" : "font-medium text-ink-soft"
              }`}
            >
              {s.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
