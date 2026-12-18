import { guard } from "@/lib/server/guard";
import { fail, jupPost } from "@/lib/server/http";
import { feeInfo } from "@/lib/server/fee";
import { isMint } from "@/lib/format";

type Quote = { inputMint: string; outputMint: string; inAmount: string; outAmount: string; platformFee?: { feeBps?: number } | null };

/**
 * Builds an unsigned swap transaction for the user's wallet to sign. Nothing is signed or sent here.
 * With a fee, Jupiter builds it with our fee account, so the transaction is a standard Jupiter swap.
 */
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
  const fee = await feeInfo();
  // The quote comes back from the browser, so check it still carries the fee (and nothing else).
  const quotedBps = Number(quote.platformFee?.feeBps ?? 0);
  if (quotedBps !== (fee.active ? fee.bps : 0)) {
    return Response.json({ error: "Quote expired, refresh and try again" }, { status: 409 });
  }
  const maxLamports = Math.min(10_000_000, Math.max(0, Math.floor(Number(body.maxPriorityLamports) || 1_000_000)));
  try {
    const r = await jupPost<{ swapTransaction: string; lastValidBlockHeight: number }>("/swap/v1/swap", {
      quoteResponse: quote,
      userPublicKey,
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true,
      dynamicSlippage: false,
      prioritizationFeeLamports: { priorityLevelWithMaxLamports: { maxLamports, priorityLevel: "veryHigh" } },
      ...(fee.active ? { feeAccount: fee.account } : {}),
    });
    return Response.json(r, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return fail(e);
  }
}
