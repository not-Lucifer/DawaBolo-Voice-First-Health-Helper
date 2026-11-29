"use client";

import { SpeakerIcon } from "./icons";

export interface ReplayButtonProps {
  onReplay: () => void;
  disabled?: boolean;
}

export function ReplayButton({ onReplay, disabled }: ReplayButtonProps) {
  return (
    <div className="flex w-20 flex-col items-center">
      <button
        type="button"
        onClick={onReplay}
        disabled={disabled}
        aria-label="जवाब फिर से सुनें"
        className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-chemist bg-white text-chemist active:bg-chemist-soft disabled:border-foil disabled:text-foil"
      >
        <SpeakerIcon width={30} height={30} />
      </button>
      <span className={`mt-1 text-[17px] font-semibold ${disabled ? "text-foil" : "text-chemist"}`}>फिर सुनें</span>
    </div>
  );
}
