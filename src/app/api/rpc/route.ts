import { rpcUrl } from "@/lib/server/http";
import { guard } from "@/lib/server/guard";

// Only read methods the app needs (plus sendTransaction as a fallback for wallets that sign without sending).
const ALLOWED = new Set([
  "getBalance",
  "getTokenAccountsByOwner",
  "getSignatureStatuses",
  "getLatestBlockhash",
  "sendTransaction",
]);

export async function POST(req: Request) {
  const blocked = await guard(req, "rpc");
  if (blocked) return blocked;
  let body: { method?: string; params?: unknown[] };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!body.method || !ALLOWED.has(body.method)) {
    return Response.json({ error: "Method not allowed" }, { status: 400 });
  }
  try {
    const res = await fetch(rpcUrl(), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: body.method, params: body.params || [] }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    const data = await res.json();
    return Response.json(data, { status: res.ok ? 200 : 502, headers: { "cache-control": "no-store" } });
  } catch {
    return Response.json({ error: "RPC unavailable" }, { status: 502 });
  }
}
