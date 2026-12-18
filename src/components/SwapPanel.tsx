"use client";

import { ArrowLeftRight, ChevronDown, RefreshCw, Wallet } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { SOL_MINT } from "@/lib/config";
import { useApp } from "@/lib/store";
import { confirm, solBalance, tokenBalance, useWallet } from "@/lib/wallet";
import { num, price as fmtPrice } from "@/lib/format";
import type { TokenDetail } from "@/lib/types";

type Quote = {
  inAmount: string;
  outAmount: string;
  otherAmountThreshold: string;
  priceImpactPct: string;
  slippageBps: number;
  routePlan: { swapInfo: { label?: string } }[];
};

const SELL_PCTS = [25, 50, 75, 100];
const FEE_RESERVE = 0.003;

export function SwapPanel({ token, autoFocus }: { token: TokenDetail; autoFocus?: boolean }) {
  const app = useApp();
  const { settings } = app;
  const { address, sendTransaction } = useWallet();
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [amount, setAmount] = useState(String(settings.buyPresets[1] ?? 0.1));
  const [sellPct, setSellPct] = useState(50);
  const [sol, setSol] = useState<number | null>(null);
  const [bal, setBal] = useState<{ ui: number; raw: bigint; dec: number } | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [qErr, setQErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [stage, setStage] = useState<"idle" | "review" | "building" | "signing" | "confirming">("idle");
  const [details, setDetails] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const [feeBps, setFeeBps] = useState(0);
  useEffect(() => {
    fetch("/api/fee")
      .then((r) => r.json())
      .then((f) => setFeeBps(f.active ? f.bps : 0))
      .catch(() => {});
  }, []);
  const dec = bal?.dec ?? token.dec ?? 6;

  useEffect(() => {
    if (autoFocus) input.current?.focus();
  }, [autoFocus]);

  const loadBalances = useCallback(async () => {
    if (!address) return;
    try {
      const [s, t] = await Promise.all([solBalance(address), tokenBalance(address, token.mint)]);
      setSol(s);
      setBal(t);
    } catch {
      /* RPC may be rate limited; balances are informational */
    }
  }, [address, token.mint]);
  useEffect(() => {
    setSol(null);
    setBal(null);
    loadBalances();
  }, [loadBalances]);

  // raw input amount for the quote
  const rawIn = (() => {
    if (side === "buy") {
      const a = Number(amount);
      return a > 0 ? BigInt(Math.round(a * 1e9)) : BigInt(0);
    }
    if (!bal || bal.raw === BigInt(0)) return BigInt(0);
    return (bal.raw * BigInt(sellPct)) / BigInt(100);
  })();
  const rawKey = rawIn.toString();

  /* quotes, refreshed every 10s */
  useEffect(() => {
    setQuote(null);
    setQErr(null);
    if (rawKey === "0") return;
    let stop = false;
    const ctrl = new AbortController();
    const load = async () => {
      setLoading(true);
      try {
        const qs = new URLSearchParams({
          in: side === "buy" ? SOL_MINT : token.mint,
          out: side === "buy" ? token.mint : SOL_MINT,
          amount: rawKey,
          slippageBps: String(Math.round(settings.slippage * 100)),
        });
        const r = await fetch(`/api/quote?${qs}`, { signal: ctrl.signal });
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
    const iv = setInterval(load, 10000);
    return () => {
      stop = true;
      ctrl.abort();
      clearTimeout(t);
      clearInterval(iv);
    };
  }, [rawKey, side, token.mint, settings.slippage]);

  const outUi = quote ? Number(quote.outAmount) / 10 ** (side === "buy" ? dec : 9) : null;
  const minUi = quote ? Number(quote.otherAmountThreshold) / 10 ** (side === "buy" ? dec : 9) : null;
  const impact = quote ? Number(quote.priceImpactPct) * 100 : null;
  const route = quote ? [...new Set(quote.routePlan.map((r) => r.swapInfo.label).filter(Boolean))].join(" → ") : "";
  const outSym = side === "buy" ? token.symbol : "SOL";
  // Jupiter platform fee, in SOL: taken from the SOL spent on buys (included in the amount, not added on top) and from
  // the SOL received on sells. Quoted amounts are already after the fee.
  const feeSol =
    feeBps && quote
      ? side === "buy"
        ? (Number(quote.inAmount) / 1e9) * (feeBps / 10000)
        : (Number(quote.outAmount) / 1e9) * (feeBps / (10000 - feeBps))
      : 0;
  const netOut = outUi;

  const problem = (() => {
    if (!address) return null;
    if (side === "buy" && sol != null && Number(amount) + FEE_RESERVE > sol) return "Not enough SOL (keep ~0.003 for fees)";
    if (side === "sell" && bal && bal.raw === BigInt(0)) return `You hold no ${token.symbol}`;
    return null;
  })();

  async function execute() {
    if (!address || !quote) return;
    try {
      setStage("building");
      const r = await fetch("/api/swap", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ quoteResponse: quote, userPublicKey: address, maxPriorityLamports: Math.round(settings.priorityMax * 1e9) }),
      });
      const d = await r.json();
      if (!r.ok || !d.swapTransaction) throw new Error(d.error || "Could not build the transaction");
      const tx = Uint8Array.from(atob(d.swapTransaction), (c) => c.charCodeAt(0));
      setStage("signing");
      const sig = await sendTransaction(tx);
      setStage("confirming");
      app.toast(`${side === "buy" ? "Buy" : "Sell"} sent`, "info", { href: `https://solscan.io/tx/${sig}`, label: "Solscan" });
      const res = await confirm(sig);
      if (res === "confirmed") app.toast(`${side === "buy" ? "Bought" : "Sold"} ${token.symbol}`, "ok", { href: `https://solscan.io/tx/${sig}`, label: "View" });
      else if (res === "failed") app.toast("Transaction failed on-chain. Try a higher slippage.", "err", { href: `https://solscan.io/tx/${sig}`, label: "Details" });
      else app.toast("Still confirming. Check Solscan for the final status.", "info", { href: `https://solscan.io/tx/${sig}`, label: "Solscan" });
      loadBalances();
    } catch (e) {
      const m = (e as Error).message || "Swap failed";
      app.toast(/reject|denied|cancel/i.test(m) ? "Transaction cancelled in wallet" : m, "err");
    } finally {
      setStage("idle");
    }
  }

  const busy = stage === "building" || stage === "signing" || stage === "confirming";
  const cta = !address
    ? null
    : busy
      ? stage === "building"
        ? "Preparing…"
        : stage === "signing"
          ? "Approve in wallet…"
          : "Confirming…"
      : stage === "review"
        ? `Confirm ${side}`
        : side === "buy"
          ? `Buy ${token.symbol}`
          : `Sell ${sellPct}% ${token.symbol}`;

  return (
    <div className="swap" id="trade">
      <div className="swap-head">
        <h3>Market</h3>
        <span className="muted">
          <ArrowLeftRight size={13} /> Jupiter
        </span>
        <button className="icon-btn sm" title="Refresh balances" onClick={loadBalances}>
          <RefreshCw size={13} />
        </button>
      </div>
      <div className="seg wide side">
        <button className={side === "buy" ? "on buy" : ""} onClick={() => (setSide("buy"), setStage("idle"))}>
          Buy
        </button>
        <button className={side === "sell" ? "on sell" : ""} onClick={() => (setSide("sell"), setStage("idle"))}>
          Sell
        </button>
      </div>

      {side === "buy" ? (
        <div className="amount">
          <label>
            <span>Amount</span>
            <input
              ref={input}
              inputMode="decimal"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value.replace(/[^\d.]/g, ""));
                setStage("idle");
              }}
              aria-label="Amount in SOL"
            />
            <b className="unit">SOL</b>
          </label>
          <div className="presets">
            {settings.buyPresets.map((p) => (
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
            <input readOnly value={bal ? num((bal.ui * sellPct) / 100) : "—"} aria-label="Amount to sell" />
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
            {sol == null ? "—" : `${sol.toFixed(4)} SOL`} · {bal ? `${num(bal.ui)} ${token.symbol}` : "—"}
          </b>
        </div>
      )}
      <div className="kv small">
        <span>Est. receive</span>
        <b>{loading && !quote ? "…" : qErr ? <span className="red">{qErr}</span> : netOut != null ? `${num(netOut)} ${outSym}` : "—"}</b>
      </div>

      {stage === "review" && quote && (
        <div className="review">
          <div className="kv"><span>You pay</span><b>{side === "buy" ? `${amount} SOL` : `${num((bal?.ui ?? 0) * sellPct / 100)} ${token.symbol}`}</b></div>
          <div className="kv"><span>You receive (est.)</span><b>{num(netOut)} {outSym}</b></div>
          <div className="kv"><span>Minimum received</span><b>{num(minUi)} {outSym}</b></div>
          <div className="kv"><span>Price impact</span><b className={impact != null && impact > 5 ? "red" : ""}>{impact?.toFixed(2)}%</b></div>
          {feeBps > 0 && <div className="kv"><span>Platform fee ({feeBps / 100}%)</span><b>{feeSol.toFixed(6)} SOL</b></div>}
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
            onClick={() => {
              if (settings.confirm && stage !== "review") setStage("review");
              else execute();
            }}
          >
            {problem || cta}
          </button>
          {stage === "review" && !busy && (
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
          <div className="kv"><span>Slippage</span><b>{settings.slippage}%</b></div>
          <div className="kv"><span>Platform fee</span><b>{feeBps ? `${feeBps / 100}%${feeSol ? ` · ${feeSol.toFixed(6)} SOL` : ""}` : "None"}</b></div>
          <div className="kv"><span>Max priority fee</span><b>{settings.priorityMax} SOL</b></div>
          <div className="kv"><span>Price impact</span><b>{impact == null ? "—" : `${impact.toFixed(2)}%`}</b></div>
          <div className="kv"><span>Minimum received</span><b>{minUi == null ? "—" : `${num(minUi)} ${outSym}`}</b></div>
          <div className="kv"><span>Route</span><b>{route || "—"}</b></div>
          <div className="kv"><span>Token price</span><b>{fmtPrice(token.price)}</b></div>
          <button className="ghost sm" onClick={() => app.openModal({ kind: "settings" })}>
            Edit settings
          </button>
        </div>
      )}
    </div>
  );
}
