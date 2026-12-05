# Equity Perps Desk

A static, client-side, **non-custodial** screener and order ticket for Hyperliquid **HIP-3** markets (stock, index and commodity perps on builder-deployed DEXs).

- Live market list (24h volume, open interest, funding, max leverage) from Hyperliquid's public API, refreshed every minute.
- Orders are signed in your browser and sent directly to `api.hyperliquid.xyz`. No backend, no analytics, no cookies.
- A trade-only session key (Hyperliquid "API wallet") is generated and stored in your browser; it cannot withdraw.
- Interface fee: **0.04%** of notional per fill, via a Hyperliquid builder code that you approve in your wallet. Builder address: `0x89829557Ba864c1dEb931679713552Ea21913738`.
- Not affiliated with Hyperliquid or any HIP-3 deployer. Not available in Restricted Jurisdictions (see terms.html).

Build: `src/app.js` bundled with esbuild (`@nktkas/hyperliquid`, `viem`) into `assets/app.js`.
Contact / abuse / regulatory inquiries: frog3688@proton.me
License: MIT
