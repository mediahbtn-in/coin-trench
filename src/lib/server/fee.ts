import "server-only";
import { PublicKey } from "@solana/web3.js";
import { SOL_MINT } from "../config";

/**
 * Platform fee: a plain SOL transfer to FEE_WALLET added to every swap transaction.
 * Buys pay FEE_BPS of the SOL spent; sells pay FEE_BPS of the SOL received (quoted amount).
 * No token account or on-chain setup is needed. FEE_BPS: 100 = 1%.
 */
export type FeeInfo = { bps: number; wallet: string | null; active: boolean };

export function feeInfo(): FeeInfo {
  const n = Math.floor(Number(process.env.FEE_BPS ?? 100));
  const bps = Number.isFinite(n) ? Math.min(Math.max(n, 0), 500) : 100;
  let wallet: string | null = null;
  try {
    const w = process.env.FEE_WALLET?.trim();
    if (w) wallet = new PublicKey(w).toBase58();
  } catch {
    wallet = null;
  }
  return { bps, wallet, active: !!wallet && bps > 0 };
}

/** Fee in lamports for a quote: share of SOL spent (buy) or SOL received (sell). */
export function feeLamports(q: { inputMint: string; outputMint: string; inAmount: string; outAmount: string }, bps: number): bigint {
  if (q.inputMint === SOL_MINT) return (BigInt(q.inAmount) * BigInt(bps)) / BigInt(10000);
  if (q.outputMint === SOL_MINT) return (BigInt(q.outAmount) * BigInt(bps)) / BigInt(10000);
  return BigInt(0);
}
