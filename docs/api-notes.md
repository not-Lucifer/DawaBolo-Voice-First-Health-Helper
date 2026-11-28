# Vendor API notes (verified from official docs, 2026-11-27)

## Wispr Flow — speech-to-text (paid, no free tier documented)
- `POST https://platform-api.wisprflow.ai/api/v1/dash/api`
- Header `Authorization: Bearer <WISPR_API_KEY>`, `Content-Type: application/json`
- Body: `{ "audio": "<bare base64 16kHz mono 16-bit PCM WAV>", "language": ["hi","en"], "context": { "app": { "type": "ai" }, "dictionary_context": [] } }`
- Max 25 MB / 6 min.
- Response: `{ id, text, detected_language, total_time, generated_tokens }`
- Errors: `{ detail }` with 400/401/413/500.

## Sarvam AI (₹100 free credits on signup)
Auth header for both: `api-subscription-key: <SARVAM_API_KEY>`

### TTS
- `POST https://api.sarvam.ai/text-to-speech` (JSON)
- `{ text (≤2500 chars, Devanagari for Hindi), language_code: "hi-IN"|"en-IN", model: "bulbul:v3", speaker: "priya", pace: 0.85, speech_sample_rate: 24000, output_audio_codec: "mp3" }`
- bulbul:v3 speakers include: shubh, aditya, ritu, priya, neha, rahul, pooja, rohan, simran, kavya, …
- Response: `{ request_id, audios: ["<base64>"] }`
- Errors: `{ error: { message, code } }`; 402 = credits over.

### STT
- `POST https://api.sarvam.ai/speech-to-text` (multipart)
- Fields: `file` (wav/webm/ogg…), `model=saaras:v4`, `mode=codemix`, `language_code=unknown`
- Response: `{ transcript, language_code, language_probability }`
- REST is for audio under 30 s.

## Gemini (Google AI Studio free tier)
- `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` (gemini-2.5-flash returns 404 "no longer available to new users" on new keys; 3.x models reject `thinkingBudget: 0`; free-tier flash models often 503 → fallback chain in lib/adapters/gemini.ts)
- Header `x-goog-api-key`
- Body: `contents[].parts[]` with `inline_data {mime_type, data}` / `text`; `generationConfig.responseMimeType = "application/json"`, `responseSchema`.
- Response: `candidates[0].content.parts[0].text`

## WhatsApp Cloud API (Meta free test number)
- `POST https://graph.facebook.com/v21.0/{WHATSAPP_PHONE_ID}/messages`
- Header `Authorization: Bearer <WHATSAPP_TOKEN>`
- Text: `{ messaging_product: "whatsapp", to, type: "text", text: { body } }`. This only works inside the 24-hour window after the recipient has messaged the test number.
- Outside the window: `{ type: "template", template: { name: "hello_world", language: { code: "en_US" } } }`

## Web Push
- `web-push` npm package. VAPID keys come from env, or are auto-generated at boot (subscriptions are lost on restart, which is fine for a demo).
