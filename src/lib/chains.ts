export type ChainId = "sol" | "bsc" | "base" | "eth" | "tron";
export type Family = "solana" | "evm" | "tron";

export type Chain = {
  id: ChainId;
  name: string;
  short: string;
  family: Family;
  /** GeckoTerminal network id */
  gt: string;
  native: string;
  nativeDecimals: number;
  /** Wrapped native token, used for the native price. */
  wrapped: string;
  color: string;
  /** EVM only */
  chainId?: number;
  kyber?: string;
  rpc?: string;
  /** Trust Wallet coin id for its deep link */
  trustCoin: number;
  explorer: { name: string; token: (a: string) => string; tx: (h: string) => string; address: (a: string) => string };
  /** Middle column */
  volTitle: string;
  buyPresets: number[];
};

const ethLike = (base: string) => ({
  token: (a: string) => `${base}/token/${a}`,
  tx: (h: string) => `${base}/tx/${h}`,
  address: (a: string) => `${base}/address/${a}`,
});

export const CHAINS: Record<ChainId, Chain> = {
  sol: {
    id: "sol",
    name: "Solana",
    short: "SOL",
    family: "solana",
    gt: "solana",
    native: "SOL",
    nativeDecimals: 9,
    wrapped: "So11111111111111111111111111111111111111112",
    color: "#14f195",
    trustCoin: 501,
    explorer: {
      name: "Solscan",
      token: (a) => `https://solscan.io/token/${a}`,
      tx: (h) => `https://solscan.io/tx/${h}`,
      address: (a) => `https://solscan.io/account/${a}`,
    },
    volTitle: "Pump.fun Vol",
    buyPresets: [0.01, 0.1, 0.5, 1],
  },
  bsc: {
    id: "bsc",
    name: "BNB Chain",
    short: "BNB",
    family: "evm",
    gt: "bsc",
    native: "BNB",
    nativeDecimals: 18,
    wrapped: "0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c",
    color: "#f0b90b",
    chainId: 56,
    kyber: "bsc",
    rpc: "https://bsc-dataseed.bnbchain.org",
    trustCoin: 20000714,
    explorer: { name: "BscScan", ...ethLike("https://bscscan.com") },
    volTitle: "Top Volume",
    buyPresets: [0.01, 0.05, 0.1, 0.5],
  },
  base: {
    id: "base",
    name: "Base",
    short: "BASE",
    family: "evm",
    gt: "base",
    native: "ETH",
    nativeDecimals: 18,
    wrapped: "0x4200000000000000000000000000000000000006",
    color: "#0052ff",
    chainId: 8453,
    kyber: "base",
    rpc: "https://mainnet.base.org",
    trustCoin: 8453,
    explorer: { name: "BaseScan", ...ethLike("https://basescan.org") },
    volTitle: "Top Volume",
    buyPresets: [0.001, 0.005, 0.01, 0.05],
  },
  eth: {
    id: "eth",
    name: "Ethereum",
    short: "ETH",
    family: "evm",
    gt: "eth",
    native: "ETH",
    nativeDecimals: 18,
    wrapped: "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2",
    color: "#8a92b2",
    chainId: 1,
    kyber: "ethereum",
    rpc: "https://ethereum-rpc.publicnode.com",
    trustCoin: 60,
    explorer: { name: "Etherscan", ...ethLike("https://etherscan.io") },
    volTitle: "Top Volume",
    buyPresets: [0.005, 0.01, 0.05, 0.1],
  },
  tron: {
    id: "tron",
    name: "Tron",
    short: "TRX",
    family: "tron",
    gt: "tron",
    native: "TRX",
    nativeDecimals: 6,
    wrapped: "TNUC9Qb1rRpS5CbWLmNMxXBjyFoydXjWFR",
    color: "#ff060a",
    trustCoin: 195,
    explorer: {
      name: "Tronscan",
      token: (a) => `https://tronscan.org/#/token20/${a}`,
      tx: (h) => `https://tronscan.org/#/transaction/${h}`,
      address: (a) => `https://tronscan.org/#/address/${a}`,
    },
    volTitle: "Top Volume",
    buyPresets: [10, 50, 100, 500],
  },
};

export const CHAIN_LIST = Object.values(CHAINS);
export const isChain = (s: string | null | undefined): s is ChainId => !!s && s in CHAINS;
export const chainOf = (s: string | null | undefined): Chain => CHAINS[isChain(s) ? s : "sol"];

export function isAddress(chain: ChainId, s: string): boolean {
  const v = s.trim();
  const fam = CHAINS[chain].family;
  if (fam === "evm") return /^0x[0-9a-fA-F]{40}$/.test(v);
  if (fam === "tron") return /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(v);
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v);
}

/** Guess the chain family from an address someone pasted. */
export function guessChains(s: string): ChainId[] {
  return (Object.keys(CHAINS) as ChainId[]).filter((c) => isAddress(c, s));
}

export const tokenHref = (t: { mint: string; chain?: ChainId }) =>
  `/token/${t.mint}${t.chain && t.chain !== "sol" ? `?c=${t.chain}` : ""}`;
