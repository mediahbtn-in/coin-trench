import "server-only";

/**
 * Abuse protection for the /api routes.
 *
 * - Rate limits per visitor IP. Uses Upstash Redis when UPSTASH_REDIS_REST_URL and
 *   UPSTASH_REDIS_REST_TOKEN are set (shared across all serverless instances); otherwise falls back
 *   to an in-memory counter per instance, which is weaker but better than nothing.
 * - Same-origin check for the routes that spend your RPC / Jupiter quota, so other websites
 *   cannot use your backend from their visitors' browsers.
 */

type Bucket = "rpc" | "swap" | "quote" | "data";
const LIMITS: Record<Bucket, { max: number; windowSec: number }> = {
  rpc: { max: 60, windowSec: 60 },
  swap: { max: 12, windowSec: 60 },
  quote: { max: 40, windowSec: 60 },
  data: { max: 240, windowSec: 60 },
};

export function clientIp(req: Request): string {
  const h = req.headers;
  return (
    h.get("x-real-ip") ||
    h.get("x-forwarded-for")?.split(",")[0].trim() ||
    h.get("cf-connecting-ip") ||
    "unknown"
  );
}

const memory = new Map<string, { n: number; reset: number }>();

async function hit(key: string, windowSec: number): Promise<number> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    try {
      const res = await fetch(`${url.replace(/\/$/, "")}/pipeline`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify([
          ["INCR", key],
          ["EXPIRE", key, String(windowSec)],
        ]),
        cache: "no-store",
        signal: AbortSignal.timeout(1500),
      });
      const data = (await res.json()) as { result?: number }[];
      const n = Number(data?.[0]?.result);
      if (Number.isFinite(n)) return n;
    } catch {
      // Redis down: fall through to memory so the site keeps working.
    }
  }
  const now = Date.now();
  const e = memory.get(key);
  if (!e || e.reset < now) {
    memory.set(key, { n: 1, reset: now + windowSec * 1000 });
    if (memory.size > 5000) for (const [k, v] of memory) if (v.reset < now) memory.delete(k);
    return 1;
  }
  return ++e.n;
}

/** Returns a 429 Response when the visitor is over the limit, otherwise null. */
export async function rateLimit(req: Request, bucket: Bucket): Promise<Response | null> {
  const { max, windowSec } = LIMITS[bucket];
  const slot = Math.floor(Date.now() / 1000 / windowSec);
  const n = await hit(`rl:${bucket}:${clientIp(req)}:${slot}`, windowSec);
  if (n <= max) return null;
  return Response.json(
    { error: "Too many requests. Please slow down." },
    { status: 429, headers: { "retry-after": String(windowSec), "cache-control": "no-store" } },
  );
}

/** Rejects browser requests coming from another website. Requests without Origin/Referer (curl, server) pass. */
export function sameOrigin(req: Request): Response | null {
  const src = req.headers.get("origin") || req.headers.get("referer");
  if (!src) return null;
  let host: string;
  try {
    host = new URL(src).host;
  } catch {
    return forbidden();
  }
  const allowed = new Set(
    [req.headers.get("x-forwarded-host"), req.headers.get("host"), ...(process.env.ALLOWED_ORIGINS || "").split(",")]
      .map((h) => h?.trim().replace(/^https?:\/\//, "").replace(/\/$/, ""))
      .filter(Boolean) as string[],
  );
  return allowed.has(host) ? null : forbidden();
}

const forbidden = () => Response.json({ error: "Forbidden origin" }, { status: 403, headers: { "cache-control": "no-store" } });

/** Convenience: origin check plus rate limit. */
export async function guard(req: Request, bucket: Bucket): Promise<Response | null> {
  return sameOrigin(req) || (await rateLimit(req, bucket));
}
