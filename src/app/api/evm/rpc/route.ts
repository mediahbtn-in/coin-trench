import { guard } from "@/lib/server/guard";
import { evmChain, evmRpcUrl } from "@/lib/server/evm";

// Read-only methods the swap panel needs: balances, allowance and decimals (eth_call), receipts.
const ALLOWED = new Set(["eth_getBalance", "eth_call", "eth_getTransactionReceipt", "eth_blockNumber"]);
// eth_call is limited to balanceOf, allowance and decimals.
const CALLS = new Set(["0x70a08231", "0xdd62ed3e", "0x313ce567"]);

export async function POST(req: Request) {
  const blocked = await guard(req, "rpc");
  if (blocked) return blocked;
  let body: { chain?: string; method?: string; params?: unknown[] };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const c = evmChain(body.chain || null);
  if (!c || !body.method || !ALLOWED.has(body.method)) return Response.json({ error: "Method not allowed" }, { status: 400 });
  const params = Array.isArray(body.params) ? body.params.slice(0, 2) : [];
  if (body.method === "eth_call") {
    const call = params[0] as { to?: string; data?: string } | undefined;
    if (!call?.data || !CALLS.has(call.data.slice(0, 10)) || call.data.length > 200) {
      return Response.json({ error: "Call not allowed" }, { status: 400 });
    }
  }
  try {
    const res = await fetch(evmRpcUrl(c), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: body.method, params }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    const data = await res.json();
    return Response.json(data, { status: res.ok ? 200 : 502, headers: { "cache-control": "no-store" } });
  } catch {
    return Response.json({ error: "RPC unavailable" }, { status: 502 });
  }
}
