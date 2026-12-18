import { guard } from "@/lib/server/guard";
import { fail, jup, json } from "@/lib/server/http";
import { fromJup, type JupToken } from "@/lib/server/map";
import { gtPoolsAt } from "@/lib/server/gt";
import { chainOf, guessChains } from "@/lib/chains";
import type { Token } from "@/lib/types";

export async function GET(req: Request) {
  const blocked = await guard(req, "data");
  if (blocked) return blocked;
  const u = new URL(req.url).searchParams;
  const q = (u.get("q") || "").trim().slice(0, 90);
  const chain = chainOf(u.get("chain"));
  if (!q) return json([], 60);
  try {
    // A pasted address for another network family is searched on that network.
    const guessed = guessChains(q);
    const target = guessed.length && !guessed.includes(chain.id) ? chainOf(guessed[0]) : chain;
    let list: Token[];
    if (target.id === "sol") {
      list = (await jup<JupToken[]>(`/tokens/v2/search?query=${encodeURIComponent(q)}`, 30)).map(fromJup);
    } else {
      list = await gtPoolsAt(target.id, `/search/pools?query=${encodeURIComponent(q)}&network=${target.gt}`, 60);
    }
    return json(list.slice(0, 15), 30);
  } catch (e) {
    return fail(e);
  }
}
