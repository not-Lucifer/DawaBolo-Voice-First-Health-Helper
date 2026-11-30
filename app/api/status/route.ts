import { NextResponse } from "next/server";
import { config } from "@/lib/config";
import type { ServiceStatus } from "@/lib/types";
import { geminiEnabled } from "@/lib/adapters/gemini";
import { sttProvider } from "@/lib/adapters/stt";
import { ttsProvider } from "@/lib/adapters/tts";
import { dbSource } from "@/lib/adapters/db";
import { whatsappEnabled } from "@/lib/adapters/whatsapp";
import { probeVendors } from "@/lib/adapters/health";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  await probeVendors();
  const status: ServiceStatus = {
    gemini: geminiEnabled(),
    stt: sttProvider(),
    tts: ttsProvider(),
    db: await dbSource(),
    whatsapp: whatsappEnabled(),
    push: true,
    demoMode: !geminiEnabled(),
    patientName: config.patientName,
    caregiverName: config.caregiverName,
  };
  return NextResponse.json(status);
}
