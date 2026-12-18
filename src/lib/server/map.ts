import "server-only";
import type { Stats, Token, TokenDetail, Window } from "../types";
import type { ChainId } from "../chains";

/* ---------- Jupiter tokens v2 ---------- */
type JupStats = {
  priceChange?: number;
  buyVolume?: number;
  sellVolume?: number;
  numBuys?: number;
  numSells?: number;
  numTraders?: number;
};
export type JupToken = {
  id: string;
  name: string;
  symbol: string;
  icon?: string;
  decimals: number;
  twitter?: string;
  website?: string;
  telegram?: string;
  dev?: string;
  totalSupply?: number;
  circSupply?: number;
  tokenProgram?: string;
  launchpad?: string;
  graduatedPool?: string;
  holderCount?: number;
  fdv?: number;
  mcap?: number;
  usdPrice?: number;
  liquidity?: number;
  firstPool?: { id: string; createdAt: string };
  createdAt?: string;
  audit?: { mintAuthorityDisabled?: boolean; freezeAuthorityDisabled?: boolean; topHoldersPercentage?: number };
  stats5m?: JupStats;
  stats1h?: JupStats;
  stats6h?: JupStats;
  stats24h?: JupStats;
};

const jStats = (s?: JupStats): Stats | undefined =>
  s && {
    change: s.priceChange ?? null,
    vol: s.buyVolume != null || s.sellVolume != null ? (s.buyVolume || 0) + (s.sellVolume || 0) : null,
    buys: s.numBuys ?? null,
    sells: s.numSells ?? null,
    traders: s.numTraders ?? null,
  };

export function fromJup(t: JupToken): Token {
  const created = t.firstPool?.createdAt || t.createdAt;
  return {
    chain: "sol",
    mint: t.id,
    symbol: (t.symbol || "").trim(),
    name: (t.name || "").trim(),
    img: t.icon || null,
    dec: t.decimals,
    price: t.usdPrice ?? null,
    mc: t.mcap ?? t.fdv ?? null,
    fdvOnly: t.mcap == null && t.fdv != null,
    liq: t.liquidity ?? null,
    holders: t.holderCount ?? null,
    created: created ? Date.parse(created) : null,
    launchpad: t.launchpad || null,
    pool: t.graduatedPool || null,
    stats: { m5: jStats(t.stats5m), h1: jStats(t.stats1h), h6: jStats(t.stats6h), h24: jStats(t.stats24h) },
  };
}

export function detailFromJup(t: JupToken): TokenDetail {
  return {
    ...fromJup(t),
    supply: t.circSupply ?? t.totalSupply ?? null,
    twitter: t.twitter || null,
    website: t.website || null,
    telegram: t.telegram || null,
    dev: t.dev || null,
    tokenProgram: t.tokenProgram || null,
    audit: {
      mintDisabled: t.audit?.mintAuthorityDisabled ?? null,
      freezeDisabled: t.audit?.freezeAuthorityDisabled ?? null,
      topHolders: t.audit?.topHoldersPercentage ?? null,
    },
  };
}

/* ---------- GeckoTerminal pools ---------- */
type GtTx = { buys: number; sells: number; unique_traders?: number; buyers?: number; sellers?: number };
export type GtPool = {
  id: string;
  attributes: {
    address: string;
    name: string;
    base_token_price_usd: string | null;
    pool_created_at: string | null;
    fdv_usd: string | null;
    market_cap_usd: string | null;
    reserve_in_usd: string | null;
    price_change_percentage: Record<string, string | null>;
    transactions: Record<string, GtTx>;
    volume_usd: Record<string, string | null>;
  };
  relationships: {
    base_token: { data: { id: string } };
    dex?: { data: { id: string } };
  };
};
export type GtIncluded = {
  id: string;
  type: string;
  attributes: { address: string; name: string; symbol: string; decimals: number; image_url: string | null };
};

const f = (s: string | null | undefined) => (s == null || s === "" ? null : Number(s));

export function fromGecko(p: GtPool, included: GtIncluded[], chain: ChainId = "sol"): Token {
  const a = p.attributes;
  const baseId = p.relationships.base_token.data.id;
  const base = included.find((i) => i.id === baseId)?.attributes;
  const mint = base?.address || baseId.replace(/^[a-z0-9-]+_/, "");
  const stats: Partial<Record<Window, Stats>> = {};
  for (const w of ["m5", "h1", "h6", "h24"] as Window[]) {
    const tx = a.transactions?.[w];
    stats[w] = {
      change: f(a.price_change_percentage?.[w]),
      vol: f(a.volume_usd?.[w]),
      buys: tx?.buys ?? null,
      sells: tx?.sells ?? null,
      traders: tx?.unique_traders ?? (tx ? (tx.buyers || 0) + (tx.sellers || 0) : null),
    };
  }
  const img = base?.image_url && !base.image_url.includes("missing") ? base.image_url : null;
  return {
    chain,
    mint,
    symbol: base?.symbol || a.name.split(" / ")[0],
    name: base?.name || a.name,
    img,
    dec: base?.decimals ?? 6,
    price: f(a.base_token_price_usd),
    mc: f(a.market_cap_usd) ?? f(a.fdv_usd),
    fdvOnly: a.market_cap_usd == null,
    liq: f(a.reserve_in_usd),
    holders: null,
    created: a.pool_created_at ? Date.parse(a.pool_created_at) : null,
    pool: a.address,
    dex: p.relationships.dex?.data.id || null,
    stats,
  };
}

/* ---------- GeckoTerminal token info (holders, socials, score) ---------- */
export type GtInfo = {
  attributes: {
    websites?: string[];
    twitter_handle?: string | null;
    telegram_handle?: string | null;
    gt_score?: number | null;
    image_url?: string | null;
    holders?: { count?: number | null; distribution_percentage?: { top_10?: string | null } } | null;
    mint_authority?: string | null;
    freeze_authority?: string | null;
  };
};

/** Lowercase EVM addresses so lookups and URLs are consistent. */
export const normAddr = (chain: ChainId, a: string) => (chain === "bsc" || chain === "base" || chain === "eth" ? a.toLowerCase() : a);
