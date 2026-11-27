import { config } from "@/lib/config";
import type { NotifyRequest, NotifyResponse } from "@/lib/types";

export const whatsappEnabled = () =>
  !!(config.waToken && config.waPhoneId && config.caregiverPhone);

const g = globalThis as unknown as { __dawabolNotices?: NotifyResponse[] };
const ring = (): NotifyResponse[] => (g.__dawabolNotices ??= []);

function record(n: NotifyResponse): NotifyResponse {
  const r = ring();
  r.push(n);
  while (r.length > 20) r.shift();
  return n;
}

export function recentNotices(since?: string): NotifyResponse[] {
  const all = ring();
  if (!since) return [...all];
  return all.filter((n) => n.at > since);
}

function mask(phone: string): string {
  const d = phone.replace(/\D/g, "");
  if (d.length < 7) return "+" + d.replace(/\d/g, "x");
  const cc = d.length > 10 ? d.slice(0, d.length - 10) : "";
  const local = d.slice(-10);
  const m = `${local.slice(0, 2)}${"x".repeat(local.length - 4)}${local.slice(-2)}`;
  return `+${cc || "91"} ${m}`;
}

async function post(body: unknown): Promise<{ ok: boolean; code?: number }> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 15_000);
  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${config.waPhoneId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.waToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (res.ok) return { ok: true };
    let code: number | undefined;
    try {
      const j = (await res.json()) as { error?: { code?: number } };
      code = j?.error?.code;
    } catch {
      /* ignore */
    }
    console.warn("[dawabol:whatsapp]", "HTTP", res.status, "code", code);
    return { ok: false, code };
  } catch (e) {
    console.warn("[dawabol:whatsapp]", "failed", e instanceof Error ? e.name : "");
    return { ok: false };
  } finally {
    clearTimeout(t);
  }
}

export async function sendCaregiverUpdate(req: NotifyRequest): Promise<NotifyResponse> {
  const at = new Date().toISOString();
  const message = req.message;
  if (!whatsappEnabled()) {
    return record({ sent: false, channel: "simulated", message, at });
  }
  const phone = config.caregiverPhone!;
  const to = phone.replace(/[^\d]/g, "");
  const masked = mask(phone);

  const r = await post({
    messaging_product: "whatsapp",
    to,
    type: "text",
    text: { body: message },
  });
  if (r.ok) return record({ sent: true, channel: "whatsapp", to: masked, message, at });

  if (r.code === 131047 || r.code === 131026) {
    const t = await post({
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: { name: "hello_world", language: { code: "en_US" } },
    });
    if (t.ok) {
      return record({
        sent: true,
        channel: "whatsapp",
        to: masked,
        message,
        at,
        error: "outside 24h window; sent hello_world template instead",
      });
    }
  }
  return record({
    sent: false,
    channel: "simulated",
    to: masked,
    message,
    at,
    error: "whatsapp send failed",
  });
}
