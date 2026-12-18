import { fail, jupPost } from "@/lib/server/http";
import { guard } from "@/lib/server/guard";
import { isMint } from "@/lib/format";

/** Builds an unsigned swap transaction for the user's wallet to sign. Nothing is signed or sent here. */
export async function POST(req: Request) {
  const blocked = await guard(req, "swap");
  if (blocked) return blocked;
  let body: { quoteResponse?: Record<string, unknown>; userPublicKey?: string; maxPriorityLamports?: number };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const { quoteResponse, userPublicKey } = body;
  if (!quoteResponse || typeof userPublicKey !== "string" || !isMint(userPublicKey)) {
    return Response.json({ error: "Missing quote or wallet" }, { status: 400 });
  }
  const maxLamports = Math.min(10_000_000, Math.max(0, Math.floor(Number(body.maxPriorityLamports) || 1_000_000)));
  try {
    const r = await jupPost<{ swapTransaction: string; lastValidBlockHeight: number }>("/swap/v1/swap", {
      quoteResponse,
      userPublicKey,
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true,
      dynamicSlippage: false,
      prioritizationFeeLamports: { priorityLevelWithMaxLamports: { maxLamports, priorityLevel: "veryHigh" } },
    });
    return Response.json(r, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return fail(e);
  }
}
