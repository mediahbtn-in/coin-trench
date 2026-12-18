"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, Copy, ExternalLink, LogOut, Search, Settings2, Star, Wallet } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { site } from "@/lib/config";
import { useApp } from "@/lib/store";
import { useWallet } from "@/lib/wallet";
import { isMint, num, pct, short, usd } from "@/lib/format";
import type { Token } from "@/lib/types";
import { Logo, SolMark, TokenIcon } from "./TokenIcon";

const NAV = [
  { href: "/", label: "Trenches" },
  { href: "/pump", label: "Pump.fun" },
  { href: "/trending", label: "Trending" },
  { href: "/watchlist", label: "Watchlist", icon: true },
  { href: "/recent", label: "Recent" },
];

export function Header() {
  const path = usePathname();
  const { openModal } = useApp();
  const { address, disconnect } = useWallet();
  const [menu, setMenu] = useState(false);
  const { toast } = useApp();

  return (
    <header className="top">
      <Link href="/" className="brand">
        <Logo />
        <span>{site.name}</span>
      </Link>
      <nav className="mainnav">
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} className={path === n.href ? "on" : ""}>
            {n.icon && <Star size={15} />}
            {n.label}
          </Link>
        ))}
      </nav>
      <SearchBox />
      <button className="chip chain" title="Solana" onClick={() => toast("Solana is the only supported chain for now", "info")}>
        <SolMark size={14} /> SOL <ChevronDown size={14} />
      </button>
      <button className="icon-btn" title="Settings" onClick={() => openModal({ kind: "settings" })}>
        <Settings2 size={18} />
      </button>
      {address ? (
        <div className="acct">
          <button className="chip" onClick={() => setMenu((m) => !m)}>
            <Wallet size={16} /> {short(address)} <ChevronDown size={14} />
          </button>
          {menu && (
            <div className="menu" onMouseLeave={() => setMenu(false)}>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(address).then(() => toast("Address copied", "ok"));
                  setMenu(false);
                }}
              >
                <Copy size={14} /> Copy address
              </button>
              <a href={`https://solscan.io/account/${address}`} target="_blank" rel="noopener">
                <ExternalLink size={14} /> View on Solscan
              </a>
              <button
                onClick={() => {
                  disconnect();
                  setMenu(false);
                }}
              >
                <LogOut size={14} /> Disconnect
              </button>
            </div>
          )}
        </div>
      ) : (
        <button className="primary connect" onClick={() => openModal({ kind: "wallet" })}>
          <Wallet size={16} /> <span>Connect Wallet</span>
        </button>
      )}
    </header>
  );
}

function SearchBox() {
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [res, setRes] = useState<Token[]>([]);
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState(0);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(t.tagName)) {
        e.preventDefault();
        ref.current?.focus();
      }
    };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, []);

  useEffect(() => {
    const s = q.trim();
    if (s.length < 2) return setRes([]);
    setBusy(true);
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(s)}`, { signal: ctrl.signal })
        .then((r) => r.json())
        .then((d) => {
          setRes(Array.isArray(d) ? d : []);
          setSel(0);
        })
        .catch(() => {})
        .finally(() => setBusy(false));
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  const go = (mint: string) => {
    setOpen(false);
    setQ("");
    ref.current?.blur();
    router.push(`/token/${mint}`);
  };

  return (
    <div className="search">
      <label>
        <Search size={16} />
        <input
          ref={ref}
          value={q}
          maxLength={90}
          placeholder="Search token or CA"
          autoComplete="off"
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") setSel((s) => Math.min(s + 1, res.length - 1));
            else if (e.key === "ArrowUp") setSel((s) => Math.max(s - 1, 0));
            else if (e.key === "Enter") {
              if (res[sel]) go(res[sel].mint);
              else if (isMint(q)) go(q.trim());
            } else if (e.key === "Escape") ref.current?.blur();
          }}
        />
        <kbd>/</kbd>
      </label>
      {open && q.trim().length >= 2 && (
        <div className="results">
          {busy && !res.length && <div className="empty">Searching…</div>}
          {!busy && !res.length && <div className="empty">{isMint(q) ? "Press Enter to open this address" : "No tokens found"}</div>}
          {res.map((t, i) => (
            <button key={t.mint} className={i === sel ? "on" : ""} onMouseDown={() => go(t.mint)} onMouseEnter={() => setSel(i)}>
              <TokenIcon src={t.img} symbol={t.symbol} mint={t.mint} size={30} badge={false} />
              <span className="rn">
                <b>{t.symbol}</b> <small>{t.name}</small>
                <small className="mono">{short(t.mint)}</small>
              </span>
              <span className="rv">
                <b>{usd(t.mc)}</b>
                <small className={(t.stats.h24?.change ?? 0) >= 0 ? "green" : "red"}>{pct(t.stats.h24?.change)}</small>
                <small>Liq {usd(t.liq)} · {num(t.holders)} holders</small>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
