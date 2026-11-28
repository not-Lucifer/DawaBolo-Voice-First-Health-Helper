import { NextResponse } from "next/server";
import type { SttResponse } from "@/lib/types";
import { lastSttError, sttProvider, transcribe } from "@/lib/adapters/stt";

import { clientKey, forbidden, rateLimit, sameOrigin } from "@/lib/http/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_B64 = 8 * 1024 * 1024;

export async function POST(req: Request) {
  const provider = sttProvider();
  const fail = (): NextResponse => {
    const r: SttResponse = { ok: false, transcript: "", provider };
    return NextResponse.json(r);
  };
  if (!sameOrigin(req)) return forbidden();
  if (!rateLimit(`stt:${clientKey(req)}`, 30, 60_000)) return fail();
  try {
    if (provider === "browser") return fail();
    const body = (await req.json()) as { audio?: unknown };
    const audio = typeof body?.audio === "string" ? body.audio : "";
    if (!audio || audio.length > MAX_B64) return fail();
    const out = await transcribe(audio);
    return NextResponse.json(out ?? { ok: false, transcript: "", provider }, {
      headers: { "x-dawabol-stt": lastSttError() || "none" },
    });
  } catch (e) {
    console.warn("[dawabol:stt]", "route error", e instanceof Error ? e.name : "");
    return fail();
  }
}
