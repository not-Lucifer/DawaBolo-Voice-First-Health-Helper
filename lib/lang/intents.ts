/**
 * Lightweight, deterministic intent detection on transcripts (Hindi in
 * Devanagari, Hinglish, English). Used on both client and server.
 * Safety-relevant intents are decided here, never by the LLM alone.
 */

const norm = (t: string) =>
  ` ${(t || "").toLowerCase().replace(/[?!.,।|"'`]/g, " ").replace(/\s+/g, " ").trim()} `;

const any = (t: string, patterns: RegExp[]) => patterns.some((p) => p.test(norm(t)));

/** "Le li", "kha li", "haan le li" — dose taken confirmation. */
export function isTaken(t: string): boolean {
  return any(t, [
    /\b(le|kha|khaa|khaayi|kha) ?(li|liya|lee|liyi|chuki|chuka|lia)\b/,
    /\b(taken|took it|i took|done|ho gaya|ho gayi|le chuki|le chuka)\b/,
    /(ले ली|ले लिया|खा ली|खा लिया|ले चुकी|ले चुका|हो गया|हो गई)/,
  ]);
}

/** "Baad mein", "10 minute baad", "abhi nahi" — snooze. */
export function isSnooze(t: string): boolean {
  return any(t, [
    /\b(baad (me|mein|main)|thodi der|abhi nahi|later|snooze|remind (me )?later|das minute|10 minute)\b/,
    /(बाद में|थोड़ी देर|अभी नहीं|दस मिनट)/,
  ]);
}

export function isYes(t: string): boolean {
  if (isNo(t)) return false;
  return any(t, [
    /\b(haan|haa|ha|han|hanji|haanji|ji haan|jee|yes|yeah|ok|okay|theek hai|thik hai|zaroor|jarur|bilkul|kar do|dila do|dilana|yaad dilao)\b/,
    /(हाँ|हां|हा|जी|ठीक है|ज़रूर|जरूर|बिल्कुल|याद दिलाओ|याद दिला)/,
  ]);
}

export function isNo(t: string): boolean {
  return any(t, [
    /\b(nahi|nahin|na|no|nope|mat|rehne do|zaroorat nahi|not now)\b/,
    /(नहीं|ना|मत|रहने दो)/,
  ]);
}

/**
 * User asks to change, stop, skip or double a dose. We must refuse
 * and send them to their doctor, whatever the LLM would say.
 */
export function isDoseChange(t: string): boolean {
  return any(t, [
    /\b(double|do goli|2 goli|teen goli|dugni|zyada|jyada|extra|kam kar|kam kar ?du|kam le|aadhi|half|band kar|chhod|chod|skip|stop|bandh|increase|decrease|badha|badhaa)\b.*\b(le|loon|lu|lun|sakta|sakti|doon|du|dun|kar|karu|karun|dose|goli|dawai|tablet|take|taking)\b/,
    /\b(kitni|kitna|how many|how much)\b.*\b(goli|tablet|dose|mg|le|loon|lu|take)\b/,
    /\b(stop taking|can i stop|should i stop|take two|take more|take less|skip (the )?dose)\b/,
    /(दो गोली|ज़्यादा|ज्यादा|डबल|कम कर|आधी|बंद कर|छोड़|छोड|बढ़ा|कितनी गोली|कितनी दवा)/,
  ]);
}

/** User asks us to suggest/prescribe a medicine. */
export function isPrescribeRequest(t: string): boolean {
  return any(t, [
    /\b(kaun ?si|konsi|kaunsi|koi) (dawai|dawa|goli|medicine|tablet)\b.*\b(loon|lu|lun|du|doon|le|lena|chahiye|batao|bataiye|suggest)\b/,
    /\b(which medicine|suggest (a |some )?medicine|what should i take|give me (a )?medicine)\b/,
    /(कौन सी दवा|कौनसी दवा|कोई दवा).*(लूँ|लूं|लें|बताओ|बताइए|चाहिए)/,
  ]);
}

/** Emergency symptoms → tell them to call 108 / doctor now. */
export function isEmergency(t: string): boolean {
  return any(t, [
    /\b(chest pain|seene (me|mein) dard|chhati (me|mein) dard|saans (nahi|nhi|lene)|behosh|unconscious|faint|bahut tez dard|khoon|bleeding|lakwa|paralysis|stroke|heart attack)\b/,
    /(सीने में दर्द|छाती में दर्द|सांस नहीं|साँस नहीं|बेहोश|खून|लकवा|हार्ट अटैक)/,
  ]);
}

export type QuestionTopic = "food" | "side_effect" | "sleep" | "timing" | "what_for" | "lab" | "general";

export function questionTopic(t: string): QuestionTopic {
  if (any(t, [/\b(khali pet|khaali pet|empty stomach|khane (se )?(pehle|baad|ke baad|ke pehle|ke sath)|khana|food|before food|after food|nashta|nashte)\b/, /(खाली पेट|खाने|खाना|नाश्ते|नाश्ता)/])) return "food";
  if (any(t, [/\b(neend|sleep|sleepy|drowsy|ungh)\b/, /(नींद|ऊँघ)/])) return "sleep";
  if (any(t, [/\b(side effect|nuksan|nuksaan|nukshan|problem|chakkar|dizzy|harm|safe)\b/, /(नुकसान|साइड इफेक्ट|चक्कर)/])) return "side_effect";
  if (any(t, [/\b(kab|kis time|kitne baje|when|what time|subah|raat|shaam)\b/, /(कब|किस समय|कितने बजे|सुबह|रात)/])) return "timing";
  if (any(t, [/\b(report|sugar|hba1c|test|value|theek hai kya|normal)\b/, /(रिपोर्ट|शुगर|टेस्ट)/])) return "lab";
  if (any(t, [/\b(kis cheez|kis liye|kisliye|kya hai|kyu|kyun|what is|what for|for what|use)\b/, /(किस चीज़|किस चीज|किसलिए|किस लिए|क्या है)/])) return "what_for";
  return "general";
}
