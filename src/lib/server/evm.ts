import "server-only";
import { CHAINS, isChain, type Chain, type ChainId } from "../chains";
import { feeInfo } from "./fee";
import { UpstreamError } from "./http";

/** KyberSwap's placeholder for the chain's native coin (must be lowercase). */
export const NATIVE = "0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee";
/** KyberSwap MetaAggregationRouterV2: the same address on every EVM chain we support. */
export const KYBER_ROUTER = "0x6131b5fae19ea4f9d964eac0408e4408b66337b5";
const KYBER = "https://aggregator-api.kyberswap.com";
const CLIENT = "rugger";

export const isEvmAddr = (s: string | null | undefined): s is string => !!s && /^0x[0-9a-fA-F]{40}$/.test(s);

export function evmChain(id: string | null): Chain | null {
  if (!isChain(id)) return null;
  const c = CHAINS[id as ChainId];
  return c.family === "evm" ? c : null;
}

export function evmRpcUrl(c: Chain): string {
  const env = { bsc: process.env.BSC_RPC_URL, base: process.env.BASE_RPC_URL, eth: process.env.ETH_RPC_URL }[c.id as "bsc" | "base" | "eth"];
  return env || c.rpc!;
}

/**
 * EVM swap fee: FEE_BPS (shared with Solana) paid to EVM_FEE_WALLET, collected by the KyberSwap
 * router in the same transaction. Buys pay it from the native coin spent; sells from the native coin received.
 */
export function evmFee(): { bps: number; wallet: string | null; active: boolean } {
  const { bps } = feeInfo();
  const w = process.env.EVM_FEE_WALLET?.trim();
  const wallet = isEvmAddr(w) ? w.toLowerCase() : null;
  return { bps, wallet, active: !!wallet && bps > 0 };
}

export type ExtraFee = { feeAmount: string; chargeFeeBy: string; isInBps: boolean; feeReceiver: string };

/** The fee the server requires for a swap; the browser cannot change it. */
export function requiredFee(tokenIn: string): ExtraFee {
  const f = evmFee();
  if (!f.active) return { feeAmount: "", chargeFeeBy: "", isInBps: false, feeReceiver: "" };
  const buy = tokenIn.toLowerCase() === NATIVE;
  return { feeAmount: String(f.bps), chargeFeeBy: buy ? "currency_in" : "currency_out", isInBps: true, feeReceiver: f.wallet! };
}

export async function kyber<T>(c: Chain, path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${KYBER}/${c.kyber}/api/v1${path}`, {
    ...init,
    headers: { "x-client-id": CLIENT, accept: "application/json", ...(init?.body ? { "content-type": "application/json" } : {}) },
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  const d = (await res.json().catch(() => null)) as { code?: number; message?: string; data?: T } | null;
  if (!res.ok || !d || d.code !== 0 || !d.data) {
    const msg = d?.message || `KyberSwap error ${res.status}`;
    throw new UpstreamError(res.status >= 500 ? 502 : 400, /route not found|no route/i.test(msg) ? "No route for this trade. Try a different amount." : msg);
  }
  return d.data;
}
