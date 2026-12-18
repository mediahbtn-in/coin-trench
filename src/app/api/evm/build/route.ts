import { guard } from "@/lib/server/guard";
import { fail } from "@/lib/server/http";
import { KYBER_ROUTER, NATIVE, evmChain, isEvmAddr, kyber, requiredFee } from "@/lib/server/evm";

type Built = { data: string; routerAddress: string; transactionValue: string; amountIn: string; amountOut: string; gas: string };

/** POST { chain, routeSummary, sender, slippageBps } -> transaction to sign. */
export async function POST(req: Request) {
  const blocked = await guard(req, "swap");
  if (blocked) return blocked;
  let b: { chain?: string; routeSummary?: Record<string, unknown>; sender?: string; slippageBps?: number };
  try {
    b = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const c = evmChain(b.chain || null);
  const rs = b.routeSummary;
  if (!c || !rs || typeof rs !== "object" || !isEvmAddr(b.sender)) return Response.json({ error: "Invalid swap request" }, { status: 400 });
  const tokenIn = String(rs.tokenIn || "").toLowerCase();
  const tokenOut = String(rs.tokenOut || "").toLowerCase();
  if (!isEvmAddr(tokenIn) || !isEvmAddr(tokenOut) || (tokenIn !== NATIVE && tokenOut !== NATIVE)) {
    return Response.json({ error: "Only native coin pairs are supported" }, { status: 400 });
  }
  // KyberSwap does not bind the fee to the route, so the server writes it in: the browser cannot drop or redirect it.
  const routeSummary = { ...rs, extraFee: requiredFee(tokenIn) };
  const slippage = Math.min(5000, Math.max(1, Math.floor(Number(b.slippageBps) || 300)));
  try {
    const d = await kyber<Built>(c, "/route/build", {
      method: "POST",
      body: JSON.stringify({
        routeSummary,
        sender: b.sender,
        recipient: b.sender,
        slippageTolerance: slippage,
        deadline: Math.floor(Date.now() / 1000) + 1200,
        source: "rugger",
      }),
    });
    if (d.routerAddress.toLowerCase() !== KYBER_ROUTER) return Response.json({ error: "Unexpected router address" }, { status: 502 });
    return Response.json(
      { to: d.routerAddress, data: d.data, value: d.transactionValue || "0", gas: d.gas, amountOut: d.amountOut, chainId: c.chainId },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (e) {
    return fail(e);
  }
}
