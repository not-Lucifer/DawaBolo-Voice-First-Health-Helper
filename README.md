# DawaBol (दवा बोल) — Voice First Health Helper

Point the camera at a medicine strip, bill or printed lab report, ask in Hindi, Hinglish or English, and get a calm, jargon-free answer out loud and on screen.

> Prototype for a hackathon. DawaBol gives general information from printed labels. It is not medical advice and not a medical device.

## Quick start

```bash
docker compose up --build
```

Open http://localhost:3000. No keys and no `.env` file are needed. The app runs in demo mode.

## Local dev

```bash
npm install
npm run dev
```

Optional: `cp .env.example .env` and fill in the keys you have.

## Try the demo in 60 seconds

1. Open **🎬 Demo** and pick **Telma ka patta**.
2. Tap the big mic and say: *"Yeh dawai kis cheez ki hai?"*
3. When asked *"Kya main aapko roz iski yaad dilaun?"*, say *"haan"*.
4. Try **Sugar report** (critical values), **Haath ki parchi** (handwritten slip, refused) and **Chemist ka bill**.
5. Tap **⏰ Reminder abhi bajao** to see the full-screen dose alert.
6. Turn on the **👪** toggle to see the simulated WhatsApp caregiver preview.

## Features

- **Scan printed text only:** medicine strips, pharmacy bills and printed lab reports. DawaBol does not read handwritten prescriptions.
- **One big mic button:** tap to start, tap to stop. Pauses and background TV chatter do not cut you off.
- **Speaks your language:** detects Hindi, Hinglish or English automatically. No language setting. Replies come back in the language you spoke.
- **Large, high-contrast reply** with a replay button. Replies are 2–3 short sentences.
- **Medicine database:** 150 common Indian medicines, matched against the scanned strip.
- **Lab triage:** fixed thresholds flag normal, watch and critical values.
- **Dose reminders:** asks once after a scan. At dose time, a lock-screen notification appears; opening it shows a full-screen call-style alert that speaks and listens for "Le li".
- **Family loop (👪):** the caregiver gets WhatsApp updates, e.g. a dose taken or a dose not taken within 30 minutes. Caregivers need no app.
- **Zero-key demo mode:** bundled scans, local medicine data, browser voice, simulated WhatsApp.

## Safety design

- **Never prescribes or changes doses.** Questions like "can I take two?" or "should I stop?" get a fixed reply: only the doctor can change the dose.
- **Handwritten slip:** a fixed Hindi phrase asks for the printed strip. DawaBol never guesses.
- **Medicine name comes from the printed strip** and is matched against the curated database. It never comes from speech recognition.
- **Lab values are triaged by code,** not by the language model. Critical values always say "talk to your doctor today".
- **Emergencies** (for example chest pain or trouble breathing) get "call 108".
- **Unclear audio** gets "Awaaz thodi saaf nahi aayi, kya aap phir se bol sakte hain?" and never a technical error.
- **Post-generation guard:** model replies containing dose amounts, stop/start instructions or prescriptions are rejected and replaced by fixed templates.

## Architecture

```
 Browser (Next.js 15 + Tailwind)
 ├─ Camera  ──────────────┐
 ├─ Mic (noise suppression, echo cancel, auto gain, energy VAD)
 │     │                   │
 │     ▼                   ▼
 │  /api/stt          /api/analyze ──► Vision + reasoning: Gemini Flash (auto-fallback chain)
 │  Wispr Flow  ──► fallback: Sarvam Saaras v4 ──► fallback: browser speech
 │                         │             ──► safety guard + lab thresholds
 │                         │             ──► medicine DB: Supabase ──► fallback: local JSON
 │  /api/tts               │
 │  Sarvam Bulbul v3 ──► fallback: ElevenLabs ──► fallback: browser speechSynthesis
 │                         │
 │  Reminders: Web Push + service worker (lock-screen) ──► full-screen alert
 │  Family: WhatsApp Cloud API ──► fallback: simulated preview / push
 └─────────────────────────┘
```

Every external service sits behind an adapter in `lib/adapters/`. If a key is missing, or a service is costly or down, the app falls back to the next option in the chain.

## Environment variables

All variables are optional. Values that start with `your_` count as unset.

| Variable | Purpose | Where to get it |
|---|---|---|
| `GEMINI_API_KEY` | Reads printed strips and reports; phrases safety-checked replies | Free: https://aistudio.google.com/apikey |
| `GEMINI_MODEL` | Preferred model (default `gemini-3.5-flash-lite`). If it is retired or overloaded, DawaBol falls back through other Flash models automatically. | — |
| `SARVAM_API_KEY` | Indian-language speech-to-text and text-to-speech | ₹100 free credits: https://dashboard.sarvam.ai |
| `SARVAM_SPEAKER` | Sarvam voice (default `priya`) | — |
| `WISPR_API_KEY` | Speech-to-text (primary) | https://platform.wisprflow.ai (no free tier documented) |
| `ELEVENLABS_API_KEY` | Text-to-speech alternative | https://elevenlabs.io |
| `ELEVENLABS_VOICE_ID` | ElevenLabs voice | https://elevenlabs.io |
| `SUPABASE_URL` | Medicine database (falls back to bundled JSON) | Free: https://supabase.com/dashboard |
| `SUPABASE_ANON_KEY` | Supabase anon key | https://supabase.com/dashboard |
| `WHATSAPP_TOKEN` | Caregiver WhatsApp updates | https://developers.facebook.com/docs/whatsapp/cloud-api/get-started (free test number) |
| `WHATSAPP_PHONE_ID` | WhatsApp phone number ID | Same as above |
| `CAREGIVER_PHONE` | Caregiver number with country code | — |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | Web Push keys (auto-generated at boot if empty) | `npx web-push generate-vapid-keys` |
| `VAPID_SUBJECT` | Push contact, e.g. `mailto:...` | — |
| `PATIENT_NAME` | Name used in spoken alerts (default `Dadi`) | — |
| `CAREGIVER_NAME` | Name used in family messages (default `Rahul`) | — |
| `TZ` | Timezone for the reminder scheduler (`Asia/Kolkata`) | — |

To set up Supabase, run `supabase/schema.sql` in the SQL editor, then generate and run the seed with `npm run seed:sql`.

## Deploy

`render.yaml` defines a Render web service on the **free plan** with the **Docker** runtime (`./Dockerfile`). Set the keys you have as environment variables in the Render dashboard.

Camera and microphone need **HTTPS** (or `localhost`). Render provides HTTPS.

## Project structure

```
app/                 Next.js routes: page.tsx (the one screen), api/* (analyze, stt, tts, notify, reminders, push, status)
components/          CameraView, MicButton, ReplyCard, ReplayButton, DemoTray, ModeBadge,
                     ReminderAlert, ReminderOfferSheet, WhatsAppPreview, Toast
lib/adapters/        db, gemini, stt, tts, vision, whatsapp (one adapter per external service)
lib/brain/           answer.ts (reply logic), templates.ts (fallback replies)
lib/safety/          guard.ts (reply guard), labThresholds.ts, phrases.ts (fixed phrases), prompt.ts
lib/lang/            detect.ts (language), intents.ts (yes/no, "le li", emergency, dose-change)
lib/voice/           useListener, useSpeaker, wav.ts (browser audio)
lib/reminders/      client, scheduler, store, validate
lib/types.ts         shared contracts
data/                medicines.json (150 medicines), fixtures/ (4 demo scans)
public/demo/         demo scan images (SVG); public/sw.js service worker
supabase/schema.sql  medicine table
scripts/             gen-seed-sql.mjs (builds the Supabase seed)
docs/                api-notes.md (vendor API notes), deck.md, video-script.md
```

## Known limitations

- Camera and microphone need HTTPS or `localhost`.
- Browser speech recognition works best in Chrome or Edge.
- The lock-screen notification uses the phone's system sound. The warm voice plays when the alert opens.
- iPhone push needs "Add to Home Screen" (iOS 16.4 or later).
- WhatsApp free-text messages only deliver within 24 hours of the recipient's last message to the test number. Outside that window the app sends the `hello_world` template instead.
- With auto-generated VAPID keys, push subscriptions are lost on restart.
- Reminders are held in memory and reset on restart.
- The free Render plan sleeps after 15 minutes idle, so scheduled reminders need a keep-alive ping.
- This is a prototype, not a medical device.

## Disclaimer

DawaBol gives general information from printed labels; it is not medical advice. Always follow your doctor's instructions and talk to your doctor before changing any medicine.
