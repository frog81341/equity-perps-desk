# Equity Perps Desk

Open-source, **non-custodial** screener and order ticket for [Hyperliquid](https://hyperliquid.xyz) **HIP-3** markets (stock, index and commodity perps on builder-deployed DEXs).

**Live site:** https://frog81341.github.io/equity-perps-desk/  
**日本語:** https://frog81341.github.io/equity-perps-desk/ja/

This project uses Hyperliquid (HyperCore) for market data and, when trading is enabled, for order routing via a [builder code](https://hyperliquid.gitbook.io/hyperliquid-docs/trading/builder-codes). It is not affiliated with Hyperliquid or any HIP-3 deployer.

## What it does

- Lists live HIP-3 markets (24h volume, open interest, one-hour funding, max leverage) from Hyperliquid's public API, refreshed about once a minute.
- Lets you filter and inspect a market, then approve a **0.04%** builder fee and place an order from your own wallet.
- Orders are signed in the browser and sent directly to `api.hyperliquid.xyz`. There is no backend, no analytics cookies, and no custody of user funds or keys.
- A trade-only session key (Hyperliquid "API wallet") can be created in the browser; under Hyperliquid's rules it cannot withdraw.
- Builder address (public): `0x89829557Ba864c1dEb931679713552Ea21913738`. Anyone can verify fees on-chain.

**Current status:** the screener and the order ticket are live. The interface (builder) account holds the 105 USDC it needs (builder codes require at least 100 USDC in the builder's perps account). The page checks this balance on every load and shows a banner and disables the ticket if it ever drops below 100 USDC or the operator pauses trading.

## Pages

| English | 日本語 |
|---|---|
| [Markets](https://frog81341.github.io/equity-perps-desk/) | [市場](https://frog81341.github.io/equity-perps-desk/ja/) |
| [HIP-3 guide](https://frog81341.github.io/equity-perps-desk/hip3-guide.html) | [案内](https://frog81341.github.io/equity-perps-desk/ja/hip3-guide.html) |
| [Stock / index / commodity list](https://frog81341.github.io/equity-perps-desk/hip3-stock-perps.html) | [一覧](https://frog81341.github.io/equity-perps-desk/ja/stock-perps.html) |
| [Funding comparison](https://frog81341.github.io/equity-perps-desk/hip3-funding.html) | [ファンディング](https://frog81341.github.io/equity-perps-desk/ja/funding.html) |
| [How to use](https://frog81341.github.io/equity-perps-desk/how-to.html) | [使い方](https://frog81341.github.io/equity-perps-desk/ja/how-to.html) |
| [Terms](https://frog81341.github.io/equity-perps-desk/terms.html) | [利用規約](https://frog81341.github.io/equity-perps-desk/ja/terms.html) |
| [Risk disclosure](https://frog81341.github.io/equity-perps-desk/risk.html) | [リスク開示](https://frog81341.github.io/equity-perps-desk/ja/risk.html) |

## How to run it locally

The published site is static files in this repository (GitHub Pages, `main` branch, root). To rebuild the JavaScript bundle after editing the source (kept next to this README as `app.src.js`, developed in the private working tree):

The bundle already in `assets/app.js` is enough to open `index.html` over a local static server. You need a browser wallet only if you want to test signatures. Market data loads from the public API without a wallet.

## Licence and contact

[MIT](LICENSE). Contact and abuse / regulatory inquiries: frog3688@proton.me. If a regulator asks us to stop serving a jurisdiction, we comply the same day (`ops/kill-switch.sh`).
