import { NextResponse } from "next/server";
import { addSubscription } from "@/lib/reminders/store";
import { startScheduler } from "@/lib/reminders/scheduler";

import { forbidden, sameOrigin } from "@/lib/http/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return forbidden();
  try {
    const b = (await req.json()) as {
      endpoint?: unknown;
      keys?: { p256dh?: unknown; auth?: unknown };
    };
    if (
      typeof b?.endpoint !== "string" ||
      !b.endpoint.startsWith("https://") ||
      typeof b.keys?.p256dh !== "string" ||
      typeof b.keys?.auth !== "string"
    ) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }
    addSubscription({
      endpoint: b.endpoint,
      keys: { p256dh: b.keys.p256dh, auth: b.keys.auth },
    });
    startScheduler(); // idempotent safety net if instrumentation did not run
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
