"use client";

import { useEffect, useRef } from "react";

export interface ToastProps {
  message: string | null;
  onDone: () => void;
}

export function Toast({ message, onDone }: ToastProps) {
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => doneRef.current(), 3000);
    return () => clearTimeout(t);
  }, [message]);

  if (!message) return null;
  return (
    <div
      role="status"
      className="anim-toast fixed bottom-40 left-1/2 z-[70] max-w-[90vw] -translate-x-1/2 rounded-full bg-ink px-6 py-3 text-center text-[22px] font-semibold text-white shadow-2xl ring-2 ring-saffron"
    >
      {message}
    </div>
  );
}
