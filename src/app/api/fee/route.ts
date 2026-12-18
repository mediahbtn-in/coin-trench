import { guard } from "@/lib/server/guard";
import { feeInfo } from "@/lib/server/fee";

/** Public fee status for the swap panel and the /fees page. */
export async function GET(req: Request) {
  const blocked = await guard(req, "data");
  if (blocked) return blocked;
  return Response.json(feeInfo(), { headers: { "cache-control": "public, s-maxage=60" } });
}
