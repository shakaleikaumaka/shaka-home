// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Shaka Lei Kaumaka & the Open Source Orchestra ʻohana
// BuskerBot — the Ethereum Bard's stage · stage.js (ES module, zero dependencies, zero rAF)
// The menu comes from ../prices.json (the ONE file Shaka edits). The picker is the kit's wallet-friends picker (every wallet equal,
// EIP-6963, deep links that come back on phones). The payment is the proven ʻohana engine (assets/owh.js, from the live home door):
// the giver's wallet signs an EIP-3009 transferWithAuthorization of USDC on Base → the ʻohana's gift-rail Base lane verifies and settles →
// wallet to wallet, to osoartist.eth. Nothing of ours holds anything. Law L10: no request leaves this page before the visitor taps —
// the picker lists wallets without calling them; the counter connects only on its own button. L7: BuskerBot says it is a machine.
import { pickWallet } from '../gift/friends/src/picker.mjs';
import { mountFriend } from '../gift/friends/src/friends.mjs';

const FACILITATOR = 'https://gift-rail.opensourceorchestra.org/base'; // the ʻohana's live Base lane (CORS-enabled; pins payee / asset) — same as the home door
const MIRROR = 'https://testnet.mirrornode.hedera.com/api/v1/topics/0.0.11738114/messages?limit=5&order=desc'; // Hedera testnet mirror (keyless, public) — docs: https://docs.hedera.com/hedera/sdks-and-apis/rest-api
const BASE_RPC = 'https://mainnet.base.org'; // Base's public RPC (keyless) — docs: https://docs.base.org/base-chain/network-information — block number + balance
const LOGS_RPC = 'https://base-rpc.publicnode.com'; // a second keyless public RPC for eth_getLogs (CORS *): mainnet.base.org answers getLogs with "request limit reached" (-32011, 429; measured 5 Dec 2026) — https://ethereum.publicnode.com
const LOG_WINDOW = 3000; // blocks (~100 min at 2 s) the counter reads back on Base — a bounded window, said on the page
const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'; // keccak256("Transfer(address,address,uint256)")

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad64 = (h) => ('0'.repeat(64) + String(h).replace(/^0x/, '').toLowerCase()).slice(-64);
const short = (a) => a.slice(0, 6) + '…' + a.slice(-4);
const usdcText = (micro) => (Number(micro) / 1e6).toLocaleString(undefined, { maximumFractionDigits: 2 });

let P = null;          // prices.json
let manifest = null;   // friends.json
let chosen = null;     // { id, name, usd, note }
let picked = null;     // { provider, rdns, friend, friendId, name }
let friendApi = null;

async function loadJson(url) { const r = await fetch(url, { cache: 'no-store' }); if (!r.ok) throw new Error(url + ' → ' + r.status); return r.json(); }

// ── menu ────────────────────────────────────────────────────────────────────────────────────────────────
function renderMenu() {
  const ul = $('cards'); ul.textContent = '';
  for (const it of P.items) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'card'; b.dataset.id = it.id; b.setAttribute('aria-pressed', 'false');
    b.innerHTML = `<span class="em" aria-hidden="true">${esc(it.emoji || '🎵')}</span><span class="nm">${esc(it.name)}</span><span class="pr">${esc(String(it.usd))} ${esc(P.currency)}</span><span class="ln">${esc(it.line || '')}</span>`;
    b.addEventListener('click', () => choose({ id: it.id, name: it.name, usd: Number(it.usd), note: it.note || '' }));
    li.append(b); ul.append(li);
  }
  const c = P.custom || {};
  $('custom').hidden = !c.enabled;
  $('custom-line').textContent = c.line || '';
  $('custom-go').addEventListener('click', () => {
    const v = parseFloat($('custom-usd').value);
    if (!(v >= (c.min || 0.5) && v <= (c.max || 1000))) { $('custom-say').textContent = `pick an amount between ${c.min || 0.5} and ${c.max || 1000} ${P.currency}`; return; }
    $('custom-say').textContent = '';
    choose({ id: 'gift', name: 'A gift', usd: v, note: '' });
  });
}

function choose(item) {
  chosen = item; picked = null;
  for (const b of document.querySelectorAll('.card')) b.setAttribute('aria-pressed', String(b.dataset.id === item.id));
  const g = $('gift'); g.hidden = false;
  $('gift-title').textContent = `${item.name} · ${item.usd} ${P.currency}`;
  $('gift-sub').textContent = `${P.currency} on ${P.network.name}, from your wallet straight to ${P.payToName} (${short(P.payTo)}) — the Bard's and the ʻohana's one address. Nothing of ours holds it.`;
  $('note-wrap').hidden = !item.note; $('note-label').textContent = item.note || ''; $('note-in').value = '';
  $('will').hidden = true; $('say').textContent = '';
  const wrap = $('pick'); wrap.textContent = '';
  const back = new URL(location.href); back.searchParams.set('bb', item.id); // the wallet app opens THIS page with the item kept
  pickWallet({
    container: wrap, manifest, mountFriend, pageUrl: back.toString(),
    onTeach: () => teach(),
  }).then((w) => { if (w) showWill(w); else if (!$('teach').hidden) { /* teaching */ } else { g.hidden = true; chosen = null; for (const b of document.querySelectorAll('.card')) b.setAttribute('aria-pressed', 'false'); } });
  g.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

// ── what the wallet will say — before anything is asked (L10) ───────────────────────────────────────────
function showWill(w) {
  picked = w;
  const will = $('will'); will.hidden = false;
  const cell = $('friend-cell'); cell.textContent = '';
  try { friendApi = mountFriend(cell, w.friendId, { size: 150, manifest }); friendApi.set('wave'); } catch { friendApi = null; }
  $('friend-name').textContent = `${w.friend.name} · ${w.friend.personality}`;
  $('w-wallet').textContent = w.name;
  $('w-amount').textContent = `${chosen.usd} ${P.currency}`;
  $('w-to').textContent = `${P.payToName} (${P.payTo})`;
  $('w-net').textContent = `${P.network.name} (chain id ${P.network.chainId})`;
  $('go').textContent = `Gift ${chosen.usd} ${P.currency}`;
  $('go').disabled = false;
  $('plain').hidden = true;
  will.scrollIntoView({ block: 'nearest' });
}

function say(html) { $('say').innerHTML = html; }

function publicLine(tx, route) {
  const li = document.createElement('li');
  const note = $('note-in').value.trim();
  li.innerHTML = `🎶 <b>${esc(chosen.name)}</b> · ${esc(String(chosen.usd))} ${esc(P.currency)} on ${esc(P.network.name)} → ${esc(P.payToName)}` +
    (tx ? ` · <a class="mono" href="https://basescan.org/tx/${esc(tx)}" target="_blank" rel="noopener">${esc(tx.slice(0, 12))}…${esc(tx.slice(-6))}</a>` : '') +
    (route === 'plain' ? ' · plain transfer' : ' · x402 (gas-free for the giver)') +
    (note ? `<br><span class="dim">“${esc(note.slice(0, 140))}” — read from this screen; the chain carries the gift, not the words</span>` : '');
  $('mine').prepend(li); $('mine-wrap').hidden = false;
}

async function go() {
  if (!picked || !chosen) return;
  const OWH = window.OWH;
  if (!OWH) { say('⚠️ the wallet engine did not load — reload the page'); return; }
  const btn = $('go'); btn.disabled = true;
  const t = { usd: chosen.usd, payTo: P.payTo, usdc: P.network.usdc, chain: P.network.chainId, step: (s) => say(s === 'connect' ? `connecting ${esc(picked.name)}…` : s === 'switch' ? `switching to ${esc(P.network.name)}…` : s === 'check' ? 'checking your USDC…' : `✍️ sign the gift in ${esc(picked.name)} (EIP-3009 — gas-free for you)…`) };
  try {
    const A = await OWH.authorize(picked.provider, t);
    const payload = { x402Version: 1, scheme: 'exact', network: 'base', payload: { signature: A.signature, authorization: A.authorization } };
    const req = { scheme: 'exact', network: 'base', maxAmountRequired: A.authorization.value, resource: location.origin + location.pathname, description: `BuskerBot · ${chosen.name} — a gift to the Ethereum Bard`, mimeType: 'application/json', payTo: P.payTo, maxTimeoutSeconds: 300, asset: P.network.usdc, extra: { name: 'USD Coin', version: '2' } };
    const body = { x402Version: 1, paymentPayload: payload, paymentRequirements: req };
    say('🌊 verifying with the gift rail…');
    const V = await OWH.post(FACILITATOR, '/verify', body);
    if (V.net) { say(V.timeout ? OWH.esc(OWH.SLOW) : OWH.esc(OWH.NET)); $('plain').hidden = false; return; }
    if (!V.json.isValid) { say('⚠️ ' + OWH.esc(OWH.why(V.json.invalidReason || V.json.invalidMessage || '')) + ' — nothing left your wallet'); $('plain').hidden = false; return; }
    say('🌊 settling on Base… (seconds)');
    const S = await OWH.post(FACILITATOR, '/settle', body);
    if (S.net) { say(OWH.esc(OWH.NETSETTLE)); return; }
    if (S.json.success) {
      const tx = OWH.txOf(S.json.transaction);
      say(`🌊🤙 <b>GIFT RECEIVED.</b> Mahalo nui — the Bard hears you.${tx ? ` <a class="mono" href="https://basescan.org/tx/${esc(tx)}" target="_blank" rel="noopener">${esc(tx.slice(0, 14))}…</a>` : ''}`);
      if (friendApi) friendApi.cheer(3000);
      publicLine(tx, 'x402');
      try { window.dispatchEvent(new CustomEvent('x402:gift', { detail: { tx, amount: chosen.usd, item: chosen.id } })); } catch { /* nothing */ }
    } else {
      const sc = S.json.errorReason || S.json.errorMessage || S.json.error || '';
      say('⚠️ ' + OWH.esc(OWH.why(sc)) + ' — nothing left your wallet without success'); $('plain').hidden = false;
    }
  } catch (e) {
    if (e && e.code === 4001) say('declined for now — the song still plays 🌺');
    else if (e && e.owh === 'balance') say('⚠️ ' + esc(e.message));
    else if (/typed|signTypedData|not support|unsupported|method/i.test(String(e && e.message || e))) { say('this wallet cannot sign the gas-free form — the plain transfer below works with every wallet (you pay Base gas, a fraction of a cent)'); $('plain').hidden = false; }
    else say('⚠️ hiccup: ' + esc((e && e.message) || e));
  } finally { btn.disabled = false; }
}

async function plain() {
  if (!picked || !chosen || !window.OWH) return;
  const btn = $('plain-go'); btn.disabled = true;
  try {
    const r = await window.OWH.transfer(picked.provider, { usd: chosen.usd, payTo: P.payTo, usdc: P.network.usdc, chain: P.network.chainId, step: (s) => say(s === 'send' ? `✍️ confirm the transfer in ${esc(picked.name)} (you pay the gas)…` : esc(s) + '…') });
    const tx = r && (r.tx || r.hash || r);
    say(`🌊🤙 <b>GIFT SENT.</b> Mahalo nui.${typeof tx === 'string' ? ` <a class="mono" href="https://basescan.org/tx/${esc(tx)}" target="_blank" rel="noopener">${esc(tx.slice(0, 14))}…</a>` : ''}`);
    if (friendApi) friendApi.cheer(3000);
    publicLine(typeof tx === 'string' ? tx : '', 'plain');
  } catch (e) {
    if (e && e.code === 4001) say('declined for now — the song still plays 🌺'); else say('⚠️ ' + esc((e && e.message) || e));
  } finally { btn.disabled = false; }
}

function teach() {
  const t = $('teach'); t.hidden = false;
  const cell = $('teach-cell'); cell.textContent = '';
  try { mountFriend(cell, manifest.teacher, { size: 120, manifest }).set('wave'); } catch { /* art optional */ }
  t.scrollIntoView({ block: 'nearest' });
}

// ── the live counter: two keyless public sources, read ONLY after the tap ───────────────────────────────
async function count() {
  const btn = $('count'); btn.disabled = true; $('count-say').textContent = 'reading two public mirrors…';
  const out = await Promise.allSettled([readHedera(), readBase()]);
  $('count-say').textContent = out.every((r) => r.status === 'fulfilled') ? `read at ${new Date().toLocaleTimeString()}` : 'one source did not answer — what did is shown; tap again later';
  btn.disabled = false; btn.textContent = 'Count again';
}

async function readHedera() {
  try {
    const j = await loadJson(MIRROR);
    const m = j.messages || [];
    const latest = m[0];
    $('h-n').textContent = latest ? String(latest.sequence_number) : '0';
    $('h-l').textContent = latest ? `lines on the ʻohana's Hedera testnet topic 0.0.11738114 · latest ${new Date(Number(String(latest.consensus_timestamp).split('.')[0]) * 1000).toLocaleString()}` : 'lines on the ʻohana\'s Hedera testnet topic 0.0.11738114 — none yet';
    const ul = $('h-lines'); ul.textContent = '';
    for (const x of m) {
      let text = ''; try { text = atob(x.message); } catch { text = '(binary)'; }
      const li = document.createElement('li');
      li.innerHTML = `<span class="mono">${esc(text.slice(0, 120))}</span><br><span class="dim small">#${esc(String(x.sequence_number))} · ${esc(new Date(Number(String(x.consensus_timestamp).split('.')[0]) * 1000).toLocaleString())} · <a href="https://hashscan.io/testnet/topic/0.0.11738114" target="_blank" rel="noopener">HashScan</a></span>`;
      ul.append(li);
    }
  } catch (e) { $('h-l').textContent = 'the Hedera mirror did not answer (' + esc(String(e && e.message || e)).slice(0, 80) + ')'; throw e; }
}

async function rpc(method, params, url = BASE_RPC) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  const j = await r.json(); if (j.error) throw new Error(j.error.message || 'rpc error'); return j.result;
}

async function readBase() {
  try {
    const bn = parseInt(await rpc('eth_blockNumber', []), 16);
    const bal = parseInt(await rpc('eth_call', [{ to: P.network.usdc, data: '0x70a08231' + pad64(P.payTo) }, 'latest']), 16);
    let logs = [];
    try { logs = await rpc('eth_getLogs', [{ address: P.network.usdc, topics: [TRANSFER_TOPIC, null, '0x' + pad64(P.payTo)], fromBlock: '0x' + (bn - LOG_WINDOW).toString(16), toBlock: 'latest' }], LOGS_RPC); } catch { logs = null; }
    const sum = logs ? logs.reduce((a, l) => a + parseInt(l.data, 16), 0) : 0;
    $('b-n').textContent = logs ? String(logs.length) : '?';
    $('b-l').textContent = (logs ? `USDC gifts to ${P.payToName} in the last ${LOG_WINDOW} Base blocks (≈ ${Math.round(LOG_WINDOW * 2 / 60)} min, ${logs.length ? usdcText(sum) + ' USDC' : 'none in this window'}) · ` : `the RPC refused the log window · `) + `block ${bn.toLocaleString()} · the address holds ${usdcText(bal)} USDC (it receives from every ʻohana door, not only this stage)`;
    const ul = $('b-lines'); ul.textContent = '';
    for (const l of (logs || []).slice(-5).reverse()) {
      const li = document.createElement('li');
      li.innerHTML = `💛 ${esc(usdcText(parseInt(l.data, 16)))} USDC from <span class="mono">${esc(short('0x' + l.topics[1].slice(26)))}</span> · <a class="mono" href="https://basescan.org/tx/${esc(l.transactionHash)}" target="_blank" rel="noopener">${esc(l.transactionHash.slice(0, 12))}…</a>`;
      ul.append(li);
    }
  } catch (e) { $('b-l').textContent = 'the Base RPC did not answer (' + esc(String(e && e.message || e)).slice(0, 80) + ')'; throw e; }
}

// ── boot ────────────────────────────────────────────────────────────────────────────────────────────────
async function boot() {
  const here = new URL('.', import.meta.url);
  [P, manifest] = await Promise.all([loadJson(new URL('../prices.json', here)), loadJson(new URL('../gift/friends/friends.json', here))]);
  renderMenu();
  $('pay-to').textContent = `${P.payToName} · ${P.payTo}`;
  $('gift-x').addEventListener('click', () => { $('gift').hidden = true; chosen = null; picked = null; $('pick').textContent = ''; for (const b of document.querySelectorAll('.card')) b.setAttribute('aria-pressed', 'false'); });
  $('go').addEventListener('click', go);
  $('plain-go').addEventListener('click', plain);
  $('teach-x').addEventListener('click', () => { $('teach').hidden = true; });
  $('count').addEventListener('click', count);
  $('back').addEventListener('click', () => { $('will').hidden = true; picked = null; choose(chosen); });
  // a wallet app opened this page from our link: the item is kept and the card opens by itself (the wallet is injected there, so it is listed)
  const u = new URL(location.href); const bb = u.searchParams.get('bb');
  if (bb) {
    u.searchParams.delete('bb'); history.replaceState(history.state, '', u.pathname + u.search + u.hash);
    const it = P.items.find((x) => x.id === bb);
    if (it) choose({ id: it.id, name: it.name, usd: Number(it.usd), note: it.note || '' });
  }
  document.documentElement.dataset.stage = 'ready';
}
boot().catch((e) => { const m = $('menu-say'); if (m) m.textContent = 'the menu did not load: ' + String(e && e.message || e); document.documentElement.dataset.stage = 'error'; });
