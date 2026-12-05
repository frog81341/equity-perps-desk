import { HttpTransport, InfoClient, ExchangeClient } from "@nktkas/hyperliquid";
import { SymbolConverter, formatPrice, formatSize } from "@nktkas/hyperliquid/utils";
import { createWalletClient, custom } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const CFG = window.EPD_CONFIG;
const BUILDER = CFG.builder;
const FEE_TENTHS_BPS = CFG.feeTenthsBps;
const FEE_PCT = (FEE_TENTHS_BPS / 1000).toFixed(3).replace(/0+$/, "") + "%";
const JA = document.documentElement.lang === "ja";
const T = JA ? {
  markets: (n, d) => `${n} の HIP-3 市場（DEX ${d}）`,
  loadFail: (e) => "市場データを読み込めませんでした: " + e,
  paused: "運営者により取引を停止しています。スクリーナーは利用できます。",
  notReady: "現在、注文を受け付けられません（インターフェイス口座の残高が Hyperliquid の条件 100 USDC を下回っています）。スクリーナーは使えます。",
  ready: "取引できます。",
  attest: "先に利用規約とリスク開示を読み、適格性の確認にチェックしてください。",
  noWallet: "ブラウザウォレットが見つかりません。EVMウォレット（Rabby や MetaMask など）を入れてください。",
  feeOk: (p) => `承認済み（上限 ${p}%）`,
  feeNo: "未承認",
  agentOk: (a) => `セッションキー ${a}… をこのブラウザに保存しています`,
  agentNo: "未作成",
  pausedErr: "運営者により取引を停止しています。",
  notReadyErr: "現在、注文を受け付けられません。スクリーナーは使えます。",
  pick: "先に市場を選んでください。",
  needAgent: "先にセッションキーを作成してください（手順2）。",
  needFee: "先にインターフェイス手数料を承認してください（手順1）。",
  unknown: (n) => n + " の asset id が不明です。",
  size: "USD建ての数量を入力してください。",
  px: "指値価格を入力してください。",
  confirm: (side, s, name, px, fee, est) => `${side} ${s} ${name} @ ${px}\nインターフェイス手数料 ${fee} ≒ $${est} に加え、Hyperliquid / 市場の手数料がかかります。\n実行しますか？`,
  buy: "買い / ロング", sell: "売り / ショート",
  mktPx: (p) => "成行（上限 " + p + "）",
  feeApproved: (p) => "ビルダー手数料を承認しました: " + p,
  agentMade: "セッションキーを承認しました（取引専用、出金はできません）。",
  agentGone: "このブラウザからセッションキーを削除しました。チェーン上で無効化するには、Hyperliquid の API wallets から外してください。",
  orderRes: (r) => "注文の応答: " + r,
  acct: (v, w, dex) => `口座評価額 ${v} USDC · 出金可能 ${w}${dex ? "（DEX " + dex + "）" : ""}`,
  acctErr: (e) => "口座: " + e,
  sel: (m) => `${m.name} · ${m.dexName} · マーク ${m.mark} · 最大 ${m.maxLev}x`,
} : {
  markets: (n, d) => `${n} HIP-3 markets across ${d} builder-deployed DEXs`,
  loadFail: (e) => "Could not load markets: " + e,
  paused: "Trading is paused by the operator. The screener still works.",
  notReady: "Orders are unavailable right now (the interface account is below Hyperliquid's 100 USDC requirement). The screener still works.",
  ready: "Trading is available.",
  attest: "Please read the Terms and Risk Disclosure and confirm the eligibility checkbox first.",
  noWallet: "No browser wallet found. Install an EVM wallet (e.g. Rabby or MetaMask).",
  feeOk: (p) => `approved (max ${p}%)`,
  feeNo: "not approved",
  agentOk: (a) => `session key ${a}… stored in this browser`,
  agentNo: "not created",
  pausedErr: "Trading is paused by the operator.",
  notReadyErr: "Orders are unavailable right now. The screener still works.",
  pick: "Select a market first.",
  needAgent: "Create a session key first (step 2).",
  needFee: "Approve the interface fee first (step 1).",
  unknown: (n) => "Unknown asset id for " + n,
  size: "Enter a size in USD.",
  px: "Enter a limit price.",
  confirm: (side, s, name, px, fee, est) => `${side} ${s} ${name} @ ${px}\nInterface fee ${fee} ≈ $${est} plus Hyperliquid/market fees.\nConfirm?`,
  buy: "BUY/LONG", sell: "SELL/SHORT",
  mktPx: (p) => "market (limit " + p + ")",
  feeApproved: (p) => "Builder fee approved: " + p,
  agentMade: "Session key approved (trade-only, cannot withdraw).",
  agentGone: "Session key deleted from this browser. To revoke it on-chain, remove it under API wallets on Hyperliquid.",
  orderRes: (r) => "Order response: " + r,
  acct: (v, w, dex) => `Account value ${v} USDC · withdrawable ${w}${dex ? " (DEX " + dex + ")" : ""}`,
  acctErr: (e) => "Account: " + e,
  sel: (m) => `${m.name} · ${m.dexName} · mark ${m.mark} · max ${m.maxLev}x`,
};

const transport = new HttpTransport();
const info = new InfoClient({ transport });
const $ = (s) => document.querySelector(s);
const fmt = (n, d = 2) => Number(n).toLocaleString(JA ? "ja-JP" : "en-US", { maximumFractionDigits: d });
const state = { markets: [], sel: null, user: null, wallet: null, agent: null, conv: null, builderOk: false };

function log(msg, cls = "") { const el = $("#log"); if (!el) return; const p = document.createElement("div"); p.className = cls; p.textContent = new Date().toISOString().slice(11, 19) + "  " + msg; el.prepend(p); }
function setBanner(text, kind) {
  const el = $("#status"); if (el) el.textContent = text;
  const b = $("#setup-banner"); if (!b) return;
  if (kind === "ready") { b.hidden = true; return; }
  b.hidden = false; b.textContent = text; b.className = "setup " + (kind || "");
}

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
  const el = $("#mkt-count"); if (el) el.textContent = T.markets(rows.length, dexs.length);
}

function renderMarkets() {
  const qEl = $("#q"), tb = $("#mkts tbody"); if (!tb) return;
  const q = (qEl ? qEl.value : "").trim().toLowerCase(); tb.innerHTML = "";
  state.markets.filter(m => !q || m.name.toLowerCase().includes(q) || m.dexName.toLowerCase().includes(q)).slice(0, 300).forEach(m => {
    const tr = document.createElement("tr"); const ch = m.prev ? (m.mark / m.prev - 1) * 100 : 0;
    tr.innerHTML = `<td>${m.name}</td><td>${m.dexName}</td><td>${fmt(m.mark, 6)}</td><td class="${ch >= 0 ? "up" : "dn"}">${ch.toFixed(2)}%</td><td>$${fmt(m.vol, 0)}</td><td>$${fmt(m.oi, 0)}</td><td>${(m.funding * 100).toFixed(4)}%</td><td>${m.maxLev}x</td>`;
    tr.onclick = () => select(m); tb.appendChild(tr);
  });
}

function select(m) {
  state.sel = m;
  if ($("#sel")) $("#sel").textContent = T.sel({ ...m, mark: fmt(m.mark, 6) });
  if (state.builderOk && CFG.tradingEnabled) $("#trade")?.classList.remove("disabled");
  refreshAccount();
}

async function checkBuilder() {
  try { const s = await info.clearinghouseState({ user: BUILDER }); state.builderOk = +s.marginSummary.accountValue >= 100; } catch { state.builderOk = false; }
  if (!CFG.tradingEnabled) { setBanner(T.paused, "paused"); $("#trade")?.classList.add("disabled"); return; }
  if (state.builderOk) { setBanner(T.ready, "ready"); if (state.sel) $("#trade")?.classList.remove("disabled"); }
  else { setBanner(T.notReady, "not-ready"); $("#trade")?.classList.add("disabled"); }
}

async function connect() {
  if (!$("#attest")?.checked) { alert(T.attest); return; }
  if (!window.ethereum) { alert(T.noWallet); return; }
  const [addr] = await window.ethereum.request({ method: "eth_requestAccounts" });
  state.user = addr; state.wallet = createWalletClient({ account: addr, transport: custom(window.ethereum) });
  if ($("#addr")) $("#addr").textContent = addr.slice(0, 6) + "…" + addr.slice(-4);
  const k = localStorage.getItem("epd_agent_" + addr.toLowerCase()); if (k) state.agent = privateKeyToAccount(k);
  if (window.epdEvent) window.epdEvent("connect");
  await refreshApprovals(); await refreshAccount();
}

async function refreshApprovals() {
  if (!state.user) return;
  const mx = await info.maxBuilderFee({ user: state.user, builder: BUILDER });
  if ($("#st-fee")) $("#st-fee").textContent = mx >= FEE_TENTHS_BPS ? T.feeOk((mx / 1000).toFixed(3)) : T.feeNo;
  if ($("#st-agent")) $("#st-agent").textContent = state.agent ? T.agentOk(state.agent.address.slice(0, 6)) : T.agentNo;
}

async function approveFee() {
  const ex = new ExchangeClient({ transport, wallet: state.wallet });
  const r = await ex.approveBuilderFee({ builder: BUILDER, maxFeeRate: FEE_PCT }); log(T.feeApproved(FEE_PCT), "ok"); await refreshApprovals(); return r;
}

async function createAgent() {
  const pk = generatePrivateKey(); const acct = privateKeyToAccount(pk);
  const ex = new ExchangeClient({ transport, wallet: state.wallet });
  await ex.approveAgent({ agentAddress: acct.address, agentName: "EPD" });
  localStorage.setItem("epd_agent_" + state.user.toLowerCase(), pk); state.agent = acct; log(T.agentMade, "ok"); await refreshApprovals();
}

function forgetAgent() { if (!state.user) return; localStorage.removeItem("epd_agent_" + state.user.toLowerCase()); state.agent = null; refreshApprovals(); log(T.agentGone); }

async function placeOrder() {
  try {
    if (!CFG.tradingEnabled) throw new Error(T.pausedErr);
    if (!state.builderOk) throw new Error(T.notReadyErr);
    if (!state.sel) throw new Error(T.pick);
    if (!state.agent) throw new Error(T.needAgent);
    const mx = await info.maxBuilderFee({ user: state.user, builder: BUILDER }); if (mx < FEE_TENTHS_BPS) throw new Error(T.needFee);
    state.conv = state.conv || await SymbolConverter.create({ transport, dexs: true });
    const m = state.sel; const a = state.conv.getAssetId(m.name); if (a === undefined) throw new Error(T.unknown(m.name));
    const isBuy = $("#side").value === "buy"; const type = $("#otype").value; const usd = +$("#usd").value; if (!(usd > 0)) throw new Error(T.size);
    const mids = await info.allMids({ dex: m.dex }); const mid = +(mids[m.name] ?? m.mark);
    let px = type === "limit" ? +$("#px").value : mid * (isBuy ? 1 + CFG.slippage : 1 - CFG.slippage); if (!(px > 0)) throw new Error(T.px);
    const p = formatPrice(px, m.szDecimals, "perp"); const s = formatSize(usd / mid, m.szDecimals);
    const est = (usd * FEE_TENTHS_BPS / 1e5).toFixed(4);
    const pxLabel = type === "limit" ? p : T.mktPx(p);
    if (!confirm(T.confirm(isBuy ? T.buy : T.sell, s, m.name, pxLabel, FEE_PCT, est))) return;
    const ex = new ExchangeClient({ transport, wallet: state.agent });
    const lev = +$("#lev").value; if (lev > 0) await ex.updateLeverage({ asset: a, isCross: $("#cross").checked, leverage: Math.min(lev, m.maxLev) });
    const r = await ex.order({ orders: [{ a, b: isBuy, p, s, r: $("#ro").checked, t: { limit: { tif: type === "limit" ? "Gtc" : "Ioc" } } }], grouping: "na", builder: { b: BUILDER.toLowerCase(), f: FEE_TENTHS_BPS } });
    log(T.orderRes(JSON.stringify(r.response?.data?.statuses ?? r)), "ok"); if (window.epdEvent) window.epdEvent("order"); await refreshAccount();
  } catch (e) { log("Error: " + (e?.message || e), "err"); }
}

async function refreshAccount() {
  if (!state.user || !$("#acct")) return; const dex = state.sel?.dex;
  try {
    const s = await info.clearinghouseState({ user: state.user, ...(dex ? { dex } : {}) });
    $("#acct").textContent = T.acct(fmt(s.marginSummary.accountValue), fmt(s.withdrawable), dex);
    const tb = $("#pos tbody"); if (!tb) return; tb.innerHTML = "";
    s.assetPositions.forEach(({ position: p }) => { const tr = document.createElement("tr"); tr.innerHTML = `<td>${p.coin}</td><td>${p.szi}</td><td>${fmt(p.entryPx, 6)}</td><td>${fmt(p.positionValue)}</td><td>${fmt(p.unrealizedPnl)}</td><td>${p.liquidationPx ? fmt(p.liquidationPx, 6) : "-"}</td>`; tb.appendChild(tr); });
  } catch (e) { $("#acct").textContent = T.acctErr(e.message); }
}

window.addEventListener("DOMContentLoaded", () => {
  if ($("#fee-pct")) $("#fee-pct").textContent = FEE_PCT;
  document.querySelectorAll(".fee-pct").forEach(e => e.textContent = FEE_PCT);
  if ($("#q")) $("#q").oninput = renderMarkets;
  if ($("#connect")) $("#connect").onclick = connect;
  if ($("#b-fee")) $("#b-fee").onclick = () => approveFee().catch(e => log("Error: " + e.message, "err"));
  if ($("#b-agent")) $("#b-agent").onclick = () => createAgent().catch(e => log("Error: " + e.message, "err"));
  if ($("#b-forget")) $("#b-forget").onclick = forgetAgent;
  if ($("#b-order")) $("#b-order").onclick = placeOrder;
  if ($("#otype")) $("#otype").onchange = () => { if ($("#px")) $("#px").disabled = $("#otype").value !== "limit"; };
  loadMarkets().catch(e => { if ($("#mkt-count")) $("#mkt-count").textContent = T.loadFail(e.message); });
  checkBuilder(); setInterval(loadMarkets, 60000); setInterval(checkBuilder, 120000);
});
