import { fail, jup, json } from "@/lib/server/http";
import { fromJup, type JupToken } from "@/lib/server/map";
import { isMint } from "@/lib/format";

/** Batch lookup for watchlist, recent, compare, alerts and the SOL price. */
export async function GET(req: Request) {
  const mints = (new URL(req.url).searchParams.get("mints") || "")
    .split(",")
    .filter(isMint)
    .slice(0, 100);
  if (!mints.length) return json([], 60);
  try {
    const r = await jup<JupToken[]>(`/tokens/v2/search?query=${mints.sort().join(",")}`, 10);
    return json(r.map(fromJup), 10);
  } catch (e) {
    return fail(e);
  }
}
