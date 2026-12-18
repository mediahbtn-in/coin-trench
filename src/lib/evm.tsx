"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CHAINS, type ChainId } from "./chains";

/* ---------- EIP-1193 / EIP-6963 ---------- */
type Eip1193 = {
  request: (a: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (e: string, cb: (...a: unknown[]) => void) => void;
  removeListener?: (e: string, cb: (...a: unknown[]) => void) => void;
};
export type EvmWallet = { uuid: string; name: string; icon: string; rdns: string; provider: Eip1193 };
type Announce = CustomEvent<{ info: { uuid: string; name: string; icon: string; rdns: string }; provider: Eip1193 }>;

type Ctx = {
  wallets: EvmWallet[];
  wallet: EvmWallet | null;
  address: string | null;
  chainId: number | null;
  connecting: boolean;
  connect: (w: EvmWallet) => Promise<void>;
  disconnect: () => void;
  /** Switches the wallet to the network, adding it first if the wallet does not know it. */
  ensureChain: (chain: ChainId) => Promise<void>;
  sendTransaction: (tx: { to: string; data: string; value: string; gas?: string }) => Promise<string>;
};
const C = createContext<Ctx | null>(null);
export const useEvm = () => {
  const c = useContext(C);
  if (!c) throw new Error("useEvm outside provider");
  return c;
};

const KEY = "ct:evmWallet";
const hex = (n: bigint | number | string) => "0x" + BigInt(n).toString(16);

export function EvmProvider({ children }: { children: ReactNode }) {
  const [wallets, setWallets] = useState<EvmWallet[]>([]);
  const [wallet, setWallet] = useState<EvmWallet | null>(null);
  const [address, setAddress] = useState<string | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [connecting, setConnecting] = useState(false);
  const tried = useRef(false);

  /* Discover injected wallets (EIP-6963), plus a legacy window.ethereum fallback. */
  useEffect(() => {
    const found = new Map<string, EvmWallet>();
    const onAnnounce = (e: Event) => {
      const { info, provider } = (e as Announce).detail;
      if (!info || !provider || found.has(info.rdns || info.uuid)) return;
      found.set(info.rdns || info.uuid, { ...info, provider });
      setWallets([...found.values()]);
    };
    addEventListener("eip6963:announceProvider", onAnnounce);
    dispatchEvent(new Event("eip6963:requestProvider"));
    const t = setTimeout(() => {
      const eth = (window as unknown as { ethereum?: Eip1193 & { isTrust?: boolean; isMetaMask?: boolean; isCoinbaseWallet?: boolean } }).ethereum;
      if (!found.size && eth) {
        const name = eth.isTrust ? "Trust Wallet" : eth.isCoinbaseWallet ? "Coinbase Wallet" : eth.isMetaMask ? "MetaMask" : "Browser wallet";
        found.set("injected", { uuid: "injected", name, icon: "", rdns: "injected", provider: eth });
        setWallets([...found.values()]);
      }
    }, 600);
    return () => {
      removeEventListener("eip6963:announceProvider", onAnnounce);
      clearTimeout(t);
    };
  }, []);

  const attach = useCallback(async (w: EvmWallet, accounts: string[]) => {
    if (!accounts.length) throw new Error("No account shared");
    setWallet(w);
    setAddress(accounts[0].toLowerCase());
    try {
      setChainId(Number(await w.provider.request({ method: "eth_chainId" })));
    } catch {}
    try {
      localStorage.setItem(KEY, w.rdns);
    } catch {}
  }, []);

  const connect = useCallback(
    async (w: EvmWallet) => {
      setConnecting(true);
      try {
        await attach(w, (await w.provider.request({ method: "eth_requestAccounts" })) as string[]);
      } finally {
        setConnecting(false);
      }
    },
    [attach],
  );

  /* Silent reconnect to the last wallet, if it still shares an account. */
  useEffect(() => {
    if (wallet || tried.current || !wallets.length) return;
    let rdns: string | null = null;
    try {
      rdns = localStorage.getItem(KEY);
    } catch {}
    const w = rdns && wallets.find((x) => x.rdns === rdns);
    if (!w) return;
    tried.current = true;
    w.provider
      .request({ method: "eth_accounts" })
      .then((a) => {
        if ((a as string[]).length) return attach(w, a as string[]);
      })
      .catch(() => {});
  }, [wallets, wallet, attach]);

  useEffect(() => {
    const p = wallet?.provider;
    if (!p?.on) return;
    const onAcc = (a: unknown) => {
      const list = a as string[];
      if (!list?.length) {
        setWallet(null);
        setAddress(null);
      } else setAddress(list[0].toLowerCase());
    };
    const onChain = (c: unknown) => setChainId(Number(c));
    p.on("accountsChanged", onAcc);
    p.on("chainChanged", onChain);
    return () => {
      p.removeListener?.("accountsChanged", onAcc);
      p.removeListener?.("chainChanged", onChain);
    };
  }, [wallet]);

  const disconnect = useCallback(() => {
    wallet?.provider.request({ method: "wallet_revokePermissions", params: [{ eth_accounts: {} }] }).catch(() => {});
    setWallet(null);
    setAddress(null);
    try {
      localStorage.removeItem(KEY);
    } catch {}
  }, [wallet]);

  const ensureChain = useCallback(
    async (id: ChainId) => {
      const c = CHAINS[id];
      if (!wallet || !c.chainId) throw new Error("Connect a wallet first");
      const current = Number(await wallet.provider.request({ method: "eth_chainId" }));
      if (current === c.chainId) return setChainId(current);
      try {
        await wallet.provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hex(c.chainId) }] });
      } catch (e) {
        const code = (e as { code?: number; data?: { originalError?: { code?: number } } }).code ?? (e as { data?: { originalError?: { code?: number } } }).data?.originalError?.code;
        if (code !== 4902) throw e;
        await wallet.provider.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: hex(c.chainId),
              chainName: c.name,
              nativeCurrency: { name: c.native, symbol: c.native, decimals: 18 },
              rpcUrls: [c.rpc],
              blockExplorerUrls: [c.explorer.address("").replace(/\/address\/$/, "")],
            },
          ],
        });
      }
      setChainId(c.chainId);
    },
    [wallet],
  );

  const sendTransaction = useCallback(
    async (tx: { to: string; data: string; value: string; gas?: string }) => {
      if (!wallet || !address) throw new Error("Connect a wallet first");
      const params: Record<string, string> = { from: address, to: tx.to, data: tx.data, value: hex(tx.value || "0") };
      // KyberSwap's gas estimate plus 30% headroom; wallets re-estimate if it is missing.
      if (tx.gas && Number(tx.gas) > 0) params.gas = hex((BigInt(tx.gas) * BigInt(13)) / BigInt(10));
      return (await wallet.provider.request({ method: "eth_sendTransaction", params: [params] })) as string;
    },
    [wallet, address],
  );

  const value = useMemo(
    () => ({ wallets, wallet, address, chainId, connecting, connect, disconnect, ensureChain, sendTransaction }),
    [wallets, wallet, address, chainId, connecting, connect, disconnect, ensureChain, sendTransaction],
  );
  return <C.Provider value={value}>{children}</C.Provider>;
}

/* ---------- mobile: open this page inside a wallet's in-app browser ---------- */
export function evmWalletLinks(url: string, chain: ChainId): { name: string; href: string; scheme?: string }[] {
  const u = encodeURIComponent(url);
  const bare = url.replace(/^https?:\/\//, "");
  return [
    { name: "MetaMask", href: `https://metamask.app.link/dapp/${bare}` },
    {
      name: "Trust Wallet",
      href: `https://link.trustwallet.com/open_url?coin_id=${CHAINS[chain].trustCoin}&url=${u}`,
      scheme: `trust://open_url?coin_id=${CHAINS[chain].trustCoin}&url=${u}`,
    },
    { name: "Coinbase Wallet", href: `https://go.cb-w.com/dapp?cb_url=${u}` },
  ];
}

/* ---------- reads through /api/evm/rpc ---------- */
async function rpc<T>(chain: ChainId, method: string, params: unknown[]): Promise<T> {
  const r = await fetch("/api/evm/rpc", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chain, method, params }),
  });
  const d = await r.json();
  if (!r.ok || d.error) throw new Error(d.error?.message || d.error || "RPC error");
  return d.result as T;
}
const pad = (a: string) => a.toLowerCase().replace(/^0x/, "").padStart(64, "0");

export async function nativeBalance(chain: ChainId, owner: string): Promise<bigint> {
  return BigInt(await rpc<string>(chain, "eth_getBalance", [owner, "latest"]));
}
export async function erc20Balance(chain: ChainId, token: string, owner: string): Promise<bigint> {
  const r = await rpc<string>(chain, "eth_call", [{ to: token, data: "0x70a08231" + pad(owner) }, "latest"]);
  return BigInt(r === "0x" ? 0 : r);
}
export async function erc20Decimals(chain: ChainId, token: string): Promise<number> {
  const r = await rpc<string>(chain, "eth_call", [{ to: token, data: "0x313ce567" }, "latest"]);
  return Number(BigInt(r === "0x" ? 18 : r));
}
export async function allowance(chain: ChainId, token: string, owner: string, spender: string): Promise<bigint> {
  const r = await rpc<string>(chain, "eth_call", [{ to: token, data: "0xdd62ed3e" + pad(owner) + pad(spender) }, "latest"]);
  return BigInt(r === "0x" ? 0 : r);
}
/** approve(spender, amount) calldata. */
export const approveData = (spender: string, amount: bigint) => "0x095ea7b3" + pad(spender) + amount.toString(16).padStart(64, "0");

export async function waitReceipt(chain: ChainId, hash: string, timeoutMs = 120000): Promise<"confirmed" | "failed" | "timeout"> {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try {
      const r = await rpc<{ status: string } | null>(chain, "eth_getTransactionReceipt", [hash]);
      if (r) return r.status === "0x1" ? "confirmed" : "failed";
    } catch {}
    await new Promise((s) => setTimeout(s, 2500));
  }
  return "timeout";
}

/** base units -> decimal number (for display only). */
export const fromUnits = (v: bigint | string, dec: number) => Number(BigInt(v)) / 10 ** dec;
/** decimal string -> base units, without float rounding. */
export function toUnits(s: string, dec: number): bigint {
  const m = s.trim().match(/^(\d*)(?:\.(\d*))?$/);
  if (!m) return BigInt(0);
  const frac = (m[2] || "").slice(0, dec).padEnd(dec, "0");
  return BigInt((m[1] || "0") + frac);
}
