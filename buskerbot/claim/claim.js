// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Shaka Lei Kaumaka & the Open Source Orchestra ʻohana
// /buskerbot/claim/ — the artist's claim, phone-first. Nothing talks to a server before the sign button (law L10); EIP-6963 discovery is an in-browser event.
//   wallets: EIP-6963 (https://eips.ethereum.org/EIPS/eip-6963 — `eip6963:requestProvider` / `eip6963:announceProvider`) + the legacy window.ethereum;
//   a phone without a wallet: universal links that open THIS page inside the wallet app, carrying slug, token and the claim nonce (formats verified in the
//   skill wallet-connect-on-phones, 28 Nov 2026, as assets/owh.js uses them; MetaMask's https://link.metamask.io AASA re-read 5 Dec 2026) — and the way back:
//   when you return to the browser you started in, "did my claim land?" asks the books by that nonce.
//   signing: personal_sign with params [message as hex UTF-8, address] (EIP-191; as the kit's gift-rail demo-wallet handles it) — the texts are built by
//   js/claims.mjs, a byte-identical copy of packages/busker/claims.mjs (the Worker verifies with the same file), and checked locally before they are sent.
// Every string from a wallet or the network is shown with textContent, never as markup.
// ?jam= is taken ONLY when it is a rehearsal id (js/fields.mjs pageJam, sysadmin 5 Dec 2026): a link can point this page at practice books, never at
//   another jam day's; anything else keeps the page's own jam (the config below). A rehearsal says so at the top and is never paid (payout.mjs refuses it).
// the modules load by version too (the page names claim.js?v=…; a browser keeps .mjs files ≤ 10 min, the edge keeps .js files): one version, one set of rules
import { claimText, consentText, recoverPersonalSign } from './js/claims.mjs?v=20261205-rehearsal';
import { checkSlug, checksum, pageJam, isRehearsal } from './js/fields.mjs?v=20261205-rehearsal';

const q = new URLSearchParams(location.search);
const CFG0 = JSON.parse(document.getElementById('claim-config').textContent);
const CFG = { ...CFG0, jam: pageJam(q.get('jam'), CFG0.jam) };
const REHEARSAL = isRehearsal(CFG.jam);
const $ = (id) => document.getElementById(id);
const UUID4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const TOKENS = ['USDC', 'ETH', 'cbBTC', 'DAI'];
const short = (a) => a.slice(0, 6) + '…' + a.slice(-4);
function uuid4() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
}
const env = (() => {
  try { if (window.OWH && typeof OWH.env === 'function') return OWH.env(); } catch { /* fall back */ }
  const ua = navigator.userAgent || ''; const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); const android = /Android/i.test(ua);
  return { mobile: ios || android, ios, android };
})();
const nameOf = (p) => { try { if (window.OWH && OWH.nameOf) return OWH.nameOf(p); } catch { /* */ } return 'your wallet'; };

const S = {
  wallets: [], provider: null, wname: '', account: null, left: false, busy: false,
  nonce: UUID4.test(q.get('n') || '') ? q.get('n') : uuid4(),
  pending: null, // a signed payload not yet acknowledged by the books (resent as is: the Worker answers `again`)
};
$('min-min').textContent = CFG.min_minutes;
if (REHEARSAL) { $('rehearsal-id').textContent = CFG.jam; $('rehearsal').hidden = false; $('books-link').href = '../books/?jam=' + encodeURIComponent(CFG.jam); }
const PAYS = REHEARSAL ? 'a rehearsal is never paid' : 'BuskerBot pays within ~10 min after the jam';
$('slug-suffix').textContent = '.' + CFG.parent;
if (q.get('slug')) $('slug').value = q.get('slug').toLowerCase().slice(0, 32);
if (TOKENS.includes(q.get('token'))) { const t = document.querySelector('input[name=token][value="' + q.get('token') + '"]'); if (t && !t.disabled) t.checked = true; } // a token that is not open tonight is never pre-picked from a link

const slugOk = () => checkSlug($('slug').value).ok;
const token = () => document.querySelector('input[name=token]:checked').value;
function toAddr() {
  if (!S.account) return { ok: false };
  if (document.querySelector('input[name=to]:checked').value === 'self') return { ok: true, addr: S.account };
  const v = $('to-addr').value.trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(v)) return { ok: false, reason: 'an address is 0x + 40 characters' };
  const body = v.slice(2); const sum = checksum(v);
  if (body !== body.toLowerCase() && body !== body.toUpperCase() && sum !== v) return { ok: false, reason: 'the capital letters do not match the address checksum — check for a typo' };
  return { ok: true, addr: sum };
}
/** Keep slug, token and the nonce in the URL, so a wallet link opens the same claim inside the wallet app. */
function syncUrl() {
  const u = new URL(location.href);
  const s = $('slug').value; if (s) u.searchParams.set('slug', s); else u.searchParams.delete('slug');
  u.searchParams.set('token', token()); u.searchParams.set('n', S.nonce);
  if (REHEARSAL) u.searchParams.set('jam', CFG.jam); else u.searchParams.delete('jam'); // an ignored ?jam= never travels on in a wallet link
  history.replaceState(history.state, '', u.pathname + u.search + u.hash);
  return u.toString();
}
function links(url) {
  const bare = url.replace(/^https?:\/\//, '');
  const L = [
    ['metamask', '🦊', 'MetaMask', 'https://link.metamask.io/dapp/' + bare],
    ['coinbase', '🔵', 'Coinbase Wallet', 'https://go.cb-w.com/dapp?cb_url=' + encodeURIComponent(url)],
    ['phantom', '👻', 'Phantom', 'https://phantom.com/ul/browse/' + encodeURIComponent(url) + '?ref=' + encodeURIComponent(location.origin)],
  ];
  if (env.android) L.push(['trust', '🛡️', 'Trust Wallet', 'https://link.trustwallet.com/open_url?coin_id=8453&url=' + encodeURIComponent(url)]);
  return L;
}
function el(tag, attrs, kids) { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v); for (const k of kids || []) e.append(k); return e; }

function render() {
  const url = syncUrl();
  const slug = $('slug').value; const sc = checkSlug(slug);
  $('slug-hint').textContent = !slug ? 'lower-case letters, digits and “-”.' : sc.ok ? '✓ ' + slug + '.' + CFG.parent : sc.reason;
  $('slug-hint').className = 'hint' + (slug ? (sc.ok ? ' ok' : ' bad') : '');
  $('seat-name').textContent = (sc.ok ? slug : 'your-slug') + '.' + CFG.parent;
  const conn = !!S.account;
  $('w-conn').hidden = !conn; $('to-set').hidden = !conn;
  $('w-found').hidden = conn || !S.wallets.length;
  $('w-phone').hidden = conn || !!S.wallets.length || !env.mobile;
  $('w-desk').hidden = conn || !!S.wallets.length || env.mobile;
  if (conn) { $('w-addr').textContent = S.account; $('w-name').textContent = S.wname; }
  if (!conn && S.wallets.length) {
    $('w-list').replaceChildren(...S.wallets.map((w) => {
      const icon = /^data:image\/(png|svg\+xml|webp|jpeg);/.test(w.info.icon || '') ? el('img', { src: w.info.icon, alt: '' }) : el('span', { class: 'em', 'aria-hidden': 'true' }, ['👛']);
      const b = el('button', { type: 'button', class: 'wbtn' }, [icon, el('span', {}, [String(w.info.name || 'wallet').slice(0, 40), el('small', {}, ['connect — nothing is sent'])])]);
      b.addEventListener('click', () => connect(w)); return b;
    }));
  }
  if (!conn && !S.wallets.length && env.mobile) {
    $('w-links').replaceChildren(...links(url).map(([id, em, name, href]) => {
      const a = el('a', { class: 'wbtn', href, rel: 'noopener', 'data-w': id }, [el('span', { class: 'em', 'aria-hidden': 'true' }, [em]), el('span', {}, [name, el('small', {}, ['opens this page inside ' + name])])]);
      a.addEventListener('click', () => { S.left = true; }); return a;
    }));
  }
  $('w-url').textContent = url;
  $('to-other').hidden = !conn || document.querySelector('input[name=to]:checked').value !== 'other';
  // the texts the wallet will show (ts is set again at the moment of signing)
  const t = toAddr();
  if (conn && sc.ok && t.ok) {
    const ts = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    $('claim-text').textContent = claimText({ jam: CFG.jam, slug, to: t.addr, token: token(), chain: 'base', nonce: S.nonce, ts });
    $('consent-text').textContent = consentText({ jam: CFG.jam, slug, parent: CFG.parent, by: S.account, ts });
    $('consent-text').hidden = !$('consent').checked;
  } else { $('claim-text').textContent = '(connect a wallet and type your slug first)'; $('consent-text').hidden = true; }
  $('sign').disabled = S.busy || !(conn && sc.ok && t.ok);
  if (conn && document.querySelector('input[name=to]:checked').value === 'other' && $('to-addr').value && !t.ok) say(t.reason, true);
}
function say(text, bad) { $('status').textContent = text || ''; $('status').className = 'status' + (bad ? ' bad' : ''); }

async function connect(w) {
  say('🔌 connecting ' + String(w.info.name || 'your wallet').slice(0, 40) + '…');
  try {
    const accts = await w.provider.request({ method: 'eth_requestAccounts' });
    if (!Array.isArray(accts) || !/^0x[0-9a-fA-F]{40}$/.test(accts[0] || '')) throw new Error('the wallet gave no account');
    S.provider = w.provider; S.wname = String(w.info.name || '').slice(0, 40); S.account = checksum(accts[0]);
    say('');
  } catch (e) { say(e && e.code === 4001 ? '🌺 not connected — tap your wallet again when you are ready' : '⚠️ ' + String(e && e.message || e).slice(0, 140), true); }
  render();
}
const hexOf = (s) => '0x' + [...new TextEncoder().encode(s)].map((b) => b.toString(16).padStart(2, '0')).join('');
async function signText(text) {
  const sig = await S.provider.request({ method: 'personal_sign', params: [hexOf(text), S.account] });
  if (typeof sig !== 'string' || !/^0x[0-9a-fA-F]{130}$/.test(sig)) throw new Error('the wallet returned no signature');
  let who; try { who = recoverPersonalSign(text, sig); } catch { throw new Error('the wallet returned a signature that does not check out'); }
  if (who !== S.account) throw new Error('the wallet signed as ' + short(who) + ', not as the connected ' + short(S.account));
  return sig;
}
async function post(path, body) {
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 20000);
  try {
    const r = await fetch(CFG.api + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ac.signal } : { signal: ac.signal });
    let j = null; try { j = await r.json(); } catch { /* */ }
    return { status: r.status, json: j && typeof j === 'object' ? j : {} };
  } catch { return { status: 0, json: {} }; } finally { clearTimeout(t); }
}
async function sign() {
  if (S.busy) return;
  S.busy = true; render();
  try {
    let payload = S.pending;
    if (!payload) {
      const slug = $('slug').value; const t = toAddr(); const ts = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
      const claim = claimText({ jam: CFG.jam, slug, to: t.addr, token: token(), chain: 'base', nonce: S.nonce, ts });
      let consent = null;
      if ($('consent').checked) {
        say('✍️ 1 of 2 — sign your seat consent in ' + (S.wname || 'your wallet') + ' (free: a text, not a payment)');
        const text = consentText({ jam: CFG.jam, slug, parent: CFG.parent, by: S.account, ts });
        consent = { message: text, signature: await signText(text) };
      }
      say('✍️ ' + (consent ? '2 of 2' : '1 of 1') + ' — sign your claim (free: a text, not a payment)');
      payload = { message: claim, signature: await signText(claim), consent };
      S.pending = payload;
    }
    say('📮 sending your claim to the books…');
    const r = await post('/claim', payload);
    if (r.status === 200 && r.json.ok) {
      S.pending = null;
      $('r-id').textContent = String(r.json.claim_id || '').slice(0, 66);
      $('r-line').textContent = r.json.status === 'bound' ? (REHEARSAL ? '✅ bound — in the rehearsal books, to ' + short(payloadTo(payload)) + ' (' + PAYS + ').' : '✅ BuskerBot pays within ~10 min after the jam — your equal share, to ' + short(payloadTo(payload)) + ', in ' + payloadToken(payload) + ' on Base.') : '⏳ Your claim waits for a human yes because your wallet is new: read the last 4 characters of your address (' + S.account.slice(-4) + ') to Shaka. Once he binds it, ' + (REHEARSAL ? 'it is bound (' + PAYS + ').' : 'BuskerBot pays within ~10 min after the jam.');
      const seat = !!payload.consent; $('r-seat').hidden = !seat; $('r-cmd').hidden = !seat;
      if (seat) { const slug = payload.message.match(/\nslug: (.*)\n/)[1]; $('r-seat-name').textContent = slug + '.' + CFG.parent; $('r-cmd').textContent = 'ohana artist add ' + slug + ' --addr ' + S.account + ' --dry-run'; }
      $('result').hidden = false; say(r.json.again ? '✅ already in the books (the same signed claim)' : '✅ in the books');
      S.nonce = uuid4(); // a further claim is a new text
      $('result').scrollIntoView({ block: 'nearest' });
    } else if (r.status === 0) {
      say('⚠️ could not reach the books — your signed claim is kept on this page; tap again to resend it (nothing is signed twice)', true);
    } else {
      S.pending = null;
      if (r.json.error === 'replay') S.nonce = uuid4();
      const why = { replay: 'this claim link was already used — tap again to sign a fresh claim', unknown_slug: 'that slug is not on today\'s roster — check the spelling with Shaka', not_bound_signer: 'this slug is bound to another wallet — sign with the wallet Shaka has on the roster', unbound_needs_self: 'your wallet is new: keep “this wallet” as the receiver', rate_limited: 'a little too fast — try again in a minute', no_roster: 'the roster of the day is not in the books yet — try again soon', books_unavailable: 'the books are resting for a moment — nothing was stored; try again' }[r.json.error];
      say('⚠️ ' + (why || String(r.json.reason || r.json.error || 'the books did not accept it').slice(0, 160)), true);
    }
  } catch (e) {
    say(e && e.code === 4001 ? '🌺 not signed — nothing was sent. Tap again when you are ready.' : '⚠️ ' + String(e && e.message || e).slice(0, 160), true);
  } finally { S.busy = false; render(); }
}
const payloadTo = (p) => p.message.match(/\nto: (0x[0-9a-fA-F]{40})\n/)[1];
const payloadToken = (p) => p.message.match(/\ntoken: (\w+)\n/)[1];

async function check() {
  $('back-status').textContent = '🔎 asking the books…';
  const r = await post('/claim-status?jam=' + encodeURIComponent(CFG.jam) + '&nonce=' + encodeURIComponent(S.nonce));
  if (r.status !== 200) { $('back-status').textContent = '⚠️ could not reach the books — try again in a moment'; return; }
  if (!r.json.found) { $('back-status').textContent = 'not in the books yet — finish signing inside your wallet app, then check again'; return; }
  $('back-status').textContent = r.json.status === 'paid' ? '✅ paid — see the books' : r.json.status === 'bound' ? '✅ in the books — ' + PAYS : r.json.status === 'pending_bind' ? '⏳ in the books — waiting for a human yes (your wallet is new)' : 'in the books (' + String(r.json.status).slice(0, 30) + ')';
}

// wallets: EIP-6963 first (every wallet that announces, in the order it announces), then the legacy injected provider
window.addEventListener('eip6963:announceProvider', (e) => {
  const d = e && e.detail; if (!d || !d.info || !d.provider || typeof d.provider.request !== 'function') return;
  if (S.wallets.some((w) => w.provider === d.provider || (d.info.uuid && w.info.uuid === d.info.uuid))) return;
  S.wallets.push({ info: { uuid: d.info.uuid, name: String(d.info.name || 'wallet'), icon: String(d.info.icon || ''), rdns: String(d.info.rdns || '') }, provider: d.provider }); render();
});
window.dispatchEvent(new Event('eip6963:requestProvider'));
setTimeout(() => { if (window.ethereum && typeof window.ethereum.request === 'function' && !S.wallets.some((w) => w.provider === window.ethereum)) { S.wallets.push({ info: { name: nameOf(window.ethereum), icon: '' }, provider: window.ethereum }); render(); } }, 300);

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.left && !S.account) $('back').hidden = false; });
$('slug').addEventListener('input', () => { const v = $('slug').value.toLowerCase().replace(/\s+/g, ''); if (v !== $('slug').value) $('slug').value = v; S.pending = null; render(); });
for (const i of document.querySelectorAll('input[name=token], input[name=to], #consent')) i.addEventListener('change', () => { S.pending = null; render(); });
$('to-addr').addEventListener('input', () => { S.pending = null; say(''); render(); });
$('sign').addEventListener('click', sign);
$('check').addEventListener('click', check);
render();
