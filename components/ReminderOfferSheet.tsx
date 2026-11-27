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
    <div className="fixed inset-0 z-50 flex items-end bg-black/50">
      <div
        role="dialog"
        aria-label="याद दिलाने का सुझाव"
        className="anim-slide-up w-full rounded-t-[28px] bg-cream px-5 pb-6 pt-5 text-text"
      >
        <p className="text-[28px] font-bold leading-snug">
          क्या मैं रोज़ {offer.medicineLabel} की याद दिलाऊँ?
        </p>
        <p className="mt-2 text-[24px] font-semibold text-teal">
          {prettyTime(offer)} · {offer.foodText}
        </p>
        <p className="mt-1 text-[22px] text-[#4a3f66]">
          या सिर्फ़ बोलिए &ldquo;haan&rdquo;।
        </p>
        <div className="mt-4 flex flex-col gap-3">
          <button
            type="button"
            onClick={onAccept}
            className="min-h-20 rounded-2xl bg-teal text-[28px] font-bold text-white active:scale-[0.98]"
          >
            हाँ, याद दिलाओ
          </button>
          <button
            type="button"
            onClick={onDecline}
            className="min-h-16 rounded-2xl border-2 border-[#4a3f66] bg-transparent text-[24px] font-semibold text-text active:scale-[0.98]"
          >
            नहीं
          </button>
        </div>
      </div>
    </div>
  );
}
