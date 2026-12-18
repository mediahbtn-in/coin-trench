"use client";

import { ArrowLeftRight, ArrowUpRight, ChevronDown, RefreshCw, Wallet } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { CHAINS, type ChainId } from "@/lib/chains";
import { allowance, approveData, erc20Balance, erc20Decimals, fromUnits, nativeBalance, toUnits, useEvm, waitReceipt } from "@/lib/evm";
import { useApp } from "@/lib/store";
import { num, price as fmtPrice } from "@/lib/format";
import type { TokenDetail } from "@/lib/types";

const NATIVE = "0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee";
const SELL_PCTS = [25, 50, 75, 100];
type Quote = { routeSummary: Record<string, unknown>; routerAddress: string; amountIn: string; amountOut: string; gasUsd?: string; feeBps: number; feeNative: string };

/** Market buys and sells on BNB Chain, Base and Ethereum through the KyberSwap aggregator. */
export function EvmSwapPanel({ token, chain, autoFocus }: { token: TokenDetail; chain: ChainId; autoFocus?: boolean }) {
  const app = useApp();
  const { settings } = app;
  const net = CHAINS[chain];
  const evm = useEvm();
  const address = evm.address;
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [amount, setAmount] = useState(String(net.buyPresets[1]));
  const [sellPct, setSellPct] = useState(50);
  const [nat, setNat] = useState<bigint | null>(null);
  const [bal, setBal] = useState<bigint | null>(null);
  const [dec, setDec] = useState<number>(token.dec ?? 18);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [qErr, setQErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [stage, setStage] = useState<"idle" | "review" | "switching" | "approving" | "building" | "signing" | "confirming">("idle");
  const [details, setDetails] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const mint = token.mint.toLowerCase();

  useEffect(() => setAmount(String(net.buyPresets[1])), [net]);
  useEffect(() => {
    if (autoFocus) input.current?.focus();
  }, [autoFocus]);
  // Decimals from the chain itself; the data API is sometimes missing them.
  useEffect(() => {
    erc20Decimals(chain, mint).then(setDec).catch(() => {});
  }, [chain, mint]);

  const loadBalances = useCallback(async () => {
    if (!address) return;
    try {
      const [n, t] = await Promise.all([nativeBalance(chain, address), erc20Balance(chain, mint, address)]);
      setNat(n);
      setBal(t);
    } catch {
      /* balances are informational */
    }
  }, [address, chain, mint]);
  useEffect(() => {
    setNat(null);
    setBal(null);
    loadBalances();
  }, [loadBalances]);

  const rawIn = side === "buy" ? toUnits(amount, 18) : bal ? (bal * BigInt(sellPct)) / BigInt(100) : BigInt(0);
  const rawKey = rawIn.toString();

  useEffect(() => {
    setQuote(null);
    setQErr(null);
    if (rawKey === "0") return;
    let stop = false;
    const ctrl = new AbortController();
    const load = async () => {
      setLoading(true);
      try {
        const qs = new URLSearchParams({ chain, in: side === "buy" ? NATIVE : mint, out: side === "buy" ? mint : NATIVE, amount: rawKey });
        const r = await fetch(`/api/evm/quote?${qs}`, { signal: ctrl.signal });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "No route found");
        if (!stop) {
          setQuote(d);
          setQErr(null);
        }
      } catch (e) {
        if (!stop && !(e instanceof DOMException)) setQErr((e as Error).message);
      } finally {
        if (!stop) setLoading(false);
      }
    };
    const t = setTimeout(load, 350);
    const iv = setInterval(load, 12000);
    return () => {
      stop = true;
      ctrl.abort();
      clearTimeout(t);
      clearInterval(iv);
    };
  }, [rawKey, side, mint, chain]);

  const outDec = side === "buy" ? dec : 18;
  const outUi = quote ? fromUnits(quote.amountOut, outDec) : null;
  const minUi = outUi != null ? outUi * (1 - settings.slippage / 100) : null;
  const outSym = side === "buy" ? token.symbol : net.native;
  const feeNat = quote ? fromUnits(quote.feeNative, 18) : 0;
  const feeBps = quote?.feeBps ?? 0;
  const wrongNet = !!address && evm.chainId != null && evm.chainId !== net.chainId;

  const problem = (() => {
    if (!address) return null;
    if (side === "buy" && nat != null && rawIn > nat) return `Not enough ${net.native}`;
    if (side === "sell" && bal != null && bal === BigInt(0)) return `You hold no ${token.symbol}`;
    return null;
  })();

  async function execute() {
    if (!address || !quote) return;
    const ex = net.explorer;
    try {
      setStage("switching");
      await evm.ensureChain(chain);
      // Sells spend the token, so the router needs an allowance for exactly this amount.
      if (side === "sell") {
        const need = BigInt(quote.amountIn);
        const have = await allowance(chain, mint, address, quote.routerAddress);
        if (have < need) {
          setStage("approving");
          const h = await evm.sendTransaction({ to: mint, data: approveData(quote.routerAddress, need), value: "0" });
          app.toast(`Approving ${token.symbol}…`, "info", { href: ex.tx(h), label: ex.name });
          if ((await waitReceipt(chain, h)) !== "confirmed") throw new Error("Approval did not confirm");
        }
      }
      setStage("building");
      const r = await fetch("/api/evm/build", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chain, routeSummary: quote.routeSummary, sender: address, slippageBps: Math.round(settings.slippage * 100) }),
      });
      const d = await r.json();
      if (!r.ok || !d.data) throw new Error(d.error || "Could not build the transaction");
      setStage("signing");
      const hash = await evm.sendTransaction({ to: d.to, data: d.data, value: d.value, gas: d.gas });
      setStage("confirming");
      app.toast(`${side === "buy" ? "Buy" : "Sell"} sent`, "info", { href: ex.tx(hash), label: ex.name });
      const res = await waitReceipt(chain, hash);
      if (res === "confirmed") app.toast(`${side === "buy" ? "Bought" : "Sold"} ${token.symbol}`, "ok", { href: ex.tx(hash), label: "View" });
      else if (res === "failed") app.toast("Transaction failed on-chain. Try a higher slippage.", "err", { href: ex.tx(hash), label: "Details" });
      else app.toast(`Still confirming. Check ${ex.name} for the final status.`, "info", { href: ex.tx(hash), label: ex.name });
      loadBalances();
    } catch (e) {
      const m = (e as { message?: string; code?: number }).message || "Swap failed";
      app.toast((e as { code?: number }).code === 4001 || /reject|denied|cancel/i.test(m) ? "Cancelled in wallet" : m, "err");
    } finally {
      setStage("idle");
    }
  }

  const busy = stage !== "idle" && stage !== "review";
  const cta = busy
    ? { switching: `Switching to ${net.name}…`, approving: "Approve in wallet…", building: "Preparing…", signing: "Confirm in wallet…", confirming: "Confirming…" }[stage as "switching"]
    : stage === "review"
      ? `Confirm ${side}`
      : wrongNet
        ? `Switch to ${net.name} & ${side}`
        : side === "buy"
          ? `Buy ${token.symbol}`
          : `Sell ${sellPct}% ${token.symbol}`;

  return (
    <div className="swap" id="trade">
      <div className="swap-head">
        <h3>Market</h3>
        <span className="muted">
          <ArrowLeftRight size={13} /> KyberSwap · {net.name}
        </span>
        <button className="icon-btn sm" title="Refresh balances" onClick={loadBalances}>
          <RefreshCw size={13} />
        </button>
      </div>
      <div className="seg wide side">
        <button className={side === "buy" ? "on buy" : ""} onClick={() => (setSide("buy"), setStage("idle"))}>Buy</button>
        <button className={side === "sell" ? "on sell" : ""} onClick={() => (setSide("sell"), setStage("idle"))}>Sell</button>
      </div>

      {side === "buy" ? (
        <div className="amount">
          <label>
            <span>Amount</span>
            <input
              ref={input}
              inputMode="decimal"
              value={amount}
              onChange={(e) => (setAmount(e.target.value.replace(/[^\d.]/g, "")), setStage("idle"))}
              aria-label={`Amount in ${net.native}`}
            />
            <b className="unit">{net.native}</b>
          </label>
          <div className="presets">
            {net.buyPresets.map((p) => (
              <button key={p} className={Number(amount) === p ? "on" : ""} onClick={() => (setAmount(String(p)), setStage("idle"))}>
                {p}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="amount">
          <label>
            <span>Sell amount</span>
            <input readOnly value={bal != null ? num((fromUnits(bal, dec) * sellPct) / 100) : "—"} aria-label="Amount to sell" />
            <b className="unit">{token.symbol}</b>
          </label>
          <div className="presets">
            {SELL_PCTS.map((p) => (
              <button key={p} className={sellPct === p ? "on" : ""} onClick={() => (setSellPct(p), setStage("idle"))}>
                {p}%
              </button>
            ))}
          </div>
        </div>
      )}

      {address && (
        <div className="kv small">
          <span>Balance</span>
          <b>
            {nat == null ? "—" : `${fromUnits(nat, 18).toFixed(4)} ${net.native}`} · {bal != null ? `${num(fromUnits(bal, dec))} ${token.symbol}` : "—"}
          </b>
        </div>
      )}
      <div className="kv small">
        <span>Est. receive</span>
        <b>{loading && !quote ? "…" : qErr ? <span className="red">{qErr}</span> : outUi != null ? `${num(outUi)} ${outSym}` : "—"}</b>
      </div>

      {stage === "review" && quote && (
        <div className="review">
          <div className="kv"><span>You pay</span><b>{side === "buy" ? `${amount} ${net.native}` : `${num((fromUnits(bal ?? BigInt(0), dec) * sellPct) / 100)} ${token.symbol}`}</b></div>
          <div className="kv"><span>You receive (est.)</span><b>{num(outUi)} {outSym}</b></div>
          <div className="kv"><span>Minimum received</span><b>{num(minUi)} {outSym}</b></div>
          {feeBps > 0 && <div className="kv"><span>Platform fee ({feeBps / 100}%)</span><b>{feeNat.toFixed(6)} {net.native}</b></div>}
          {side === "sell" && <p className="sub small">Selling needs two wallet prompts the first time: approve the token, then swap.</p>}
          <p className="warn">Memecoins are extremely risky and can lose all value. Only trade what you can afford to lose.</p>
        </div>
      )}

      {!address ? (
        <button className="primary block big" onClick={() => app.openModal({ kind: "wallet" })}>
          <Wallet size={17} /> Connect Wallet
        </button>
      ) : (
        <>
          <button
            className={"primary block big " + (side === "sell" ? "sellbtn" : "")}
            disabled={busy || !quote || !!problem}
            onClick={() => (settings.confirm && stage !== "review" ? setStage("review") : execute())}
          >
            {problem || cta}
          </button>
          {stage === "review" && (
            <button className="ghost block" onClick={() => setStage("idle")}>
              Back
            </button>
          )}
        </>
      )}

      <button className="details-toggle" onClick={() => setDetails((d) => !d)}>
        <ChevronDown size={14} className={details ? "rot" : ""} /> Order details
      </button>
      {details && (
        <div className="order">
          <div className="kv"><span>Network</span><b>{net.name}</b></div>
          <div className="kv"><span>Slippage</span><b>{settings.slippage}%</b></div>
          <div className="kv"><span>Platform fee</span><b>{feeBps ? `${feeBps / 100}%${feeNat ? ` · ${feeNat.toFixed(6)} ${net.native}` : ""}` : "None"}</b></div>
          <div className="kv"><span>Network fee (est.)</span><b>{quote?.gasUsd ? `$${Number(quote.gasUsd).toFixed(3)}` : "—"}</b></div>
          <div className="kv"><span>Minimum received</span><b>{minUi == null ? "—" : `${num(minUi)} ${outSym}`}</b></div>
          <div className="kv"><span>Token price</span><b>{fmtPrice(token.price)}</b></div>
          <button className="ghost sm" onClick={() => app.openModal({ kind: "settings" })}>Edit settings</button>
        </div>
      )}
    </div>
  );
}

/** Tron has no public swap API we can route through, so trading opens SunSwap with the token preselected. */
export function TronTrade({ token }: { token: TokenDetail }) {
  return (
    <div className="swap" id="trade">
      <div className="swap-head">
        <h3>Trade on Tron</h3>
      </div>
      <p className="sub small">
        Tron tokens trade on SunSwap with TronLink. Charts, trades, alerts and the watchlist work here as usual.
      </p>
      <a className="primary block big" href={`https://sun.io/?lang=en-US#/sun_swap/v2?t0=T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb&t1=${token.mint}&type=swap`} target="_blank" rel="noopener">
        Buy {token.symbol} on SunSwap <ArrowUpRight size={16} />
      </a>
      <a className="ghost block" href="https://www.tronlink.org/" target="_blank" rel="noopener">
        Get TronLink
      </a>
    </div>
  );
}
