"use client";

import type { Reply } from "@/lib/types";
import { SpeakerIcon } from "./icons";

export interface ReplyCardProps {
  reply: Reply | null;
  transcript?: string;
  busy?: boolean;
  /** Tap a sample question to ask it without speaking. */
  onAsk?: (question: string) => void;
  /** Questions that fit what is in front of the camera. */
  suggestions?: string[];
  /** What to do next when there is no answer yet. */
  hint?: string;
}

const DEFAULT_SUGGESTIONS = ["Yeh dawai kis cheez ki hai?", "Khali pet leni hai?", "Meri sugar report theek hai kya?"];

export function ReplyCard({ reply, transcript, busy, onAsk, suggestions, hint }: ReplyCardProps) {
  const critical = reply?.severity === "critical";
  const watch = reply?.severity === "watch";
  const qs = suggestions?.length ? suggestions : DEFAULT_SUGGESTIONS;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto" aria-live="polite">
        {transcript && (
          <p className="mb-2 ml-auto w-fit max-w-[90%] rounded-2xl rounded-br-md bg-foil px-4 py-1 text-[18px] leading-snug text-ink-soft">
            {transcript}
          </p>
        )}

        {busy && (
          <p className="text-[24px] font-semibold text-ink-soft">पत्ता पढ़ रहा हूँ…</p>
        )}

        {!busy && reply && (
          <div
            key={reply.text}
            className={`anim-answer rounded-2xl ${
              critical
                ? "border-l-[6px] border-alarm bg-[#fdeceb] px-4 py-3"
                : watch
                  ? "border-l-[6px] border-amber bg-amber-bg px-4 py-3"
                  : ""
            }`}
          >
            {critical && (
              <p className="mb-1 text-[20px] font-bold text-alarm">आज ही डॉक्टर से बात करें</p>
            )}
            <p className="text-answer text-ink">
              <SpeakerIcon width={26} height={26} className="mr-2 inline-block -translate-y-0.5 text-chemist" aria-hidden />
              {reply.text}
            </p>
          </div>
        )}

        {!busy && !reply && (
          <p className="text-[25px] font-semibold leading-snug text-ink">
            {hint ?? "पत्ता कैमरे के सामने रखिए, फिर पीला बटन दबाकर पूछिए।"}
          </p>
        )}
      </div>

      {!busy && onAsk && (
        <div className="shrink-0 pt-2">
          <div
            className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1"
            aria-label="छूकर पूछिए"
          >
            <span className="shrink-0 text-[16px] text-ink-soft">छूकर पूछें:</span>
            {qs.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => onAsk(q)}
                className="min-h-11 shrink-0 rounded-full border-2 border-chemist/30 bg-white px-4 text-[18px] font-medium text-chemist-deep active:bg-chemist-soft"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
