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
      className="anim-toast fixed bottom-44 left-1/2 z-[70] max-w-[90vw] -translate-x-1/2 rounded-full bg-chemist-deep px-6 py-3 text-center text-[21px] font-semibold text-white shadow-2xl ring-2 ring-haldi"
    >
      {message}
    </div>
  );
}
