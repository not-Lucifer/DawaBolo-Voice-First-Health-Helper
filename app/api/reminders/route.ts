import { NextResponse } from "next/server";
import {
  deleteReminderById,
  getStore,
  upsertReminder,
} from "@/lib/reminders/store";
import { startScheduler } from "@/lib/reminders/scheduler";
import { parseReminderInput } from "@/lib/reminders/validate";

import { forbidden, sameOrigin } from "@/lib/http/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  startScheduler();
  return NextResponse.json({ reminders: [...getStore().reminders.values()] });
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return forbidden();
  try {
    const input = parseReminderInput(await req.json());
    if (!input) return NextResponse.json({ error: "invalid" }, { status: 400 });
    startScheduler();
    return NextResponse.json({ reminder: upsertReminder(input) });
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return forbidden();
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ ok: false }, { status: 400 });
  return NextResponse.json({ ok: deleteReminderById(id) });
}
