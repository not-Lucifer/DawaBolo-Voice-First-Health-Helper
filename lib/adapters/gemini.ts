import { config } from "@/lib/config";

export type GeminiPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

export const geminiEnabled = () => !!config.geminiKey;

export async function geminiJSON<T>(opts: {
  parts: GeminiPart[];
  schema: object;
  system?: string;
  temperature?: number;
}): Promise<T | null> {
  const key = config.geminiKey;
  if (!key) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25_000);
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      config.geminiModel,
    )}:generateContent`;
    const body: Record<string, unknown> = {
      contents: [{ role: "user", parts: opts.parts }],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: opts.schema,
        temperature: opts.temperature ?? 0.3,
        // 2.5 Flash "thinks" by default; for short voice replies latency matters more.
        ...(/2\.5-flash/.test(config.geminiModel) ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
      },
    };
    if (opts.system) body.systemInstruction = { parts: [{ text: opts.system }] };
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!res.ok) {
      console.warn("[dawabol:gemini]", "HTTP", res.status);
      return null;
    }
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = (data?.candidates?.[0]?.content?.parts ?? [])
      .map((p) => p.text ?? "")
      .join("")
      .trim();
    if (!text) {
      console.warn("[dawabol:gemini]", "empty response");
      return null;
    }
    return JSON.parse(text) as T;
  } catch (e) {
    console.warn("[dawabol:gemini]", e instanceof Error ? e.name : "error");
    return null;
  } finally {
    clearTimeout(timer);
  }
}
