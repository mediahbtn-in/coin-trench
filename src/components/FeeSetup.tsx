"use client";

import { CheckCircle2, CircleAlert, ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";
import { short } from "@/lib/format";

type Info = { bps: number; wallet: string | null; active: boolean; evm?: { bps: number; wallet: string | null; active: boolean } };

/** Owner page: shows whether the swap fee is live and where it goes. */
export function FeeSetup() {
  const [info, setInfo] = useState<Info | null>(null);
  useEffect(() => {
    fetch("/api/fee")
      .then((r) => r.json())
      .then(setInfo)
      .catch(() => {});
  }, []);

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
              <b>{info.active ? `Solana: live at ${info.bps / 100}% of every swap` : "Solana: not charging fees yet"}</b>
              <div className="muted">
                {info.active && info.wallet ? (
                  <>
                    Fees are paid in SOL straight to{" "}
                    <a href={`https://solscan.io/account/${info.wallet}`} target="_blank" rel="noopener">
                      {short(info.wallet, 6, 6)} <ExternalLink size={12} />
                    </a>
                    , inside the same transaction as each swap.
                  </>
                ) : (
                  <>In Vercel → Project → Settings → Environment Variables, add FEE_WALLET with your wallet&apos;s public address, then redeploy.</>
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
                Buys: {info.bps / 100}% of the SOL, BNB or ETH spent. Sells: {info.bps / 100}% of the coin received. Tron trades open SunSwap and pay no fee to you. Traders see the
                fee in the trade review and in Order details. Change the rate with FEE_BPS (100 = 1%, maximum 500).
              </div>
            </div>
          </div>
        </>
      )}
    </main>
  );
}
