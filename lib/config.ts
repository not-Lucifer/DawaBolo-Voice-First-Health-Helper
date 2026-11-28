/**
 * Server-side runtime config. Read lazily so the app builds and starts
 * with zero env vars. Never import this from a client component.
 */
const read = (k: string): string | undefined => {
  const v = process.env[k];
  return v && v.trim() && !v.startsWith("your_") ? v.trim() : undefined;
};

export const config = {
  get geminiKey() {
    return read("GEMINI_API_KEY");
  },
  get geminiModel() {
    return read("GEMINI_MODEL") ?? "gemini-3.5-flash-lite";
  },
  get wisprKey() {
    return read("WISPR_API_KEY");
  },
  get sarvamKey() {
    return read("SARVAM_API_KEY");
  },
  get sarvamSpeaker() {
    return read("SARVAM_SPEAKER") ?? "priya";
  },
  get elevenKey() {
    return read("ELEVENLABS_API_KEY");
  },
  get elevenVoice() {
    return read("ELEVENLABS_VOICE_ID");
  },
  get supabaseUrl() {
    return read("SUPABASE_URL");
  },
  get supabaseKey() {
    return read("SUPABASE_ANON_KEY");
  },
  get waToken() {
    return read("WHATSAPP_TOKEN");
  },
  get waPhoneId() {
    return read("WHATSAPP_PHONE_ID");
  },
  get caregiverPhone() {
    return read("CAREGIVER_PHONE");
  },
  get vapidPublic() {
    return read("VAPID_PUBLIC_KEY");
  },
  get vapidPrivate() {
    return read("VAPID_PRIVATE_KEY");
  },
  get vapidSubject() {
    return read("VAPID_SUBJECT") ?? "mailto:demo@dawabol.app";
  },
  get patientName() {
    return read("PATIENT_NAME") ?? "Dadi";
  },
  get caregiverName() {
    return read("CAREGIVER_NAME") ?? "Rahul";
  },
};
