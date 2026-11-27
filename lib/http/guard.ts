/** Tiny request guards: same-origin check + in-memory sliding-window rate limit. */

export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // curl / server-to-server
  try {
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    return !!host && new URL(origin).host === host;
  } catch {
    return false;
  }
}

const g = globalThis as unknown as { __dawabolRate?: Map<string, number[]> };

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const m: Map<string, number[]> = (g.__dawabolRate ??= new Map<string, number[]>());
  const now = Date.now();
  const hits = (m.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) {
    m.set(key, hits);
    return false;
  }
  hits.push(now);
  m.set(key, hits);
  if (m.size > 2000) {
    for (const [k, v] of m) {
      if (!v.length || now - v[v.length - 1] > windowMs) m.delete(k);
    }
  }
  return true;
}

export function clientKey(req: Request): string {
  const xf = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return xf || req.headers.get("x-real-ip")?.trim() || "local";
}

export const forbidden = (): Response =>
  new Response(JSON.stringify({ error: "forbidden" }), {
    status: 403,
    headers: { "content-type": "application/json" },
  });
