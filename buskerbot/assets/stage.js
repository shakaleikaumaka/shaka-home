// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Shaka Lei Kaumaka & the Open Source Orchestra ʻohana
// BuskerBot — the Ethereum Bard's stage · stage.js (ES module, zero dependencies, zero rAF)
// The menu comes from ../prices.json (the ONE file Shaka edits). The picker is the kit's wallet-friends picker (every wallet equal,
// EIP-6963, deep links that come back on phones). The payment is the proven ʻohana engine (assets/owh.js, from the live home door):
// the giver's wallet signs an EIP-3009 transferWithAuthorization of USDC on Base → the ʻohana's gift rail verifies and settles → wallet to wallet,
// to the payee THIS door chose (payee.mjs: <main data-payee> + prices.json "payees"). Since 5 Dec 2026 (Shaka, 21:10 BKK) the busker door gives to
// BuskerBot's OWN wallet, through the rail's /busker lane, which can pay only that address; BuskerBot holds the day's gifts until it pays them out,
// equally, to the day's artists by the day's rule (books: /buskerbot/books/). Every other door keeps osoartist.eth. Law L10: no request leaves this page
// before the visitor taps — the picker lists wallets without calling them; the counter connects only on its own button. L7: BuskerBot says it is a machine.
import { pickWallet } from '../gift/friends/src/picker.mjs';
import { mountFriend } from '../gift/friends/src/friends.mjs';
import { isChecksumAddress } from '../gift/address.mjs';
import { resolvePayee, payeeChoice } from './payee.mjs';
import { firstBlockAtOrAfter, blockAt, transfersTo, sumLogs, aboutDuration, LOG_CHUNK } from './hat.mjs';

// the gift rail URL is NOT a constant any more: it comes from the chosen payee (payee.mjs RAILS — /busker for BuskerBot, /base for osoartist.eth)
const MIRROR = 'https://testnet.mirrornode.hedera.com/api/v1/topics/0.0.11738114/messages?limit=5&order=desc'; // Hedera testnet mirror (keyless, public) — docs: https://docs.hedera.com/hedera/sdks-and-apis/rest-api
const BASE_RPC = 'https://mainnet.base.org'; // Base's public RPC (keyless) — docs: https://docs.base.org/base-chain/network-information — block number + balance
const LOGS_RPC = 'https://base-rpc.publicnode.com'; // a second keyless public RPC for eth_getLogs (CORS *): mainnet.base.org answers getLogs with "request limit reached" (-32011, 429; measured 5 Dec 2026) — https://ethereum.publicnode.com
// Base makes a block every 0.2 s (measured 5 Dec 2026 on two RPCs — not the 2 s this file once assumed). A payee with a birth time (BuskerBot) is counted
// from its first block; any other payee over the last RECENT_BLOCKS blocks. Every "≈ N min" on the page is computed from two measured blocks (hat.mjs).
const RECENT_BLOCKS = 30_000;
const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'; // keccak256("Transfer(address,address,uint256)") — the same constant hat.mjs pins with a test

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad64 = (h) => ('0'.repeat(64) + String(h).replace(/^0x/, '').toLowerCase()).slice(-64);
const short = (a) => a.slice(0, 6) + '…' + a.slice(-4);
const usdcText = (micro) => (Number(BigInt(micro)) / 1e6).toLocaleString(undefined, { maximumFractionDigits: 2 });

let P = null;          // prices.json
let PAY = null;        // the payee this door gives to (payee.mjs) — frozen; null until boot resolved it
let manifest = null;   // friends.json
let chosen = null;     // { id, name, usd, note }
let picked = null;     // { provider, rdns, friend, friendId, name }
let friendApi = null;
let ethTx = null, ethAccount = null;   // the ETH → exactly-USDC path (gift/swap/exact-out.mjs): the built, SHOWN call (tap 1) the wallet is asked to send (tap 2)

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
  $('gift-sub').textContent = PAY.key === 'busker'
    ? `${P.currency} on ${P.network.name}, from your wallet into ${PAY.name} (${PAY.short}) — ${PAY.line}. The books are public${PAY.books ? ' at ' + PAY.books : ''}. USDC on Base tonight; other networks soon.`
    : `${P.currency} on ${P.network.name}, from your wallet straight to ${PAY.name} (${PAY.short}) — ${PAY.line}. Nothing of ours holds it.`;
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
  $('w-to').textContent = `${PAY.name} (${PAY.evm})`;
  $('w-net').textContent = `${P.network.name} (chain id ${P.network.chainId})`;
  $('go').textContent = `Gift ${chosen.usd} ${P.currency}`;
  $('go').disabled = false;
  $('plain').hidden = true;
  resetEth();
  will.scrollIntoView({ block: 'nearest' });
}

function say(html) { $('say').innerHTML = html; }

function publicLine(tx, route) {
  const li = document.createElement('li');
  const note = $('note-in').value.trim();
  li.innerHTML = `🎶 <b>${esc(chosen.name)}</b> · ${esc(String(chosen.usd))} ${esc(P.currency)} on ${esc(P.network.name)} → ${esc(PAY.name)}` +
    (tx ? ` · <a class="mono" href="https://basescan.org/tx/${esc(tx)}" target="_blank" rel="noopener">${esc(tx.slice(0, 12))}…${esc(tx.slice(-6))}</a>` : '') +
    (route === 'plain' ? ' · plain transfer' : route === 'eth' ? ' · paid in ETH, swapped to USDC by Uniswap in your own transaction' : ' · x402 (gas-free for the giver)') +
    (note ? `<br><span class="dim">“${esc(note.slice(0, 140))}” — read from this screen; the chain carries the gift, not the words</span>` : '');
  $('mine').prepend(li); $('mine-wrap').hidden = false;
}

async function go() {
  if (!picked || !chosen) return;
  const OWH = window.OWH;
  if (!OWH) { say('⚠️ the wallet engine did not load — reload the page'); return; }
  const btn = $('go'); btn.disabled = true;
  const t = { usd: chosen.usd, payTo: PAY.evm, usdc: P.network.usdc, chain: P.network.chainId, step: (s) => say(s === 'connect' ? `connecting ${esc(picked.name)}…` : s === 'switch' ? `switching to ${esc(P.network.name)}…` : s === 'check' ? 'checking your USDC…' : `✍️ sign the gift in ${esc(picked.name)} (EIP-3009 — gas-free for you)…`) };
  try {
    const A = await OWH.authorize(picked.provider, t);
    const payload = { x402Version: 1, scheme: 'exact', network: 'base', payload: { signature: A.signature, authorization: A.authorization } };
    const req = { scheme: 'exact', network: 'base', maxAmountRequired: A.authorization.value, resource: location.origin + location.pathname, description: PAY.key === 'busker' ? `BuskerBot · ${chosen.name} — a gift for the day's artists` : `BuskerBot · ${chosen.name} — a gift to the Ethereum Bard`, mimeType: 'application/json', payTo: PAY.evm, maxTimeoutSeconds: 300, asset: P.network.usdc, extra: { name: 'USD Coin', version: '2' } };
    const body = { x402Version: 1, paymentPayload: payload, paymentRequirements: req };
    say('🌊 verifying with the gift rail…');
    const V = await OWH.post(PAY.rail, '/verify', body);
    if (V.net) { say(V.timeout ? OWH.esc(OWH.SLOW) : OWH.esc(OWH.NET)); $('plain').hidden = false; return; }
    if (!V.json.isValid) { say('⚠️ ' + OWH.esc(OWH.why(V.json.invalidReason || V.json.invalidMessage || '')) + ' — nothing left your wallet'); $('plain').hidden = false; return; }
    say('🌊 settling on Base… (seconds)');
    const S = await OWH.post(PAY.rail, '/settle', body);
    if (S.net) { say(OWH.esc(OWH.NETSETTLE)); return; }
    if (S.json.success) {
      const tx = OWH.txOf(S.json.transaction);
      say(`🌊🤙 <b>GIFT RECEIVED.</b> Mahalo nui — the Bard hears you${PAY.key === 'busker' ? '; it is in BuskerBot\'s wallet for the day\'s artists' : ''}.${tx ? ` <a class="mono" href="https://basescan.org/tx/${esc(tx)}" target="_blank" rel="noopener">${esc(tx.slice(0, 14))}…</a>` : ''}`);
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
    const r = await window.OWH.transfer(picked.provider, { usd: chosen.usd, payTo: PAY.evm, usdc: P.network.usdc, chain: P.network.chainId, step: (s) => say(s === 'send' ? `✍️ confirm the transfer in ${esc(picked.name)} (you pay the gas)…` : esc(s) + '…') });
    const tx = r && (r.tx || r.hash || r);
    say(`🌊🤙 <b>GIFT SENT.</b> Mahalo nui.${typeof tx === 'string' ? ` <a class="mono" href="https://basescan.org/tx/${esc(tx)}" target="_blank" rel="noopener">${esc(tx.slice(0, 14))}…</a>` : ''}`);
    if (friendApi) friendApi.cheer(3000);
    publicLine(typeof tx === 'string' ? tx : '', 'plain');
  } catch (e) {
    if (e && e.code === 4001) say('declined for now — the song still plays 🌺'); else say('⚠️ ' + esc((e && e.message) || e));
  } finally { btn.disabled = false; }
}

// ── pay with ETH: Uniswap swaps just enough of the giver's ETH into EXACTLY the price in USDC for the payee, inside the giver's own transaction ─────────
// Tap 1 connects, switches to Base, quotes through TWO sources that must agree (the giver's own wallet node + Base's public RPC), builds the unsigned call and
// SHOWS every line of it; nothing is sent. Tap 2 asks the wallet to send exactly that call. The module is loaded at the tap (L10). Nothing of ours holds anything.
const BASE_PARAMS = { chainId: '0x2105', chainName: 'Base', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: ['https://mainnet.base.org'], blockExplorerUrls: ['https://basescan.org'] }; // https://docs.base.org/base-chain/network-information
const fmtEth = (wei) => { const s = BigInt(wei).toString().padStart(19, '0'); const i = s.slice(0, -18), f = s.slice(-18).slice(0, 6).replace(/0+$/, ''); return f ? `${i}.${f}` : i; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function resetEth() { ethTx = null; ethAccount = null; const b = $('eth-go'); if (b) { b.textContent = 'Pay with ETH instead'; b.disabled = false; } const ul = $('eth-preview'); if (ul) { ul.hidden = true; ul.textContent = ''; } }
function usdcToPayee(logs, payee) {   // the exact USDC that reached the payee in this receipt (Transfer logs of the USDC contract to the payee)
  let sum = 0n; const want = '0x' + pad64(payee);
  for (const l of logs || []) if (String(l.address).toLowerCase() === P.network.usdc.toLowerCase() && Array.isArray(l.topics) && String(l.topics[0]).toLowerCase() === TRANSFER_TOPIC && String(l.topics[2]).toLowerCase() === want) sum += BigInt(l.data);
  return sum;
}
async function payEth() {
  if (!picked || !chosen || !PAY) return;
  const btn = $('eth-go'); btn.disabled = true;
  const prov = picked.provider;
  try {
    if (!ethTx) {
      say(`connecting ${esc(picked.name)}…`);
      const accts = await prov.request({ method: 'eth_requestAccounts' }); ethAccount = accts && accts[0];
      if (!/^0x[0-9a-fA-F]{40}$/.test(ethAccount || '')) throw new Error('the wallet gave no account');
      if (Number(await prov.request({ method: 'eth_chainId' })) !== P.network.chainId) {
        say(`switching to ${esc(P.network.name)}…`);
        try { await prov.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x' + P.network.chainId.toString(16) }] }); }
        catch (e) { if (e && e.code === 4001) throw e; await prov.request({ method: 'wallet_addEthereumChain', params: [BASE_PARAMS] }); }
        if (Number(await prov.request({ method: 'eth_chainId' })) !== P.network.chainId) throw new Error('the wallet is not on Base — nothing was sent');
      }
      say('🦄 asking Uniswap for the price — your wallet and Base\'s public RPC must agree…');
      const X = await import('../gift/swap/exact-out.mjs');
      const micro = BigInt(Math.round(chosen.usd * 1e6));
      // two sources that must agree: the giver's own wallet + Base's public RPC; a wallet that cannot answer read calls → two independent public RPCs instead
      const pairs = [[X.providerSource(prov, 'your wallet'), X.browserRpcSource(BASE_RPC)], [X.browserRpcSource(BASE_RPC), X.browserRpcSource(LOGS_RPC)]];
      let best = null, lastErr = null;
      for (const sources of pairs) {
        for (const fee of [100, 500]) {   // the two deepest WETH/USDC pools on Base (0.01 % and 0.05 %): the cheaper agreed quote wins
          try { const q = await X.quoteExactOutputSingle({ amountOut: micro, fee, sources }); if (!best || q.amountIn < best.amountIn) best = q; }
          catch (e) { lastErr = e; if (e && e.code === 'quotes_disagree') throw new Error(`${sources[0].name} and ${sources[1].name} disagree on the price — refused, nothing was sent`); }
        }
        if (best) break;
      }
      if (!best) throw new Error('no Uniswap price could be agreed right now (' + String((lastErr && lastErr.code) || 'no answer') + ') — nothing was sent');
      const tx = X.buildEthGiftExactOut({ usdcOut: micro, quote: best, payee: PAY.evm });
      let bal; try { bal = BigInt(await prov.request({ method: 'eth_getBalance', params: [ethAccount, 'latest'] })); } catch { bal = BigInt(await rpc('eth_getBalance', [ethAccount, 'latest'])); }
      if (bal < tx.amountInMax) { say(`⚠️ this wallet holds ${fmtEth(bal)} ETH on Base; this gift needs up to ${fmtEth(tx.amountInMax)} ETH plus a little gas — nothing was sent`); ethAccount = null; return; }
      ethTx = tx;
      const ul = $('eth-preview'); ul.textContent = '';
      for (const line of tx.preview) { const li = document.createElement('li'); li.textContent = line; ul.append(li); }
      ul.hidden = false;
      btn.textContent = `Send ≤ ${fmtEth(tx.amountInMax)} ETH with ${picked.name}`;
      say(`🦄 above is exactly what ${esc(picked.name)} will be asked — tap again to send it, or pick another way`);
      return;
    }
    say(`✍️ confirm in ${esc(picked.name)} — a normal send to Uniswap's router (you pay Base gas)…`);
    if (Number(await prov.request({ method: 'eth_chainId' })) !== P.network.chainId) throw new Error('the wallet left Base — nothing was sent');
    const sent = ethTx; ethTx = null;
    const hash = await prov.request({ method: 'eth_sendTransaction', params: [{ from: ethAccount, to: sent.to, data: sent.data, value: sent.valueHex }] });
    if (!/^0x[0-9a-fA-F]{64}$/.test(hash || '')) throw new Error('the wallet returned no transaction hash');
    const link = `<a class="mono" href="https://basescan.org/tx/${esc(hash)}" target="_blank" rel="noopener">${esc(hash.slice(0, 14))}…</a>`;
    say('⏳ sent — waiting for Base… ' + link);
    let rec = null;
    for (let i = 0; i < 60 && !rec; i++) { await sleep(1000); try { rec = await prov.request({ method: 'eth_getTransactionReceipt', params: [hash] }); } catch { rec = null; } }
    if (rec && (rec.status === '0x1' || rec.status === 1)) {
      const got = usdcToPayee(rec.logs, PAY.evm);
      say(`🌊🤙 <b>GIFT SENT.</b> Uniswap delivered ${got === sent.usdcOut ? 'exactly ' : ''}${esc(usdcText(got))} USDC into ${esc(PAY.name)}${PAY.key === 'busker' ? ' for the day\'s artists' : ''}; the ETH it did not need went back to your wallet. ${link}`);
      if (friendApi) friendApi.cheer(3000);
      publicLine(hash, 'eth');
    } else if (rec) say('⚠️ the transaction failed on-chain — the router gave everything back; nothing was given. ' + link);
    else say('⏳ sent, not confirmed within a minute — it may still land; check ' + link);
    resetEth();
  } catch (e) {
    if (e && e.code === 4001) say('declined for now — the song still plays 🌺'); else say('⚠️ ' + esc(String((e && e.message) || e).slice(0, 200)));
    resetEth();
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

async function rpc(method, params, url = BASE_RPC) {   // also the `rpc` hat.mjs calls (method, params, url)
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  const j = await r.json(); if (j.error) throw new Error(j.error.message || 'rpc error'); return j.result;
}

async function readBase() {
  try {
    const head = await blockAt(rpc, parseInt(await rpc('eth_blockNumber', []), 16));
    const bal = BigInt(await rpc('eth_call', [{ to: P.network.usdc, data: '0x70a08231' + pad64(PAY.evm) }, 'latest']));
    // the window: from the payee's birth (BuskerBot: its first block, pinned in prices.json and re-checked here with two reads) or the last RECENT_BLOCKS blocks
    let from, fromWhy;
    if (PAY.since) {
      const ts = Math.floor(Date.parse(PAY.since) / 1000);
      let b = null;
      if (PAY.sinceBlock) { try { const [x, prev] = await Promise.all([blockAt(rpc, PAY.sinceBlock), blockAt(rpc, PAY.sinceBlock - 1)]); if (x.timestamp >= ts && prev.timestamp < ts) b = x; } catch { b = null; } }
      if (!b) b = await firstBlockAtOrAfter(rpc, ts, { head });
      from = b; fromWhy = 'since';
    } else { from = await blockAt(rpc, Math.max(0, head.number - RECENT_BLOCKS)); fromWhy = 'recent'; }
    const spanS = head.timestamp - from.timestamp, perBlock = spanS > 0 ? spanS / Math.max(1, head.number - from.number) : NaN;
    const r = await transfersTo(rpc, { token: P.network.usdc, payee: PAY.evm, from: from.number, to: head.number, urls: [LOGS_RPC, BASE_RPC] });
    const sum = sumLogs(r.logs);
    $('b-n').textContent = r.complete ? String(r.logs.length) : r.logs.length + '+';
    const span = fromWhy === 'since'
      ? `since the wallet was born (${new Date(from.timestamp * 1000).toLocaleString()} · block ${from.number.toLocaleString()} · ${aboutDuration(spanS)} of Base at ${perBlock.toFixed(2)} s per block, measured)`
      : `in the last ${(head.number - from.number).toLocaleString()} Base blocks (${aboutDuration(spanS)}, ${perBlock.toFixed(2)} s per block, measured)`;
    const partial = r.complete ? '' : ` · ${r.unread.length} of ${r.chunks} windows of ≤ ${LOG_CHUNK.toLocaleString()} blocks could not be read — the count is partial, tap again`;
    const holds = PAY.key === 'busker'
      ? `${PAY.name} holds ${usdcText(bal)} USDC now — the day's gifts until it pays them out, equally, to the day's artists${PAY.books ? ' (books: ' + PAY.books + ')' : ''}`
      : `the address holds ${usdcText(bal)} USDC (it receives from every ʻohana door, not only this stage)`;
    $('b-l').textContent = `USDC gifts to ${PAY.name} ${span}: ${r.logs.length ? usdcText(sum) + ' USDC' : 'none yet'}${partial} · block ${head.number.toLocaleString()} · ${holds}`;
    const ul = $('b-lines'); ul.textContent = '';
    if (PAY.key === 'busker') {
      // the ledger law of the day's books: totals and the count, never a giver's address, never one giver's amount
      const li = document.createElement('li'); li.className = 'dim small'; li.textContent = 'Each gift is on the chain; this page shows only the total and the count (the books\' rule: never a giver\'s address, never one giver\'s amount).'; ul.append(li);
    } else {
      for (const l of r.logs.slice(-5).reverse()) {
        const li = document.createElement('li');
        li.innerHTML = `💛 ${esc(usdcText(BigInt(l.data)))} USDC from <span class="mono">${esc(short('0x' + l.topics[1].slice(26)))}</span> · <a class="mono" href="https://basescan.org/tx/${esc(l.transactionHash)}" target="_blank" rel="noopener">${esc(String(l.transactionHash).slice(0, 12))}…</a>`;
        ul.append(li);
      }
    }
  } catch (e) { $('b-l').textContent = 'the Base RPC did not answer (' + String(e && e.message || e).slice(0, 80) + ')'; throw e; }
}

// ── boot ────────────────────────────────────────────────────────────────────────────────────────────────
async function boot() {
  const here = new URL('.', import.meta.url);
  [P, manifest] = await Promise.all([loadJson(new URL('../prices.json', here)), loadJson(new URL('../gift/friends/friends.json', here))]);
  const pay = resolvePayee(P, payeeChoice(document), isChecksumAddress);
  if (pay.bad) {   // fail closed: no menu, no card — the page says why, in plain words (a typo can never become a payee)
    const m = $('menu-say'); if (m) m.textContent = '⚠️ Gifts are paused on this page: ' + pay.bad + '. Nothing can be sent from here until it is fixed.';
    document.documentElement.dataset.stage = 'payee-refused'; return;
  }
  PAY = pay;
  renderMenu();
  $('pay-to').textContent = `${PAY.name} · ${PAY.evm}`;
  for (const el of document.querySelectorAll('[data-payee-addr]')) el.textContent = PAY.evm;
  for (const el of document.querySelectorAll('[data-payee-name]')) el.textContent = PAY.name;
  $('gift-x').addEventListener('click', () => { $('gift').hidden = true; chosen = null; picked = null; $('pick').textContent = ''; for (const b of document.querySelectorAll('.card')) b.setAttribute('aria-pressed', 'false'); });
  $('go').addEventListener('click', go);
  $('plain-go').addEventListener('click', plain);
  if ($('eth-go')) $('eth-go').addEventListener('click', payEth);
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
