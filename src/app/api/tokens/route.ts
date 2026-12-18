import { guard } from "@/lib/server/guard";
import { fail, gecko, jup, json } from "@/lib/server/http";
import { fromJup, normAddr, type JupToken } from "@/lib/server/map";
import { chainOf, isAddress } from "@/lib/chains";
import type { Token } from "@/lib/types";

type GtMulti = {
  data: {
    attributes: {
      address: string;
      name: string;
      symbol: string;
      decimals: number;
      image_url: string | null;
      price_usd: string | null;
      fdv_usd: string | null;
      market_cap_usd: string | null;
      total_reserve_in_usd: string | null;
      volume_usd?: { h24?: string | null };
    };
  }[];
};
const n = (s: string | null | undefined) => (s == null ? null : Number(s));

/** Batch lookup for watchlist, recent, compare, alerts and native prices. */
export async function GET(req: Request) {
  const blocked = await guard(req, "data");
  if (blocked) return blocked;
  const u = new URL(req.url).searchParams;
  const chain = chainOf(u.get("chain"));
  const mints = [...new Set((u.get("mints") || "").split(",").filter((m) => isAddress(chain.id, m)).map((m) => normAddr(chain.id, m)))].slice(0, chain.id === "sol" ? 100 : 30);
  if (!mints.length) return json([], 60);
  try {
    if (chain.id === "sol") {
      const r = await jup<JupToken[]>(`/tokens/v2/search?query=${mints.sort().join(",")}`, 10);
      return json(r.map(fromJup), 10);
    }
    const r = await gecko<GtMulti>(`/networks/${chain.gt}/tokens/multi/${mints.sort().join(",")}`, 20);
    const list: Token[] = r.data.map(({ attributes: a }) => ({
      chain: chain.id,
      mint: a.address,
      symbol: a.symbol,
      name: a.name,
      img: a.image_url && !a.image_url.includes("missing") ? a.image_url : null,
      dec: a.decimals,
      price: n(a.price_usd),
      mc: n(a.market_cap_usd) ?? n(a.fdv_usd),
      fdvOnly: a.market_cap_usd == null,
      liq: n(a.total_reserve_in_usd),
      holders: null,
      created: null,
      // Only 24h volume is available here; other stats keep their last saved values.
      stats: { h24: { change: null, vol: n(a.volume_usd?.h24), buys: null, sells: null, traders: null } },
    }));
    return json(list, 20);
  } catch (e) {
    return fail(e);
  }
}
