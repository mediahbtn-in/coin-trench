"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchTokens, useApp, useNow } from "@/lib/store";
import type { Token } from "@/lib/types";
import { TokenCard } from "./TokenCard";

export function SavedGrid({ kind }: { kind: "watchlist" | "recent" }) {
  const app = useApp();
  const saved = kind === "watchlist" ? app.watchlist : app.recent;
  const [live, setLive] = useState<Record<string, Token>>({});
  const now = useNow();
  const key = saved.map((t) => `${t.chain || "sol"}:${t.mint}`).join(",");

  useEffect(() => {
    if (!key) return;
    let stop = false;
    const load = () =>
      fetchTokens(saved)
        .then((d) => {
          if (!stop) setLive(Object.fromEntries(d.map((t) => [t.mint.toLowerCase(), t])));
        })
        .catch(() => {});
    load();
    const t = setInterval(load, 15000);
    return () => {
      stop = true;
      clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <main className="board-wrap">
      <section className="tools">
        <h1>{kind === "watchlist" ? "Watchlist" : "Recently viewed"}</h1>
        <span className="muted">{saved.length} tokens · saved in this browser</span>
        <div className="spacer" />
        {kind === "recent" && saved.length > 0 && (
          <button className="chip" onClick={app.clearRecent}>
            Clear history
          </button>
        )}
      </section>
      {!saved.length ? (
        <div className="empty big">
          {kind === "watchlist" ? "Star tokens to keep them here." : "Tokens you open show up here."} <Link href="/" className="green">Browse the Trenches →</Link>
        </div>
      ) : (
        <div className="grid">
          {saved.map((t) => {
            const l = live[t.mint.toLowerCase()];
            return <TokenCard key={`${t.chain}:${t.mint}`} t={l ? { ...t, ...l, pool: t.pool || l.pool } : t} now={now} />;
          })}
        </div>
      )}
    </main>
  );
}
