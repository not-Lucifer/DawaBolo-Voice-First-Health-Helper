"use client";

import { MicIcon, StopIcon } from "./icons";

export type MicState = "idle" | "listening" | "thinking" | "speaking";

export interface MicButtonProps {
  state: MicState;
  /** 0..1 live input level for the pulsing ring */
  level: number;
  onPress: () => void;
  disabled?: boolean;
}

const LABEL: Record<MicState, string> = {
  idle: "दबाइए और बोलिए",
  listening: "सुन रहा हूँ… बोलकर फिर दबाइए",
  thinking: "सोच रहा हूँ…",
  speaking: "बोल रहा हूँ… रोकने के लिए दबाइए",
};

const ARIA: Record<MicState, string> = {
  idle: "बोलना शुरू करने के लिए दबाइए",
  listening: "सुन रहा हूँ, बोलना खत्म करने के लिए दबाइए",
  thinking: "जवाब सोच रहा हूँ",
  speaking: "बोलना रोकने के लिए दबाइए",
};

export function MicButton({ state, level, onPress, disabled }: MicButtonProps) {
  const lv = Math.max(0, Math.min(1, level || 0));
  const listening = state === "listening";
  const thinking = state === "thinking";
  const speaking = state === "speaking";
  const bg = listening
    ? "bg-critical"
    : thinking
      ? "bg-teal"
      : speaking
        ? "bg-teal"
        : "bg-saffron-deep";

  return (
    <div className="flex flex-col items-center">
      <div className="relative flex h-[132px] w-[132px] items-center justify-center">
        {listening && (
          <span
            aria-hidden
            className="absolute inset-0 rounded-full bg-critical/35 transition-transform duration-100"
            style={{ transform: `scale(${1 + lv * 0.45})` }}
          />
        )}
        {(thinking || speaking) && (
          <span
            aria-hidden
            className={`absolute inset-0 rounded-full ${
              thinking
                ? "anim-spin border-4 border-transparent border-t-teal-bright border-r-teal-bright/40"
                : "anim-breathe bg-teal-bright/40"
            }`}
          />
        )}
        <button
          type="button"
          onClick={onPress}
          disabled={disabled || thinking}
          aria-label={ARIA[state]}
          aria-pressed={listening || speaking}
          className={`relative z-10 flex h-[112px] w-[112px] items-center justify-center rounded-full text-white shadow-[0_6px_0_rgba(0,0,0,0.35)] transition-colors active:translate-y-1 active:shadow-none disabled:opacity-60 ${bg}`}
        >
          {speaking ? (
            <span className="flex h-12 items-center gap-1.5" aria-hidden>
              {[0, 1, 2, 3, 4].map((i) => (
                <span
                  key={i}
                  className="anim-wave h-full w-2 rounded-full bg-white"
                  style={{ animationDelay: `${i * 0.12}s` }}
                />
              ))}
            </span>
          ) : listening ? (
            <StopIcon width={52} height={52} />
          ) : (
            <MicIcon width={56} height={56} />
          )}
        </button>
      </div>
      <p
        className="mt-1 max-w-[18rem] text-center text-[22px] font-bold leading-tight text-white"
        aria-live="polite"
      >
        {LABEL[state]}
      </p>
    </div>
  );
}
