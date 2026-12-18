import "server-only";
import { PublicKey } from "@solana/web3.js";
import { SOL_MINT } from "../config";
import { rpcUrl } from "./http";

/**
 * Solana platform fee, charged through Jupiter's own fee support (platformFeeBps + feeAccount), so every swap is a
 * standard Jupiter transaction with no extra transfer added.
 *
 * The fee account is FEE_WALLET's wrapped SOL (wSOL) token account. Because its mint is SOL, Jupiter takes the fee in
 * SOL on both sides: from the SOL spent on buys and from the SOL received on sells. The account has to exist once
 * (about 0.002 SOL rent); /fees creates it. Until it exists, swaps run without a fee. FEE_BPS: 100 = 1%.
 */
export type FeeInfo = { bps: number; wallet: string | null; account: string | null; ready: boolean; active: boolean };

const TOKEN_PROGRAM = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
export const ATA_PROGRAM = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
export const WSOL = new PublicKey(SOL_MINT);

export function feeBps(): number {
  const n = Math.floor(Number(process.env.FEE_BPS ?? 100));
  return Number.isFinite(n) ? Math.min(Math.max(n, 0), 500) : 100;
}

export function feeWallet(): PublicKey | null {
  try {
    const w = process.env.FEE_WALLET?.trim();
    return w ? new PublicKey(w) : null;
  } catch {
    return null;
  }
}

export const wsolAccountFor = (owner: PublicKey) =>
  PublicKey.findProgramAddressSync([owner.toBuffer(), TOKEN_PROGRAM.toBuffer(), WSOL.toBuffer()], ATA_PROGRAM)[0];

// Existence check, cached per server instance: found stays found; missing is rechecked every 20 s.
let cache: { account: string; ready: boolean; at: number } | null = null;

async function accountReady(account: PublicKey): Promise<boolean> {
  const key = account.toBase58();
  if (cache?.account === key && (cache.ready || Date.now() - cache.at < 20_000)) return cache.ready;
  try {
    const r = await fetch(rpcUrl(), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getAccountInfo", params: [key, { encoding: "base64", commitment: "confirmed" }] }),
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    }).then((x) => x.json());
    if (r.error) return cache?.account === key ? cache.ready : false;
    const v = r.result?.value as { owner: string } | null;
    const ready = !!v && v.owner === TOKEN_PROGRAM.toBase58();
    cache = { account: key, ready, at: Date.now() };
    return ready;
  } catch {
    return cache?.account === key ? cache.ready : false;
  }
}

export async function feeInfo(): Promise<FeeInfo> {
  const bps = feeBps();
  const w = feeWallet();
  if (!w) return { bps, wallet: null, account: null, ready: false, active: false };
  const account = wsolAccountFor(w);
  const ready = await accountReady(account);
  return { bps, wallet: w.toBase58(), account: account.toBase58(), ready, active: ready && bps > 0 };
}
