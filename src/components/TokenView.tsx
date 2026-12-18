"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowUpRight, Bell, ChevronLeft, Copy, ExternalLink, Globe, Scale, Share2, Star } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useApp, useNow } from "@/lib/store";
import { age, num, pct, price as fmtPrice, short, usd } from "@/lib/format";
import { WINDOWS, type Candle, type TokenDetail, type Trade, type Window } from "@/lib/types";
import { useColumnTokens } from "./Board";
import { CHAINS, isChain, tokenHref, type ChainId } from "@/lib/chains";
import { EvmSwapPanel, TronTrade } from "./EvmSwapPanel";
import { PriceChart } from "./PriceChart";
import { SwapPanel } from "./SwapPanel";
import { TokenIcon } from "./TokenIcon";

const TFS = ["1m", "5m", "15m", "1h", "4h", "1d"] as const;

function usePoll<T>(url: string | null, ms: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setData(null);
    setError(null);
    if (!url) return;
    let stop = false;
    let t: ReturnType<typeof setTimeout>;
    const load = async () => {
      if (!document.hidden) {
        try {
          const r = await fetch(url);
          const d = await r.json();
          if (!r.ok) throw new Error(d.error || `Error ${r.status}`);
          if (!stop) {
            setData(d);
            setError(null);
          }
        } catch (e) {
          if (!stop) setError((e as Error).message);
        }
      }
      if (!stop) t = setTimeout(load, ms);
    };
    load();
    return () => {
      stop = true;
      clearTimeout(t);
    };
  }, [url, ms]);
  return { data, error };
}

export function TokenView({ mint }: { mint: string }) {
  const app = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const now = useNow();
  const c0 = params.get("c");
  const chain: ChainId = isChain(c0) ? c0 : "sol";
  const net = CHAINS[chain];
  const ex = net.explorer;
  const { data: token, error } = usePoll<TokenDetail>(`/api/token/${mint}?chain=${chain}`, 12000);
  const [tf, setTf] = useState<(typeof TFS)[number]>("1m");
  const [mode, setMode] = useState<"price" | "mc">("price");
  const [statW, setStatW] = useState<Window>("h1");
  const pool = token?.pool || null;
  const { data: candles, error: cErr } = usePoll<Candle[]>(pool ? `/api/ohlcv?chain=${chain}&pool=${pool}&tf=${tf}` : null, tf === "1m" ? 15000 : 30000);
  const { data: trades } = usePoll<Trade[]>(pool ? `/api/trades?chain=${chain}&pool=${pool}` : null, 7000);
  const [tab, setTab] = useState<"all" | "buy" | "sell" | "traders">("all");
  const side = useColumnTokens("trending");

  // Opening a token on another network moves the board to that network too.
  useEffect(() => {
    if (app.chain !== chain) app.setChain(chain);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chain]);

  useEffect(() => {
    if (token) app.addRecent(token);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token?.mint]);

  useEffect(() => {
    if (token) document.title = `${token.symbol} ${fmtPrice(token.price)} · ${usd(token.mc)}`;
  }, [token]);

  if (error && !token) {
    return (
      <main className="detail-empty">
        <h1>Token not available</h1>
        <p className="muted">{error}</p>
        <p className="mono muted">{mint}</p>
        <div className="row-gap">
          <button className="chip" onClick={() => router.refresh()}>Try again</button>
          <a className="chip" href={ex.token(mint)} target="_blank" rel="noopener">{ex.name} <ArrowUpRight size={14} /></a>
          <Link className="primary" href="/">Back to Trenches</Link>
        </div>
      </main>
    );
  }

  const watched = app.isWatched(mint);
  const s = token?.stats[statW];

  return (
    <main className="detail">
      <aside className="sidebar">
        <h3>Trending · 1h</h3>
        <div className="side-list">
          {side.slice(0, 25).map((t) => (
            <Link key={t.mint} href={tokenHref(t)} className={"side-item" + (t.mint === mint ? " on" : "")}>
              <TokenIcon src={t.img} symbol={t.symbol} mint={t.mint} size={36} badge={false} />
              <span>
                <b>{t.symbol}</b>
                <small>{age(t.created, now)} · {usd(t.mc)}</small>
              </span>
              <strong className={(t.stats.h1?.change ?? 0) >= 0 ? "green" : "red"}>{pct(t.stats.h1?.change)}</strong>
            </Link>
          ))}
        </div>
      </aside>

      <section className="center">
        <div className="dhead">
          <button className="icon-btn" title="Back" onClick={() => (history.length > 1 ? router.back() : router.push("/"))}>
            <ChevronLeft size={18} />
          </button>
          {token ? (
            <>
              <TokenIcon src={token.img} symbol={token.symbol} mint={token.mint} chain={chain} size={42} />
              <div className="dname">
                <div>
                  <b>{token.symbol}</b> <span className="muted">{token.name}</span>
                </div>
                <div className="muted small">
                  {age(token.created, now)} ·{" "}
                  <button className="link" onClick={() => navigator.clipboard.writeText(mint).then(() => app.toast("Contract address copied", "ok"))}>
                    {short(mint)} <Copy size={12} />
                  </button>
                  {token.website && (
                    <a href={token.website} target="_blank" rel="noopener nofollow" title="Website"><Globe size={13} /></a>
                  )}
                  {token.twitter && (
                    <a href={token.twitter} target="_blank" rel="noopener nofollow" title="X / Twitter">𝕏</a>
                  )}
                </div>
              </div>
              <div className="dactions">
                <button className={"icon-btn" + (watched ? " on" : "")} title="Watchlist" onClick={() => app.toggleWatch(token)}>
                  <Star size={16} fill={watched ? "currentColor" : "none"} />
                </button>
                <button className="icon-btn" title="Set price alert" onClick={() => app.openModal({ kind: "alert", token })}>
                  <Bell size={16} />
                </button>
                <button className="icon-btn" title="Compare" onClick={() => app.toggleCompare(token)}>
                  <Scale size={16} />
                </button>
              </div>
              <div className="dprice">
                <b>{fmtPrice(token.price)}</b>
                <small>
                  {token.fdvOnly ? "FDV" : "MC"} {usd(token.mc)}
                </small>
              </div>
            </>
          ) : (
            <div className="skeleton line" />
          )}
        </div>

        <div className="ctools">
          <div className="seg">
            {TFS.map((x) => (
              <button key={x} className={tf === x ? "on" : ""} onClick={() => setTf(x)}>
                {x}
              </button>
            ))}
          </div>
          <div className="spacer" />
          <button
            className="link"
            onClick={() => {
              const url = location.href.split("?")[0];
              (navigator.share ? navigator.share({ title: token?.symbol, url }) : navigator.clipboard.writeText(url).then(() => app.toast("Link copied", "ok"))).catch(() => {});
            }}
          >
            <Share2 size={13} /> Share
          </button>
          <div className="seg mini">
            <button className={mode === "price" ? "on" : ""} onClick={() => setMode("price")}>Price</button>
            <button className={mode === "mc" ? "on" : ""} onClick={() => setMode("mc")}>MC</button>
          </div>
        </div>

        <div className="chart-box">
          {candles?.length ? (
            <PriceChart candles={candles} mode={mode} supply={token?.supply ?? null} />
          ) : (
            <div className="chart-empty muted">
              {token && !pool ? "Chart appears once the pool is indexed (usually within a minute of launch)." : cErr ? `Chart unavailable: ${cErr}` : "Loading chart…"}
            </div>
          )}
        </div>

        <div className="ttabs">
          {(["all", "buy", "sell", "traders"] as const).map((k) => (
            <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
              {k === "all" ? "Trades" : k === "buy" ? "Buys" : k === "sell" ? "Sells" : "Traders"}
            </button>
          ))}
          <div className="spacer" />
          <a className="muted small" href="https://www.tradingview.com/" target="_blank" rel="noopener">
            TradingView Lightweight Charts™
          </a>
        </div>
        <div className="scroll trades-wrap">
          {tab === "traders" ? <Traders trades={trades || []} chain={chain} /> : <Trades trades={(trades || []).filter((t) => tab === "all" || t.kind === tab)} now={now} chain={chain} />}
        </div>
      </section>

      <section className="right">
        {token && (
          <>
            <div className="wstats">
              {WINDOWS.map((x) => {
                const c = token.stats[x.id]?.change;
                return (
                  <button key={x.id} className={statW === x.id ? "on" : ""} onClick={() => setStatW(x.id)}>
                    <small>{x.label}</small>
                    <b className={c == null ? "" : c >= 0 ? "green" : "red"}>{pct(c)}</b>
                  </button>
                );
              })}
            </div>
            <div className="vstats">
              <div><small>Volume</small><b>{usd(s?.vol)}</b></div>
              <div><small>Buys</small><b className="green">{num(s?.buys)}</b></div>
              <div><small>Sells</small><b className="red">{num(s?.sells)}</b></div>
            </div>
            {net.family === "solana" ? (
              <SwapPanel token={token} autoFocus={params.get("buy") === "1"} />
            ) : net.family === "evm" ? (
              <EvmSwapPanel token={token} chain={chain} autoFocus={params.get("buy") === "1"} />
            ) : (
              <TronTrade token={token} />
            )}
            <div className="tdetails">
              <h3>Token details</h3>
              <div className="kv"><span>Pool</span><b>{token.dex || token.launchpad || "—"}</b></div>
              <div className="kv"><span>Liquidity</span><b>{usd(token.liq)}</b></div>
              <div className="kv"><span>Holders</span><b>{num(token.holders)}</b></div>
              <div className="kv"><span>Top holders</span><b>{token.audit.topHolders == null ? "—" : `${token.audit.topHolders.toFixed(2)}%`}</b></div>
              {token.gtScore != null && <div className="kv"><span>GeckoTerminal score</span><b>{token.gtScore.toFixed(0)} / 100</b></div>}
              {chain === "sol" && <>
              <div className="kv"><span>Mint authority</span><b className={token.audit.mintDisabled === false ? "red" : ""}>{token.audit.mintDisabled == null ? "—" : token.audit.mintDisabled ? "Disabled" : "Enabled"}</b></div>
              <div className="kv"><span>Freeze authority</span><b className={token.audit.freezeDisabled === false ? "red" : ""}>{token.audit.freezeDisabled == null ? "—" : token.audit.freezeDisabled ? "Disabled" : "Enabled"}</b></div>
              </>}
              {token.dev && <div className="kv"><span>Creator</span><a href={ex.address(token.dev)} target="_blank" rel="noopener">{short(token.dev)} <ExternalLink size={12} /></a></div>}
              <a className="green small" href={ex.token(mint)} target="_blank" rel="noopener">
                View token on {ex.name} <ArrowUpRight size={13} />
              </a>
              <p className="warn">Unverified tokens can lose all value. Check the contract address before signing.</p>
            </div>
          </>
        )}
      </section>
    </main>
  );
}

function Trades({ trades, now, chain }: { trades: Trade[]; now: number; chain: ChainId }) {
  if (!trades.length) return <p className="empty">No trades yet.</p>;
  return (
    <table className="trades">
      <thead>
        <tr>
          <th>Age</th><th>Type</th><th className="r">Price</th><th className="r">Amount</th><th className="r">Total</th><th className="r">Maker</th>
        </tr>
      </thead>
      <tbody>
        {trades.map((t) => (
          <tr key={t.tx + t.kind}>
            <td className="muted">{age(t.time, now)}</td>
            <td className={t.kind === "buy" ? "green" : "red"}>{t.kind === "buy" ? "Buy" : "Sell"}</td>
            <td className="r">{fmtPrice(t.price)}</td>
            <td className="r">{num(t.amount)}</td>
            <td className="r">{usd(t.usd)}</td>
            <td className="r">
              <a href={CHAINS[chain].explorer.tx(t.tx)} target="_blank" rel="noopener">
                {short(t.maker)} <ArrowUpRight size={11} />
              </a>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Traders({ trades, chain }: { trades: Trade[]; chain: ChainId }) {
  const rows = useMemo(() => {
    const m = new Map<string, { maker: string; buys: number; sells: number; bought: number; sold: number }>();
    for (const t of trades) {
      const r = m.get(t.maker) || { maker: t.maker, buys: 0, sells: 0, bought: 0, sold: 0 };
      if (t.kind === "buy") {
        r.buys++;
        r.bought += t.usd;
      } else {
        r.sells++;
        r.sold += t.usd;
      }
      m.set(t.maker, r);
    }
    return [...m.values()].sort((a, b) => b.bought + b.sold - (a.bought + a.sold));
  }, [trades]);
  if (!rows.length) return <p className="empty">No traders yet.</p>;
  return (
    <table className="trades">
      <thead>
        <tr>
          <th>Trader</th><th className="r">Buys</th><th className="r">Bought</th><th className="r">Sells</th><th className="r">Sold</th><th className="r">Net</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.maker}>
            <td>
              <a href={CHAINS[chain].explorer.address(r.maker)} target="_blank" rel="noopener">{short(r.maker)}</a>
            </td>
            <td className="r green">{r.buys}</td>
            <td className="r">{usd(r.bought)}</td>
            <td className="r red">{r.sells}</td>
            <td className="r">{usd(r.sold)}</td>
            <td className={"r " + (r.sold - r.bought >= 0 ? "green" : "red")}>{usd(r.sold - r.bought)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
