"use client";

import Link from "next/link";
import { ArrowUpRight, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { WALLETS } from "@/lib/config";
import { COLUMNS, EMPTY_FILTERS, fetchTokens, sameAddr, useApp, type Filters, type Settings } from "@/lib/store";
import { isMobile, openDeepLink, openInWalletLinks, useWallet } from "@/lib/wallet";
import { age, num, pct, price, short, usd } from "@/lib/format";
import type { Token } from "@/lib/types";
import { CHAINS, tokenHref } from "@/lib/chains";
import { evmWalletLinks, useEvm, type EvmWallet } from "@/lib/evm";
import { Modal } from "./Modal";
import { TokenIcon } from "./TokenIcon";

export function ModalHost() {
  const { modal, openModal } = useApp();
  const close = () => openModal(null);
  if (!modal) return null;
  switch (modal.kind) {
    case "filters":
      return <FiltersModal column={modal.column} onClose={close} />;
    case "wallet":
      return <WalletModal onClose={close} />;
    case "settings":
      return <SettingsModal onClose={close} />;
    case "alert":
      return <AlertModal token={modal.token} onClose={close} />;
    case "alerts":
      return <AlertsModal onClose={close} />;
    case "hidden":
      return <HiddenModal onClose={close} />;
    case "compare":
      return <CompareModal onClose={close} />;
    default:
      return null;
  }
}

function FiltersModal({ column, onClose }: { column?: (typeof COLUMNS)[number]["id"]; onClose: () => void }) {
  const app = useApp();
  const initial = column ? app.colFilters[column] || EMPTY_FILTERS : app.filters;
  const [f, setF] = useState<Filters>(initial);
  const title = column ? `Filter ${COLUMNS.find((c) => c.id === column)?.title}` : "Filters";
  const n = (k: "minLiq" | "minMc" | "minVol", label: string) => (
    <label className="field">
      <span>{label}</span>
      <input type="number" inputMode="decimal" min={0} placeholder="0" value={f[k] || ""} onChange={(e) => setF({ ...f, [k]: Math.max(0, Number(e.target.value) || 0) })} />
    </label>
  );
  return (
    <Modal title={title} onClose={onClose} sub={column ? "Applies to this column only, on top of the global filters." : undefined}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          if (column) app.setColFilter(column, f);
          else app.setFilters(f);
          onClose();
        }}
      >
        {n("minLiq", "Minimum Liquidity (USD)")}
        {n("minMc", "Minimum Market cap or FDV (USD)")}
        {n("minVol", "Minimum Volume (USD)")}
        <label className="field">
          <span>Price direction</span>
          <select value={f.direction} onChange={(e) => setF({ ...f, direction: e.target.value as Filters["direction"] })}>
            <option value="all">All moves</option>
            <option value="up">Gainers only</option>
            <option value="down">Losers only</option>
          </select>
        </label>
        <label className="field">
          <span>Order flow</span>
          <select value={f.flow} onChange={(e) => setF({ ...f, flow: e.target.value as Filters["flow"] })}>
            <option value="all">All trades</option>
            <option value="buys">More buys than sells</option>
            <option value="sells">More sells than buys</option>
          </select>
        </label>
        <button className="primary block" type="submit">
          Apply filters
        </button>
        <button
          className="ghost block"
          type="button"
          onClick={() => {
            if (column) app.setColFilter(column, null);
            else app.setFilters(EMPTY_FILTERS);
            onClose();
          }}
        >
          Reset
        </button>
      </form>
    </Modal>
  );
}

function WalletModal({ onClose }: { onClose: () => void }) {
  const { chain } = useApp();
  return CHAINS[chain].family === "evm" ? <EvmWalletModal onClose={onClose} /> : <SolWalletModal onClose={onClose} />;
}

const EVM_WALLETS = [
  { name: "MetaMask", match: "metamask", url: "https://metamask.io/download/", color: "#f6851b" },
  { name: "Trust Wallet", match: "trust", url: "https://trustwallet.com/download", color: "#3375bb" },
  { name: "Coinbase Wallet", match: "coinbase", url: "https://www.coinbase.com/wallet/downloads", color: "#0052ff" },
  { name: "Rabby", match: "rabby", url: "https://rabby.io/", color: "#7084ff" },
];

function EvmWalletModal({ onClose }: { onClose: () => void }) {
  const { wallets, connect, connecting, ensureChain } = useEvm();
  const { toast, chain } = useApp();
  const net = CHAINS[chain];
  const [mobile, setMobile] = useState(false);
  const [href, setHref] = useState("");
  useEffect(() => {
    setMobile(isMobile());
    setHref(location.href);
  }, []);
  const known = EVM_WALLETS.map((k) => ({ ...k, w: wallets.find((w) => w.name.toLowerCase().includes(k.match) || w.rdns.toLowerCase().includes(k.match)) }));
  const others = wallets.filter((w) => !known.some((k) => k.w === w));
  const links = href ? evmWalletLinks(href, chain) : [];
  const go = async (w: EvmWallet) => {
    try {
      await connect(w);
      toast(`${w.name} connected`, "ok");
      onClose();
      ensureChain(chain).catch(() => toast(`Switch your wallet to ${net.name} to trade`, "info"));
    } catch (e) {
      toast((e as { code?: number }).code === 4001 ? "Connection rejected" : (e as Error).message || "Connection rejected", "err");
    }
  };
  const icon = (w: EvmWallet, color: string) =>
    w.icon ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={w.icon} alt="" width={34} height={34} />
    ) : (
      <span className="wicon" style={{ background: color }}>{w.name[0]}</span>
    );
  return (
    <Modal title="Connect wallet" sub={`${net.name} · Your keys stay in your wallet`} onClose={onClose}>
      <div className="wallets">
        {known.map((k) => {
          if (k.w)
            return (
              <button key={k.name} className="wallet" disabled={connecting} onClick={() => go(k.w!)}>
                {icon(k.w, k.color)}
                <b>{k.name}</b>
                <span className="green">Detected</span>
              </button>
            );
          const deep = mobile ? links.find((l) => l.name === k.name) : undefined;
          return (
            <a
              key={k.name}
              className="wallet"
              href={deep?.href || k.url}
              target={deep ? undefined : "_blank"}
              rel="noopener"
              onClick={(e) => {
                if (!deep?.scheme) return;
                e.preventDefault();
                openDeepLink(deep);
              }}
            >
              <span className="wicon" style={{ background: k.color }}>{k.name[0]}</span>
              <b>{k.name}</b>
              <span className="green">
                {deep ? "Open in app" : "Get wallet"} <ArrowUpRight size={13} />
              </span>
            </a>
          );
        })}
        {others.map((w) => (
          <button key={w.uuid} className="wallet" disabled={connecting} onClick={() => go(w)}>
            {icon(w, "#555")}
            <b>{w.name}</b>
            <span className="green">Detected</span>
          </button>
        ))}
      </div>
      {mobile && !wallets.length && (
        <p className="sub small">On a phone, pick your wallet to reopen this page inside its app, then tap Connect Wallet again.</p>
      )}
      <Link href="/watchlist" className="ghost block" onClick={onClose}>
        Open local profile
      </Link>
    </Modal>
  );
}

function SolWalletModal({ onClose }: { onClose: () => void }) {
  const { wallets, connect, connecting } = useWallet();
  const { toast } = useApp();
  const [mobile, setMobile] = useState(false);
  const [href, setHref] = useState("");
  useEffect(() => {
    setMobile(isMobile());
    setHref(location.href);
  }, []);
  const known = WALLETS.map((k) => ({ ...k, w: wallets.find((w) => w.name.toLowerCase().startsWith(k.match)) }));
  const others = wallets.filter((w) => !known.some((k) => k.w === w));
  const links = href ? openInWalletLinks(href) : [];
  const go = async (w: (typeof wallets)[number]) => {
    try {
      await connect(w);
      toast(`${w.name} connected`, "ok");
      onClose();
    } catch (e) {
      toast((e as Error).message || "Connection rejected", "err");
    }
  };
  return (
    <Modal title="Connect wallet" sub="Solana · Your keys stay in your wallet" onClose={onClose}>
      <div className="wallets">
        {known.map((k) => {
          if (k.w)
            return (
              <button key={k.name} className="wallet" disabled={connecting} onClick={() => go(k.w!)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={k.w.icon} alt="" width={34} height={34} />
                <b>{k.name}</b>
                <span className="green">Detected</span>
              </button>
            );
          // On phones there is no extension: open this page inside the wallet app's browser instead.
          const deep = mobile ? links.find((l) => l.name === k.name) : undefined;
          return (
            <a
              key={k.name}
              className="wallet"
              href={deep?.href || k.url}
              target={deep ? undefined : "_blank"}
              rel="noopener"
              onClick={(e) => {
                if (!deep?.scheme) return;
                e.preventDefault();
                openDeepLink(deep);
              }}
            >
              <span className="wicon" style={{ background: k.color }}>
                {k.name[0]}
              </span>
              <b>{k.name}</b>
              <span className="green">
                {deep ? "Open in app" : "Get wallet"} <ArrowUpRight size={13} />
              </span>
            </a>
          );
        })}
        {others.map((w) => (
          <button key={w.name} className="wallet" disabled={connecting} onClick={() => go(w)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={w.icon} alt="" width={34} height={34} />
            <b>{w.name === "Mobile Wallet Adapter" ? "Use installed wallet app" : w.name}</b>
            <span className="green">{w.name === "Mobile Wallet Adapter" ? "Android" : "Detected"}</span>
          </button>
        ))}
      </div>
      {mobile && !known.some((k) => k.w) && (
        <p className="sub small">On a phone, pick your wallet to reopen this page inside its app, then tap Connect Wallet again.</p>
      )}
      <Link href="/watchlist" className="ghost block" onClick={onClose}>
        Open local profile
      </Link>
    </Modal>
  );
}

function SettingsModal({ onClose }: { onClose: () => void }) {
  const { settings, setSettings, toast } = useApp();
  const [s, setS] = useState<Settings>(settings);
  return (
    <Modal title="Trading settings" sub="Saved in this browser." onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          const presets = s.buyPresets.filter((x) => x > 0).slice(0, 4);
          setSettings({ ...s, buyPresets: presets.length ? presets : [0.01, 0.1, 0.5, 1] });
          toast("Settings saved", "ok");
          onClose();
        }}
      >
        <label className="field">
          <span>Slippage tolerance (%)</span>
          <input type="number" step="0.1" min={0.1} max={50} value={s.slippage} onChange={(e) => setS({ ...s, slippage: Number(e.target.value) })} />
        </label>
        <div className="presets-row">
          {[1, 5, 10, 20].map((v) => (
            <button type="button" key={v} className={s.slippage === v ? "on" : ""} onClick={() => setS({ ...s, slippage: v })}>
              {v}%
            </button>
          ))}
        </div>
        <label className="field">
          <span>Max priority fee (SOL)</span>
          <input type="number" step="0.0001" min={0} max={0.01} value={s.priorityMax} onChange={(e) => setS({ ...s, priorityMax: Number(e.target.value) })} />
        </label>
        <label className="field">
          <span>Buy amount presets (SOL, comma separated)</span>
          <input
            defaultValue={s.buyPresets.join(", ")}
            onChange={(e) => setS({ ...s, buyPresets: e.target.value.split(",").map((x) => Number(x.trim())).filter((x) => x > 0) })}
          />
        </label>
        <label className="check">
          <input type="checkbox" checked={s.confirm} onChange={(e) => setS({ ...s, confirm: e.target.checked })} />
          Review every trade before it goes to my wallet
        </label>
        <button className="primary block" type="submit">
          Save settings
        </button>
      </form>
    </Modal>
  );
}

function AlertModal({ token, onClose }: { token: Token; onClose: () => void }) {
  const { addAlert, alerts, removeAlert } = useApp();
  const [dir, setDir] = useState<"above" | "below">("above");
  const [val, setVal] = useState(token.price ? String(Number((token.price * 1.5).toPrecision(4))) : "");
  useEffect(() => {
    if (!token.price) return;
    setVal(String(Number((token.price * (dir === "above" ? 1.5 : 0.7)).toPrecision(4))));
  }, [dir, token.price]);
  const mine = alerts.filter((a) => a.mint === token.mint);
  return (
    <Modal title={`Price alert · ${token.symbol}`} sub={`Current price ${price(token.price)}. Checked every 20 seconds while this tab is open.`} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          const p = Number(val);
          if (!(p > 0)) return;
          addAlert({ mint: token.mint, chain: token.chain, symbol: token.symbol, dir, price: p });
          onClose();
        }}
      >
        <div className="seg wide">
          <button type="button" className={dir === "above" ? "on" : ""} onClick={() => setDir("above")}>
            Rises above
          </button>
          <button type="button" className={dir === "below" ? "on" : ""} onClick={() => setDir("below")}>
            Falls below
          </button>
        </div>
        <label className="field">
          <span>Target price (USD)</span>
          <input type="number" step="any" min={0} value={val} onChange={(e) => setVal(e.target.value)} required />
        </label>
        <button className="primary block" type="submit">
          Create alert
        </button>
      </form>
      {mine.length > 0 && (
        <div className="mini-list">
          {mine.map((a) => (
            <div key={a.id}>
              {a.dir} {price(a.price)} {a.hit && <span className="green">· triggered</span>}
              <button className="icon-btn sm" onClick={() => removeAlert(a.id)} title="Delete alert">
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}

function AlertsModal({ onClose }: { onClose: () => void }) {
  const { alerts, removeAlert } = useApp();
  return (
    <Modal title="Price alerts" sub="Set alerts with the bell on any token." onClose={onClose}>
      {!alerts.length && <p className="empty">No alerts yet.</p>}
      <div className="mini-list">
        {alerts.map((a) => (
          <div key={a.id}>
            <Link href={tokenHref(a)} onClick={onClose}>
              <b>{a.symbol}</b>
            </Link>{" "}
            {a.dir} {price(a.price)} {a.hit ? <span className="green">· triggered {age(a.hit)} ago</span> : <span className="muted">· watching</span>}
            <button className="icon-btn sm" onClick={() => removeAlert(a.id)} title="Delete alert">
              <Trash2 size={14} />
            </button>
          </div>
        ))}
      </div>
    </Modal>
  );
}

function HiddenModal({ onClose }: { onClose: () => void }) {
  const { hidden, unhide } = useApp();
  return (
    <Modal title="Hidden tokens" sub="Hidden tokens are removed from every column." onClose={onClose}>
      {!hidden.length && <p className="empty">Nothing hidden.</p>}
      <div className="mini-list">
        {hidden.map((h) => (
          <div key={h.mint}>
            <b>{h.symbol}</b> <span className="muted mono">{short(h.mint)}</span>
            <button className="ghost sm" onClick={() => unhide(h.mint)}>
              Unhide
            </button>
          </div>
        ))}
      </div>
    </Modal>
  );
}

function CompareModal({ onClose }: { onClose: () => void }) {
  const { compare, toggleCompare } = useApp();
  const [live, setLive] = useState<Token[]>(compare);
  useEffect(() => {
    if (!compare.length) return;
    fetchTokens(compare)
      .then((d) => setLive(compare.map((c) => ({ ...c, ...(d.find((x) => sameAddr(x.mint, c.mint)) || {}) }))))
      .catch(() => {});
  }, [compare]);
  const list = live.filter((t) => compare.some((c) => c.mint === t.mint));
  const rows: [string, (t: Token) => string, ((t: Token) => string)?][] = [
    ["Price", (t) => price(t.price)],
    ["Market cap", (t) => usd(t.mc)],
    ["Liquidity", (t) => usd(t.liq)],
    ["Holders", (t) => num(t.holders)],
    ["Age", (t) => age(t.created)],
    ["5m", (t) => pct(t.stats.m5?.change), (t) => cls(t.stats.m5?.change)],
    ["1h", (t) => pct(t.stats.h1?.change), (t) => cls(t.stats.h1?.change)],
    ["6h", (t) => pct(t.stats.h6?.change), (t) => cls(t.stats.h6?.change)],
    ["24h", (t) => pct(t.stats.h24?.change), (t) => cls(t.stats.h24?.change)],
    ["Vol 24h", (t) => usd(t.stats.h24?.vol)],
    ["Buys / Sells 24h", (t) => `${num(t.stats.h24?.buys)} / ${num(t.stats.h24?.sells)}`],
    ["Traders 24h", (t) => num(t.stats.h24?.traders)],
  ];
  return (
    <Modal title="Compare tokens" sub="Add up to 4 tokens with the scale icon." onClose={onClose} wide>
      {!list.length ? (
        <p className="empty">No tokens to compare yet.</p>
      ) : (
        <div className="scroll">
          <table className="compare">
            <thead>
              <tr>
                <th />
                {list.map((t) => (
                  <th key={t.mint}>
                    <Link href={tokenHref(t)} onClick={onClose} className="cmp-head">
                      <TokenIcon src={t.img} symbol={t.symbol} mint={t.mint} size={28} badge={false} />
                      {t.symbol}
                    </Link>
                    <button className="ghost sm" onClick={() => toggleCompare(t)}>
                      Remove
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, fn, c]) => (
                <tr key={label}>
                  <td className="muted">{label}</td>
                  {list.map((t) => (
                    <td key={t.mint} className={c?.(t)}>
                      {fn(t)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}

const cls = (n: number | null | undefined) => (n == null ? "" : n >= 0 ? "green" : "red");
