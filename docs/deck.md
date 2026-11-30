# DawaBol (दवा बोल) — Pitch Deck

## DawaBol (दवा बोल) — Voice First Health Helper

- DawaBol (दवा बोल)
- Voice First Health Helper
- Point the camera at your medicine or report. Ask in Hindi, Hinglish or English. Get a calm answer, spoken and on screen.
- Hackathon prototype. General information from printed labels. Not medical advice.

## The problem: 2-minute visits, unreadable strips

- In India, most doctor visits last only a few minutes.
- A BMJ Open 2017 study found average primary-care consultations in India last about 2 minutes.
- Patients go home with medicine strips that have tiny English text, and with English lab reports.
- They forget which tablet is for BP and which is for acidity.
- They do not know whether to take a tablet before or after food.
- They cannot tell if a high number is serious.
- So they wait for their children to explain, guess, or skip doses.

## Who it is for, and how many

- Primary users: elderly parents and chronic-care patients with diabetes, BP or thyroid conditions.
- They speak Hindi, Hinglish or Indian English.
- Secondary users: adult children in another city who care for them remotely.
- Market size (approximate):
  - About 149 million Indians aged 60 and above (UNFPA India Ageing Report 2023).
  - About 101 million people with diabetes (ICMR-INDIAB study, Lancet Diabetes & Endocrinology 2023).
  - About 315 million people with hypertension (ICMR-INDIAB study, Lancet Diabetes & Endocrinology 2023).

## The solution: point, ask, listen

- DawaBol does not read handwritten prescriptions. The chemist already did that.
- It reads what people bring home: printed medicine strips, pharmacy bills and printed lab reports.
- The 7-step flow:
  - Step 1: Point the camera at the strip, bill or report.
  - Step 2: Tap the one big mic button and ask naturally, e.g. "Yeh dawai kis cheez ki hai?" or "Meri sugar report theek hai kya?"
  - Step 3: Speech is converted to text. The app detects the language automatically.
  - Step 4: The language model reads the printed text into structured data.
  - Step 5: The medicine is matched to a curated database of 150 common Indian medicines. Lab values are checked against fixed thresholds.
  - Step 6: A safety check runs. Risky replies are replaced with fixed, pre-approved wording.
  - Step 7: The reply comes back in the same language the user spoke, in 2–3 calm, slow sentences. It is spoken aloud and shown in large, high-contrast text with a replay button. It can also offer a daily reminder and a family update.
- One screen only: camera, reply card, huge mic button, replay button. No typing. No menus.

## Why voice comes first

- Our users may not read English well, and small print is hard to read.
- Speaking is the natural way to ask a question. Nobody types medicine names.
- Replies are short, slow and spoken aloud, so a parent can hear them while doing something else.
- Tap to start and tap to stop, so pauses and TV chatter do not cut the user off.
- Noise handling: mic noise suppression, echo cancellation and auto gain. An energy-based voice activity detector skips silent or fan-only clips.
- Automatic Hindi, Hinglish and English detection. No language setting to find.
- Unclear audio gets a polite request to repeat, never a technical error.

## Safety by design

- DawaBol never prescribes or changes a dose.
- "Can I take two?" or "should I stop?" gets a fixed reply: only your doctor can change the dose.
- Handwritten slip: a fixed Hindi phrase asks for the printed strip. It never guesses.
- The medicine name always comes from the scanned printed strip, matched against the curated database. It never comes from speech recognition.
- Lab values are triaged by fixed code thresholds, not by the language model.
- Critical lab values always say: talk to your doctor today.
- Emergency words, such as chest pain or can't breathe, get: call 108.
- A guard rejects any model reply that contains dose amounts, stop or start instructions, or prescriptions. The fixed template is used instead.

## Dose reminders and the family loop

- Medicine reminders, like a society visitor alert:
  - After a strip scan, DawaBol asks: "Kya main aapko roz iski yaad dilaun?" The user says "haan".
  - At dose time, a lock-screen notification appears with two buttons: "✅ Le li" and "⏰ 10 min baad".
  - Opening it shows a full-screen, incoming-call style alert with a chime. It speaks, e.g. "Dadi, subah ki BP wali goli ka time ho gaya", and listens hands-free for "Le li".
- Family loop (opt-in, 👪 toggle):
  - After a scan, the caregiver gets a WhatsApp update, e.g. "Dadi ne aaj BP ki dawai (Telma 40) ke baare mein poocha".
  - A critical report produces an alert, e.g. "report mein sugar bahut zyada hai ⚠️".
  - When a dose is taken: "le li ✅".
  - No reply within 30 minutes: "abhi tak nahi li, ek baar call kar lijiye".
  - Caregivers need no app.

## What it depends on, and what if it gets costly or stops

- Frontend: Next.js 15 with Tailwind CSS. Browser camera and microphone APIs.
- Vision and reasoning: Gemini Flash family (built for Gemini 2.5 Flash; now defaults to 3.5 Flash-Lite). Reads printed strips and reports into structured data, and phrases safety-checked replies.
- Real example of a dependency changing: Google retired gemini-2.5-flash for new keys during the build. DawaBol now walks a model fallback chain (retired → skipped, overloaded → next model), so the app kept working without code changes for users.
- Medicine database: Supabase, with a bundled JSON copy used when Supabase is not set.
- Speech-to-text: Wispr Flow API as primary. Sarvam Saaras v4 (codemix) as an alternative. Browser Web Speech API as fallback.
- Text-to-speech: Sarvam Bulbul v3 as primary. ElevenLabs multilingual as an alternative. Browser speech synthesis (rate 0.85) as fallback.
- Reminders: Web Push with a service worker.
- Caregiver updates: WhatsApp Cloud API.
- Deployment: Docker. Render free plan.
- Fallbacks, if a service gets costly or stops working:
  - Gemini: falls back to demo and template replies built only from the verified database. Any vision LLM can be swapped in behind the same adapter.
  - Wispr or Sarvam speech-to-text: falls back to browser speech recognition.
  - Sarvam or ElevenLabs text-to-speech: falls back to browser voice.
  - Supabase: falls back to the bundled JSON database.
  - WhatsApp: falls back to an in-app preview and push notification.
- Free tiers used: Gemini (Google AI Studio), Sarvam (₹100 free credits), Supabase, WhatsApp test number, Web Push (free).
- Zero-key demo mode: bundled demo scans, local medicine data, browser voice, simulated WhatsApp preview. The app works with no keys at all.

## Launch plan: first users and growth

- Step 1, chemists: partner with neighbourhood chemists. They put a QR code on the bill that says "Scan & ask in Hindi".
- Step 2, adult children: share WhatsApp links. Children set it up for their parents in another city.
- Step 3, community: reach senior-citizen groups, RWAs, and diabetes and BP clinics and camps.
- Step 4, expand: add regional languages (Tamil, Bengali, Marathi via Sarvam), and add refill reminders.
- Business model ideas:
  - Free for patients.
  - Premium caregiver dashboard.
  - Business-to-business offering for pharmacies and clinics.

## What is next, and the ask

- What's next:
  - Regional languages: Tamil, Bengali, Marathi.
  - Refill reminders.
  - A caregiver dashboard.
  - Pilots with neighbourhood chemists and diabetes or BP clinics.
- The ask:
  - Feedback from judges on safety design and the voice-first flow.
  - Introductions to chemists, RWAs and clinics for a small pilot.
- Try it now: `docker compose up --build`, then open http://localhost:3000. No keys needed.
