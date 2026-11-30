import type {
  FoodTiming,
  LabFinding,
  MatchedMedicine,
  MedCategory,
  MedicineRecord,
  Tri,
} from "@/lib/types";
import type { QuestionTopic } from "@/lib/lang/intents";
import { PHRASES, joinTri, tri } from "@/lib/safety/phrases";

/**
 * Deterministic reply templates built only from verified DB facts.
 * Used when Gemini has no key, fails, or its reply fails the safety guard.
 */

export const CATEGORY_WORD: Record<MedCategory, Tri> = {
  bp: tri("बीपी", "BP", "BP"),
  diabetes: tri("शुगर", "sugar", "sugar"),
  thyroid: tri("थायराइड", "thyroid", "thyroid"),
  acidity: tri("एसिडिटी", "acidity", "acidity"),
  cholesterol: tri("कोलेस्ट्रॉल", "cholesterol", "cholesterol"),
  heart: tri("दिल", "dil", "heart"),
  pain: tri("दर्द और बुखार", "dard aur bukhar", "pain and fever"),
  allergy: tri("एलर्जी", "allergy", "allergy"),
  infection: tri("इन्फ़ेक्शन", "infection", "infection"),
  cough_cold: tri("सर्दी-खाँसी", "sardi-khansi", "cough and cold"),
  stomach: tri("पेट", "pet", "stomach"),
  vitamin: tri("विटामिन", "vitamin", "vitamin"),
  other: tri("सेहत", "sehat", "health"),
};

const FOOD_SHORT: Record<FoodTiming, Tri> = {
  before_food: tri("खाने से पहले", "khane se pehle", "before food"),
  after_food: tri("खाने के बाद", "khane ke baad", "after food"),
  empty_stomach: tri("सुबह खाली पेट", "subah khaali pet", "on an empty stomach in the morning"),
  with_food: tri("खाने के साथ", "khane ke saath", "with food"),
  any: tri("रोज़ एक ही समय पर", "roz ek hi time par", "at the same time every day"),
};

const intro = (r: MedicineRecord): Tri =>
  tri(`यह ${r.brand} है।`, `Yeh ${r.brand} hai.`, `This is ${r.brand}.`);

function oneMedicine(r: MedicineRecord, topic: QuestionTopic): Tri {
  switch (topic) {
    case "food":
    case "timing":
      return joinTri(intro(r), r.foodTimingText, PHRASES.askMore);
    case "sleep":
      return joinTri(
        r.drowsy
          ? tri(
              `${r.brand} से कभी-कभी नींद आ सकती है।`,
              `${r.brand} se kabhi kabhi neend aa sakti hai.`,
              `${r.brand} can sometimes make you sleepy.`,
            )
          : tri(
              `${r.brand} से आमतौर पर नींद नहीं आती।`,
              `${r.brand} se aam taur par neend nahi aati.`,
              `${r.brand} usually does not make you sleepy.`,
            ),
        r.warning,
        PHRASES.askMore,
      );
    case "side_effect":
      return joinTri(r.commonSideEffects, r.warning, PHRASES.askMore);
    default:
      return joinTri(intro(r), r.use, PHRASES.askMore);
  }
}

function listJoin(items: string[], and: string): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} ${and} ${items[items.length - 1]}`;
}

function manyMedicines(rs: MedicineRecord[], topic: QuestionTopic): Tri {
  const per = (f: (r: MedicineRecord) => Tri, l: keyof Tri, and: string) =>
    listJoin(rs.map((r) => `${r.brand} ${f(r)[l]}`), and);

  if (topic === "food" || topic === "timing") {
    const f = (r: MedicineRecord) => FOOD_SHORT[r.foodTiming];
    return joinTri(
      tri(`${per(f, "hi", "और")} लेनी है।`, `${per(f, "hinglish", "aur")} leni hai.`, `Take ${per(f, "en", "and")}.`),
      PHRASES.askMore,
    );
  }
  const c = (r: MedicineRecord) => {
    const w = CATEGORY_WORD[r.category];
    return tri(`${w.hi} के लिए`, `${w.hinglish} ke liye`, `for ${w.en}`);
  };
  return joinTri(
    tri(
      `इसमें ${rs.length} दवाइयाँ हैं: ${per(c, "hi", "और")}।`,
      `Ismein ${rs.length} dawaiyan hain: ${per(c, "hinglish", "aur")}.`,
      `There are ${rs.length} medicines here: ${per(c, "en", "and")}.`,
    ),
    PHRASES.askMore,
  );
}

/** "Telma sugar control kar sakti hai?" → a straight yes / no first. */
function conditionAnswer(rs: MedicineRecord[], asked: MedCategory): Tri {
  const want = CATEGORY_WORD[asked];
  if (rs.length === 1) {
    const r = rs[0];
    const is = CATEGORY_WORD[r.category];
    if (r.category === asked) {
      return joinTri(
        tri(`हाँ, ${r.brand} ${want.hi} की ही दवा है।`, `Haan, ${r.brand} ${want.hinglish} ki hi dawai hai.`, `Yes, ${r.brand} is a ${want.en} medicine.`),
        r.use,
        PHRASES.askMore,
      );
    }
    const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
    return joinTri(
      tri(
        `नहीं, ${r.brand} ${want.hi} की दवा नहीं है, यह ${is.hi} के लिए है।`,
        `Nahi, ${r.brand} ${want.hinglish} ki dawai nahi hai, yeh ${is.hinglish} ke liye hai.`,
        `No, ${r.brand} is not a ${want.en} medicine; it is for ${is.en}.`,
      ),
      tri(
        `${want.hi} के लिए अपने डॉक्टर से पूछिए।`,
        `${cap(want.hinglish)} ke liye apne doctor se poochiye.`,
        `Please ask your doctor about ${want.en}.`,
      ),
      PHRASES.askMore,
    );
  }
  const hits = rs.filter((r) => r.category === asked).map((r) => r.brand);
  if (hits.length) {
    const list = hits.join(", ");
    return joinTri(
      tri(`इनमें से ${list} ${want.hi} के लिए है।`, `Inmein se ${list} ${want.hinglish} ke liye hai.`, `Of these, ${list} is for ${want.en}.`),
      PHRASES.askMore,
    );
  }
  return joinTri(
    tri(`नहीं, इनमें से कोई भी ${want.hi} की दवा नहीं है।`, `Nahi, inmein se koi bhi ${want.hinglish} ki dawai nahi hai.`, `No, none of these is a ${want.en} medicine.`),
    PHRASES.askMore,
  );
}

export function medicineTemplate(matches: MatchedMedicine[], topic: QuestionTopic, asked?: MedCategory | null): Tri {
  const rs = matches.map((m) => m.record).filter(Boolean) as MedicineRecord[];
  if (asked && rs.length) return conditionAnswer(rs, asked);
  if (rs.length === 1) return oneMedicine(rs[0], topic);
  return manyMedicines(rs, topic);
}

/**
 * Not in the verified list: we never describe it. We may read back what is
 * printed on the strip (the salt), which helps the chemist/doctor call.
 */
export function notFoundTemplate(brand: string, salt?: string): Tri {
  const printed = salt?.trim();
  return tri(
    `${brand} अभी मेरी जाँची हुई लिस्ट में नहीं है, इसलिए मैं इसके बारे में अंदाज़ा नहीं लगाऊँगा।${printed ? ` पत्ते पर लिखा है: ${printed}।` : ""} कृपया अपने केमिस्ट या डॉक्टर से पूछें।`,
    `${brand} abhi meri jaanchi hui list mein nahi hai, isliye main iske baare mein andaaza nahi lagaunga.${printed ? ` Patte par likha hai: ${printed}.` : ""} Kripya apne chemist ya doctor se poochein.`,
    `${brand} is not in my checked list yet, so I will not guess about it.${printed ? ` The strip says: ${printed}.` : ""} Please ask your chemist or doctor.`,
  );
}

export function labTemplate(findings: LabFinding[]): Tri {
  const bad = findings.filter((f) => f.severity !== "normal");
  if (bad.length === 0) {
    return tri(
      "आपकी रिपोर्ट की सभी वैल्यू ठीक रेंज में हैं। फिर भी अगली बार डॉक्टर को यह रिपोर्ट ज़रूर दिखाइए।",
      "Aapki report ki sabhi values theek range mein hain. Phir bhi agli baar doctor ko yeh report zaroor dikhaiye.",
      "All the values in your report are in the normal range. Still, show this report to your doctor on your next visit.",
    );
  }
  // most severe first, max 2 items to keep it short
  const top = [...bad].sort((a, b) => (a.severity === "critical" ? -1 : 0) - (b.severity === "critical" ? -1 : 0)).slice(0, 2);
  const labels = (l: keyof Tri, and: string) => listJoin(top.map((f) => f.label[l]), and);
  const headline = tri(
    `आपकी रिपोर्ट में ${labels("hi", "और")}।`,
    `Aapki report mein ${labels("hinglish", "aur")}.`,
    `In your report, ${labels("en", "and")}.`,
  );
  const crit = top.find((f) => f.severity === "critical");
  if (crit) {
    return joinTri(headline, crit.dir === "low" ? PHRASES.criticalLabLow : PHRASES.criticalLab);
  }
  return joinTri(
    headline,
    tri(
      "घबराइए मत, पर अगली बार डॉक्टर को यह रिपोर्ट ज़रूर दिखाइए।",
      "Ghabraiye mat, par agli baar doctor ko yeh report zaroor dikhaiye.",
      "Do not worry, but please show this report to your doctor soon.",
    ),
    PHRASES.askMore,
  );
}

/** Hinglish one-liner for the caregiver's WhatsApp. */
export function familySummary(
  patient: string,
  matches: MatchedMedicine[],
  findings: LabFinding[],
): string | undefined {
  const rs = matches.map((m) => m.record).filter(Boolean) as MedicineRecord[];
  if (findings.length) {
    const bad = findings.filter((f) => f.severity !== "normal");
    if (!bad.length) return `${patient} ne aaj apni report dikhayi, sab values theek hain.`;
    const crit = bad.some((f) => f.severity === "critical");
    const what = bad.slice(0, 2).map((f) => f.label.hinglish).join(", ");
    return crit
      ? `${patient} ne aaj report dikhayi, ${what}. ⚠️ Aaj hi doctor se baat karwana zaroori hai.`
      : `${patient} ne aaj report dikhayi, report mein ${what}.`;
  }
  if (rs.length === 1) {
    return `${patient} ne aaj ${CATEGORY_WORD[rs[0].category].hinglish} ki dawai (${rs[0].brand}) ke baare mein poocha.`;
  }
  if (rs.length > 1) {
    return `${patient} ne aaj apni ${rs.length} dawaiyon (${rs.map((r) => r.brand).join(", ")}) ke baare mein poocha.`;
  }
  return undefined;
}

/** Label like "BP wali goli (Telma 40)" for reminders. */
export function medicineLabel(r: MedicineRecord): string {
  const w = CATEGORY_WORD[r.category].hinglish;
  return `${w} wali goli (${r.brand})`;
}

export function foodShort(r: MedicineRecord): string {
  const f = FOOD_SHORT[r.foodTiming].hinglish;
  return f.charAt(0).toUpperCase() + f.slice(1) + " lein";
}
