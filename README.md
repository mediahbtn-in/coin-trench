# Rugger

A real-time Solana "trenches" terminal: live Pump.fun launches, volume leaders and trending pools,
candlestick charts, trades, and wallet swaps through Jupiter. Built with Next.js (App Router) and React.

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

All upstream calls go through the app's own `/api/*` routes, which cache responses (Next.js data cache plus
`s-maxage` headers) so many visitors share a few upstream requests. GeckoTerminal's free tier is about 30 requests
per minute; for real traffic add a CoinGecko on-chain Pro key.

## Environment variables

Copy `.env.example` to `.env.local`:

- `SOLANA_RPC_URL`: **set a private RPC in production** (Helius, QuickNode, Triton…). The public endpoint is heavily rate limited.
- `COINGECKO_PRO_API_KEY` (optional): higher limits for charts, trades and trending.
- `JUPITER_API_KEY` (optional): uses `api.jup.ag` instead of the free lite API.
- `FEE_WALLET`: public address of the wallet that receives the swap fee, in SOL. Leave empty to charge nothing.
- `FEE_BPS`: fee size in basis points (default `100` = 1%, maximum 500).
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

When `FEE_WALLET` is set, every swap transaction includes one extra instruction: a plain SOL transfer from the trader
to your fee wallet, in the same transaction as the swap (all or nothing).

- **Buys**: `FEE_BPS` of the SOL spent, added on top (0.1 SOL buy at 1% = 0.001 SOL fee).
- **Sells**: `FEE_BPS` of the SOL received, based on the quote.
- The fee is shown in the trade review and Order details. The server computes it and builds the transaction, so it
  can't be removed from the browser.
- `/fees` on your site shows whether the fee is live and where it goes. No on-chain setup is needed.

## How swaps work

1. The browser asks `/api/quote` for a Jupiter quote (refreshed every 10 s).
2. On confirm, `/api/swap` asks Jupiter to build an **unsigned** transaction for the connected wallet.
3. The wallet shows the transaction; the user approves, and the wallet signs and sends it.
4. The app polls the signature through `/api/rpc` and reports the result with a Solscan link.

The server never sees or holds private keys. Memecoins are extremely risky; test with small amounts first.
