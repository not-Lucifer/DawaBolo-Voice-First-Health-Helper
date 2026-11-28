import { NextResponse } from "next/server";
import type { Lang } from "@/lib/types";
import { lastTtsError, synthesize, ttsProvider } from "@/lib/adapters/tts";

import { clientKey, forbidden, rateLimit, sameOrigin } from "@/lib/http/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LANGS: Lang[] = ["hi", "hinglish", "en"];

export async function POST(req: Request) {
  if (!sameOrigin(req)) return forbidden();
  if (!rateLimit(`tts:${clientKey(req)}`, 60, 60_000)) {
    return new NextResponse(null, { status: 204 });
  }
  try {
    const body = (await req.json()) as { text?: unknown; lang?: unknown };
    const text = typeof body?.text === "string" ? body.text.trim() : "";
    if (!text || text.length > 2500) {
      return NextResponse.json({ error: "invalid text" }, { status: 400 });
    }
    const lang: Lang = LANGS.includes(body.lang as Lang) ? (body.lang as Lang) : "hinglish";
    if (ttsProvider() === "browser") return new NextResponse(null, { status: 204 });
    const out = await synthesize(text, lang);
    // 204 tells the client to use the browser voice; the header says why (no secrets).
    if (!out) return new NextResponse(null, { status: 204, headers: { "x-dawabol-tts": lastTtsError() || "none" } });
    return new NextResponse(new Uint8Array(out.audio), {
      status: 200,
      headers: {
        "Content-Type": out.mime,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (e) {
    console.warn("[dawabol:tts]", "route error", e instanceof Error ? e.name : "");
    return new NextResponse(null, { status: 204 });
  }
}
