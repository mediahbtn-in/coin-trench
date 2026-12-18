import { fail, gecko, jup, json } from "@/lib/server/http";
import { guard } from "@/lib/server/guard";
import { detailFromJup, fromGecko, type GtIncluded, type GtPool, type JupToken } from "@/lib/server/map";
import { isMint } from "@/lib/format";
import type { TokenDetail } from "@/lib/types";

export async function GET(req: Request, ctx: { params: Promise<{ mint: string }> }) {
  const blocked = await guard(req, "data");
  if (blocked) return blocked;
  const { mint } = await ctx.params;
  if (!isMint(mint)) return Response.json({ error: "Invalid mint address" }, { status: 400 });
  try {
    const [j, g] = await Promise.allSettled([
      jup<JupToken[]>(`/tokens/v2/search?query=${mint}`, 10),
      gecko<{ data: GtPool[]; included?: GtIncluded[] }>(
        `/networks/solana/tokens/${mint}/pools?include=base_token&page=1`,
        60,
      ),
    ]);
    const jt = j.status === "fulfilled" ? j.value.find((t) => t.id === mint) : undefined;
    const pools = g.status === "fulfilled" ? g.value : null;
    const top = pools?.data
      .filter((p) => p.relationships.base_token.data.id === `solana_${mint}`)
      .sort((a, b) => Number(b.attributes.reserve_in_usd || 0) - Number(a.attributes.reserve_in_usd || 0))[0];
    const gtToken = top ? fromGecko(top, pools?.included || []) : null;

    let detail: TokenDetail | null = null;
    if (jt) {
      detail = detailFromJup(jt);
      if (gtToken) {
        detail.pool = gtToken.pool;
        detail.dex = gtToken.dex;
      }
    } else if (gtToken) {
      detail = { ...gtToken, supply: null, audit: { mintDisabled: null, freezeDisabled: null, topHolders: null } };
    }
    if (!detail) return Response.json({ error: "Token not found yet. Brand-new tokens can take a minute to index." }, { status: 404 });
    if (detail.supply == null && detail.mc && detail.price) detail.supply = detail.mc / detail.price;
    return json(detail, 10);
  } catch (e) {
    return fail(e);
  }
}
