import { config } from "@/lib/config";

export type GeminiPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

export const geminiEnabled = () => !!config.geminiKey;

/** Last failure (model + HTTP status only) for the x-dawabol-llm header. */
let lastError = "";
export const lastGeminiError = () => lastError;

/**
 * Model fallback chain. Google retires model names for new keys (e.g.
 * gemini-2.5-flash) and free-tier "flash" models often return 503 under load,
 * so we walk this list and remember models that are gone for this key.
 */
const FALLBACKS = ["gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.5-flash", "gemini-flash-latest"];
const g = globalThis as unknown as { __dawabolDeadModels?: Set<string> };
const deadModels = (g.__dawabolDeadModels ??= new Set<string>());

function modelChain(): string[] {
  const seen = new Set<string>();
  return [config.geminiModel, ...FALLBACKS].filter((m) => {
    if (!m || seen.has(m) || deadModels.has(m)) return false;
    seen.add(m);
    return true;
  });
}

/** Per-model generation config: only 2.5 models accept thinkingBudget. */
function genConfig(model: string, schema: object, temperature: number) {
  return {
    responseMimeType: "application/json",
    responseSchema: schema,
    temperature,
    ...(/2\.5-flash/.test(model) ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
  };
}

const TOTAL_BUDGET_MS = 25_000;
const PER_TRY_MS = 12_000;

export async function geminiJSON<T>(opts: {
  parts: GeminiPart[];
  schema: object;
  system?: string;
  temperature?: number;
}): Promise<T | null> {
  const key = config.geminiKey;
  if (!key) return null;
  const started = Date.now();

  for (const model of modelChain()) {
    const left = TOTAL_BUDGET_MS - (Date.now() - started);
    if (left < 1500) break;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), Math.min(PER_TRY_MS, left));
    try {
      const body: Record<string, unknown> = {
        contents: [{ role: "user", parts: opts.parts }],
        generationConfig: genConfig(model, opts.schema, opts.temperature ?? 0.3),
      };
      if (opts.system) body.systemInstruction = { parts: [{ text: opts.system }] };
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify(body),
          signal: ctrl.signal,
        },
      );
      if (!res.ok) {
        console.warn("[dawabol:gemini]", model, "HTTP", res.status);
        lastError = `${model}:${res.status}`;
        if (res.status === 404) deadModels.add(model); // retired for this key
        if ([404, 429, 500, 503].includes(res.status)) continue; // try the next model
        return null; // 400/401/403: our request or key is wrong; retrying won't help
      }
      const data = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const text = (data?.candidates?.[0]?.content?.parts ?? [])
        .map((p) => p.text ?? "")
        .join("")
        .trim();
      if (!text) {
        console.warn("[dawabol:gemini]", model, "empty response");
        continue;
      }
      lastError = "";
      return JSON.parse(text) as T;
    } catch (e) {
      console.warn("[dawabol:gemini]", model, e instanceof Error ? e.name : "error");
      // timeout / network: try the next model while budget remains
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}
