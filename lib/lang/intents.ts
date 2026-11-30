import type { MedCategory } from "@/lib/types";

/**
 * Lightweight, deterministic intent detection on transcripts (Hindi in
 * Devanagari, Hinglish, English). Used on both client and server.
 * Safety-relevant intents are decided here, never by the LLM alone.
 *
 * JS `\b` does not understand Devanagari, so every pattern is wrapped with
 * Unicode-aware word boundaries via `w()`.
 */

const B = "(?<![\\p{L}\\p{M}\\p{N}])";
const E = "(?![\\p{L}\\p{M}\\p{N}])";
/** whole-word alternation, Unicode aware */
const w = (alts: string) => new RegExp(`${B}(?:${alts})${E}`, "iu");
/** free pattern (caller handles boundaries) */
const r = (src: string) => new RegExp(src, "iu");

const norm = (t: string) =>
  (t || "").toLowerCase().replace(/[?!.,।|"'`]/g, " ").replace(/\s+/g, " ").trim();

const any = (t: string, patterns: RegExp[]) => {
  const n = norm(t);
  return patterns.some((p) => p.test(n));
};

const wordCount = (t: string) => norm(t).split(" ").filter(Boolean).length;

// ------------------------------------------------------------------ dose alert answers

/** "Le li", "kha li", "haan le li" — dose taken confirmation. */
export function isTaken(t: string): boolean {
  if (isSnooze(t) || isNotTaken(t)) return false;
  return any(t, [
    w("le li|le liya|le lee|le chuki|le chuka|le chuke|kha li|kha liya|kha lee|khaa li|khaa liya|kha chuki|kha chuka|li hai|le li hai|kha li hai"),
    w("taken|took it|i took it|i have taken|done|ho gaya|ho gayi"),
    w("ले ली|ले लिया|ले ली है|ले लिया है|खा ली|खा लिया|ले चुकी|ले चुका|हो गया|हो गई|ली है"),
  ]);
}

/** "nahi li", "abhi nahi li" — explicit not taken. */
export function isNotTaken(t: string): boolean {
  return any(t, [w("nahi li|nahin li|nahi liya|nahi khayi|not taken|didn't take|did not take"), w("नहीं ली|नहीं लिया|नहीं खाई")]);
}

/** "Baad mein", "10 minute baad", "abhi nahi" — snooze. */
export function isSnooze(t: string): boolean {
  return any(t, [
    w("baad me|baad mein|baad main|thodi der|thodi der mein|abhi nahi|later|snooze|remind me later|das minute|10 minute|10 min"),
    w("बाद में|थोड़ी देर|अभी नहीं|दस मिनट"),
  ]);
}

// ------------------------------------------------------------------ yes / no

const YES = [
  w("haan|haa|han|hanji|haanji|ji haan|yes|yeah|yep|okay|ok|theek hai|thik hai|zaroor|jarur|bilkul|kar do|dila do|dilana|yaad dilao|haan ji"),
  w("हाँ|हां|हाँ जी|जी हाँ|ठीक है|ज़रूर|जरूर|बिल्कुल|याद दिलाओ|याद दिलाना|कर दो"),
];
const NO = [
  w("nahi|nahin|na|no|nope|mat|rehne do|zaroorat nahi|not now|no thanks"),
  w("नहीं|ना|मत|रहने दो|ज़रूरत नहीं"),
];

/**
 * A yes/no is only treated as an *answer* when the utterance is short.
 * "Khana kab khana hai?" is a question, not a "na".
 */
const SHORT = 4;

export function isYes(t: string): boolean {
  if (wordCount(t) > SHORT) return false;
  if (any(t, NO)) return false;
  return any(t, YES);
}

export function isNo(t: string): boolean {
  if (wordCount(t) > SHORT) return false;
  return any(t, NO);
}

// ------------------------------------------------------------------ safety intents

/**
 * User asks to change, stop, skip, repeat or double a dose, or what to do
 * about a missed dose. We must refuse and send them to their doctor.
 */
export function isDoseChange(t: string): boolean {
  return any(t, [
    // change verbs + medicine/take words
    r(`${B}(double|do goli|2 goli|teen goli|dugni|zyada|jyada|extra|kam kar|kam le|aadhi|half|band kar|chhod|chod|skip|stop|bandh|increase|decrease|badha|badhaa|ek aur|dobara|phir se|ek saath|ek sath)${E}.*${B}(le|loon|lu|lun|lunga|lungi|sakta|sakti|doon|du|dun|kar|karu|karun|dose|goli|dawai|dawa|tablet|take|taking|khaun|kha)${E}`),
    // quantity questions
    r(`${B}(kitni|kitna|kitne|how many|how much)${E}.*${B}(goli|goliyan|tablet|tablets|dose|mg|baar|times)${E}`),
    // English forms
    w("stop taking|can i stop|should i stop|take two|take more|take less|skip (the )?dose|twice a day|two times|take half|take it twice|extra dose|missed (my |a |the )?dose|miss (a |my )?dose|forgot (to take|my)"),
    // missed dose / refusing dose
    r(`${B}(bhool gaya|bhool gayi|bhul gaya|bhul gayi|miss ho gayi|miss ho gaya)${E}`),
    r(`${B}nahi (lunga|lungi|loonga|loongi|leni|lena)${E}`),
    // Devanagari
    r(`(दो गोली|ज़्यादा|ज्यादा|डबल|कम कर|आधी|बंद कर|छोड़|छोड|बढ़ा|कितनी गोली|कितनी दवा|एक और|दोबारा|फिर से|एक साथ|भूल गया|भूल गई|नहीं लूँगा|नहीं लूंगा)`),
  ]);
}

/** User asks us to suggest/prescribe a medicine. */
export function isPrescribeRequest(t: string): boolean {
  return any(t, [
    r(`${B}(kaun ?si|konsi|kaunsi|koi)${E}\\s+(dawai|dawa|goli|medicine|tablet).*${B}(loon|lu|lun|du|doon|le|lena|chahiye|batao|bataiye|suggest|khaun)${E}`),
    w("which medicine|suggest (a |some )?medicine|what should i take|give me (a )?medicine|any medicine for"),
    r(`(कौन सी दवा|कौनसी दवा|कोई दवा).*(लूँ|लूं|लें|बताओ|बताइए|चाहिए)`),
  ]);
}

/** Emergency symptoms → tell them to call 108 / doctor now. */
export function isEmergency(t: string): boolean {
  const n = norm(t);
  // blood *tests* are not emergencies
  const aboutTest = /(report|jaanch|janch|test|sugar|जाँच|जांच|रिपोर्ट|टेस्ट|शुगर)/iu.test(n);
  return any(t, [
    r(`${B}(seene|sine|chhati|chati|dil)${E}\\s*(me|mein|main)?\\s*([\\p{L}]+\\s+){0,2}(dard|pain|jalan|bhaari)${E}`),
    w("chest pain|heart attack|saans nahi|saans nahi aa rahi|saans lene mein|saans phool|can't breathe|cannot breathe|behosh|unconscious|fainted|lakwa|paralysis|stroke|daura"),
    r(`(सीने|छाती|दिल)\\s*(में)?\\s*.{0,12}(दर्द|जलन)`),
    r(`(सांस नहीं|साँस नहीं|सांस लेने में|बेहोश|लकवा|हार्ट अटैक|दौरा)`),
    ...(aboutTest
      ? []
      : [w("khoon aa raha|khoon gir|khoon beh|khoon ki ulti|bleeding|bahut khoon"), r(`(खून आ रहा|खून गिर|खून बह|खून की उल्टी)`)]),
  ]);
}

export type QuestionTopic = "food" | "side_effect" | "sleep" | "timing" | "what_for" | "lab" | "general";

export function questionTopic(t: string): QuestionTopic {
  if (any(t, [w("khali pet|khaali pet|empty stomach|khane se pehle|khane ke pehle|khane ke baad|khane se baad|khane ke sath|khane ke saath|khana|khane|food|before food|after food|nashta|nashte"), w("खाली पेट|खाने|खाना|नाश्ते|नाश्ता")])) return "food";
  if (any(t, [w("neend|sleep|sleepy|drowsy|ungh"), w("नींद|ऊँघ")])) return "sleep";
  if (any(t, [w("side effect|side effects|nuksan|nuksaan|nukshan|problem|chakkar|dizzy|harm|safe"), w("नुकसान|साइड इफेक्ट|चक्कर")])) return "side_effect";
  if (any(t, [w("kab|kis time|kitne baje|when|what time|subah|raat|shaam"), w("कब|किस समय|कितने बजे|सुबह|रात")])) return "timing";
  if (any(t, [w("report|sugar|hba1c|test|value|theek hai kya|normal"), w("रिपोर्ट|शुगर|टेस्ट")])) return "lab";
  if (any(t, [w("kis cheez|kis liye|kisliye|kya hai|kyu|kyun|what is|what for|for what|use"), w("किस चीज़|किस चीज|किसलिए|किस लिए|क्या है")])) return "what_for";
  return "general";
}

// ------------------------------------------------------------------ "is it for X?"


const CONDITION_WORDS: [MedCategory, RegExp[]][] = [
  ["diabetes", [w("sugar|diabetes|diabetic|madhumeh|sugar ki"), w("शुगर|डायबिटीज|मधुमेह|चीनी की बीमारी")]],
  ["bp", [w("bp|b p|blood pressure|pressure|high bp|low bp"), w("बीपी|ब्लड प्रेशर|रक्तचाप|प्रेशर")]],
  ["thyroid", [w("thyroid|thairoid"), w("थायराइड|थाइरॉइड")]],
  ["acidity", [w("acidity|gas|jalan|khatti dakar|heartburn"), w("एसिडिटी|गैस|जलन|खट्टी डकार")]],
  ["cholesterol", [w("cholesterol|charbi"), w("कोलेस्ट्रॉल|कोलेस्ट्रोल|चर्बी")]],
  ["heart", [w("dil|heart|dil ki"), w("दिल|हृदय")]],
  ["pain", [w("dard|bukhar|fever|pain|sir dard|headache|badan dard"), w("दर्द|बुखार|सिरदर्द|सिर दर्द")]],
  ["allergy", [w("allergy|chheenk|chhink|khujli|itching"), w("एलर्जी|छींक|खुजली")]],
  ["infection", [w("infection|sankraman"), w("इन्फेक्शन|इंफेक्शन|संक्रमण")]],
  ["cough_cold", [w("khansi|khaansi|zukam|jukam|sardi|cough|cold|naak band"), w("खांसी|खाँसी|जुकाम|ज़ुकाम|सर्दी|नाक बंद")]],
  ["stomach", [w("loose motion|dast|ulti|vomit|kabz|kabj|constipation|pet dard|pet kharab"), w("दस्त|उल्टी|कब्ज़|कब्ज|पेट दर्द|पेट खराब")]],
  ["vitamin", [w("vitamin|kamzori|calcium|weakness|taakat"), w("विटामिन|कमज़ोरी|कमजोरी|कैल्शियम|ताकत")]],
];

/** If the question names a condition ("sugar control kar sakti hai?"), which one. */
export function conditionAsked(t: string): MedCategory | null {
  // "khali pet" is about food timing, not a stomach problem
  const n = norm(t).replace(/khaa?li pet|खाली पेट/g, " ");
  for (const [cat, pats] of CONDITION_WORDS) {
    if (pats.some((p) => p.test(n))) return cat;
  }
  return null;
}
