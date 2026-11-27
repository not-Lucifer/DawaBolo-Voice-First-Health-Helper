"use client";

import { SpeakerIcon } from "./icons";

export interface ReplayButtonProps {
  onReplay: () => void;
  disabled?: boolean;
}

export function ReplayButton({ onReplay, disabled }: ReplayButtonProps) {
  return (
    <div className="flex flex-col items-center">
      <button
        type="button"
        onClick={onReplay}
        disabled={disabled}
        aria-label="फिर सुनें"
        className="flex h-16 w-16 items-center justify-center rounded-full bg-teal text-white shadow-[0_4px_0_rgba(0,0,0,0.35)] active:translate-y-1 active:shadow-none disabled:opacity-40"
      >
        <SpeakerIcon width={32} height={32} />
      </button>
      <span className="mt-1 text-[22px] font-semibold text-white">फिर सुनें</span>
    </div>
  );
}
