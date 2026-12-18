import { fail, jup, json } from "@/lib/server/http";
import { guard } from "@/lib/server/guard";
import { fromJup, type JupToken } from "@/lib/server/map";

export async function GET(req: Request) {
  const blocked = await guard(req, "data");
  if (blocked) return blocked;
  const q = (new URL(req.url).searchParams.get("q") || "").trim().slice(0, 90);
  if (!q) return json([], 60);
  try {
    const r = await jup<JupToken[]>(`/tokens/v2/search?query=${encodeURIComponent(q)}`, 30);
    return json(r.slice(0, 15).map(fromJup), 30);
  } catch (e) {
    return fail(e);
  }
}
