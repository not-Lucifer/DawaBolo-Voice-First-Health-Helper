"use client";

import type { ReminderOffer } from "@/lib/types";

export interface ReminderOfferSheetProps {
  offer: ReminderOffer | null;
  onAccept: () => void;
  onDecline: () => void;
}

function slotWord(slot: ReminderOffer["slot"], h: number): string {
  if (slot === "night") return "रात";
  if (slot === "afternoon") return "दोपहर";
  return h < 12 ? "सुबह" : "शाम";
}

function prettyTime(offer: ReminderOffer): string {
  const [hs, ms] = offer.time.split(":");
  const h = parseInt(hs, 10);
  if (Number.isNaN(h)) return offer.time;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${slotWord(offer.slot, h)} ${h12}:${(ms ?? "00").padStart(2, "0")}`;
}

export function ReminderOfferSheet({
  offer,
  onAccept,
  onDecline,
}: ReminderOfferSheetProps) {
  if (!offer) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end bg-chemist-deep/60">
      <div
        role="dialog"
        aria-label="याद दिलाने का सुझाव"
        className="anim-slide-up w-full rounded-t-[28px] bg-paper px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-5 text-ink"
      >
        <p className="text-[27px] font-bold leading-snug">
          रोज़ {offer.medicineLabel} की याद दिलाऊँ?
        </p>
        <p className="mt-2 flex items-center gap-2 text-[23px] font-semibold text-chemist">
          <span aria-hidden>⏰</span> {prettyTime(offer)}
        </p>
        <p className="text-[20px] text-ink-soft">{offer.foodText}</p>
        <p className="mt-2 text-[19px] text-ink-soft">बोलकर भी जवाब दे सकते हैं: &ldquo;हाँ&rdquo; या &ldquo;नहीं&rdquo;</p>
        <div className="mt-4 flex flex-col gap-3">
          <button
            type="button"
            onClick={onAccept}
            className="min-h-20 rounded-2xl bg-chemist text-[27px] font-bold text-white active:scale-[0.98]"
          >
            हाँ, याद दिलाओ
          </button>
          <button
            type="button"
            onClick={onDecline}
            className="min-h-16 rounded-2xl border-2 border-ink-soft/40 bg-white text-[23px] font-semibold text-ink active:scale-[0.98]"
          >
            नहीं
          </button>
        </div>
      </div>
    </div>
  );
}
