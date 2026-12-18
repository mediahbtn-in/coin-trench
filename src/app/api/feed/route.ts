import { fail, gecko, jup, json } from "@/lib/server/http";
import { guard } from "@/lib/server/guard";
import { fromGecko, fromJup, type GtIncluded, type GtPool, type JupToken } from "@/lib/server/map";
import type { Feed, Token } from "@/lib/types";

const JUP_W: Record<string, string> = { m5: "5m", h1: "1h", h6: "6h", h24: "24h" };

export async function GET(req: Request) {
  const blocked = await guard(req, "data");
  if (blocked) return blocked;
  const w = new URL(req.url).searchParams.get("w") || "h1";
  const iv = JUP_W[w] || "1h";
  try {
    const [recent, traded, trending] = await Promise.allSettled([
      jup<JupToken[]>("/tokens/v2/recent", 5),
      jup<JupToken[]>(`/tokens/v2/toptraded/${iv}?limit=100`, 20),
      gecko<{ data: GtPool[]; included?: GtIncluded[] }>(
        `/networks/solana/trending_pools?include=base_token&duration=${iv}`,
        30,
      ),
    ]);
    const val = <T,>(r: PromiseSettledResult<T>, d: T) => (r.status === "fulfilled" ? r.value : d);

    const newPairs: Token[] = val(recent, []).map(fromJup);
    const pumpfun: Token[] = val(traded, [])
      .filter((t) => t.launchpad === "pump.fun" || t.id.endsWith("pump"))
      .map(fromJup);
    const gt = val(trending, { data: [] as GtPool[], included: [] as GtIncluded[] });
    const seen = new Set<string>();
    const trend: Token[] = gt.data
      .map((p) => fromGecko(p, gt.included || []))
      .filter((t) => !seen.has(t.mint) && seen.add(t.mint));

    if (recent.status === "rejected" && traded.status === "rejected" && trending.status === "rejected") {
      throw recent.reason;
    }
    const body: Feed = { time: Date.now(), columns: { newPairs, pumpfun, trending: trend } };
    return json(body, 5);
  } catch (e) {
    return fail(e);
  }
}
