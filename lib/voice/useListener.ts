"use client";

import { useCallback, useRef, useState } from "react";
import type { Lang, SttResponse } from "@/lib/types";
import { detectLang } from "@/lib/lang/detect";
import { downsample, encodeWav, mergeChunks, toBase64 } from "./wav";

/**
 * Tap-to-start / tap-to-stop listening with noise suppression and a simple
 * energy-based voice activity detector (VAD).
 *
 *  - "server" mode: we record raw PCM ourselves, VAD-check it, encode 16 kHz
 *    WAV and send it to /api/stt (Wispr Flow → Sarvam).
 *  - "browser" mode (no keys): the Web Speech API, kept alive until the user
 *    taps stop, so background chatter or pauses don't cut them off.
 *
 *  `auto` mode (hands-free, e.g. reminder "Le li") ends on its own after
 *  speech followed by ~1.2 s of silence, or at maxMs.
 */

export interface ListenResult {
  transcript: string;
  lang?: Lang;
  /** false if the VAD heard no speech at all (fan/TV only) */
  voiced: boolean;
  unsupported?: boolean;
}

interface ListenOpts {
  auto?: boolean;
  maxMs?: number;
}

type SR = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onspeechstart: (() => void) | null;
};

const getSR = (): (new () => SR) | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

export function useListener(mode: "server" | "browser") {
  const [level, setLevel] = useState(0);
  const [listening, setListening] = useState(false);
  const stopRef = useRef<(() => void) | null>(null);
  const busyRef = useRef(false);

  const stop = useCallback(() => {
    stopRef.current?.();
  }, []);

  // ------------------------------------------------------------ server mode
  const listenServer = useCallback(async (opts: ListenOpts): Promise<ListenResult> => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          noiseSuppression: true,
          echoCancellation: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
    } catch {
      return { transcript: "", voiced: false, unsupported: true };
    }

    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AC();
    const src = ctx.createMediaStreamSource(stream);
    // ScriptProcessor is deprecated but universally supported and fine for short clips.
    const proc = ctx.createScriptProcessor(4096, 1, 1);
    const chunks: Float32Array[] = [];

    let noiseFloor = 0.01;
    let frames = 0;
    let voicedFrames = 0;
    let lastVoiceAt = 0;
    const startedAt = performance.now();

    return new Promise<ListenResult>((resolve) => {
      let finished = false;
      const finish = async () => {
        if (finished) return;
        finished = true;
        stopRef.current = null;
        try {
          proc.disconnect();
          src.disconnect();
        } catch {}
        stream.getTracks().forEach((t) => t.stop());
        const rate = ctx.sampleRate;
        void ctx.close();
        setListening(false);
        setLevel(0);

        // ~4 voiced frames ≈ 0.35 s of real speech above the noise floor
        if (voicedFrames < 4) return resolve({ transcript: "", voiced: false });

        const pcm = downsample(mergeChunks(chunks), rate, 16000);
        const audio = toBase64(encodeWav(pcm, 16000));
        try {
          const r = await fetch("/api/stt", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ audio }),
          });
          const j = (await r.json()) as SttResponse;
          resolve({ transcript: j.ok ? j.transcript : "", lang: j.lang, voiced: true });
        } catch {
          resolve({ transcript: "", voiced: true });
        }
      };

      proc.onaudioprocess = (e) => {
        const data = e.inputBuffer.getChannelData(0);
        chunks.push(new Float32Array(data));
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
        const rms = Math.sqrt(sum / data.length);
        frames++;
        // learn the room's noise floor during the first ~0.3 s, then track slowly
        if (frames <= 3) noiseFloor = Math.max(noiseFloor, rms);
        else if (rms < noiseFloor * 1.5) noiseFloor = noiseFloor * 0.95 + rms * 0.05;
        const threshold = Math.max(0.015, noiseFloor * 2.5);
        const now = performance.now();
        if (rms > threshold) {
          voicedFrames++;
          lastVoiceAt = now;
        }
        setLevel(Math.min(1, rms / (threshold * 3)));

        const elapsed = now - startedAt;
        if (opts.maxMs && elapsed > opts.maxMs) void finish();
        else if (opts.auto && voicedFrames >= 4 && now - lastVoiceAt > 1200) void finish();
        else if (opts.auto && voicedFrames === 0 && elapsed > 5000) void finish();
      };
      src.connect(proc);
      proc.connect(ctx.destination);
      setListening(true);
      stopRef.current = () => void finish();
    });
  }, []);

  // ------------------------------------------------------------ browser mode
  const listenBrowser = useCallback(async (opts: ListenOpts): Promise<ListenResult> => {
    const Ctor = getSR();
    if (!Ctor) return { transcript: "", voiced: false, unsupported: true };

    return new Promise<ListenResult>((resolve) => {
      let finalText = "";
      let interim = "";
      let heard = false;
      let userStopped = false;
      let finished = false;
      let rec: SR | null = null;
      let pulse: ReturnType<typeof setInterval> | null = null;
      const startedAt = Date.now();

      const finish = () => {
        if (finished) return;
        finished = true;
        stopRef.current = null;
        if (pulse) clearInterval(pulse);
        if (timer) clearTimeout(timer);
        setListening(false);
        setLevel(0);
        const text = `${finalText} ${interim}`.trim();
        resolve({ transcript: text, lang: text ? detectLang(text) : undefined, voiced: heard || !!text });
      };

      const begin = () => {
        rec = new Ctor();
        // hi-IN understands Hindi + Hinglish code-mixing best on Chrome/Android.
        rec.lang = "hi-IN";
        rec.continuous = !opts.auto;
        rec.interimResults = true;
        rec.maxAlternatives = 1;
        rec.onspeechstart = () => {
          heard = true;
        };
        rec.onresult = (e) => {
          interim = "";
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const r = e.results[i];
            if (r.isFinal) finalText += " " + r[0].transcript;
            else interim += " " + r[0].transcript;
          }
          heard = true;
        };
        rec.onerror = (e) => {
          if (e.error === "not-allowed" || e.error === "service-not-allowed") {
            userStopped = true;
          }
        };
        rec.onend = () => {
          // Chrome ends recognition on pauses; keep going until the user taps stop.
          const tooLong = Date.now() - startedAt > (opts.maxMs ?? 30000);
          if (!userStopped && !opts.auto && !tooLong) {
            try {
              begin();
              return;
            } catch {}
          }
          finish();
        };
        try {
          rec.start();
        } catch {
          finish();
        }
      };

      const timer = setTimeout(() => {
        userStopped = true;
        try {
          rec?.stop();
        } catch {}
        finish();
      }, opts.maxMs ?? 30000);

      // Web Speech gives no audio levels: animate a gentle pulse once speech is heard.
      pulse = setInterval(() => setLevel(heard ? 0.35 + Math.random() * 0.5 : 0.08), 140);

      stopRef.current = () => {
        userStopped = true;
        try {
          rec?.stop();
        } catch {
          finish();
        }
        // safety net if onend never fires
        setTimeout(finish, 1500);
      };
      setListening(true);
      begin();
    });
  }, []);

  const listen = useCallback(
    async (opts: ListenOpts = {}): Promise<ListenResult> => {
      if (busyRef.current) return { transcript: "", voiced: false };
      busyRef.current = true;
      try {
        if (mode === "server") {
          const r = await listenServer(opts);
          if (!r.unsupported) return r;
        }
        return await listenBrowser(opts);
      } finally {
        busyRef.current = false;
      }
    },
    [mode, listenServer, listenBrowser],
  );

  return { listen, stop, level, listening };
}
