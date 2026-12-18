import {
  AddressLookupTableAccount,
  PublicKey,
  SystemProgram,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from "@solana/web3.js";
import { guard } from "@/lib/server/guard";
import { fail, jupPost, rpcUrl } from "@/lib/server/http";
import { feeInfo, feeLamports } from "@/lib/server/fee";
import { isMint } from "@/lib/format";

type Ix = { programId: string; accounts: { pubkey: string; isSigner: boolean; isWritable: boolean }[]; data: string };
type SwapIxs = {
  computeBudgetInstructions: Ix[];
  setupInstructions: Ix[];
  swapInstruction: Ix;
  cleanupInstruction?: Ix | null;
  otherInstructions?: Ix[];
  addressLookupTableAddresses: string[];
};
type Quote = { inputMint: string; outputMint: string; inAmount: string; outAmount: string };

const COMPUTE_BUDGET = "ComputeBudget111111111111111111111111111111";

const toIx = (i: Ix) =>
  new TransactionInstruction({
    programId: new PublicKey(i.programId),
    keys: i.accounts.map((a) => ({ pubkey: new PublicKey(a.pubkey), isSigner: a.isSigner, isWritable: a.isWritable })),
    data: Buffer.from(i.data, "base64"),
  });

async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const r = await fetch(rpcUrl(), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  }).then((x) => x.json());
  if (r.error) throw new Error(r.error.message || "RPC error");
  return r.result as T;
}

/** Builds an unsigned swap transaction for the user's wallet to sign. Nothing is signed or sent here. */
export async function POST(req: Request) {
  const blocked = await guard(req, "swap");
  if (blocked) return blocked;
  let body: { quoteResponse?: Quote & Record<string, unknown>; userPublicKey?: string; maxPriorityLamports?: number };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const { quoteResponse: quote, userPublicKey } = body;
  if (!quote || typeof userPublicKey !== "string" || !isMint(userPublicKey) || !/^\d+$/.test(String(quote.inAmount)) || !/^\d+$/.test(String(quote.outAmount))) {
    return Response.json({ error: "Missing quote or wallet" }, { status: 400 });
  }
  const maxLamports = Math.min(10_000_000, Math.max(0, Math.floor(Number(body.maxPriorityLamports) || 1_000_000)));
  const params = {
    quoteResponse: quote,
    userPublicKey,
    wrapAndUnwrapSol: true,
    dynamicComputeUnitLimit: true,
    dynamicSlippage: false,
    prioritizationFeeLamports: { priorityLevelWithMaxLamports: { maxLamports, priorityLevel: "veryHigh" } },
  };

  const fee = feeInfo();
  const lamports = fee.active ? feeLamports(quote, fee.bps) : BigInt(0);

  try {
    if (lamports === BigInt(0)) {
      const r = await jupPost<{ swapTransaction: string; lastValidBlockHeight: number }>("/swap/v1/swap", params);
      return Response.json({ ...r, feeLamports: "0" }, { headers: { "cache-control": "no-store" } });
    }

    // With a fee: get the swap as instructions and add a SOL transfer to the fee wallet.
    const user = new PublicKey(userPublicKey);
    const [ixs, bh] = await Promise.all([
      jupPost<SwapIxs>("/swap/v1/swap-instructions", params),
      rpc<{ value: { blockhash: string; lastValidBlockHeight: number } }>("getLatestBlockhash", [{ commitment: "confirmed" }]),
    ]);
    if (ixs.otherInstructions?.length) throw new Error("Unsupported route, refresh the quote");

    const budget = ixs.computeBudgetInstructions.map((i) => {
      const ix = toIx(i);
      // SetComputeUnitLimit (tag 2): add headroom for the transfer instruction.
      if (i.programId === COMPUTE_BUDGET && ix.data[0] === 2) {
        const units = ix.data.readUInt32LE(1) + 3000;
        const data = Buffer.alloc(5);
        data[0] = 2;
        data.writeUInt32LE(Math.min(units, 1_400_000), 1);
        return new TransactionInstruction({ programId: ix.programId, keys: [], data });
      }
      return ix;
    });
    const transfer = SystemProgram.transfer({ fromPubkey: user, toPubkey: new PublicKey(fee.wallet!), lamports });
    const instructions = [
      ...budget,
      ...ixs.setupInstructions.map(toIx),
      toIx(ixs.swapInstruction),
      ...(ixs.cleanupInstruction ? [toIx(ixs.cleanupInstruction)] : []),
      transfer,
    ];

    const alts = await rpc<{ value: ({ data: [string, string] } | null)[] }>("getMultipleAccounts", [
      ixs.addressLookupTableAddresses,
      { encoding: "base64" },
    ]);
    const tables = ixs.addressLookupTableAddresses.flatMap((addr, i) => {
      const acc = alts.value[i];
      return acc
        ? [new AddressLookupTableAccount({ key: new PublicKey(addr), state: AddressLookupTableAccount.deserialize(Buffer.from(acc.data[0], "base64")) })]
        : [];
    });

    const msg = new TransactionMessage({ payerKey: user, recentBlockhash: bh.value.blockhash, instructions }).compileToV0Message(tables);
    const tx = new VersionedTransaction(msg);
    let bytes: Uint8Array;
    try {
      bytes = tx.serialize();
    } catch {
      return Response.json({ error: "Route too large, refresh the quote" }, { status: 409 });
    }
    return Response.json(
      { swapTransaction: Buffer.from(bytes).toString("base64"), lastValidBlockHeight: bh.value.lastValidBlockHeight, feeLamports: lamports.toString() },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (e) {
    return fail(e);
  }
}
