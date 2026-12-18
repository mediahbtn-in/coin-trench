import { guard } from "@/lib/server/guard";
import { fail, jup, json } from "@/lib/server/http";
import { detailFromJup, type JupToken } from "@/lib/server/map";
import { gtTokenDetail } from "@/lib/server/gt";
import { chainOf, isAddress } from "@/lib/chains";
import type { TokenDetail } from "@/lib/types";

export async function GET(req: Request, ctx: { params: Promise<{ mint: string }> }) {
  const blocked = await guard(req, "data");
  if (blocked) return blocked;
  const { mint } = await ctx.params;
  const chain = chainOf(new URL(req.url).searchParams.get("chain"));
  if (!isAddress(chain.id, mint)) return Response.json({ error: `Not a valid ${chain.name} token address` }, { status: 400 });
  try {
    const [j, g] = await Promise.allSettled([
      chain.id === "sol" ? jup<JupToken[]>(`/tokens/v2/search?query=${mint}`, 10) : Promise.resolve([] as JupToken[]),
      gtTokenDetail(chain.id, mint),
    ]);
    const jt = j.status === "fulfilled" ? j.value.find((t) => t.id === mint) : undefined;
    const { top, info } = g.status === "fulfilled" ? g.value : { top: null, info: null };

    let detail: TokenDetail | null = null;
    if (jt) {
      detail = detailFromJup(jt);
      if (top) {
        detail.pool = top.pool;
        detail.dex = top.dex;
      }
    } else if (top) {
      const top10 = info?.holders?.distribution_percentage?.top_10;
      detail = {
        ...top,
        img: top.img || info?.image_url || null,
        holders: info?.holders?.count ?? null,
        supply: null,
        website: info?.websites?.[0] || null,
        twitter: info?.twitter_handle ? `https://x.com/${info.twitter_handle}` : null,
        telegram: info?.telegram_handle ? `https://t.me/${info.telegram_handle}` : null,
        gtScore: info?.gt_score ?? null,
        audit: {
          mintDisabled: chain.id === "sol" && info ? !info.mint_authority || info.mint_authority === "no" : null,
          freezeDisabled: chain.id === "sol" && info ? !info.freeze_authority || info.freeze_authority === "no" : null,
          topHolders: top10 ? Number(top10) : null,
        },
      };
    }
    if (!detail) return Response.json({ error: "Token not found yet. Brand-new tokens can take a minute to index." }, { status: 404 });
    if (detail.supply == null && detail.mc && detail.price) detail.supply = detail.mc / detail.price;
    return json(detail, 10);
  } catch (e) {
    return fail(e);
  }
}
