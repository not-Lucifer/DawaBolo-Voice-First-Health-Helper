/**
 * DawaBol shared contracts.
 * Every module (UI, adapters, safety, reminders) talks through these types.
 * Change carefully: parallel modules depend on these shapes.
 */

/** Language the user spoke. Reply always comes back in the same one. */
export type Lang = "hi" | "hinglish" | "en";

/** Trilingual text block, used for medicine facts and fixed phrases. */
export interface Tri {
  hi: string; // Devanagari Hindi
  hinglish: string; // Roman-script Hindi + English mix
  en: string; // Simple Indian English
}

// ---------------------------------------------------------------- Scanning

export type DocType = "strip" | "bill" | "lab" | "handwritten" | "unclear";

export interface ScannedMedicine {
  brand: string; // as printed, e.g. "Telma 40"
  salt?: string; // e.g. "Telmisartan"
  strength?: string; // e.g. "40 mg"
}

export interface LabValue {
  test: string; // as printed, e.g. "Glucose Fasting", "HbA1c"
  value: number;
  unit?: string;
  refRange?: string; // as printed, e.g. "70-100"
}

export interface ScanResult {
  docType: DocType;
  medicines: ScannedMedicine[];
  labValues: LabValue[];
  /** 0..1 how sure the reader is that it read printed text correctly */
  confidence: number;
  source: "gemini" | "demo";
  /** demo fixture id, when source === "demo" */
  demoId?: string;
}

// ---------------------------------------------------------------- Medicine DB

export type MedCategory =
  | "bp"
  | "diabetes"
  | "thyroid"
  | "acidity"
  | "cholesterol"
  | "heart"
  | "pain"
  | "allergy"
  | "infection"
  | "cough_cold"
  | "stomach"
  | "vitamin"
  | "other";

export type FoodTiming =
  | "before_food"
  | "after_food"
  | "empty_stomach"
  | "with_food"
  | "any";

export type DoseSlot = "morning" | "afternoon" | "night";

export interface MedicineRecord {
  id: string; // slug, e.g. "telma-40"
  brand: string; // "Telma 40"
  aliases: string[]; // other spellings / brands with same salt+strength
  salt: string; // "Telmisartan"
  strength: string; // "40 mg"
  category: MedCategory;
  /** What it is for, in plain words, no jargon. */
  use: Tri;
  foodTiming: FoodTiming;
  foodTimingText: Tri;
  /** true if it commonly causes sleepiness/drowsiness */
  drowsy: boolean;
  commonSideEffects: Tri;
  /** When to call the doctor. */
  warning: Tri;
  defaultReminder: { slot: DoseSlot; time: string /* "HH:MM" */ };
}

export interface MatchedMedicine {
  scanned: ScannedMedicine;
  record: MedicineRecord | null;
  /** 0..1 match score; below MATCH_THRESHOLD record is null */
  score: number;
}

// ---------------------------------------------------------------- Labs

export type Severity = "normal" | "watch" | "critical";

export interface LabFinding {
  test: string;
  value: number;
  unit?: string;
  severity: Severity;
  /** which side of the range it is on */
  dir?: "high" | "low" | "ok";
  /** short plain-language label, e.g. "sugar thodi high hai" */
  label: Tri;
}

// ---------------------------------------------------------------- Replies

export type ReplyKind =
  | "answer"
  | "handwritten"
  | "unclear_audio"
  | "unclear_scan"
  | "not_found"
  | "no_scan"
  | "critical"
  | "reminder_set"
  | "error";

export interface ReminderOffer {
  medicineId: string;
  medicineLabel: string; // "BP wali goli (Telma 40)"
  slot: DoseSlot;
  time: string; // "HH:MM"
  foodText: string;
}

export interface Reply {
  lang: Lang;
  /** Shown on screen in large text. Same script as the user spoke. */
  text: string;
  /** Sent to TTS. Devanagari for hi/hinglish (better Indian TTS), English for en. */
  speech: string;
  kind: ReplyKind;
  severity: Severity;
  offerReminder?: ReminderOffer;
  /** Hinglish one-liner for the caregiver WhatsApp update, if worth sending. */
  familySummary?: string;
  source: "gemini" | "template";
}

export interface ChatTurn {
  role: "user" | "assistant";
  text: string;
}

/** Client keeps this between turns so follow-ups work without re-scanning. */
export interface SessionContext {
  scan?: ScanResult;
  matches?: MatchedMedicine[];
  labFindings?: LabFinding[];
  history: ChatTurn[];
}

// ---------------------------------------------------------------- API shapes

export interface AnalyzeRequest {
  /** bare base64 JPEG (no data: prefix). Omit for follow-ups. */
  image?: string;
  /** use a bundled demo fixture instead of an image */
  demoId?: string;
  transcript: string;
  /** client-side guess; server re-detects */
  lang?: Lang;
  context?: SessionContext;
}

export interface AnalyzeResponse {
  reply: Reply;
  context: SessionContext;
}

export type SttProvider = "wispr" | "sarvam" | "browser";
export type TtsProvider = "sarvam" | "elevenlabs" | "browser";

export interface ServiceStatus {
  gemini: boolean;
  stt: SttProvider;
  tts: TtsProvider;
  db: "supabase" | "local";
  whatsapp: boolean;
  push: boolean; // always true (VAPID auto-generated if missing)
  demoMode: boolean; // true when gemini key missing
  patientName: string; // "Dadi"
  caregiverName: string; // "Rahul"
}

export interface SttRequest {
  /** bare base64 of 16 kHz mono 16-bit PCM WAV */
  audio: string;
}

export interface SttResponse {
  ok: boolean;
  transcript: string;
  lang?: Lang;
  provider: SttProvider;
}

export interface TtsRequest {
  text: string;
  lang: Lang;
}
// TTS response: audio bytes (audio/wav or audio/mpeg) with 200,
// or 204 No Content => client must use browser speechSynthesis.

export type NotifyKind =
  | "scan_summary"
  | "dose_taken"
  | "dose_missed"
  | "critical_lab";

export interface NotifyRequest {
  kind: NotifyKind;
  message: string;
}

export interface NotifyResponse {
  sent: boolean;
  channel: "whatsapp" | "simulated";
  to?: string; // masked number, e.g. "+91 98xxxxxx10"
  message: string;
  at: string; // ISO time
  error?: string; // internal only, never spoken
}

// ---------------------------------------------------------------- Reminders

export interface Reminder {
  id: string;
  medicineId?: string;
  medicineLabel: string; // "BP wali goli (Telma 40)"
  slot: DoseSlot;
  time: string; // "HH:MM" 24h, local time
  foodText: string; // "Khana khane ke baad"
  lang: Lang;
  createdAt: string;
}

export type DoseAction = "taken" | "snooze" | "missed";
