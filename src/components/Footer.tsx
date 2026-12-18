"use client";

import Link from "next/link";
import { Activity, Clock3, Pause, Star } from "lucide-react";
import { useState } from "react";
import { useApp, useNow } from "@/lib/store";
import { age } from "@/lib/format";
import { SolMark, TokenIcon } from "./TokenIcon";

export function Footer() {
  const { live, solPrice, launches, feedError, display } = useApp();
  const now = useNow();
  const [paused, setPaused] = useState(false);
  const [frozen, setFrozen] = useState(launches);
  const list = (paused ? frozen : launches).slice(0, 25);
  return (
    <footer className="bottom">
      <span className="status">
        <i className={"dot " + (feedError ? "bad" : live ? "live" : "poll")} />
        {feedError ? "Reconnecting…" : live ? "Launches · live" : "Launches · polling"}
      </span>
      <span className="solp">
        <SolMark size={13} /> SOL {solPrice ? `$${solPrice.toFixed(2)}` : "—"}
      </span>
      <Link href="/watchlist">
        <Star size={14} /> Watchlist
      </Link>
      <Link href="/recent">
        <Clock3 size={14} /> Recent
      </Link>
      {display.rail && (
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
              <Link key={t.mint} href={`/token/${t.mint}`} className="railItem">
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
        Data: <a href="https://www.geckoterminal.com/solana" target="_blank" rel="noopener">GeckoTerminal</a> ·{" "}
        <a href="https://jup.ag" target="_blank" rel="noopener">Jupiter</a>
      </span>
    </footer>
  );
}
