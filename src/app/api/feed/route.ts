import { guard } from "@/lib/server/guard";
import { fail, gecko, jup, json } from "@/lib/server/http";
import { fromGecko, fromJup, type GtIncluded, type GtPool, type JupToken } from "@/lib/server/map";
import { gtPools, nativePrice } from "@/lib/server/gt";
import { chainOf } from "@/lib/chains";
import type { Feed, Token } from "@/lib/types";

const IV: Record<string, string> = { m5: "5m", h1: "1h", h6: "6h", h24: "24h" };
const val = <T,>(r: PromiseSettledResult<T>, d: T) => (r.status === "fulfilled" ? r.value : d);

export async function GET(req: Request) {
  const blocked = await guard(req, "data");
  if (blocked) return blocked;
  const u = new URL(req.url).searchParams;
  const iv = IV[u.get("w") || "h1"] || "1h";
  const chain = chainOf(u.get("chain"));
  try {
    let columns: Feed["columns"];
    let results: PromiseSettledResult<unknown>[];
    const priceP = nativePrice(chain.id);

    if (chain.id === "sol") {
      // Solana: Jupiter for new tokens and pump.fun volume, GeckoTerminal for trending.
      const [recent, traded, trending] = (results = await Promise.allSettled([
        jup<JupToken[]>("/tokens/v2/recent", 5),
        jup<JupToken[]>(`/tokens/v2/toptraded/${iv}?limit=100`, 20),
        gecko<{ data: GtPool[]; included?: GtIncluded[] }>(`/networks/solana/trending_pools?include=base_token&duration=${iv}`, 30),
      ])) as [PromiseSettledResult<JupToken[]>, PromiseSettledResult<JupToken[]>, PromiseSettledResult<{ data: GtPool[]; included?: GtIncluded[] }>];
      const gt = val(trending, { data: [] as GtPool[], included: [] as GtIncluded[] });
      const seen = new Set<string>();
      columns = {
        newPairs: val(recent, []).map(fromJup),
        pumpfun: val(traded, [])
          .filter((t) => t.launchpad === "pump.fun" || t.id.endsWith("pump"))
          .map(fromJup),
        trending: gt.data.map((p) => fromGecko(p, gt.included || [], "sol")).filter((t) => !seen.has(t.mint) && !!seen.add(t.mint)),
      };
    } else {
      // Other chains: GeckoTerminal for all three columns.
      const [fresh, vol, trending] = (results = await Promise.allSettled([
        gtPools(chain.id, "new_pools?page=1", 15),
        gtPools(chain.id, "pools?page=1&sort=h24_volume_usd_desc", 60),
        gtPools(chain.id, `trending_pools?duration=${iv}`, 30),
      ])) as PromiseSettledResult<Token[]>[];
      columns = { newPairs: val(fresh, []), pumpfun: val(vol, []), trending: val(trending, []) };
    }

    if (results.every((r) => r.status === "rejected")) throw (results[0] as PromiseRejectedResult).reason;
    const body: Feed = { time: Date.now(), chain: chain.id, nativePrice: await priceP, columns };
    return json(body, 5);
  } catch (e) {
    return fail(e);
  }
}
