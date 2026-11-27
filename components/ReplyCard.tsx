"use client";

import type { Reply } from "@/lib/types";

export interface ReplyCardProps {
  reply: Reply | null;
  transcript?: string;
  busy?: boolean;
}

const EXAMPLES = [
  "Yeh dawai kis cheez ki hai?",
  "Khali pet leni hai?",
  "Meri sugar report theek hai kya?",
];

export function ReplyCard({ reply, transcript, busy }: ReplyCardProps) {
  const critical = reply?.severity === "critical";
  const watch = reply?.severity === "watch";

  return (
    <section
      aria-live="polite"
      aria-busy={busy || undefined}
      className={`relative flex h-full min-h-0 flex-col overflow-hidden rounded-t-[28px] bg-cream text-text ${
        watch ? "border-t-8 border-saffron" : ""
      }`}
    >
      {critical && (
        <div className="bg-critical px-5 py-3 text-center text-2xl font-bold text-white">
          ⚠️ तुरंत डॉक्टर से बात करें
        </div>
      )}
      <div
        className={`min-h-0 flex-1 overflow-y-auto px-5 py-4 ${
          busy ? "opacity-60" : ""
        }`}
      >
        {reply ? (
          <>
            {transcript && (
              <p className="mb-2 text-[22px] leading-snug text-[#4a3f66]">
                आपने पूछा: <span className="font-semibold">{transcript}</span>
              </p>
            )}
            {watch && (
              <span className="mb-2 inline-block rounded-full bg-[#ffd98a] px-3 py-0.5 text-[22px] font-bold text-[#6b3f00]">
                ध्यान दीजिए
              </span>
            )}
            <p
              className={`text-reply ${critical ? "text-critical" : ""}`}
              style={{ whiteSpace: "pre-line" }}
            >
              {reply.text}
            </p>
          </>
        ) : (
          <>
            <p className="text-reply">
              नमस्ते! दवा का पत्ता या रिपोर्ट कैमरे के सामने रखिए, फिर नीचे बटन दबाकर पूछिए।
            </p>
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="पूछने के उदाहरण">
              {EXAMPLES.map((q) => (
                <li
                  key={q}
                  className="rounded-full border-2 border-[#b84a00]/40 bg-cream-2 px-4 py-1.5 text-[22px] text-[#5a2a00]"
                >
                  {q}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
