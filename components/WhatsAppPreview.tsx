"use client";

import { useEffect, useRef } from "react";
import type { NotifyResponse } from "@/lib/types";
import { DoubleTickIcon, WhatsAppIcon } from "./icons";

export interface WhatsAppPreviewProps {
  notice: NotifyResponse | null;
  caregiverName: string;
  onClose: () => void;
}

function hhmm(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function WhatsAppPreview({
  notice,
  caregiverName,
  onClose,
}: WhatsAppPreviewProps) {
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => closeRef.current(), 7000);
    return () => clearTimeout(t);
  }, [notice]);

  if (!notice) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex justify-center p-3">
      <div
        role="status"
        className="anim-slide-down pointer-events-auto w-full max-w-md overflow-hidden rounded-2xl bg-[#e7ddd0] shadow-2xl"
        onClick={onClose}
      >
        <div className="flex items-center gap-2 bg-[#075e54] px-4 py-2.5 text-white">
          <WhatsAppIcon width={26} height={26} />
          <p className="text-lg font-bold leading-tight">
            WhatsApp · {caregiverName} ko bheja gaya
            {notice.channel === "simulated" && (
              <span className="ml-1 text-base font-normal opacity-90">
                (simulated)
              </span>
            )}
          </p>
        </div>
        <div className="p-3">
          <div className="ml-auto max-w-[92%] rounded-xl rounded-tr-sm bg-[#d9fdd3] px-3 py-2 text-text shadow-sm">
            <p className="text-xs font-bold text-[#075e54]">DawaBol update</p>
            <p className="text-[20px] leading-snug">{notice.message}</p>
            <p className="mt-1 flex items-center justify-end gap-1 text-sm text-[#4a5560]">
              {hhmm(notice.at)}
              <DoubleTickIcon width={20} height={16} className="text-[#2196f3]" />
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
