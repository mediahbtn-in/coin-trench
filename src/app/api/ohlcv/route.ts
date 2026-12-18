import { fail, gecko, json } from "@/lib/server/http";
import { guard } from "@/lib/server/guard";
import { chainOf, isAddress } from "@/lib/chains";
import type { Candle } from "@/lib/types";

const TF: Record<string, [string, number, number]> = {
  "1m": ["minute", 1, 15],
  "5m": ["minute", 5, 30],
  "15m": ["minute", 15, 60],
  "1h": ["hour", 1, 120],
  "4h": ["hour", 4, 300],
  "1d": ["day", 1, 600],
};

export async function GET(req: Request) {
  const blocked = await guard(req, "data");
  if (blocked) return blocked;
  const u = new URL(req.url).searchParams;
  const pool = u.get("pool") || "";
  const chain = chainOf(u.get("chain"));
  const tf = TF[u.get("tf") || "1m"] || TF["1m"];
  if (!isAddress(chain.id, pool)) return Response.json({ error: "Invalid pool" }, { status: 400 });
  try {
    const r = await gecko<{ data: { attributes: { ohlcv_list: number[][] } } }>(
      `/networks/${chain.gt}/pools/${pool}/ohlcv/${tf[0]}?aggregate=${tf[1]}&limit=300&currency=usd&token=base`,
      tf[2],
    );
    const candles: Candle[] = r.data.attributes.ohlcv_list
      .map(([time, open, high, low, close, volume]) => ({ time, open, high, low, close, volume }))
      .sort((a, b) => a.time - b.time);
    return json(candles, Math.min(tf[2], 30));
  } catch (e) {
    return fail(e);
  }
}
