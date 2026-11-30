"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AnalyzeResponse,
  Lang,
  NotifyKind,
  NotifyResponse,
  Reminder,
  ReminderOffer,
  Reply,
  ServiceStatus,
  SessionContext,
} from "@/lib/types";
import { CameraView, type CameraHandle } from "@/components/CameraView";
import { MicButton, type MicState } from "@/components/MicButton";
import { ReplyCard } from "@/components/ReplyCard";
import { StepRail, type Step } from "@/components/StepRail";
import { ReplayButton } from "@/components/ReplayButton";
import { ModeBadge } from "@/components/ModeBadge";
import { DemoTray } from "@/components/DemoTray";
import { WhatsAppPreview } from "@/components/WhatsAppPreview";
import { Toast } from "@/components/Toast";
import { ReminderAlert } from "@/components/ReminderAlert";
import { DEMOS } from "@/data/fixtures";
import { useListener } from "@/lib/voice/useListener";
import { useSpeaker } from "@/lib/voice/useSpeaker";
import { isNo, isSnooze, isTaken, isYes } from "@/lib/lang/intents";
import { detectLang } from "@/lib/lang/detect";
import { PHRASES, SLOT_WORD, pick, type PhraseKey } from "@/lib/safety/phrases";
import {
  createReminder,
  enablePush,
  markHandled,
  registerServiceWorker,
  resyncPush,
  sendDoseAction,
  triggerDemoReminder,
  useDoseAlerts,
} from "@/lib/reminders/client";

const FAMILY_KEY = "dawabol.familyUpdates";

const localReply = (key: PhraseKey, lang: Lang, kind: Reply["kind"] = "answer"): Reply => {
  const p = pick(PHRASES[key], lang);
  return { lang, text: p.text, speech: p.speech, kind, severity: "normal", source: "template" };
};

const fmtTime = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")}`;
};

export default function Home() {
  const [status, setStatus] = useState<ServiceStatus | null>(null);
  const [mic, setMic] = useState<MicState>("idle");
  const [reply, setReply] = useState<Reply | null>(null);
  const [transcript, setTranscript] = useState<string>("");
  const [demoId, setDemoId] = useState<string | null>(null);
  const [offer, setOffer] = useState<ReminderOffer | null>(null);
  const [notice, setNotice] = useState<NotifyResponse | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [family, setFamily] = useState(false);
  const [manualDue, setManualDue] = useState<Reminder | null>(null);
  const [ringing, setRinging] = useState(false);
  const [camLive, setCamLive] = useState(false);

  const ctxRef = useRef<SessionContext>({ history: [] });
  const langRef = useRef<Lang>("hinglish");
  const camRef = useRef<CameraHandle>(null);
  const offerRef = useRef<ReminderOffer | null>(null);
  const alertRunRef = useRef(0);
  const sayRunRef = useRef(0);
  const snoozeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const listener = useListener(status && status.stt !== "browser" ? "server" : "browser");
  const speaker = useSpeaker(!!status && status.tts !== "browser");
  const { due, clear } = useDoseAlerts();
  const activeDue = manualDue ?? due;

  // ---------------------------------------------------------------- boot
  useEffect(() => {
    fetch("/api/status")
      .then((r) => r.json())
      .then((s: ServiceStatus) => setStatus(s))
      .catch(() => {});
    void registerServiceWorker().then(() => resyncPush());
    try {
      setFamily(localStorage.getItem(FAMILY_KEY) === "1");
    } catch {}
  }, []);

  useEffect(() => {
    offerRef.current = offer;
  }, [offer]);

  const patient = status?.patientName ?? "Dadi";
  const caregiver = status?.caregiverName ?? "Rahul";

  // ---------------------------------------------------------------- helpers
  const say = useCallback(
    async (r: Reply) => {
      const run = ++sayRunRef.current;
      setReply(r);
      setMic("speaking");
      await speaker.speak(r.speech, r.lang);
      // only the latest utterance may flip the mic back to idle
      if (run === sayRunRef.current) setMic("idle");
    },
    [speaker],
  );

  const notifyFamily = useCallback(
    async (kind: NotifyKind, message: string) => {
      if (!family || !message) return;
      try {
        const r = await fetch("/api/notify", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ kind, message }),
        });
        if (r.ok) setNotice((await r.json()) as NotifyResponse);
      } catch {}
    },
    [family],
  );

  const toggleFamily = () => {
    const next = !family;
    setFamily(next);
    try {
      localStorage.setItem(FAMILY_KEY, next ? "1" : "0");
    } catch {}
    setToast(next ? `${caregiver} को अब WhatsApp पर खबर जाएगी` : "परिवार को खबर भेजना बंद");
  };

  // ---------------------------------------------------------------- reminders
  const acceptOffer = useCallback(
    async (o: ReminderOffer, lang: Lang) => {
      setOffer(null);
      void enablePush(); // permission prompt needs a gesture; harmless if it is ignored
      const saved = await createReminder({
        medicineId: o.medicineId,
        medicineLabel: o.medicineLabel,
        slot: o.slot,
        time: o.time,
        foodText: o.foodText,
        lang,
      });
      const slot = SLOT_WORD[o.slot];
      const t = fmtTime(o.time);
      const r: Reply = {
        lang,
        kind: "reminder_set",
        severity: "normal",
        source: "template",
        text:
          lang === "hi"
            ? `ठीक है, मैं रोज़ ${slot.hi} ${t} बजे याद दिलाऊँगा।`
            : lang === "en"
              ? `Okay, I will remind you every ${slot.en} at ${t}.`
              : `Theek hai, main roz ${slot.hinglish} ${t} baje yaad dilaunga.`,
        speech:
          lang === "en"
            ? `Okay, I will remind you every ${slot.en} at ${t}.`
            : `ठीक है, मैं रोज़ ${slot.hi} ${t} बजे याद दिलाऊँगा।`,
      };
      setToast(saved ? `⏰ याद दिलाऊँगा: ${slot.hi} ${t}` : "⏰ इसी फ़ोन पर याद दिलाऊँगा");
      await say(r);
    },
    [say],
  );

  const declineOffer = useCallback(
    async (lang: Lang) => {
      setOffer(null);
      await say(localReply("reminderDeclined", lang));
    },
    [say],
  );

  // ---------------------------------------------------------------- main voice turn
  const handleUtterance = useCallback(
    async (text: string, sttLang?: Lang) => {
      const lang = sttLang ?? langRef.current;
      if (!text.trim()) {
        await say(localReply("unclearAudio", lang, "unclear_audio"));
        return;
      }
      setTranscript(text);

      // Pending "shall I remind you?" → a plain yes/no answers it locally.
      const pending = offerRef.current;
      if (pending && isYes(text)) return acceptOffer(pending, lang);
      if (pending && isNo(text)) return declineOffer(lang);

      setMic("thinking");
      const image = demoId ? undefined : camRef.current?.capture() ?? undefined;
      let res: AnalyzeResponse | null = null;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 30000);
      try {
        const r = await fetch("/api/analyze", {
          method: "POST",
          signal: ctrl.signal,
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            transcript: text,
            lang,
            demoId: demoId ?? undefined,
            image,
            context: ctxRef.current,
          }),
        });
        res = (await r.json()) as AnalyzeResponse;
      } catch {
        res = null;
      } finally {
        clearTimeout(timer);
      }
      if (!res) {
        await say(localReply("error", lang, "error"));
        return;
      }
      ctxRef.current = res.context;
      langRef.current = res.reply.lang;
      setOffer(res.reply.offerReminder ?? null);
      offerRef.current = res.reply.offerReminder ?? null;

      if (res.reply.familySummary) {
        void notifyFamily(res.reply.severity === "critical" ? "critical_lab" : "scan_summary", res.reply.familySummary);
      }
      await say(res.reply);

      // Asked "shall I remind you?" → listen hands-free for haan/nahi.
      if (res.reply.offerReminder) {
        setMic("listening");
        const ans = await listener.listen({ auto: true, maxMs: 7000 });
        setMic("idle");
        if (ans.transcript && offerRef.current) {
          setTranscript(ans.transcript);
          if (isYes(ans.transcript)) return acceptOffer(offerRef.current, res.reply.lang);
          if (isNo(ans.transcript)) return declineOffer(res.reply.lang);
        }
      }
    },
    [demoId, say, listener, acceptOffer, declineOffer, notifyFamily],
  );

  const onMicPress = useCallback(async () => {
    speaker.unlock();
    if (mic === "speaking") {
      speaker.stop();
      setMic("idle");
      return;
    }
    if (mic === "listening") {
      listener.stop();
      return;
    }
    if (mic !== "idle") return;
    setMic("listening");
    try {
      const r = await listener.listen({ auto: false, maxMs: 30000 });
      if (r.unsupported) {
        setMic("idle");
        setToast("इस ब्राउज़र में माइक नहीं चल रहा। Chrome में खोलिए।");
        return;
      }
      if (r.sttFailed) {
        // The speech service failed (not the user): from now on the browser listens.
        await say(localReply("retrySpeak", langRef.current, "unclear_audio"));
        return;
      }
      await handleUtterance(r.transcript, r.lang);
    } catch {
      await say(localReply("unclearAudio", langRef.current, "unclear_audio"));
    }
  }, [mic, listener, speaker, handleUtterance, say]);

  // ---------------------------------------------------------------- dose alert
  const closeAlert = useCallback(() => {
    alertRunRef.current++;
    setRinging(false);
    listener.abort();
    setManualDue(null);
    clear();
  }, [clear, listener]);

  const onTaken = useCallback(async () => {
    const r = activeDue;
    if (!r) return;
    const lang = r.lang ?? langRef.current;
    if (snoozeTimerRef.current) clearTimeout(snoozeTimerRef.current);
    snoozeTimerRef.current = null;
    markHandled(r.id);
    closeAlert();
    const n = await sendDoseAction(r.id, "taken");
    if (n) setNotice(n);
    await say(localReply("taken", lang, "reminder_set"));
  }, [activeDue, closeAlert, say]);

  const onSnooze = useCallback(async () => {
    const r = activeDue;
    if (!r) return;
    const lang = r.lang ?? langRef.current;
    markHandled(r.id);
    closeAlert();
    void sendDoseAction(r.id, "snooze");
    if (snoozeTimerRef.current) clearTimeout(snoozeTimerRef.current);
    // also re-ring locally if the app stays open
    snoozeTimerRef.current = setTimeout(() => setManualDue(r), 10 * 60_000);
    await say(localReply("snooze", lang, "reminder_set"));
  }, [activeDue, closeAlert, say]);

  // Ring → speak → listen hands-free for "Le li" (up to 2 rounds), then wait for a tap.
  useEffect(() => {
    if (!activeDue) return;
    const run = ++alertRunRef.current;
    const token = { live: true };
    const alive = () => token.live && alertRunRef.current === run;
    const r = activeDue;
    const slot = SLOT_WORD[r.slot];
    const speech =
      r.lang === "en"
        ? `${patient}, it is time for your ${slot.en} medicine, ${r.medicineLabel}. ${r.foodText}.`
        : `${patient}, ${slot.hi} की ${r.medicineLabel} का समय हो गया। ${r.foodText}।`;

    // The alert interrupts whatever was happening: stop any open mic / speech.
    listener.abort();
    speaker.stop();
    sayRunRef.current++;
    setMic("idle");

    (async () => {
      await new Promise((res) => setTimeout(res, 150));
      for (let round = 0; round < 2 && alive(); round++) {
        setRinging(true);
        await new Promise((res) => setTimeout(res, round === 0 ? 2600 : 4000));
        if (!alive()) return;
        setRinging(false);
        await speaker.speak(speech, r.lang === "en" ? "en" : "hi");
        if (!alive()) return;
        const ans = await listener.listen({ auto: true, maxMs: 7000 });
        if (!alive()) return;
        if (isSnooze(ans.transcript)) return void onSnooze();
        if (isTaken(ans.transcript)) return void onTaken();
      }
    })();
    return () => {
      token.live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDue?.id]);

  const onReminderDemo = useCallback(async () => {
    speaker.unlock();
    void enablePush();
    const r = await triggerDemoReminder();
    const now = new Date();
    setManualDue(
      r ?? {
        id: `local-${now.getTime()}`,
        medicineLabel: "BP wali goli (Telma 40)",
        slot: "morning",
        time: `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`,
        foodText: "Khana khane ke baad lein",
        lang: "hinglish",
        createdAt: now.toISOString(),
      },
    );
  }, [speaker]);

  // Pick up server-side notices (e.g. "dose missed" WhatsApp from the scheduler).
  useEffect(() => {
    let since = new Date().toISOString();
    const t = setInterval(async () => {
      try {
        const r = await fetch(`/api/notify?since=${encodeURIComponent(since)}`);
        const j = (await r.json()) as { notices: NotifyResponse[] };
        if (j.notices?.length) {
          const last = j.notices[j.notices.length - 1];
          since = last.at;
          if (/nahi li/.test(last.message)) setNotice(last);
        }
      } catch {}
    }, 15000);
    return () => clearInterval(t);
  }, []);

  const pickDemo = (id: string | null) => {
    setDemoId(id);
    ctxRef.current = { history: ctxRef.current.history };
    setOffer(null);
    setReply(null);
    setTranscript("");
  };

  const demoImage = demoId ? DEMOS.find((d) => d.id === demoId)?.image ?? null : null;

  // Tap a suggested question = ask it, no speaking needed.
  const onAsk = useCallback(
    (q: string) => {
      if (mic !== "idle") return;
      speaker.unlock();
      void handleUtterance(q, detectLang(q));
    },
    [mic, speaker, handleUtterance],
  );

  // Questions that fit what is in front of the camera.
  const docType = ctxRef.current.scan?.docType;
  const suggestions =
    demoId === "sugar-report" || docType === "lab"
      ? ["Meri sugar report theek hai kya?", "Kya yeh khatarnak hai?"]
      : demoId === "pharmacy-bill" || docType === "bill"
        ? ["In dawaiyon mein kya kya hai?", "Khali pet kaun si leni hai?"]
        : ["Yeh dawai kis cheez ki hai?", "Kya yeh sugar ki dawai hai?", "Sharab ke saath le sakte hain?", "Khali pet leni hai?", "Kya isse neend aati hai?"];

  // Once an answer is on screen it gets the room: small viewfinder, no step rail.
  const answering = !!reply || mic === "thinking";

  const step: Step =
    mic === "listening"
      ? 2
      : mic === "thinking" || mic === "speaking" || reply
        ? 3
        : demoId || camLive
          ? 2
          : 1;

  // ---------------------------------------------------------------- render
  return (
    <main className="mx-auto flex h-dvh w-full max-w-[480px] flex-col overflow-hidden bg-chemist-deep min-[520px]:shadow-[0_0_0_1px_rgba(255,255,255,0.08)]">
      <header className="flex shrink-0 items-center justify-between gap-2 px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] text-white">
        <div className="flex min-w-0 items-center gap-2">
          <span aria-hidden className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white">
            <span className="absolute h-5 w-[7px] rounded-sm bg-chemist" />
            <span className="absolute h-[7px] w-5 rounded-sm bg-chemist" />
          </span>
          <span className="text-[28px] font-extrabold leading-none tracking-tight">दवाबोल</span>
          <span className="mt-2 hidden text-[15px] text-white/65 min-[460px]:inline">DawaBol</span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={toggleFamily}
            role="switch"
            aria-checked={family}
            aria-label={`परिवार (${caregiver}) को WhatsApp पर खबर`}
            className="flex min-h-11 items-center gap-1.5 rounded-full bg-white/12 pl-3 pr-1.5 text-[16px] font-semibold text-white ring-1 ring-white/25"
          >
            परिवार
            <span
              aria-hidden
              className={`relative h-6 w-10 rounded-full transition-colors ${family ? "bg-haldi" : "bg-white/30"}`}
            >
              <span
                className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-[left] ${
                  family ? "left-[18px]" : "left-0.5"
                }`}
              />
            </span>
          </button>
          <ModeBadge status={status} />
        </div>
      </header>

      <section
        className={`relative mx-3 shrink-0 transition-[height] duration-300 ${
          answering ? "h-[15%]" : "h-[29%]"
        }`}
        aria-label="कैमरा"
      >
        <CameraView
          ref={camRef}
          demoImage={demoImage}
          onStatus={(st) => setCamLive(st === "live")}
        />
      </section>

      <div className="shrink-0 px-3 py-2">
        <DemoTray demos={DEMOS} activeDemoId={demoId} onPickDemo={pickDemo} onReminderDemo={onReminderDemo} />
      </div>

      <section className="flex min-h-0 flex-1 flex-col rounded-t-[28px] bg-paper px-4 pt-3">
        {!answering && <StepRail current={step} />}
        <div className={`min-h-0 flex-1 ${answering ? "" : "mt-2.5"}`}>
          <ReplyCard
            reply={reply}
            transcript={transcript}
            busy={mic === "thinking"}
            onAsk={mic === "idle" ? onAsk : undefined}
            suggestions={suggestions}
            offer={mic === "speaking" ? null : offer}
            onAcceptOffer={() => offer && void acceptOffer(offer, langRef.current)}
            onDeclineOffer={() => void declineOffer(langRef.current)}
            hint={
              step === 2
                ? "अब पीला बटन दबाकर अपना सवाल बोलिए। या नीचे किसी सवाल को छू दीजिए।"
                : undefined
            }
          />
        </div>
        <footer className="flex shrink-0 items-start justify-center gap-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
          <div className="w-20" aria-hidden />
          <MicButton state={mic} level={listener.level} onPress={onMicPress} />
          <ReplayButton
            onReplay={() => {
              speaker.unlock();
              setMic("speaking");
              void speaker.replay().then(() => setMic("idle"));
            }}
            disabled={!reply || mic === "listening" || mic === "thinking"}
          />
        </footer>
      </section>

      <WhatsAppPreview notice={notice} caregiverName={caregiver} onClose={() => setNotice(null)} />
      <Toast message={toast} onDone={() => setToast(null)} />

      {activeDue && (
        <ReminderAlert
          reminder={activeDue}
          patientName={patient}
          ringing={ringing}
          listening={listener.listening}
          level={listener.level}
          onTaken={() => void onTaken()}
          onSnooze={() => void onSnooze()}
        />
      )}
    </main>
  );
}
