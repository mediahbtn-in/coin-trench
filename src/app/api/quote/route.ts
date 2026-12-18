import { guard } from "@/lib/server/guard";
import { fail, jup } from "@/lib/server/http";
import { feeInfo } from "@/lib/server/fee";
import { isMint } from "@/lib/format";

export async function GET(req: Request) {
  const blocked = await guard(req, "quote");
  if (blocked) return blocked;
  const u = new URL(req.url).searchParams;
  const inputMint = u.get("in") || "";
  const outputMint = u.get("out") || "";
  const amount = u.get("amount") || "";
  const slippageBps = Math.min(5000, Math.max(1, Number(u.get("slippageBps")) || 300));
  if (!isMint(inputMint) || !isMint(outputMint) || !/^\d{1,20}$/.test(amount) || amount === "0") {
    return Response.json({ error: "Invalid quote request" }, { status: 400 });
  }
  // Jupiter's platform fee: the swap route reserves FEE_BPS for the fee account given at /api/swap.
  const fee = await feeInfo();
  const feeParam = fee.active ? `&platformFeeBps=${fee.bps}` : "";
  try {
    const q = await jup<Record<string, unknown>>(
      `/swap/v1/quote?inputMint=${inputMint}&outputMint=${outputMint}&amount=${amount}&slippageBps=${slippageBps}&restrictIntermediateTokens=true${feeParam}`,
      0,
    );
    return Response.json(q, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return fail(e);
  }
}
