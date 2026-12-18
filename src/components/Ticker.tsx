"use client";

import Link from "next/link";
import { Flame, Pause, Play } from "lucide-react";
import { useState } from "react";
import { useApp } from "@/lib/store";
import { pct } from "@/lib/format";
import { TokenIcon } from "./TokenIcon";
import { tokenHref } from "@/lib/chains";

export function Ticker() {
  const { feed, window: w, display } = useApp();
  const [paused, setPaused] = useState(false);
  if (!display.ticker) return null;
  const list = feed?.columns.trending.slice(0, 20) || [];
  const items = list.map((t, i) => {
    const c = t.stats[w]?.change ?? null;
    return (
      <Link key={t.mint + i} href={tokenHref(t)} className="tick">
        <span className="rank">#{i + 1}</span>
        <TokenIcon src={t.img} symbol={t.symbol} mint={t.mint} size={18} badge={false} />
        <b>{t.symbol}</b>
        <span className={c == null ? "" : c >= 0 ? "green" : "red"}>{pct(c)}</span>
      </Link>
    );
  });
  return (
    <section className="ticker">
      <b className="hot">
        <Flame size={15} /> Hot
      </b>
      <div className="tape">
        {list.length ? (
          <div className={"reel" + (paused ? " paused" : "")} style={{ animationDuration: `${Math.max(30, list.length * 4)}s` }}>
            {items}
            <span aria-hidden className="reel-dup">{items}</span>
          </div>
        ) : (
          <span className="muted">Loading trending tokens…</span>
        )}
      </div>
      <button className="icon-btn sm" onClick={() => setPaused((p) => !p)} title={paused ? "Play ticker" : "Pause ticker"} aria-label={paused ? "Play ticker" : "Pause ticker"}>
        {paused ? <Play size={14} /> : <Pause size={14} />}
      </button>
    </section>
  );
}
