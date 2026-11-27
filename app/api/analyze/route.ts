import { NextResponse } from "next/server";
import type { AnalyzeRequest, AnalyzeResponse } from "@/lib/types";
import { answer } from "@/lib/brain/answer";
import { PHRASES, pick } from "@/lib/safety/phrases";
import { detectLang } from "@/lib/lang/detect";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_IMAGE_B64 = 6 * 1024 * 1024; // ~4.5 MB JPEG

export async function POST(req: Request) {
  let body: AnalyzeRequest;
  try {
    body = (await req.json()) as AnalyzeRequest;
  } catch {
    body = { transcript: "" };
  }

  const safe: AnalyzeRequest = {
    transcript: typeof body.transcript === "string" ? body.transcript : "",
    lang: body.lang,
    demoId: typeof body.demoId === "string" ? body.demoId.slice(0, 64) : undefined,
    image:
      typeof body.image === "string" && body.image.length < MAX_IMAGE_B64
        ? body.image.replace(/^data:image\/\w+;base64,/, "")
        : undefined,
    context: body.context && typeof body.context === "object" ? body.context : { history: [] },
  };

  try {
    const res: AnalyzeResponse = await answer(safe);
    return NextResponse.json(res);
  } catch (e) {
    // Never surface technical errors to the user: reply with a gentle phrase.
    console.warn("[dawabol:analyze]", e instanceof Error ? e.message : e);
    const lang = detectLang(safe.transcript, safe.lang ?? "hinglish");
    const p = pick(PHRASES.error, lang);
    const res: AnalyzeResponse = {
      reply: { lang, text: p.text, speech: p.speech, kind: "error", severity: "normal", source: "template" },
      context: safe.context ?? { history: [] },
    };
    return NextResponse.json(res);
  }
}
