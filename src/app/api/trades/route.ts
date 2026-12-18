import { fail, gecko, json } from "@/lib/server/http";
import { guard } from "@/lib/server/guard";
import { chainOf, isAddress } from "@/lib/chains";
import type { Trade } from "@/lib/types";

type GtTrade = {
  attributes: {
    block_timestamp: string;
    tx_hash: string;
    tx_from_address: string;
    kind: "buy" | "sell";
    from_token_amount: string;
    to_token_amount: string;
    price_from_in_usd: string;
    price_to_in_usd: string;
    volume_in_usd: string;
  };
};

export async function GET(req: Request) {
  const blocked = await guard(req, "data");
  if (blocked) return blocked;
  const u = new URL(req.url).searchParams;
  const pool = u.get("pool") || "";
  const chain = chainOf(u.get("chain"));
  if (!isAddress(chain.id, pool)) return Response.json({ error: "Invalid pool" }, { status: 400 });
  try {
    const r = await gecko<{ data: GtTrade[] }>(`/networks/${chain.gt}/pools/${pool}/trades`, 6);
    const trades: Trade[] = r.data.map(({ attributes: a }) => {
      const buy = a.kind === "buy";
      return {
        time: Date.parse(a.block_timestamp),
        kind: a.kind,
        price: Number(buy ? a.price_to_in_usd : a.price_from_in_usd),
        amount: Number(buy ? a.to_token_amount : a.from_token_amount),
        usd: Number(a.volume_in_usd),
        maker: a.tx_from_address,
        tx: a.tx_hash,
      };
    });
    return json(trades, 5);
  } catch (e) {
    return fail(e);
  }
}
