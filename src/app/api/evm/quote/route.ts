import { guard } from "@/lib/server/guard";
import { fail } from "@/lib/server/http";
import { NATIVE, evmChain, isEvmAddr, kyber, requiredFee } from "@/lib/server/evm";

type Routes = { routeSummary: Record<string, unknown> & { amountIn: string; amountOut: string; gasUsd?: string }; routerAddress: string };

/** GET /api/evm/quote?chain=bsc&in=0x..&out=0x..&amount=<base units>. Native coin is 0xeeee…eeee. */
export async function GET(req: Request) {
  const blocked = await guard(req, "quote");
  if (blocked) return blocked;
  const u = new URL(req.url).searchParams;
  const c = evmChain(u.get("chain"));
  const tokenIn = (u.get("in") || "").toLowerCase();
  const tokenOut = (u.get("out") || "").toLowerCase();
  const amount = u.get("amount") || "";
  if (!c || !isEvmAddr(tokenIn) || !isEvmAddr(tokenOut) || tokenIn === tokenOut || !/^\d{1,40}$/.test(amount) || /^0+$/.test(amount)) {
    return Response.json({ error: "Invalid quote request" }, { status: 400 });
  }
  // Only native <-> token trades, so the fee is always taken in the native coin.
  if (tokenIn !== NATIVE && tokenOut !== NATIVE) return Response.json({ error: "Only native coin pairs are supported" }, { status: 400 });
  const fee = requiredFee(tokenIn);
  const q = new URLSearchParams({ tokenIn, tokenOut, amountIn: amount, gasInclude: "true" });
  if (fee.feeReceiver) {
    q.set("feeAmount", fee.feeAmount);
    q.set("chargeFeeBy", fee.chargeFeeBy);
    q.set("isInBps", "true");
    q.set("feeReceiver", fee.feeReceiver);
  }
  try {
    const d = await kyber<Routes>(c, `/routes?${q}`);
    const s = d.routeSummary;
    const bps = BigInt(fee.feeAmount || "0");
    // amountOut is already net of the fee. Report the fee in native base units.
    const feeNative =
      bps === BigInt(0)
        ? "0"
        : fee.chargeFeeBy === "currency_in"
          ? String((BigInt(s.amountIn) * bps) / BigInt(10000))
          : String((BigInt(s.amountOut) * bps) / (BigInt(10000) - bps));
    return Response.json(
      { routeSummary: s, routerAddress: d.routerAddress, amountIn: s.amountIn, amountOut: s.amountOut, gasUsd: s.gasUsd, feeBps: Number(bps), feeNative },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (e) {
    return fail(e);
  }
}
