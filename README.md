# Rugger

A real-time multi-chain "trenches" terminal for Solana, BNB Chain, Base, Ethereum and Tron: new pairs, volume leaders
and trending pools, candlestick charts, trades, and wallet swaps (Jupiter on Solana, KyberSwap on the EVM chains).
Built with Next.js (App Router) and React.

> Branding lives in `src/lib/config.ts` (name, title, links), `src/components/TokenIcon.tsx` (`Logo`),
> `src/app/icon.svg` (favicon) and the color variables at the top of `src/app/globals.css` (accent `#a78bfa`).

## Features

- **Trenches board**: three live columns (New Pairs, Pump.fun Vol, Trending) with 5m/1h/6h/24h windows,
  per-column focus, pause and filters, global filters, sort, and display options.
- **Hot ticker** of trending tokens and a **launch rail** fed live by the PumpPortal websocket.
- **Token page**: TradingView Lightweight Charts candles (1m to 1d, price or market cap), trades, buys, sells,
  traders, window stats, token details and audit (mint/freeze authority, holders, top holders).
- **Wallet + swaps**: Phantom, Solflare, Backpack, Trust Wallet and any Wallet Standard wallet. Buy and sell any token through
  Jupiter, with live quotes, slippage, priority fee cap, an optional review step, and on-chain confirmation.
- **Networks**: a picker in the header switches the whole site between Solana, BNB Chain, Base, Ethereum and Tron.
  On EVM chains the middle column is "Top Volume" (24h). Token links carry the network (`/token/<address>?c=bsc`), and
  the watchlist, recent, alerts and compare can mix tokens from different networks.
- **EVM wallets + swaps**: MetaMask, Trust Wallet, Coinbase Wallet, Rabby and any EIP-6963 wallet. Buys and sells through
  the KyberSwap aggregator, with automatic network switching, token approval on the first sell, and receipt tracking.
- **Tron**: board, charts, trades, watchlist and alerts. There is no public swap API to route through, so trading opens
  SunSwap with the token selected (no fee is earned there).
- **Watchlist, recent, price alerts (with browser notifications), compare (up to 4), hidden tokens, search** (`/` shortcut,
  by name, ticker or contract address). All saved in the visitor's browser.

## Data sources (free, no keys required)

| Data | Source |
| --- | --- |
| New tokens, pump.fun volume leaders, token stats, search, prices | Jupiter Tokens API (`lite-api.jup.ag`) |
| Trending pools, OHLCV candles, trades, pool lookup | GeckoTerminal API |
| Live launch stream | PumpPortal websocket (browser) |
| Quotes and swap transactions | Jupiter Swap API |
| Balances, confirmations | Solana RPC (server-side proxy at `/api/rpc`) |
| BNB Chain, Base, Ethereum, Tron boards, charts, trades, search | GeckoTerminal API |
| EVM quotes and swap transactions | KyberSwap Aggregator API |
| EVM balances, allowances, receipts | Public RPCs (server-side proxy at `/api/evm/rpc`) |

All upstream calls go through the app's own `/api/*` routes, which cache responses (Next.js data cache plus
`s-maxage` headers) so many visitors share a few upstream requests. GeckoTerminal's free tier is about 30 requests
per minute; for real traffic add a CoinGecko on-chain Pro key.

## Environment variables

Copy `.env.example` to `.env.local`:

- `SOLANA_RPC_URL`: **set a private RPC in production** (Helius, QuickNode, Triton…). The public endpoint is heavily rate limited.
- `COINGECKO_PRO_API_KEY` (optional): higher limits for charts, trades and trending.
- `JUPITER_API_KEY` (optional): uses `api.jup.ag` instead of the free lite API.
- `FEE_WALLET`: public address of the wallet that receives the Solana swap fee (as Wrapped SOL; one-time setup at `/fees`). Leave empty to charge nothing.
- `EVM_FEE_WALLET`: a `0x…` address that receives the fee on BNB Chain, Base and Ethereum (one address works on all three).
- `FEE_BPS`: fee size in basis points for every network (default `100` = 1%, maximum 500).
- `BSC_RPC_URL`, `BASE_RPC_URL`, `ETH_RPC_URL` (optional): private RPCs for EVM balances and receipts. Public ones are used otherwise.
- `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` (recommended): shared rate limiting across all serverless
  instances. Free tier at upstash.com. Without them each instance keeps its own in-memory counter.
- `ALLOWED_ORIGINS` (optional): extra domains allowed to call the API from a browser, comma separated.

## Abuse protection

Every `/api` route checks two things before calling an upstream service:

- **Rate limits per visitor IP** (per minute): RPC 60, swap builds 12, quotes 40, market data 240.
- **Same-origin check**: browser requests from other websites get `403`, so nobody can embed your backend and spend
  your RPC or API quota. The RPC proxy also only allows the few read methods the app needs, plus `sendTransaction`.

## Phone wallets

- **iPhone and Android browsers**: Connect Wallet offers "Open in app" for Phantom, Solflare, Backpack and Trust Wallet. It reopens
  the current page inside the wallet's in-app browser, where connecting works as on desktop.
- **Android Chrome**: Solana's Mobile Wallet Adapter also appears as "Use installed wallet app" and connects to any
  installed MWA-compatible wallet without leaving the browser.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Deploy to Vercel

1. Import this repository in Vercel (framework preset: Next.js, no extra settings).
2. Add the environment variables above in Project → Settings → Environment Variables.
3. Deploy.

## Swap fee

When `FEE_WALLET` is set, Solana swaps use Jupiter's built-in platform fee (`platformFeeBps` on the quote,
`feeAccount` on the swap). The transaction is a standard Jupiter swap with no extra transfer, which wallet security
scanners treat as normal.

- The fee account is the Wrapped SOL (wSOL) account of `FEE_WALLET`, so the fee is always paid in SOL:
  **buys** pay `FEE_BPS` of the SOL spent (included in the amount), **sells** pay `FEE_BPS` of the SOL received.
- **One-time setup**: that wSOL account must exist (about 0.002 SOL rent). Open `/fees`, connect the fee wallet and press
  "Create fee account". Until it exists, swaps run without a fee.
- Fees arrive as "Wrapped SOL" in the fee wallet; swap or unwrap them to SOL whenever you like.
- The server checks every quote still carries the fee and sets the fee account itself, so it can't be removed or
  redirected from the browser.
- `/fees` on your site shows whether the fee is live and where it goes.

On **BNB Chain, Base and Ethereum**, set `EVM_FEE_WALLET` and the KyberSwap router pays `FEE_BPS` to it inside the swap:

- **Buys**: from the BNB/ETH spent. **Sells**: from the BNB/ETH received (the quote shown is already after the fee).
- KyberSwap does not lock the fee to a quote, so `/api/evm/build` overwrites it with the server's value before building:
  the browser can't remove or redirect it. Fees arrive as native BNB or ETH, no claiming needed.
- Tron trades happen on SunSwap, so no fee is collected there.

## How swaps work

1. The browser asks `/api/quote` for a Jupiter quote (refreshed every 10 s).
2. On confirm, `/api/swap` asks Jupiter to build an **unsigned** transaction for the connected wallet.
3. The wallet shows the transaction; the user approves, and the wallet signs and sends it.
4. The app polls the signature through `/api/rpc` and reports the result with a Solscan link.

On BNB Chain, Base and Ethereum the flow is the same with `/api/evm/quote` and `/api/evm/build` (KyberSwap): the wallet is
switched to the right network first, sells ask for a one-time approval of exactly the amount sold, and the receipt is
polled through `/api/evm/rpc`.

The server never sees or holds private keys. Memecoins are extremely risky; test with small amounts first.
