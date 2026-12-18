import { PublicKey, SystemProgram, TransactionInstruction, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import { guard } from "@/lib/server/guard";
import { rpcUrl } from "@/lib/server/http";
import { ATA_PROGRAM, WSOL, feeWallet, wsolAccountFor } from "@/lib/server/fee";

const TOKEN_PROGRAM = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");

/**
 * One-time setup: an unsigned transaction that creates FEE_WALLET's wrapped SOL account (about 0.002 SOL rent,
 * paid by the fee wallet itself). Only the fee wallet can request it.
 */
export async function POST(req: Request) {
  const blocked = await guard(req, "swap");
  if (blocked) return blocked;
  const owner = feeWallet();
  if (!owner) return Response.json({ error: "FEE_WALLET is not set" }, { status: 400 });
  let payer: string | undefined;
  try {
    payer = (await req.json()).payer;
  } catch {}
  if (payer !== owner.toBase58()) return Response.json({ error: "Connect the fee wallet itself to run the setup" }, { status: 403 });
  const account = wsolAccountFor(owner);
  // CreateIdempotent (instruction 1): does nothing if the account already exists.
  const create = new TransactionInstruction({
    programId: ATA_PROGRAM,
    keys: [
      { pubkey: owner, isSigner: true, isWritable: true },
      { pubkey: account, isSigner: false, isWritable: true },
      { pubkey: owner, isSigner: false, isWritable: false },
      { pubkey: WSOL, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      { pubkey: TOKEN_PROGRAM, isSigner: false, isWritable: false },
    ],
    data: Buffer.from([1]),
  });
  try {
    const r = await fetch(rpcUrl(), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getLatestBlockhash", params: [{ commitment: "confirmed" }] }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    }).then((x) => x.json());
    const blockhash = r.result?.value?.blockhash as string | undefined;
    if (!blockhash) throw new Error("RPC unavailable");
    const msg = new TransactionMessage({ payerKey: owner, recentBlockhash: blockhash, instructions: [create] }).compileToV0Message();
    const tx = Buffer.from(new VersionedTransaction(msg).serialize()).toString("base64");
    return Response.json({ transaction: tx, account: account.toBase58() }, { headers: { "cache-control": "no-store" } });
  } catch {
    return Response.json({ error: "Solana RPC unavailable, try again" }, { status: 502 });
  }
}
