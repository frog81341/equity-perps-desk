import { HttpTransport, InfoClient, ExchangeClient } from "@nktkas/hyperliquid";
import { SymbolConverter, formatPrice, formatSize } from "@nktkas/hyperliquid/utils";
import { createWalletClient, custom } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const CFG = window.EPD_CONFIG;            // set in config.js
const BUILDER = CFG.builder;
const FEE_TENTHS_BPS = CFG.feeTenthsBps;   // 40 = 4 bps = 0.04%
const FEE_PCT = (FEE_TENTHS_BPS / 1000).toFixed(3).replace(/0+$/, "") + "%";
const transport = new HttpTransport();
const info = new InfoClient({ transport });
const $ = (s) => document.querySelector(s);
const fmt = (n, d = 2) => Number(n).toLocaleString("en-US", { maximumFractionDigits: d });
const state = { markets: [], sel: null, user: null, wallet: null, agent: null, conv: null, builderOk: false };

function log(msg, cls = "") { const el = $("#log"); const p = document.createElement("div"); p.className = cls; p.textContent = new Date().toISOString().slice(11, 19) + "  " + msg; el.prepend(p); }

async function loadMarkets() {
  const dexs = (await info.perpDexs()).filter(Boolean);
  const rows = [];
  await Promise.all(dexs.map(async (d) => {
    try {
      const [meta, ctxs] = await info.metaAndAssetCtxs({ dex: d.name });
      meta.universe.forEach((u, i) => {
        if (u.isDelisted) return; const c = ctxs[i] || {};
        rows.push({ dex: d.name, dexName: d.fullName || d.name, name: u.name, szDecimals: u.szDecimals, maxLev: u.maxLeverage,
          mark: +c.markPx || 0, prev: +c.prevDayPx || 0, vol: +c.dayNtlVlm || 0, oi: (+c.openInterest || 0) * (+c.markPx || 0), funding: +c.funding || 0 });
      });
    } catch (e) { console.warn(d.name, e); }
  }));
  rows.sort((a, b) => b.vol - a.vol); state.markets = rows; renderMarkets();
  $("#mkt-count").textContent = `${rows.length} HIP-3 markets across ${dexs.length} builder-deployed DEXs`;
}

function renderMarkets() {
  const q = $("#q").value.trim().toLowerCase(); const tb = $("#mkts tbody"); tb.innerHTML = "";
  state.markets.filter(m => !q || m.name.toLowerCase().includes(q) || m.dexName.toLowerCase().includes(q)).slice(0, 300).forEach(m => {
    const tr = document.createElement("tr"); const ch = m.prev ? (m.mark / m.prev - 1) * 100 : 0;
    tr.innerHTML = `<td>${m.name}</td><td>${m.dexName}</td><td>${fmt(m.mark, 6)}</td><td class="${ch >= 0 ? "up" : "dn"}">${ch.toFixed(2)}%</td><td>$${fmt(m.vol, 0)}</td><td>$${fmt(m.oi, 0)}</td><td>${(m.funding * 100).toFixed(4)}%</td><td>${m.maxLev}x</td>`;
    tr.onclick = () => select(m); tb.appendChild(tr);
  });
}

function select(m) { state.sel = m; $("#sel").textContent = `${m.name} · ${m.dexName} · mark ${fmt(m.mark, 6)} · max ${m.maxLev}x`; $("#trade").classList.remove("disabled"); refreshAccount(); }

async function checkBuilder() {
  try { const s = await info.clearinghouseState({ user: BUILDER }); state.builderOk = +s.marginSummary.accountValue >= 100; } catch { state.builderOk = false; }
  if (!CFG.tradingEnabled) { $("#status").textContent = "Trading is paused by the operator. Market data remains available."; return; }
  $("#status").textContent = state.builderOk ? "Trading available." : "Trading not yet active (interface account not yet set up). Market data is live.";
}

async function connect() {
  if (!$("#attest").checked) { alert("Please read the Terms and Risk Disclosure and confirm the eligibility checkbox first."); return; }
  if (!window.ethereum) { alert("No browser wallet found. Install an EVM wallet (e.g. Rabby or MetaMask)."); return; }
  const [addr] = await window.ethereum.request({ method: "eth_requestAccounts" });
  state.user = addr; state.wallet = createWalletClient({ account: addr, transport: custom(window.ethereum) });
  $("#addr").textContent = addr.slice(0, 6) + "…" + addr.slice(-4);
  const k = localStorage.getItem("epd_agent_" + addr.toLowerCase()); if (k) state.agent = privateKeyToAccount(k);
  await refreshApprovals(); await refreshAccount();
}

async function refreshApprovals() {
  if (!state.user) return;
  const mx = await info.maxBuilderFee({ user: state.user, builder: BUILDER });
  $("#st-fee").textContent = mx >= FEE_TENTHS_BPS ? `approved (max ${(mx / 1000).toFixed(3)}%)` : "not approved";
  $("#st-agent").textContent = state.agent ? `session key ${state.agent.address.slice(0, 6)}… stored in this browser` : "not created";
}

async function approveFee() {
  const ex = new ExchangeClient({ transport, wallet: state.wallet });
  const r = await ex.approveBuilderFee({ builder: BUILDER, maxFeeRate: FEE_PCT }); log("Builder fee approved: " + FEE_PCT, "ok"); await refreshApprovals(); return r;
}

async function createAgent() {
  const pk = generatePrivateKey(); const acct = privateKeyToAccount(pk);
  const ex = new ExchangeClient({ transport, wallet: state.wallet });
  await ex.approveAgent({ agentAddress: acct.address, agentName: "EPD" });
  localStorage.setItem("epd_agent_" + state.user.toLowerCase(), pk); state.agent = acct; log("Session key approved (trade-only, cannot withdraw).", "ok"); await refreshApprovals();
}

function forgetAgent() { if (!state.user) return; localStorage.removeItem("epd_agent_" + state.user.toLowerCase()); state.agent = null; refreshApprovals(); log("Session key deleted from this browser. To revoke it on-chain, remove it under API wallets on Hyperliquid."); }

async function placeOrder() {
  try {
    if (!CFG.tradingEnabled) throw new Error("Trading is paused by the operator.");
    if (!state.builderOk) throw new Error("Trading not yet active.");
    if (!state.sel) throw new Error("Select a market first.");
    if (!state.agent) throw new Error("Create a session key first (step 2).");
    const mx = await info.maxBuilderFee({ user: state.user, builder: BUILDER }); if (mx < FEE_TENTHS_BPS) throw new Error("Approve the interface fee first (step 1).");
    state.conv = state.conv || await SymbolConverter.create({ transport, dexs: true });
    const m = state.sel; const a = state.conv.getAssetId(m.name); if (a === undefined) throw new Error("Unknown asset id for " + m.name);
    const isBuy = $("#side").value === "buy"; const type = $("#otype").value; const usd = +$("#usd").value; if (!(usd > 0)) throw new Error("Enter a size in USD.");
    const mids = await info.allMids({ dex: m.dex }); const mid = +(mids[m.name] ?? m.mark);
    let px = type === "limit" ? +$("#px").value : mid * (isBuy ? 1 + CFG.slippage : 1 - CFG.slippage); if (!(px > 0)) throw new Error("Enter a limit price.");
    const p = formatPrice(px, m.szDecimals, "perp"); const s = formatSize(usd / mid, m.szDecimals);
    const est = usd * FEE_TENTHS_BPS / 1e5;
    if (!confirm(`${isBuy ? "BUY/LONG" : "SELL/SHORT"} ${s} ${m.name} @ ${type === "limit" ? p : "market (limit " + p + ")"}\nInterface fee ${FEE_PCT} ≈ $${est.toFixed(4)} plus Hyperliquid/market fees.\nConfirm?`)) return;
    const ex = new ExchangeClient({ transport, wallet: state.agent });
    const lev = +$("#lev").value; if (lev > 0) await ex.updateLeverage({ asset: a, isCross: $("#cross").checked, leverage: Math.min(lev, m.maxLev) });
    const r = await ex.order({ orders: [{ a, b: isBuy, p, s, r: $("#ro").checked, t: { limit: { tif: type === "limit" ? "Gtc" : "Ioc" } } }], grouping: "na", builder: { b: BUILDER.toLowerCase(), f: FEE_TENTHS_BPS } });
    log("Order response: " + JSON.stringify(r.response?.data?.statuses ?? r), "ok"); await refreshAccount();
  } catch (e) { log("Error: " + (e?.message || e), "err"); }
}

async function refreshAccount() {
  if (!state.user) return; const dex = state.sel?.dex;
  try {
    const s = await info.clearinghouseState({ user: state.user, ...(dex ? { dex } : {}) });
    $("#acct").textContent = `Account value ${fmt(s.marginSummary.accountValue)} USDC · withdrawable ${fmt(s.withdrawable)}${dex ? " (DEX " + dex + ")" : ""}`;
    const tb = $("#pos tbody"); tb.innerHTML = "";
    s.assetPositions.forEach(({ position: p }) => { const tr = document.createElement("tr"); tr.innerHTML = `<td>${p.coin}</td><td>${p.szi}</td><td>${fmt(p.entryPx, 6)}</td><td>${fmt(p.positionValue)}</td><td>${fmt(p.unrealizedPnl)}</td><td>${p.liquidationPx ? fmt(p.liquidationPx, 6) : "-"}</td>`; tb.appendChild(tr); });
  } catch (e) { $("#acct").textContent = "Account: " + e.message; }
}

window.addEventListener("DOMContentLoaded", () => {
  $("#fee-pct").textContent = FEE_PCT; document.querySelectorAll(".fee-pct").forEach(e => e.textContent = FEE_PCT);
  $("#q").oninput = renderMarkets; $("#connect").onclick = connect; $("#b-fee").onclick = () => approveFee().catch(e => log("Error: " + e.message, "err"));
  $("#b-agent").onclick = () => createAgent().catch(e => log("Error: " + e.message, "err")); $("#b-forget").onclick = forgetAgent; $("#b-order").onclick = placeOrder;
  $("#otype").onchange = () => { $("#px").disabled = $("#otype").value !== "limit"; };
  loadMarkets().catch(e => $("#mkt-count").textContent = "Could not load markets: " + e.message); checkBuilder(); setInterval(loadMarkets, 60000);
});
