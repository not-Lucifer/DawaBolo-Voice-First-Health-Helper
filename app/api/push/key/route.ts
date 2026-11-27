import { NextResponse } from "next/server";
import { getVapid } from "@/lib/reminders/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ publicKey: getVapid().publicKey });
  } catch {
    return NextResponse.json({ publicKey: "" });
  }
}
