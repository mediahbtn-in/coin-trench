import { guard } from "@/lib/server/guard";
import { feeInfo } from "@/lib/server/fee";
import { evmFee } from "@/lib/server/evm";

/** Public fee status for the swap panel and the /fees page. */
export async function GET(req: Request) {
  const blocked = await guard(req, "data");
  if (blocked) return blocked;
  return Response.json({ ...(await feeInfo()), evm: evmFee() }, { headers: { "cache-control": "public, s-maxage=20" } });
}
