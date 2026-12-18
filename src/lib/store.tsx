"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Feed, Token, Window } from "./types";
import { SOL_MINT } from "./config";
import { CHAINS, chainOf, tokenHref, type ChainId } from "./chains";
import { price as fmtPrice } from "./format";

/* ---------- persisted state ---------- */
function useStored<T>(key: string, initial: T) {
  const [v, setV] = useState<T>(initial);
  const loaded = useRef(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem("ct:" + key);
      if (raw) setV({ ...(typeof initial === "object" && !Array.isArray(initial) ? initial : {}), ...JSON.parse(raw) } as T);
      if (raw && Array.isArray(initial)) setV(JSON.parse(raw));
    } catch {}
    loaded.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    if (!loaded.current) return;
    try {
      localStorage.setItem("ct:" + key, JSON.stringify(v));
    } catch {}
  }, [key, v]);
  return [v, setV] as const;
}

export type ColumnId = "newPairs" | "pumpfun" | "trending";
export const COLUMNS: { id: ColumnId; title: string; color: string; icon: "sprout" | "flame" | "trend" }[] = [
  { id: "newPairs", title: "New Pairs", color: "#72f6b1", icon: "sprout" },
  { id: "pumpfun", title: "Pump.fun Vol", color: "#ffb35c", icon: "flame" },
  { id: "trending", title: "Trending", color: "#4da3ff", icon: "trend" },
];

export type Filters = {
  minLiq: number;
  minMc: number;
  minVol: number;
  direction: "all" | "up" | "down";
  flow: "all" | "buys" | "sells";
};
export const EMPTY_FILTERS: Filters = { minLiq: 0, minMc: 0, minVol: 0, direction: "all", flow: "all" };

export type SortKey = "default" | "mc" | "vol" | "change" | "age" | "liq" | "tx";

export type Settings = {
  slippage: number; // percent
  priorityMax: number; // SOL
  buyPresets: number[];
  confirm: boolean;
  quickBuy: number; // SOL
};
export type Display = {
  columns: Record<ColumnId, boolean>;
  compact: boolean;
  metrics: boolean;
  ticker: boolean;
  rail: boolean;
};
export type Alert = { id: string; chain?: ChainId; mint: string; symbol: string; dir: "above" | "below"; price: number; hit?: number };
export type Hidden = { mint: string; symbol: string };

type Ctx = {
  chain: ChainId;
  setChain: (c: ChainId) => void;
  nativePrice: number | null;
  window: Window;
  setWindow: (w: Window) => void;
  feed: Feed | null;
  feedError: string | null;
  refresh: () => void;
  launches: Token[];
  live: boolean;
  solPrice: number | null;
  settings: Settings;
  setSettings: (s: Settings) => void;
  display: Display;
  setDisplay: (d: Display) => void;
  filters: Filters;
  setFilters: (f: Filters) => void;
  colFilters: Partial<Record<ColumnId, Filters>>;
  setColFilter: (c: ColumnId, f: Filters | null) => void;
  sort: SortKey;
  setSort: (s: SortKey) => void;
  paused: Partial<Record<ColumnId, boolean>>;
  togglePause: (c: ColumnId) => void;
  watchlist: Token[];
  toggleWatch: (t: Token) => void;
  isWatched: (mint: string) => boolean;
  recent: Token[];
  addRecent: (t: Token) => void;
  clearRecent: () => void;
  hidden: Hidden[];
  hide: (t: Token) => void;
  unhide: (mint: string) => void;
  compare: Token[];
  toggleCompare: (t: Token) => void;
  alerts: Alert[];
  addAlert: (a: Omit<Alert, "id">) => void;
  removeAlert: (id: string) => void;
  toast: (msg: string, kind?: "ok" | "err" | "info", link?: { href: string; label: string }) => void;
  toasts: Toast[];
  modal: ModalState;
  openModal: (m: ModalState) => void;
};
export type Toast = { id: number; msg: string; kind: "ok" | "err" | "info"; link?: { href: string; label: string } };
export type ModalState =
  | null
  | { kind: "filters"; column?: ColumnId }
  | { kind: "wallet" }
  | { kind: "settings" }
  | { kind: "alert"; token: Token }
  | { kind: "alerts" }
  | { kind: "hidden" }
  | { kind: "compare" }
  | { kind: "list"; list: "watchlist" | "recent" };

const C = createContext<Ctx | null>(null);
export const useApp = () => {
  const c = useContext(C);
  if (!c) throw new Error("useApp outside provider");
  return c;
};

const snap = (t: Token): Token => ({ ...t });

export function AppProvider({ children }: { children: ReactNode }) {
  const [win, setWin] = useStored<{ w: Window }>("window", { w: "h1" });
  const [chainS, setChainS] = useStored<{ c: ChainId }>("chain", { c: "sol" });
  const chain = chainOf(chainS.c).id;
  const [feed, setFeed] = useState<Feed | null>(null);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [launches, setLaunches] = useState<Token[]>([]);
  const [live, setLive] = useState(false);
  const [solPrice, setSolPrice] = useState<number | null>(null);
  const [settings, setSettings] = useStored<Settings>("settings", {
    slippage: 5,
    priorityMax: 0.001,
    buyPresets: [0.01, 0.1, 0.5, 1],
    confirm: true,
    quickBuy: 0.1,
  });
  const [display, setDisplay] = useStored<Display>("display", {
    columns: { newPairs: true, pumpfun: true, trending: true },
    compact: false,
    metrics: true,
    ticker: true,
    rail: true,
  });
  const [filters, setFilters] = useStored<Filters>("filters", EMPTY_FILTERS);
  const [colFilters, setColFilters] = useStored<Partial<Record<ColumnId, Filters>>>("colFilters", {});
  const [sortS, setSortS] = useStored<{ s: SortKey }>("sort", { s: "default" });
  const [paused, setPaused] = useState<Partial<Record<ColumnId, boolean>>>({});
  const [watchlist, setWatchlist] = useStored<Token[]>("watchlist", []);
  const [recent, setRecent] = useStored<Token[]>("recent", []);
  const [hidden, setHidden] = useStored<Hidden[]>("hidden", []);
  const [compare, setCompare] = useStored<Token[]>("compare", []);
  const [alerts, setAlerts] = useStored<Alert[]>("alerts", []);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [modal, setModal] = useState<ModalState>(null);
  const [tick, setTick] = useState(0);

  const toast = useCallback<Ctx["toast"]>((msg, kind = "info", link) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-3), { id, msg, kind, link }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "err" ? 7000 : 4000);
  }, []);

  /* feed polling */
  const w = win.w;
  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const ctrl = new AbortController();
    async function load() {
      if (document.hidden) {
        timer = setTimeout(load, 3000);
        return;
      }
      try {
        const r = await fetch(`/api/feed?chain=${chain}&w=${w}`, { signal: ctrl.signal });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Feed unavailable");
        if (!stop && d.chain === chain) {
          setFeed(d);
          setFeedError(null);
        }
      } catch (e) {
        if (!stop && !(e instanceof DOMException)) setFeedError((e as Error).message);
      }
      if (!stop) timer = setTimeout(load, 8000);
    }
    load();
    return () => {
      stop = true;
      ctrl.abort();
      clearTimeout(timer);
    };
  }, [w, tick, chain]);
  useEffect(() => setFeed(null), [chain]);

  /* SOL price */
  useEffect(() => {
    const load = () =>
      fetch(`/api/tokens?mints=${SOL_MINT}`)
        .then((r) => r.json())
        .then((d: Token[]) => Array.isArray(d) && d[0]?.price && setSolPrice(d[0].price))
        .catch(() => {});
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, []);

  /* PumpPortal new-token stream */
  const solRef = useRef<number | null>(null);
  solRef.current = solPrice;
  useEffect(() => {
    let ws: WebSocket | null = null;
    let retry: ReturnType<typeof setTimeout>;
    let closed = false;
    const connect = () => {
      try {
        ws = new WebSocket("wss://pumpportal.fun/api/data");
      } catch {
        return;
      }
      ws.onopen = () => {
        setLive(true);
        ws?.send(JSON.stringify({ method: "subscribeNewToken" }));
      };
      ws.onmessage = (ev) => {
        try {
          const m = JSON.parse(ev.data);
          if (!m.mint || !m.symbol) return;
          const sol = solRef.current;
          const t: Token = {
            mint: m.mint,
            symbol: String(m.symbol).slice(0, 20),
            name: String(m.name || m.symbol).slice(0, 40),
            img: null,
            dec: 6,
            price: sol && m.marketCapSol ? (m.marketCapSol * sol) / 1e9 : null,
            mc: sol && m.marketCapSol ? m.marketCapSol * sol : null,
            liq: sol && m.vSolInBondingCurve ? m.vSolInBondingCurve * sol : null,
            holders: null,
            created: Date.now(),
            launchpad: "pump.fun",
            stats: { m5: { change: null, vol: m.solAmount && sol ? m.solAmount * sol : null, buys: m.solAmount ? 1 : 0, sells: 0, traders: 1 } },
          };
          setLaunches((l) => [t, ...l.filter((x) => x.mint !== t.mint)].slice(0, 40));
        } catch {}
      };
      ws.onclose = () => {
        setLive(false);
        if (!closed) retry = setTimeout(connect, 5000);
      };
      ws.onerror = () => ws?.close();
    };
    connect();
    return () => {
      closed = true;
      clearTimeout(retry);
      ws?.close();
    };
  }, []);

  /* price alerts */
  const alertsRef = useRef(alerts);
  alertsRef.current = alerts;
  useEffect(() => {
    const check = async () => {
      const open = alertsRef.current.filter((a) => !a.hit);
      if (!open.length) return;
      try {
        const list = await fetchTokens(open.map((a) => ({ mint: a.mint, chain: a.chain })));
        const hits: string[] = [];
        for (const a of open) {
          const p = list.find((t) => sameAddr(t.mint, a.mint))?.price;
          if (p == null) continue;
          if ((a.dir === "above" && p >= a.price) || (a.dir === "below" && p <= a.price)) {
            hits.push(a.id);
            const msg = `${a.symbol} is ${a.dir} ${fmtPrice(a.price)} (now ${fmtPrice(p)})`;
            toast(msg, "ok", { href: tokenHref(a), label: "Open" });
            try {
              if ("Notification" in window && Notification.permission === "granted") new Notification("Price alert", { body: msg });
            } catch {}
          }
        }
        if (hits.length) setAlerts((all) => all.map((a) => (hits.includes(a.id) ? { ...a, hit: Date.now() } : a)));
      } catch {}
    };
    check();
    const t = setInterval(check, 20000);
    return () => clearInterval(t);
  }, [toast, setAlerts]);

  const value: Ctx = {
    chain,
    setChain: (c) => setChainS({ c }),
    nativePrice: chain === "sol" ? solPrice ?? feed?.nativePrice ?? null : feed?.chain === chain ? feed.nativePrice : null,
    window: w,
    setWindow: (x) => setWin({ w: x }),
    feed,
    feedError,
    refresh: () => setTick((t) => t + 1),
    launches,
    live,
    solPrice,
    settings,
    setSettings,
    display,
    setDisplay,
    filters,
    setFilters,
    colFilters,
    setColFilter: (c, f) =>
      setColFilters((all) => {
        const n = { ...all };
        if (f) n[c] = f;
        else delete n[c];
        return n;
      }),
    sort: sortS.s,
    setSort: (s) => setSortS({ s }),
    paused,
    togglePause: (c) => setPaused((p) => ({ ...p, [c]: !p[c] })),
    watchlist,
    toggleWatch: (t) =>
      setWatchlist((l) => (l.some((x) => x.mint === t.mint) ? l.filter((x) => x.mint !== t.mint) : [snap(t), ...l].slice(0, 100))),
    isWatched: (m) => watchlist.some((x) => x.mint === m),
    recent,
    addRecent: (t) => setRecent((l) => [snap(t), ...l.filter((x) => x.mint !== t.mint)].slice(0, 30)),
    clearRecent: () => setRecent([]),
    hidden,
    hide: (t) => {
      setHidden((l) => [{ mint: t.mint, symbol: t.symbol }, ...l.filter((x) => x.mint !== t.mint)]);
      toast(`${t.symbol} hidden`, "info");
    },
    unhide: (m) => setHidden((l) => l.filter((x) => x.mint !== m)),
    compare,
    toggleCompare: (t) => {
      if (compare.some((x) => x.mint === t.mint)) return setCompare((l) => l.filter((x) => x.mint !== t.mint));
      if (compare.length >= 4) return toast("Compare holds up to 4 tokens", "err");
      setCompare((l) => [...l, snap(t)]);
      toast(`${t.symbol} added to compare`, "info");
    },
    alerts,
    addAlert: (a) => {
      setAlerts((l) => [...l, { ...a, id: String(Date.now()) }]);
      try {
        if ("Notification" in window && Notification.permission === "default") Notification.requestPermission();
      } catch {}
      toast(`Alert set: ${a.symbol} ${a.dir} ${fmtPrice(a.price)}`, "ok");
    },
    removeAlert: (id) => setAlerts((l) => l.filter((a) => a.id !== id)),
    toast,
    toasts,
    modal,
    openModal: setModal,
  };
  const memo = useMemo(() => value, Object.values(value)); // eslint-disable-line react-hooks/exhaustive-deps
  return <C.Provider value={memo}>{children}</C.Provider>;
}

/* ---------- helpers ---------- */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export function applyFilters(list: Token[], f: Filters, w: Window): Token[] {
  return list.filter((t) => {
    const s = t.stats[w];
    if (f.minLiq && (t.liq ?? 0) < f.minLiq) return false;
    if (f.minMc && (t.mc ?? 0) < f.minMc) return false;
    if (f.minVol && (s?.vol ?? 0) < f.minVol) return false;
    if (f.direction === "up" && !((s?.change ?? 0) > 0)) return false;
    if (f.direction === "down" && !((s?.change ?? 0) < 0)) return false;
    if (f.flow === "buys" && !((s?.buys ?? 0) > (s?.sells ?? 0))) return false;
    if (f.flow === "sells" && !((s?.sells ?? 0) > (s?.buys ?? 0))) return false;
    return true;
  });
}

export function sortTokens(list: Token[], k: SortKey, w: Window): Token[] {
  if (k === "default") return list;
  const v = (t: Token) => {
    const s = t.stats[w];
    switch (k) {
      case "mc": return t.mc ?? -1;
      case "vol": return s?.vol ?? -1;
      case "change": return s?.change ?? -1e9;
      case "age": return t.created ?? 0;
      case "liq": return t.liq ?? -1;
      case "tx": return (s?.buys ?? 0) + (s?.sells ?? 0);
    }
  };
  return [...list].sort((a, b) => v(b) - v(a));
}

/** Batch-fetch live token data, grouped by chain (one request per chain). */
export async function fetchTokens(list: { mint: string; chain?: ChainId }[]): Promise<Token[]> {
  const by = new Map<ChainId, string[]>();
  for (const t of list) {
    const c = t.chain || "sol";
    by.set(c, [...(by.get(c) || []), t.mint]);
  }
  const out = await Promise.all(
    [...by].map(([c, mints]) =>
      fetch(`/api/tokens?chain=${c}&mints=${[...new Set(mints)].join(",")}`)
        .then((r) => r.json())
        .then((d: Token[]) => (Array.isArray(d) ? d : []))
        .catch(() => [] as Token[]),
    ),
  );
  return out.flat();
}

/** Find a fetched token by address (EVM addresses compare case-insensitively). */
export const sameAddr = (a: string, b: string) => a === b || (a.startsWith("0x") && a.toLowerCase() === b.toLowerCase());
export { CHAINS };
