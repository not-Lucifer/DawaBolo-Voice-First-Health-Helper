import type { DocType, LabValue, ScanResult, ScannedMedicine } from "@/lib/types";
import { geminiJSON } from "./gemini";
import { DEMOS, DEMO_SCANS } from "@/data/fixtures";

const SCHEMA = {
  type: "OBJECT",
  properties: {
    docType: { type: "STRING", enum: ["strip", "bill", "lab", "handwritten", "unclear"] },
    medicines: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          brand: { type: "STRING" },
          salt: { type: "STRING" },
          strength: { type: "STRING" },
        },
        required: ["brand"],
      },
    },
    labValues: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          test: { type: "STRING" },
          value: { type: "NUMBER" },
          unit: { type: "STRING" },
          refRange: { type: "STRING" },
        },
        required: ["test", "value"],
      },
    },
    confidence: { type: "NUMBER" },
  },
  required: ["docType", "medicines", "labValues", "confidence"],
};

const SYSTEM = `You read photos of Indian medical documents for a health helper. Be conservative.
Classify docType:
- strip: printed medicine strip or box
- bill: printed pharmacy bill
- lab: printed lab report
- handwritten: medicine names or instructions are handwritten (even on a printed letterhead)
- unclear: blurry, nothing readable, or not a medical document
Rules:
- Extract ONLY clearly printed text. Never guess or complete partially visible names.
- For handwritten documents return an empty medicines array and empty labValues.
- medicines[].brand includes the strength as printed (e.g. "Telma 40"). Add salt (generic name) and strength (e.g. "40 mg") only if printed.
- For lab reports extract each test with numeric value, unit and refRange exactly as printed. Leave medicines empty.
- For strips and bills leave labValues empty.
- confidence is 0..1: how sure you are that you read the printed text correctly.`;

const DOC_TYPES: DocType[] = ["strip", "bill", "lab", "handwritten", "unclear"];
const str = (v: unknown): string | undefined =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, 120) : undefined;

export async function readDocument(
  imageB64: string,
  mime = "image/jpeg",
): Promise<ScanResult | null> {
  const raw = await geminiJSON<Record<string, unknown>>({
    parts: [
      { inlineData: { mimeType: mime, data: imageB64 } },
      { text: "Read this document following the rules." },
    ],
    schema: SCHEMA,
    system: SYSTEM,
    temperature: 0.1,
  });
  if (!raw || typeof raw !== "object") return null;

  const docType = DOC_TYPES.includes(raw.docType as DocType)
    ? (raw.docType as DocType)
    : "unclear";

  const medicines: ScannedMedicine[] = [];
  if (Array.isArray(raw.medicines)) {
    for (const m of raw.medicines.slice(0, 30)) {
      const o = (m ?? {}) as Record<string, unknown>;
      const brand = str(o.brand);
      if (!brand) continue;
      const salt = str(o.salt);
      const strength = str(o.strength);
      medicines.push({ brand, ...(salt ? { salt } : {}), ...(strength ? { strength } : {}) });
    }
  }

  const labValues: LabValue[] = [];
  if (Array.isArray(raw.labValues)) {
    for (const l of raw.labValues.slice(0, 60)) {
      const o = (l ?? {}) as Record<string, unknown>;
      const test = str(o.test);
      const value = typeof o.value === "number" ? o.value : Number(o.value);
      if (!test || !Number.isFinite(value)) continue;
      const unit = str(o.unit);
      const refRange = str(o.refRange);
      labValues.push({ test, value, ...(unit ? { unit } : {}), ...(refRange ? { refRange } : {}) });
    }
  }

  let confidence = Number(raw.confidence);
  if (!Number.isFinite(confidence)) confidence = 0.5;
  confidence = Math.min(1, Math.max(0, confidence));

  return {
    docType,
    medicines: docType === "handwritten" ? [] : medicines,
    labValues: docType === "handwritten" ? [] : labValues,
    confidence,
    source: "gemini",
  };
}

export function getDemoScan(id: string): ScanResult | null {
  const s = (DEMO_SCANS as Record<string, ScanResult>)[id];
  return s ? { ...s, source: "demo", demoId: id } : null;
}

export function listDemos(): { id: string; label: string; emoji: string; image: string }[] {
  return DEMOS.map((d) => ({ id: d.id, label: d.label, emoji: d.emoji, image: d.image }));
}
