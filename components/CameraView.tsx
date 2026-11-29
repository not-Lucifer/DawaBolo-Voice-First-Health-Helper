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
    const framed = phase === "live" || showDemo;

    return (
      <div className="relative h-full w-full overflow-hidden rounded-[22px] bg-[#0a2c22]">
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
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={demoImage!}
            alt="नमूने के लिए दवा का पत्ता या रिपोर्ट"
            className="absolute inset-0 h-full w-full bg-[#0a2c22] object-contain p-2"
          />
        )}

        {!showDemo && phase === "starting" && (
          <div className="absolute inset-0 flex items-center justify-center text-lg text-white/70">
            कैमरा खुल रहा है…
          </div>
        )}

        {!showDemo && phase === "failed" && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 px-6 text-center text-white">
            <CameraIcon width={44} height={44} className="text-haldi" />
            <p className="text-[23px] font-semibold leading-snug">कैमरा बंद है</p>
            <button
              type="button"
              onClick={() => void start()}
              className="min-h-14 rounded-full bg-white px-7 text-[21px] font-bold text-chemist-deep active:scale-95"
            >
              कैमरा चालू करें
            </button>
            <p className="text-[18px] leading-snug text-white/80">या नीचे से कोई नमूना चुनिए</p>
          </div>
        )}

        {framed && (
          <div className="pointer-events-none absolute inset-0 z-10" aria-hidden>
            <div className="absolute inset-4">
              <Corner className="left-0 top-0 border-l-[5px] border-t-[5px] rounded-tl-xl" />
              <Corner className="right-0 top-0 border-r-[5px] border-t-[5px] rounded-tr-xl" />
              <Corner className="bottom-0 left-0 border-b-[5px] border-l-[5px] rounded-bl-xl" />
              <Corner className="bottom-0 right-0 border-b-[5px] border-r-[5px] rounded-br-xl" />
            </div>
            {!showDemo && (
              <p className="absolute inset-x-0 bottom-5 mx-auto w-fit rounded-full bg-black/55 px-4 py-1 text-[19px] font-medium text-white">
                दवा का पत्ता इस खाने में रखिए
              </p>
            )}
          </div>
        )}
      </div>
    );
  },
);

function Corner({ className }: { className: string }) {
  return (
    <span
      className={`absolute h-10 w-10 border-haldi ${className}`}
    />
  );
}
