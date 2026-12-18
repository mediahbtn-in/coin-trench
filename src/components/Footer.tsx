"use client";

import Link from "next/link";
import { Activity, Clock3, Pause, Star } from "lucide-react";
import { useState } from "react";
import { useApp, useNow } from "@/lib/store";
import { age } from "@/lib/format";
import { ChainMark, TokenIcon } from "./TokenIcon";
import { CHAINS, tokenHref } from "@/lib/chains";

export function Footer() {
  const { live, nativePrice, chain, launches, feedError, display } = useApp();
  const c = CHAINS[chain];
  const now = useNow();
  const [paused, setPaused] = useState(false);
  const [frozen, setFrozen] = useState(launches);
  const list = (paused ? frozen : launches).slice(0, 25);
  return (
    <footer className="bottom">
      <span className="status">
        <i className={"dot " + (feedError ? "bad" : live ? "live" : "poll")} />
        {feedError ? "Reconnecting…" : chain !== "sol" ? `${c.name} · polling` : live ? "Launches · live" : "Launches · polling"}
      </span>
      <span className="solp">
        <ChainMark chain={chain} size={13} /> {c.native} {nativePrice ? `$${nativePrice < 1 ? nativePrice.toFixed(4) : nativePrice.toFixed(2)}` : "—"}
      </span>
      <Link href="/watchlist">
        <Star size={14} /> Watchlist
      </Link>
      <Link href="/recent">
        <Clock3 size={14} /> Recent
      </Link>
      {display.rail && chain === "sol" && (
        <div className="rail" aria-label="Recent launches">
          <button
            className={"railToggle" + (paused ? " off" : "")}
            onClick={() => {
              setFrozen(launches);
              setPaused((p) => !p);
            }}
            title={paused ? "Resume recent launches" : "Pause recent launches"}
          >
            {paused ? <Pause size={14} /> : <Activity size={14} />}
            <b>New</b>
          </button>
          <div className="railWindow">
            {list.map((t) => (
              <Link key={t.mint} href={tokenHref(t)} className="railItem">
                <TokenIcon src={t.img} symbol={t.symbol} mint={t.mint} size={18} badge={false} />
                <b>{t.symbol}</b>
                <small>{age(t.created, now)}</small>
              </Link>
            ))}
            {!list.length && <span className="muted">Waiting for new launches…</span>}
          </div>
        </div>
      )}
      <span className="credits">
        Data: <a href={`https://www.geckoterminal.com/${c.gt}`} target="_blank" rel="noopener">GeckoTerminal</a> ·{" "}
        {c.family === "evm" ? (
          <a href="https://kyberswap.com" target="_blank" rel="noopener">KyberSwap</a>
        ) : c.family === "tron" ? (
          <a href="https://sun.io" target="_blank" rel="noopener">SunSwap</a>
        ) : (
          <a href="https://jup.ag" target="_blank" rel="noopener">Jupiter</a>
        )}
      </span>
    </footer>
  );
}
