import { NextResponse } from "next/server";
import { getStore, localHHMM, upsertReminder } from "@/lib/reminders/store";
import { fireReminder, startScheduler } from "@/lib/reminders/scheduler";
import { parseReminderInput } from "@/lib/reminders/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    let body: { id?: unknown; reminder?: unknown } = {};
    try {
      body = (await req.json()) ?? {};
    } catch {
      body = {};
    }
    startScheduler();
    const store = getStore();
    let reminder =
      typeof body.id === "string" ? store.reminders.get(body.id) : undefined;
    if (!reminder) {
      const input = parseReminderInput(body.reminder) ?? {
        medicineLabel: "BP wali goli (Telma 40)",
        slot: "morning" as const,
        time: localHHMM(),
        foodText: "Khana khane ke baad lein",
        lang: "hinglish" as const,
      };
      reminder = upsertReminder(input);
    }
    // Demo: show the "missed" flow quickly (90s) instead of 30 min.
    await fireReminder(reminder.id, { demoMissAfterMs: 90_000 });
    return NextResponse.json({ reminder });
  } catch {
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
