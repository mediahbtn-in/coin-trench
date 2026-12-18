"use client";

import { useRouter } from "next/navigation";
import { Activity, Bell, Copy, Droplet, ExternalLink, EyeOff, Scale, Star, Users, Zap } from "lucide-react";
import { memo } from "react";
import { useApp } from "@/lib/store";
import { age, num, pct, short, usd } from "@/lib/format";
import type { Token } from "@/lib/types";
import { TokenIcon } from "./TokenIcon";
import { CHAINS, tokenHref } from "@/lib/chains";

export const TokenCard = memo(function TokenCard({ t, now, fresh }: { t: Token; now: number; fresh?: boolean }) {
  const router = useRouter();
  const app = useApp();
  const { window: w, display } = app;
  const s = t.stats[w] || t.stats.h24 || t.stats.m5;
  const change = s?.change ?? null;
  const buys = s?.buys ?? null;
  const sells = s?.sells ?? null;
  const tx = (buys ?? 0) + (sells ?? 0);
  const buyPct = tx ? ((buys ?? 0) / tx) * 100 : 0;
  const isNew = t.created && now - t.created < 60_000;
  const watched = app.isWatched(t.mint);
  const comparing = app.compare.some((c) => c.mint === t.mint);
  const alerting = app.alerts.some((a) => a.mint === t.mint && !a.hit);

  const open = (buy = false) => {
    app.addRecent(t);
    const href = tokenHref(t);
    router.push(buy ? href + (href.includes("?") ? "&" : "?") + "buy=1" : href);
  };
  const stop = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    fn();
  };

  return (
    <div
      className={"token" + (fresh ? " fresh" : "") + (display.compact ? " compact" : "")}
      tabIndex={0}
      role="link"
      onClick={() => open()}
      onKeyDown={(e) => e.key === "Enter" && open()}
    >
      <div className="row">
        <TokenIcon src={t.img} symbol={t.symbol} mint={t.mint} chain={t.chain} size={display.compact ? 40 : 62} />
        <div className="info">
          <div className="identity">
            <strong title={t.name}>{t.symbol}</strong>
            <span>{t.name}</span>
            <button className={"sub" + (watched ? " on" : "")} title={watched ? "Remove from watchlist" : "Add to watchlist"} onClick={stop(() => app.toggleWatch(t))}>
              <Star size={14} fill={watched ? "currentColor" : "none"} />
            </button>
          </div>
          <div className="meta">
            {isNew && <em className="new">NEW</em>}
            <b className={t.created && now - t.created < 3600_000 ? "green" : ""}>{age(t.created, now)}</b>
            <button
              title="Copy mint address"
              onClick={stop(() => navigator.clipboard.writeText(t.mint).then(() => app.toast("Mint address copied", "ok")))}
            >
              {short(t.mint)} <Copy size={12} />
            </button>
            <a title={`View on ${CHAINS[t.chain || "sol"].explorer.name}`} href={CHAINS[t.chain || "sol"].explorer.token(t.mint)} target="_blank" rel="noopener" onClick={(e) => e.stopPropagation()}>
              <ExternalLink size={12} />
            </a>
            <span className="rowTools">
              <button title="Compare token" className={comparing ? "on" : ""} onClick={stop(() => app.toggleCompare(t))}>
                <Scale size={13} />
              </button>
              <button title="Set price alert" className={alerting ? "on" : ""} onClick={stop(() => app.openModal({ kind: "alert", token: t }))}>
                <Bell size={13} />
              </button>
              <button title="Hide token" onClick={stop(() => app.hide(t))}>
                <EyeOff size={13} />
              </button>
            </span>
          </div>
          {!display.compact && (
            <div className="risk" title="Unique traders and liquidity">
              <Users size={13} /> <b>{num(s?.traders ?? t.holders)}</b>
              <Droplet size={13} /> <b>{usd(t.liq)}</b>
            </div>
          )}
        </div>
        <div className="numbers">
          <span>
            {t.fdvOnly ? "FDV" : "MC"} <b className="cap">{usd(t.mc)}</b>
          </span>
          <span>
            Vol <b>{usd(s?.vol)}</b>
          </span>
          <strong className={change == null ? "muted" : change > 0 ? "green" : change < 0 ? "red" : ""}>{change == null ? "—" : pct(change)}</strong>
        </div>
      </div>
      {display.metrics && (
        <div className="metrics">
          <span>
            <Activity size={13} /> TX <b>{num(tx)}</b>
          </span>
          <span className="green">B {num(buys)}</span>
          <div className="bar" title={`${buys ?? 0} buys / ${sells ?? 0} sells`}>
            <div style={{ width: `${buyPct}%` }} />
          </div>
          <span className="red">S {sells == null ? "—" : num(sells)}</span>
          <div className="spacer" />
          <button className="buy" onClick={stop(() => open(true))}>
            <Zap size={13} fill="currentColor" /> Buy
          </button>
        </div>
      )}
    </div>
  );
});
