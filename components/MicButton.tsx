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

/** What the person should do right now — said in one short line. */
const LABEL: Record<MicState, string> = {
  idle: "दबाकर पूछिए",
  listening: "बोलिए… फिर दबाइए",
  thinking: "देख रहा हूँ…",
  speaking: "दबाकर रोकें",
};

const ARIA: Record<MicState, string> = {
  idle: "बोलना शुरू करने के लिए दबाइए",
  listening: "सुन रहा हूँ, बोलना खत्म करने के लिए दबाइए",
  thinking: "जवाब तैयार हो रहा है",
  speaking: "बोलना रोकने के लिए दबाइए",
};

export function MicButton({ state, level, onPress, disabled }: MicButtonProps) {
  const lv = Math.max(0, Math.min(1, level || 0));
  const listening = state === "listening";
  const thinking = state === "thinking";
  const speaking = state === "speaking";

  // Haldi when it's waiting for you, red while it records, green while it talks.
  const face = listening
    ? "bg-alarm text-white"
    : thinking || speaking
      ? "bg-chemist text-white"
      : "bg-haldi text-ink";

  return (
    <div className="flex flex-col items-center">
      <div className="relative flex h-[112px] w-[112px] items-center justify-center">
        {listening && (
          <span
            aria-hidden
            className="absolute inset-0 rounded-full bg-alarm/25 transition-transform duration-100"
            style={{ transform: `scale(${1 + lv * 0.4})` }}
          />
        )}
        {thinking && (
          <span
            aria-hidden
            className="anim-spin absolute inset-1 rounded-full border-[5px] border-transparent border-t-chemist border-r-chemist/30"
          />
        )}
        <button
          type="button"
          onClick={onPress}
          disabled={disabled || thinking}
          aria-label={ARIA[state]}
          aria-pressed={listening || speaking}
          className={`relative z-10 flex h-[98px] w-[98px] items-center justify-center rounded-full shadow-[0_5px_0_rgba(15,42,36,0.28)] transition-colors active:translate-y-1 active:shadow-none disabled:opacity-70 ${face}`}
        >
          {speaking ? (
            <span className="flex h-11 items-center gap-1.5" aria-hidden>
              {[0, 1, 2, 3, 4].map((i) => (
                <span
                  key={i}
                  className="anim-wave h-full w-[7px] rounded-full bg-white"
                  style={{ animationDelay: `${i * 0.12}s` }}
                />
              ))}
            </span>
          ) : listening ? (
            <StopIcon width={46} height={46} />
          ) : (
            <MicIcon width={50} height={50} />
          )}
        </button>
      </div>
      <p className="text-center text-[21px] font-bold leading-tight text-ink" aria-live="polite">
        {LABEL[state]}
      </p>
    </div>
  );
}
