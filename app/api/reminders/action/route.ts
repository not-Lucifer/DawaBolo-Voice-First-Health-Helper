import { NextResponse } from "next/server";
import { recordAction } from "@/lib/reminders/scheduler";
import type { DoseAction } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACTIONS: DoseAction[] = ["taken", "snooze", "missed"];

export async function POST(req: Request) {
  try {
    const b = (await req.json()) as { id?: unknown; action?: unknown };
    if (typeof b?.id !== "string" || !ACTIONS.includes(b.action as DoseAction)) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }
    const notice = await recordAction(b.id, b.action as DoseAction);
    return NextResponse.json({ ok: true, notice });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
