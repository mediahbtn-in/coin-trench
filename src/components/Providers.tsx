"use client";

import type { ReactNode } from "react";
import { AppProvider } from "@/lib/store";
import { WalletProvider } from "@/lib/wallet";
import { EvmProvider } from "@/lib/evm";
import { Footer } from "./Footer";
import { Header } from "./Header";
import { ModalHost } from "./Modals";
import { Ticker } from "./Ticker";
import { Toasts } from "./Toasts";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <WalletProvider>
      <EvmProvider>
        <AppProvider>
          <Header />
          <Ticker />
          {children}
          <Footer />
          <ModalHost />
          <Toasts />
        </AppProvider>
      </EvmProvider>
    </WalletProvider>
  );
}
