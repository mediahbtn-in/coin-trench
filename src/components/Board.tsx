"use client";

import {
  ArrowDownWideNarrow,
  Bell,
  ChevronDown,
  Columns3,
  EyeOff,
  Flame,
  ListFilter,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  Scale,
  SlidersHorizontal,
  Sprout,
  TrendingUp,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { CHAINS, COLUMNS, applyFilters, sortTokens, useApp, useNow, type ColumnId, type SortKey } from "@/lib/store";
import { WINDOWS, type Token } from "@/lib/types";
import { TokenCard } from "./TokenCard";

const SORTS: { id: SortKey; label: string }[] = [
  { id: "default", label: "Default order" },
  { id: "age", label: "Newest" },
  { id: "mc", label: "Market cap" },
  { id: "vol", label: "Volume" },
  { id: "change", label: "Price change" },
  { id: "liq", label: "Liquidity" },
  { id: "tx", label: "Transactions" },
];

const ICONS = { sprout: Sprout, flame: Flame, trend: TrendingUp };

export function useColumnTokens(id: ColumnId): Token[] {
  const { feed, launches, chain } = useApp();
  return useMemo(() => {
    if (!feed && (id !== "newPairs" || chain !== "sol")) return [];
    if (id === "newPairs" && chain === "sol") {
      const fromFeed = feed?.columns.newPairs || [];
      const seen = new Set(fromFeed.map((t) => t.mint));
      return [...launches.filter((t) => !seen.has(t.mint)), ...fromFeed]
        .sort((a, b) => (b.created ?? 0) - (a.created ?? 0))
        .slice(0, 60);
    }
    return feed!.columns[id];
  }, [feed, launches, id, chain]);
}

/** Column title on the current network: the middle column is Pump.fun on Solana and top volume elsewhere. */
export function useColTitle() {
  const { chain } = useApp();
  return (id: ColumnId) => (id === "pumpfun" ? CHAINS[chain].volTitle : COLUMNS.find((c) => c.id === id)!.title);
}

export function Board({ only, title = "Trenches" }: { only?: ColumnId; title?: string }) {
  const app = useApp();
  const colTitle = useColTitle();
  const { display, setDisplay, window: w, setWindow } = app;
  const [focus, setFocus] = useState<ColumnId | null>(only || null);
  const [mobileCol, setMobileCol] = useState<ColumnId>(only || "newPairs");
  const [menu, setMenu] = useState<"display" | "sort" | null>(null);
  const visible = COLUMNS.filter((c) => (focus ? c.id === focus : display.columns[c.id]));
  const filtersOn = JSON.stringify(app.filters) !== JSON.stringify({ minLiq: 0, minMc: 0, minVol: 0, direction: "all", flow: "all" });

  return (
    <main className="board-wrap">
      <section className="tools">
        <h1>{title}</h1>
        <div className="seg" role="tablist" aria-label="Time window">
          {WINDOWS.map((x) => (
            <button key={x.id} role="tab" aria-selected={w === x.id} className={w === x.id ? "on" : ""} onClick={() => setWindow(x.id)}>
              {x.label}
            </button>
          ))}
        </div>
        <div className="spacer" />
        <div className="tooltray">
          <button title="Compare tokens" onClick={() => app.openModal({ kind: "compare" })}>
            <Scale size={16} />
            <span>Compare</span>
            {app.compare.length > 0 && <em>{app.compare.length}</em>}
          </button>
          <button title="Price alerts" onClick={() => app.openModal({ kind: "alerts" })}>
            <Bell size={16} />
            <span>Alerts</span>
            {app.alerts.filter((a) => !a.hit).length > 0 && <em>{app.alerts.filter((a) => !a.hit).length}</em>}
          </button>
          <button title="Hidden tokens" onClick={() => app.openModal({ kind: "hidden" })}>
            <EyeOff size={16} />
            {app.hidden.length > 0 && <em>{app.hidden.length}</em>}
          </button>
          <div className="dd">
            <button title="Sort columns" className={app.sort !== "default" ? "on" : ""} onClick={() => setMenu(menu === "sort" ? null : "sort")}>
              <ArrowDownWideNarrow size={16} />
            </button>
            {menu === "sort" && (
              <div className="menu right" onMouseLeave={() => setMenu(null)}>
                {SORTS.map((s) => (
                  <button key={s.id} className={app.sort === s.id ? "on" : ""} onClick={() => (app.setSort(s.id), setMenu(null))}>
                    {s.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="dd">
          <button className="chip" onClick={() => setMenu(menu === "display" ? null : "display")}>
            <Columns3 size={16} /> Display <ChevronDown size={14} />
          </button>
          {menu === "display" && (
            <div className="menu right checks" onMouseLeave={() => setMenu(null)}>
              <small>Columns</small>
              {COLUMNS.map((c) => (
                <label key={c.id}>
                  <input
                    type="checkbox"
                    checked={display.columns[c.id]}
                    onChange={(e) => setDisplay({ ...display, columns: { ...display.columns, [c.id]: e.target.checked } })}
                  />
                  {colTitle(c.id)}
                </label>
              ))}
              <small>Cards</small>
              <label>
                <input type="checkbox" checked={display.compact} onChange={(e) => setDisplay({ ...display, compact: e.target.checked })} />
                Compact rows
              </label>
              <label>
                <input type="checkbox" checked={display.metrics} onChange={(e) => setDisplay({ ...display, metrics: e.target.checked })} />
                Trade bar &amp; Buy button
              </label>
              <small>Layout</small>
              <label>
                <input type="checkbox" checked={display.ticker} onChange={(e) => setDisplay({ ...display, ticker: e.target.checked })} />
                Hot ticker
              </label>
              <label>
                <input type="checkbox" checked={display.rail} onChange={(e) => setDisplay({ ...display, rail: e.target.checked })} />
                Launch rail
              </label>
            </div>
          )}
        </div>
        <button className={"chip" + (filtersOn ? " active" : "")} onClick={() => app.openModal({ kind: "filters" })}>
          <SlidersHorizontal size={16} /> Filters
        </button>
        <RefreshButton />
      </section>

      {!only && (
        <div className="mobile-tabs seg" role="tablist">
          {COLUMNS.map((c) => (
            <button key={c.id} className={mobileCol === c.id ? "on" : ""} onClick={() => setMobileCol(c.id)}>
              {colTitle(c.id)}
            </button>
          ))}
        </div>
      )}

      {app.feedError && !app.feed && <div className="banner">Market data is unavailable right now ({app.feedError}). Retrying…</div>}

      <div className={"board" + (visible.length === 1 ? " single" : "")} style={{ ["--cols" as string]: visible.length || 1 }}>
        {visible.map((c) => (
          <Column
            key={c.id}
            id={c.id}
            focused={!!focus}
            canUnfocus={!only}
            mobileHidden={!only && c.id !== mobileCol}
            onFocus={() => setFocus(focus ? null : c.id)}
          />
        ))}
        {!visible.length && <div className="empty big">All columns are hidden. Turn them back on from Display.</div>}
      </div>
    </main>
  );
}

function RefreshButton() {
  const { refresh, feed } = useApp();
  const [spin, setSpin] = useState(false);
  useEffect(() => setSpin(false), [feed]);
  return (
    <button
      className="icon-btn"
      title="Refresh market data"
      onClick={() => {
        setSpin(true);
        refresh();
      }}
    >
      <RefreshCw size={16} className={spin ? "spin" : ""} />
    </button>
  );
}

function Column({ id, focused, canUnfocus, mobileHidden, onFocus }: { id: ColumnId; focused: boolean; canUnfocus: boolean; mobileHidden: boolean; onFocus: () => void }) {
  const app = useApp();
  const meta = COLUMNS.find((c) => c.id === id)!;
  const title = useColTitle()(id);
  const Icon = ICONS[meta.icon];
  const raw = useColumnTokens(id);
  const paused = !!app.paused[id];
  const frozen = useRef<Token[]>(raw);
  if (!paused) frozen.current = raw;
  const now = useNow();
  const seen = useRef<Set<string>>(new Set());
  const hidden = useMemo(() => new Set(app.hidden.map((h) => h.mint)), [app.hidden]);
  const colF = app.colFilters[id];

  const list = useMemo(() => {
    let l = frozen.current.filter((t) => !hidden.has(t.mint));
    l = applyFilters(l, app.filters, app.window);
    if (colF) l = applyFilters(l, colF, app.window);
    return sortTokens(l, app.sort, app.window);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frozen.current, hidden, app.filters, colF, app.sort, app.window]);

  const fresh = new Set<string>();
  if (seen.current.size) for (const t of list) if (!seen.current.has(t.mint)) fresh.add(t.mint);
  useEffect(() => {
    for (const t of list) seen.current.add(t.mint);
  }, [list]);

  return (
    <div className={"column" + (mobileHidden ? " m-hide" : "")}>
      <div className="colhead">
        <Icon size={17} color={meta.color} />
        {title} <small>{list.length}</small>
        {paused && <span className="paused-tag">Paused</span>}
        <div className="spacer" />
        {canUnfocus && (
          <button title={focused ? "Show all columns" : "Focus column"} onClick={onFocus}>
            {focused ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
        )}
        <button title={paused ? "Resume feed" : "Pause feed"} className={paused ? "on" : ""} onClick={() => app.togglePause(id)}>
          {paused ? <Play size={15} /> : <Pause size={15} />}
        </button>
        <button title={`Filter ${title}`} className={colF ? "on" : ""} onClick={() => app.openModal({ kind: "filters", column: id })}>
          <ListFilter size={15} />
        </button>
      </div>
      <div className="list">
        {!app.feed && !raw.length
          ? Array.from({ length: 6 }, (_, i) => <div key={i} className="token skeleton" />)
          : list.map((t) => <TokenCard key={t.mint} t={t} now={now} fresh={fresh.has(t.mint)} />)}
        {app.feed && !list.length && <div className="empty">No tokens match. Loosen the filters or unhide tokens.</div>}
      </div>
    </div>
  );
}
