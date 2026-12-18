import "server-only";

const JUP_BASE = process.env.JUPITER_API_KEY ? "https://api.jup.ag" : "https://lite-api.jup.ag";
const GT_BASE = process.env.COINGECKO_PRO_API_KEY
  ? "https://pro-api.coingecko.com/api/v3/onchain"
  : "https://api.geckoterminal.com/api/v2";

export class UpstreamError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function get<T>(url: string, headers: Record<string, string>, revalidate: number): Promise<T> {
  const res = await fetch(url, {
    headers: { accept: "application/json", ...headers },
    next: { revalidate },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new UpstreamError(res.status, `${new URL(url).host} ${res.status}`);
  return res.json() as Promise<T>;
}

export function jup<T>(path: string, revalidate = 10): Promise<T> {
  const h: Record<string, string> = {};
  if (process.env.JUPITER_API_KEY) h["x-api-key"] = process.env.JUPITER_API_KEY;
  return get<T>(JUP_BASE + path, h, revalidate);
}

export async function jupPost<T>(path: string, body: unknown): Promise<T> {
  const h: Record<string, string> = { "content-type": "application/json" };
  if (process.env.JUPITER_API_KEY) h["x-api-key"] = process.env.JUPITER_API_KEY;
  const res = await fetch(JUP_BASE + path, {
    method: "POST",
    headers: h,
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new UpstreamError(res.status, (data as { error?: string }).error || `Jupiter ${res.status}`);
  return data as T;
}

export function gecko<T>(path: string, revalidate = 15): Promise<T> {
  const h: Record<string, string> = {};
  if (process.env.COINGECKO_PRO_API_KEY) h["x-cg-pro-api-key"] = process.env.COINGECKO_PRO_API_KEY;
  return get<T>(GT_BASE + path, h, revalidate);
}

export const rpcUrl = () => process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";

export function json(data: unknown, maxAge: number, status = 200) {
  return Response.json(data, {
    status,
    headers: { "cache-control": `public, s-maxage=${maxAge}, stale-while-revalidate=${maxAge * 4}` },
  });
}

export function fail(e: unknown) {
  const status = e instanceof UpstreamError ? (e.status === 429 ? 429 : e.status === 400 ? 400 : 502) : 500;
  const message = e instanceof Error ? e.message : "Unexpected error";
  return Response.json({ error: message }, { status, headers: { "cache-control": "no-store" } });
}
