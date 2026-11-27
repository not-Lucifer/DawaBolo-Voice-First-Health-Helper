"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { CameraIcon } from "./icons";

export interface CameraHandle {
  /** Bare base64 JPEG (no data: prefix), longest side <= 1280px. null if no live video. */
  capture(): string | null;
}

export interface CameraViewProps {
  demoImage?: string | null;
  onStatus?: (s: "live" | "denied" | "unavailable") => void;
}

type Phase = "starting" | "live" | "failed";

export const CameraView = forwardRef<CameraHandle, CameraViewProps>(
  function CameraView({ demoImage, onStatus }, ref) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const onStatusRef = useRef(onStatus);
    const [phase, setPhase] = useState<Phase>("starting");

    useEffect(() => {
      onStatusRef.current = onStatus;
    }, [onStatus]);

    const stop = useCallback(() => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }, []);

    const start = useCallback(async () => {
      setPhase("starting");
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setPhase("failed");
        onStatusRef.current?.("unavailable");
        return;
      }
      try {
        stop();
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 } },
          audio: false,
        });
        streamRef.current = stream;
        const v = videoRef.current;
        if (v) {
          v.srcObject = stream;
          await v.play().catch(() => undefined);
        }
        setPhase("live");
        onStatusRef.current?.("live");
      } catch (e) {
        const name = (e as { name?: string })?.name;
        setPhase("failed");
        onStatusRef.current?.(
          name === "NotAllowedError" || name === "SecurityError"
            ? "denied"
            : "unavailable",
        );
      }
    }, [stop]);

    useEffect(() => {
      void start();
      return stop;
    }, [start, stop]);

    useImperativeHandle(
      ref,
      () => ({
        capture() {
          const v = videoRef.current;
          if (!v || phase !== "live" || !v.videoWidth || !v.videoHeight) {
            return null;
          }
          const scale = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight));
          const w = Math.round(v.videoWidth * scale);
          const h = Math.round(v.videoHeight * scale);
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          if (!ctx) return null;
          ctx.drawImage(v, 0, 0, w, h);
          const url = canvas.toDataURL("image/jpeg", 0.8);
          const i = url.indexOf(",");
          return i >= 0 ? url.slice(i + 1) : null;
        },
      }),
      [phase],
    );

    const showDemo = !!demoImage;

    return (
      <div className="relative h-full w-full overflow-hidden bg-ink">
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={`absolute inset-0 h-full w-full object-cover ${
            phase === "live" && !showDemo ? "opacity-100" : "opacity-0"
          }`}
        />

        {showDemo && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={demoImage!}
              alt="डेमो के लिए दवा का पत्ता या रिपोर्ट"
              className="absolute inset-0 h-full w-full bg-ink-2 object-contain"
            />
            <span className="absolute left-3 top-3 z-10 rounded-full bg-saffron px-3 py-1 text-base font-bold text-ink">
              DEMO
            </span>
          </>
        )}

        {!showDemo && phase === "failed" && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-ink px-6 text-center text-white">
            <CameraIcon width={56} height={56} className="text-saffron" />
            <p className="text-2xl font-semibold leading-snug">
              कैमरा चालू करने की अनुमति दीजिए
            </p>
            <button
              type="button"
              onClick={() => void start()}
              className="min-h-16 rounded-full bg-saffron px-8 text-2xl font-bold text-ink active:scale-95"
            >
              कैमरा चालू करें
            </button>
          </div>
        )}

        {/* frame guides */}
        {(phase === "live" || showDemo) && (
          <div className="pointer-events-none absolute inset-0 z-10" aria-hidden>
            <div className="absolute inset-5 sm:inset-8">
              <Corner className="left-0 top-0 border-l-4 border-t-4 rounded-tl-2xl" />
              <Corner className="right-0 top-0 border-r-4 border-t-4 rounded-tr-2xl" />
              <Corner className="bottom-0 left-0 border-b-4 border-l-4 rounded-bl-2xl" />
              <Corner className="bottom-0 right-0 border-b-4 border-r-4 rounded-br-2xl" />
            </div>
            <div className="absolute inset-x-0 bottom-3 flex justify-center px-4">
              <div className="rounded-2xl bg-black/65 px-4 py-2 text-center text-white">
                <p className="text-[22px] font-semibold leading-tight">
                  दवा का पत्ता या रिपोर्ट यहाँ दिखाइए
                </p>
                <p className="text-base opacity-90">
                  Show the medicine strip here
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  },
);

function Corner({ className }: { className: string }) {
  return (
    <span
      className={`absolute h-12 w-12 border-saffron ${className}`}
    />
  );
}
