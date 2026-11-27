import type { ScanResult } from "@/lib/types";
import telma from "./telma-strip.json";
import sugar from "./sugar-report.json";
import handwritten from "./handwritten-slip.json";
import bill from "./pharmacy-bill.json";

export const DEMOS: { id: string; label: string; emoji: string; image: string }[] = [
  { id: "telma-strip", label: "Telma ka patta", emoji: "💊", image: "/demo/telma-strip.svg" },
  { id: "sugar-report", label: "Sugar report", emoji: "🩸", image: "/demo/sugar-report.svg" },
  { id: "handwritten-slip", label: "Haath ki parchi", emoji: "✍️", image: "/demo/handwritten-slip.svg" },
  { id: "pharmacy-bill", label: "Chemist ka bill", emoji: "🧾", image: "/demo/pharmacy-bill.svg" },
];

export const DEMO_SCANS: Record<string, ScanResult> = {
  "telma-strip": telma as ScanResult,
  "sugar-report": sugar as ScanResult,
  "handwritten-slip": handwritten as ScanResult,
  "pharmacy-bill": bill as ScanResult,
};
