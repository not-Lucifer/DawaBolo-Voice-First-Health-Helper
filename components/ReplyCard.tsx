"use client";

import type { ReminderOffer, Reply } from "@/lib/types";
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
  /** "Shall I remind you every day?" shown right under the answer, not over it. */
  offer?: ReminderOffer | null;
  onAcceptOffer?: () => void;
  onDeclineOffer?: () => void;
}

function offerTime(o: ReminderOffer): string {
  const [hs, ms] = o.time.split(":");
  const h = parseInt(hs, 10);
  const word = o.slot === "night" ? "रात" : o.slot === "afternoon" ? "दोपहर" : h < 12 ? "सुबह" : "शाम";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${word} ${h12}:${(ms ?? "00").padStart(2, "0")}`;
}

const DEFAULT_SUGGESTIONS = ["Yeh dawai kis cheez ki hai?", "Khali pet leni hai?", "Meri sugar report theek hai kya?"];

export function ReplyCard({
  reply,
  transcript,
  busy,
  onAsk,
  suggestions,
  hint,
  offer,
  onAcceptOffer,
  onDeclineOffer,
}: ReplyCardProps) {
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

        {!busy && offer && onAcceptOffer && onDeclineOffer && (
          <div className="anim-answer mt-3 rounded-2xl border-2 border-chemist/25 bg-white p-3">
            <p className="flex items-center gap-2 text-[20px] font-semibold leading-snug text-ink">
              <span aria-hidden>⏰</span>
              रोज़ {offerTime(offer)} बजे याद दिलाऊँ?
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onAcceptOffer}
                className="min-h-14 rounded-xl bg-chemist text-[21px] font-bold text-white active:scale-[0.98]"
              >
                हाँ, याद दिलाओ
              </button>
              <button
                type="button"
                onClick={onDeclineOffer}
                className="min-h-14 rounded-xl border-2 border-ink-soft/30 bg-white text-[21px] font-semibold text-ink active:scale-[0.98]"
              >
                नहीं
              </button>
            </div>
            <p className="mt-1.5 text-[16px] text-ink-soft">या बोलिए: &ldquo;हाँ&rdquo; / &ldquo;नहीं&rdquo;</p>
          </div>
        )}

        {!busy && !reply && (
          <p className="text-[25px] font-semibold leading-snug text-ink">
            {hint ?? "पत्ता कैमरे के सामने रखिए, फिर पीला बटन दबाकर पूछिए।"}
          </p>
        )}
      </div>

      {!busy && onAsk && !offer && (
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
