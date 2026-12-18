"use client";

import { getWallets } from "@wallet-standard/app";
import type { Wallet, WalletAccount } from "@wallet-standard/base";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

const CHAIN = "solana:mainnet";
type ConnectFeature = { connect: (i?: { silent?: boolean }) => Promise<{ accounts: readonly WalletAccount[] }> };
type DisconnectFeature = { disconnect: () => Promise<void> };
type EventsFeature = { on: (e: "change", cb: (p: { accounts?: readonly WalletAccount[] }) => void) => () => void };
type SignAndSend = {
  signAndSendTransaction: (
    ...i: { account: WalletAccount; chain: string; transaction: Uint8Array; options?: Record<string, unknown> }[]
  ) => Promise<{ signature: Uint8Array }[]>;
};
type SignOnly = {
  signTransaction: (...i: { account: WalletAccount; chain?: string; transaction: Uint8Array }[]) => Promise<{ signedTransaction: Uint8Array }[]>;
};

const feat = <T,>(w: Wallet, name: string) => (w.features as Record<string, unknown>)[name] as T | undefined;
const isSolana = (w: Wallet) =>
  w.chains.some((c) => c.startsWith("solana:")) &&
  !!feat(w, "standard:connect") &&
  (!!feat(w, "solana:signAndSendTransaction") || !!feat(w, "solana:signTransaction"));

type Ctx = {
  wallets: Wallet[];
  wallet: Wallet | null;
  address: string | null;
  connecting: boolean;
  connect: (w: Wallet) => Promise<void>;
  disconnect: () => Promise<void>;
  /** Signs and sends a serialized transaction; returns the base58 signature. */
  sendTransaction: (tx: Uint8Array) => Promise<string>;
};
const C = createContext<Ctx | null>(null);
export const useWallet = () => {
  const c = useContext(C);
  if (!c) throw new Error("useWallet outside provider");
  return c;
};

/* ---------- mobile helpers ---------- */
export const isMobile = () =>
  typeof navigator !== "undefined" &&
  (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    // iPadOS reports itself as a Mac; a touch screen gives it away.
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));

export type DeepLink = { name: string; href: string; scheme?: string };

/**
 * Opens a wallet app. Tries its own app scheme first (opens the app directly when installed). If the page is still
 * in front after a moment, the app did not open, so it falls back to the universal link (which also leads to the
 * download page when the app is missing).
 */
export function openDeepLink(l: DeepLink) {
  if (!l.scheme) {
    location.href = l.href;
    return;
  }
  let left = false;
  const away = () => {
    if (document.visibilityState === "hidden") left = true;
  };
  document.addEventListener("visibilitychange", away);
  addEventListener("pagehide", away);
  setTimeout(() => {
    document.removeEventListener("visibilitychange", away);
    removeEventListener("pagehide", away);
    if (!left && document.visibilityState === "visible") location.href = l.href;
  }, 1800);
  location.href = l.scheme;
}

/** Universal links that open the current page inside each wallet's in-app browser. */
export function openInWalletLinks(url: string): DeepLink[] {
  const u = encodeURIComponent(url);
  const ref = encodeURIComponent(new URL(url).origin);
  return [
    { name: "Phantom", href: `https://phantom.app/ul/browse/${u}?ref=${ref}` },
    { name: "Solflare", href: `https://solflare.com/ul/v1/browse/${u}?ref=${ref}` },
    { name: "Backpack", href: `https://backpack.app/ul/v1/browse/${u}?ref=${ref}` },
    // coin_id 501 = Solana, so Trust's in-app browser starts on the Solana network.
    { name: "Trust Wallet", href: `https://link.trustwallet.com/open_url?coin_id=501&url=${u}`, scheme: `trust://open_url?coin_id=501&url=${u}` },
  ];
}

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
export function base58(bytes: Uint8Array): string {
  const digits = [0];
  for (const b of bytes) {
    let carry = b;
    for (let i = 0; i < digits.length; i++) {
      carry += digits[i] << 8;
      digits[i] = carry % 58;
      carry = (carry / 58) | 0;
    }
    while (carry) {
      digits.push(carry % 58);
      carry = (carry / 58) | 0;
    }
  }
  let out = "";
  for (const b of bytes) {
    if (b !== 0) break;
    out += "1";
  }
  for (let i = digits.length - 1; i >= 0; i--) out += B58[digits[i]];
  return out;
}
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));

export function WalletProvider({ children }: { children: ReactNode }) {
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [account, setAccount] = useState<WalletAccount | null>(null);
  const [connecting, setConnecting] = useState(false);

  /* Android Chrome: register Solana's Mobile Wallet Adapter as a standard wallet. */
  useEffect(() => {
    if (!/Android/i.test(navigator.userAgent)) return;
    import("@solana-mobile/wallet-standard-mobile")
      .then((m) =>
        m.registerMwa({
          appIdentity: { name: document.title.split(" ")[0] || "App", uri: location.origin, icon: "/icon.svg" },
          authorizationCache: m.createDefaultAuthorizationCache(),
          chains: [CHAIN],
          chainSelector: m.createDefaultChainSelector(),
          onWalletNotFound: m.createDefaultWalletNotFoundHandler(),
        }),
      )
      .catch(() => {});
  }, []);

  useEffect(() => {
    const api = getWallets();
    const sync = () => setWallets(api.get().filter(isSolana));
    sync();
    const offs = [api.on("register", sync), api.on("unregister", sync)];
    return () => offs.forEach((o) => o());
  }, []);

  const connect = useCallback(async (w: Wallet, silent = false) => {
    const f = feat<ConnectFeature>(w, "standard:connect");
    if (!f) throw new Error("Wallet cannot connect");
    setConnecting(true);
    try {
      const { accounts } = await f.connect(silent ? { silent: true } : undefined);
      const acc = accounts.find((a) => a.chains.some((c) => c.startsWith("solana:"))) || accounts[0];
      if (!acc) throw new Error("No account shared");
      setWallet(w);
      setAccount(acc);
      try {
        localStorage.setItem("ct:wallet", w.name);
      } catch {}
    } finally {
      setConnecting(false);
    }
  }, []);

  /* auto reconnect */
  useEffect(() => {
    if (wallet) return;
    let name: string | null = null;
    try {
      name = localStorage.getItem("ct:wallet");
    } catch {}
    const w = name && wallets.find((x) => x.name === name);
    if (w) connect(w, true).catch(() => {});
  }, [wallets, wallet, connect]);

  /* account changes */
  useEffect(() => {
    if (!wallet) return;
    const ev = feat<EventsFeature>(wallet, "standard:events");
    return ev?.on("change", ({ accounts }) => {
      if (!accounts) return;
      if (!accounts.length) {
        setWallet(null);
        setAccount(null);
      } else setAccount(accounts[0]);
    });
  }, [wallet]);

  const disconnect = useCallback(async () => {
    try {
      await feat<DisconnectFeature>(wallet!, "standard:disconnect")?.disconnect();
    } catch {}
    setWallet(null);
    setAccount(null);
    try {
      localStorage.removeItem("ct:wallet");
    } catch {}
  }, [wallet]);

  const sendTransaction = useCallback(
    async (tx: Uint8Array) => {
      if (!wallet || !account) throw new Error("Connect a wallet first");
      const sas = feat<SignAndSend>(wallet, "solana:signAndSendTransaction");
      if (sas) {
        const [r] = await sas.signAndSendTransaction({
          account,
          chain: CHAIN,
          transaction: tx,
          options: { skipPreflight: false, maxRetries: 3 },
        });
        return base58(r.signature);
      }
      const so = feat<SignOnly>(wallet, "solana:signTransaction");
      if (!so) throw new Error("Wallet cannot sign transactions");
      const [s] = await so.signTransaction({ account, chain: CHAIN, transaction: tx });
      const res = await fetch("/api/rpc", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          method: "sendTransaction",
          params: [b64(s.signedTransaction), { encoding: "base64", maxRetries: 3 }],
        }),
      }).then((r) => r.json());
      if (res.error) throw new Error(res.error.message || "Send failed");
      return res.result as string;
    },
    [wallet, account],
  );

  const value = useMemo(
    () => ({ wallets, wallet, address: account?.address || null, connecting, connect: (w: Wallet) => connect(w), disconnect, sendTransaction }),
    [wallets, wallet, account, connecting, connect, disconnect, sendTransaction],
  );
  return <C.Provider value={value}>{children}</C.Provider>;
}

/* ---------- RPC helpers (through our /api/rpc proxy) ---------- */
export async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const r = await fetch("/api/rpc", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ method, params }),
  });
  const d = await r.json();
  if (d.error) throw new Error(typeof d.error === "string" ? d.error : d.error.message);
  return d.result as T;
}

export async function solBalance(owner: string): Promise<number> {
  const r = await rpc<{ value: number }>("getBalance", [owner, { commitment: "confirmed" }]);
  return r.value / 1e9;
}

export async function tokenBalance(owner: string, mint: string): Promise<{ ui: number; raw: bigint; dec: number }> {
  const r = await rpc<{
    value: { account: { data: { parsed: { info: { tokenAmount: { amount: string; decimals: number; uiAmount: number } } } } } }[];
  }>("getTokenAccountsByOwner", [owner, { mint }, { encoding: "jsonParsed", commitment: "confirmed" }]);
  let raw = BigInt(0);
  let dec = 0;
  for (const a of r.value) {
    const ta = a.account.data.parsed.info.tokenAmount;
    raw += BigInt(ta.amount);
    dec = ta.decimals;
  }
  return { raw, dec, ui: Number(raw) / 10 ** dec };
}

export async function confirm(signature: string, timeoutMs = 60000): Promise<"confirmed" | "failed" | "timeout"> {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    await new Promise((r) => setTimeout(r, 2000));
    try {
      const r = await rpc<{ value: ({ err: unknown; confirmationStatus?: string } | null)[] }>("getSignatureStatuses", [[signature]]);
      const s = r.value[0];
      if (s?.err) return "failed";
      if (s && (s.confirmationStatus === "confirmed" || s.confirmationStatus === "finalized")) return "confirmed";
    } catch {}
  }
  return "timeout";
}
