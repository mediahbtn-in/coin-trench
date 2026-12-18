import type { ChainId } from "./chains";

export type Window = "m5" | "h1" | "h6" | "h24";
export const WINDOWS: { id: Window; label: string }[] = [
  { id: "m5", label: "5m" },
  { id: "h1", label: "1h" },
  { id: "h6", label: "6h" },
  { id: "h24", label: "24h" },
];

export type Stats = {
  change: number | null;
  vol: number | null;
  buys: number | null;
  sells: number | null;
  traders: number | null;
};

export type Token = {
  /** Missing on tokens saved before multi-chain support: treat as "sol". */
  chain?: ChainId;
  mint: string;
  symbol: string;
  name: string;
  img: string | null;
  dec: number;
  price: number | null;
  mc: number | null;
  fdvOnly?: boolean;
  liq: number | null;
  holders: number | null;
  created: number | null; // ms
  launchpad?: string | null;
  pool?: string | null;
  dex?: string | null;
  stats: Partial<Record<Window, Stats>>;
};

export type Feed = {
  time: number;
  chain: ChainId;
  nativePrice: number | null;
  columns: { newPairs: Token[]; pumpfun: Token[]; trending: Token[] };
};

export type TokenDetail = Token & {
  supply: number | null;
  twitter?: string | null;
  website?: string | null;
  telegram?: string | null;
  dev?: string | null;
  tokenProgram?: string | null;
  gtScore?: number | null;
  audit: {
    mintDisabled: boolean | null;
    freezeDisabled: boolean | null;
    topHolders: number | null;
  };
};

export type Candle = { time: number; open: number; high: number; low: number; close: number; volume: number };

export type Trade = {
  time: number;
  kind: "buy" | "sell";
  price: number;
  amount: number; // base token amount
  usd: number;
  maker: string;
  tx: string;
};
