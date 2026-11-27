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

export function medicineTemplate(matches: MatchedMedicine[], topic: QuestionTopic): Tri {
  const rs = matches.map((m) => m.record).filter(Boolean) as MedicineRecord[];
  if (rs.length === 1) return oneMedicine(rs[0], topic);
  return manyMedicines(rs, topic);
}

export function notFoundTemplate(brand: string): Tri {
  return tri(
    `${brand} मेरी लिस्ट में नहीं है। कृपया अपने केमिस्ट या डॉक्टर से इसके बारे में पूछें।`,
    `${brand} meri list mein nahi hai. Kripya apne chemist ya doctor se iske baare mein poochein.`,
    `${brand} is not in my list. Please ask your chemist or doctor about it.`,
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
