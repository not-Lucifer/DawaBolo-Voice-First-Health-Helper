import { NextResponse } from "next/server";
import type { NotifyKind } from "@/lib/types";
import { recentNotices, sendCaregiverUpdate } from "@/lib/adapters/whatsapp";

import { clientKey, forbidden, rateLimit, sameOrigin } from "@/lib/http/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const KINDS: NotifyKind[] = ["scan_summary", "dose_taken", "dose_missed", "critical_lab"];

export async function POST(req: Request) {
  if (!sameOrigin(req)) return forbidden();
  if (!rateLimit(`notify:${clientKey(req)}`, 10, 10 * 60_000)) {
    return NextResponse.json({
      sent: false,
      channel: "simulated",
      message: "",
      at: new Date().toISOString(),
    });
  }
  try {
    const body = (await req.json()) as { kind?: unknown; message?: unknown };
    const message = typeof body?.message === "string" ? body.message.trim() : "";
    if (!KINDS.includes(body?.kind as NotifyKind) || !message || message.length > 600) {
      return NextResponse.json({ error: "invalid request" }, { status: 400 });
    }
    const res = await sendCaregiverUpdate({ kind: body.kind as NotifyKind, message });
    return NextResponse.json(res);
  } catch (e) {
    console.warn("[dawabol:notify]", "route error", e instanceof Error ? e.name : "");
    return NextResponse.json({ error: "invalid request" }, { status: 400 });
  }
}

export async function GET(req: Request) {
  if (!sameOrigin(req)) return forbidden();
  const since = new URL(req.url).searchParams.get("since") ?? undefined;
  return NextResponse.json({ notices: recentNotices(since || undefined) });
}
