import "server-only";
import { gecko } from "./http";
import { fromGecko, normAddr, type GtIncluded, type GtInfo, type GtPool } from "./map";
import { CHAINS, type ChainId } from "../chains";
import type { Token } from "../types";

type Pools = { data: GtPool[]; included?: GtIncluded[] };

/** Pools under /networks/{network}/{path}, mapped to tokens. */
export function gtPools(chain: ChainId, path: string, revalidate: number): Promise<Token[]> {
  return gtPoolsAt(chain, `/networks/${CHAINS[chain].gt}/${path}`, revalidate);
}

/** Pools from any GeckoTerminal endpoint path (e.g. /search/pools?...), mapped to tokens. */
export async function gtPoolsAt(chain: ChainId, absPath: string, revalidate: number): Promise<Token[]> {
  const sep = absPath.includes("?") ? "&" : "?";
  const r = await gecko<Pools>(`${absPath}${sep}include=base_token`, revalidate);
  const seen = new Set<string>();
  const wrapped = CHAINS[chain].wrapped.toLowerCase();
  return r.data
    .map((p) => fromGecko(p, r.included || [], chain))
    // drop pools whose "base" is the wrapped native coin and duplicate tokens
    .filter((t) => t.mint.toLowerCase() !== wrapped && !seen.has(t.mint) && !!seen.add(t.mint));
}

/** Native coin price in USD (SOL, BNB, ETH, TRX). */
export async function nativePrice(chain: ChainId): Promise<number | null> {
  const c = CHAINS[chain];
  try {
    const r = await gecko<{ data: { attributes: { token_prices: Record<string, string> } } }>(
      `/simple/networks/${c.gt}/token_price/${c.wrapped}`,
      60,
    );
    const v = Object.values(r.data.attributes.token_prices)[0];
    return v ? Number(v) : null;
  } catch {
    return null;
  }
}

/** Best pool for a token (highest liquidity) as a Token, plus the token's info record. */
export async function gtTokenDetail(chain: ChainId, address: string) {
  const net = CHAINS[chain].gt;
  const addr = normAddr(chain, address);
  const [pools, info] = await Promise.allSettled([
    gecko<Pools>(`/networks/${net}/tokens/${addr}/pools?include=base_token&page=1`, 30),
    gecko<{ data: GtInfo }>(`/networks/${net}/tokens/${addr}/info`, 300),
  ]);
  let top: Token | null = null;
  if (pools.status === "fulfilled") {
    const p = pools.value;
    const mine = p.data.filter((x) => normAddr(chain, x.relationships.base_token.data.id.replace(/^[a-z0-9-]+_/, "")) === addr);
    mine.sort((a, b) => Number(b.attributes.reserve_in_usd || 0) - Number(a.attributes.reserve_in_usd || 0));
    if (mine[0]) top = fromGecko(mine[0], p.included || [], chain);
  }
  return { top, info: info.status === "fulfilled" ? info.value.data.attributes : null };
}
