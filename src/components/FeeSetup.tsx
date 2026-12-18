"use client";

import { CheckCircle2, CircleAlert, ExternalLink } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useApp } from "@/lib/store";
import { confirm, useWallet } from "@/lib/wallet";
import { short } from "@/lib/format";

type Info = { bps: number; wallet: string | null; ready?: boolean; active: boolean; evm?: { bps: number; wallet: string | null; active: boolean } };

/** Owner page: shows whether the swap fee is live and where it goes. */
export function FeeSetup() {
  const [info, setInfo] = useState<Info | null>(null);
  const load = useCallback(() => {
    fetch("/api/fee", { cache: "no-store" })
      .then((r) => r.json())
      .then(setInfo)
      .catch(() => {});
  }, []);
  useEffect(load, [load]);

  return (
    <main className="fee-page">
      <h1>Swap fee</h1>
      {!info ? (
        <p className="muted">Checking…</p>
      ) : (
        <>
          <div className={"fee-step" + (info.active ? " ok" : "")}>
            {info.active ? <CheckCircle2 size={20} /> : <CircleAlert size={20} />}
            <div>
              <b>
                {info.active
                  ? `Solana: live at ${info.bps / 100}% of every swap`
                  : info.wallet
                    ? "Solana: one-time setup needed"
                    : "Solana: not charging fees yet"}
              </b>
              <div className="muted">
                {!info.wallet ? (
                  <>In Vercel → Project → Settings → Environment Variables, add FEE_WALLET with your wallet&apos;s public address, then redeploy.</>
                ) : info.active ? (
                  <>
                    Fees are collected by Jupiter inside each swap and paid as Wrapped SOL to{" "}
                    <a href={`https://solscan.io/account/${info.wallet}`} target="_blank" rel="noopener">
                      {short(info.wallet, 6, 6)} <ExternalLink size={12} />
                    </a>
                    . It shows in your wallet as &quot;Wrapped SOL&quot; (wSOL); swap or unwrap it to SOL whenever you like.
                  </>
                ) : (
                  <>
                    Your fee wallet needs a Wrapped SOL account to receive fees (about 0.002 SOL, paid once). Connect the fee wallet{" "}
                    <b>{short(info.wallet, 4, 4)}</b> and create it below. Swaps run without a fee until then.
                    <div className="row-gap" style={{ marginTop: 10 }}>
                      <SetupButton wallet={info.wallet} onDone={load} />
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
          <div className={"fee-step" + (info.evm?.active ? " ok" : "")}>
            {info.evm?.active ? <CheckCircle2 size={20} /> : <CircleAlert size={20} />}
            <div>
              <b>{info.evm?.active ? `BNB Chain, Base, Ethereum: live at ${info.evm.bps / 100}%` : "BNB Chain, Base, Ethereum: not charging yet"}</b>
              <div className="muted">
                {info.evm?.active && info.evm.wallet ? (
                  <>
                    Fees are paid in BNB or ETH to{" "}
                    <a href={`https://debank.com/profile/${info.evm.wallet}`} target="_blank" rel="noopener">
                      {short(info.evm.wallet, 6, 6)} <ExternalLink size={12} />
                    </a>{" "}
                    (one address on all three networks), collected by the KyberSwap router in the swap itself.
                  </>
                ) : (
                  <>Add EVM_FEE_WALLET with a 0x… address you control (MetaMask, Trust Wallet…) in Vercel, then redeploy.</>
                )}
              </div>
            </div>
          </div>
          <div className="fee-step ok">
            <CheckCircle2 size={20} />
            <div>
              <b>How it&apos;s charged</b>
              <div className="muted">
                Buys: {info.bps / 100}% of the SOL, BNB or ETH spent (included in the amount). Sells: {info.bps / 100}% of the coin received. Tron trades open SunSwap and pay no fee to you. Traders see the
                fee in the trade review and in Order details. Change the rate with FEE_BPS (100 = 1%, maximum 500).
              </div>
            </div>
          </div>
        </>
      )}
    </main>
  );
}

function SetupButton({ wallet, onDone }: { wallet: string; onDone: () => void }) {
  const { address, sendTransaction } = useWallet();
  const app = useApp();
  const [busy, setBusy] = useState(false);
  if (app.chain !== "sol")
    return (
      <button className="primary" onClick={() => app.setChain("sol")}>
        Switch to Solana
      </button>
    );
  if (!address)
    return (
      <button className="primary" onClick={() => app.openModal({ kind: "wallet" })}>
        Connect fee wallet
      </button>
    );
  if (address !== wallet) return <span className="red">Connected wallet {short(address, 4, 4)} is not the fee wallet.</span>;
  return (
    <button
      className="primary"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const r = await fetch("/api/fee/setup", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ payer: address }),
          });
          const d = await r.json();
          if (!r.ok) throw new Error(d.error || "Setup failed");
          const sig = await sendTransaction(Uint8Array.from(atob(d.transaction), (c) => c.charCodeAt(0)));
          const res = await confirm(sig);
          if (res !== "confirmed") throw new Error(res === "failed" ? "Setup transaction failed" : "Still confirming, refresh in a minute");
          app.toast("Fee account created. The fee goes live within a minute.", "ok");
          setTimeout(onDone, 25000);
        } catch (e) {
          const m = (e as Error).message || "Setup failed";
          app.toast(/reject|denied|cancel/i.test(m) ? "Cancelled in wallet" : m, "err");
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? "Creating…" : "Create fee account"}
    </button>
  );
}
