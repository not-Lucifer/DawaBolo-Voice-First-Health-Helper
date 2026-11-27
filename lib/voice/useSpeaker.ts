"use client";

import { useCallback, useRef, useState } from "react";
import type { Lang } from "@/lib/types";
import { ttsLocale } from "@/lib/lang/detect";

/**
 * Warm, slightly slow speech. Server TTS (Sarvam → ElevenLabs) when keys are
 * set; otherwise the browser's own voice (speechSynthesis) at rate 0.85.
 * Keeps the last utterance for the Replay button.
 */

const SILENT_WAV =
  "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";

function pickVoice(locale: string): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis?.getVoices() ?? [];
  const lc = locale.toLowerCase();
  const exact = voices.filter((v) => v.lang.toLowerCase().replace("_", "-") === lc);
  const prefer = (list: SpeechSynthesisVoice[]) =>
    list.find((v) => /female|heera|swara|kalpana|lekha|neerja|google/i.test(v.name)) ?? list[0] ?? null;
  return (
    prefer(exact) ??
    prefer(voices.filter((v) => v.lang.toLowerCase().startsWith(lc.slice(0, 2)))) ??
    null
  );
}

export function useSpeaker(serverTts: boolean) {
  const [speaking, setSpeaking] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastRef = useRef<{ speech: string; lang: Lang } | null>(null);
  const cancelRef = useRef<() => void>(() => {});
  const urlCache = useRef(new Map<string, string>());

  /** Call inside a tap handler: unlocks audio playback on iOS/Android. */
  const unlock = useCallback(() => {
    if (!audioRef.current) audioRef.current = new Audio();
    const a = audioRef.current;
    a.src = SILENT_WAV;
    void a.play().catch(() => {});
    try {
      window.speechSynthesis?.getVoices();
    } catch {}
  }, []);

  const stop = useCallback(() => {
    cancelRef.current();
    try {
      audioRef.current?.pause();
    } catch {}
    try {
      window.speechSynthesis?.cancel();
    } catch {}
    setSpeaking(false);
  }, []);

  const browserSpeak = useCallback((text: string, lang: Lang) => {
    return new Promise<void>((resolve) => {
      const synth = window.speechSynthesis;
      if (!synth) return resolve();
      synth.cancel();
      const locale = ttsLocale(lang);
      const voice = pickVoice(locale);
      // Chrome cuts long utterances; speak sentence by sentence.
      const parts = text.match(/[^.!?।]+[.!?।]*/g)?.map((s) => s.trim()).filter(Boolean) ?? [text];
      let i = 0;
      let cancelled = false;
      cancelRef.current = () => {
        cancelled = true;
        synth.cancel();
        resolve();
      };
      const next = () => {
        if (cancelled || i >= parts.length) return resolve();
        const u = new SpeechSynthesisUtterance(parts[i++]);
        u.lang = locale;
        if (voice) u.voice = voice;
        u.rate = 0.85;
        u.pitch = 1;
        u.onend = () => setTimeout(next, 180); // small calm pause between sentences
        u.onerror = () => resolve();
        synth.speak(u);
      };
      next();
    });
  }, []);

  const serverSpeak = useCallback(async (text: string, lang: Lang): Promise<boolean> => {
    const key = `${lang}|${text}`;
    let url = urlCache.current.get(key);
    if (!url) {
      try {
        const r = await fetch("/api/tts", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ text, lang }),
        });
        if (r.status !== 200) return false;
        url = URL.createObjectURL(await r.blob());
        urlCache.current.set(key, url);
      } catch {
        return false;
      }
    }
    if (!audioRef.current) audioRef.current = new Audio();
    const a = audioRef.current;
    return new Promise<boolean>((resolve) => {
      cancelRef.current = () => {
        a.pause();
        resolve(true);
      };
      a.onended = () => resolve(true);
      a.onerror = () => resolve(false);
      a.src = url!;
      a.playbackRate = 1;
      a.play().catch(() => resolve(false));
    });
  }, []);

  const speak = useCallback(
    async (speech: string, lang: Lang) => {
      if (!speech) return;
      stop();
      lastRef.current = { speech, lang };
      setSpeaking(true);
      try {
        const ok = serverTts ? await serverSpeak(speech, lang) : false;
        if (!ok) await browserSpeak(speech, lang);
      } finally {
        setSpeaking(false);
      }
    },
    [serverTts, serverSpeak, browserSpeak, stop],
  );

  const replay = useCallback(async () => {
    const l = lastRef.current;
    if (l) await speak(l.speech, l.lang);
  }, [speak]);

  return { speak, stop, replay, unlock, speaking, hasLast: () => !!lastRef.current };
}
