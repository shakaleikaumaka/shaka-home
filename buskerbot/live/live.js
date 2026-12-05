// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Shaka Lei Kaumaka & the Open Source Orchestra ʻohana
// BuskerBot LIVE · live.js — the stream overlay + its door. Classic script, zero dependencies, zero rAF, no cookies, no storage.
//   ?overlay=1          transparent overlay for a streaming app's Browser Source (polls from the start: it is the streamer's machine)
//   ?layout=phone       1080×1920 canvas (auto when an overlay viewport is taller than wide)
//   ?toast=anon         thank-you toast always says "friend"; by default it uses only a name the giver chose to leave in the books, else "friend" — never 0x…last4
//   ?static=1           QR + brand only, no network — the still PNG for StreamYard's overlay upload (RUNBOOK path C)
//   ?demo=1             REHEARSAL ONLY: sample numbers, a sample toast and sample chat, all labelled DEMO, no network at all
// Reads (every poll_s, default 20 s; single flight; 8 s timeout per request):
//   1. the public books  GET books_url → {count, total_usdc | total_micro, thanks?:[{tx, name}]}   (404 / CORS / shape → "—")
//   2. Base, keyless     USDC Transfer logs to busker_addr since the wallet's birth (`since`; eth_getLogs, ≤ 10 000 blocks per call;
//                        the block time is MEASURED over 10 000 blocks — Base runs 0.2 s blocks now, never assume 2 s)
//   3. the chat feed     GET chat_feed → {lines:[{name, text, ts}]}  (PUBLIC, opt-in lines only; null → the bubble only says hi)
// Law L10 of the stage: on the DOOR nothing connects until the visitor taps "show the live counter".
(function () {
  'use strict';
  var Q = new URLSearchParams(location.search);
  var OVERLAY = Q.get('overlay') === '1';
  var DEMO = Q.get('demo') === '1';
  var ANON = Q.get('toast') === 'anon';   // a name appears only if the giver LEFT one in the books (consent); otherwise "friend" — never an address (ledger law, sysadmin 5 Dec)
  var STATIC = Q.get('static') === '1';   // QR + brand only, no reads — for a still PNG (StreamYard "overlay" upload, slides)
  var lp = Q.get('layout');
  var LAYOUT = lp === 'phone' ? 'phone' : lp === 'wide' ? 'wide' : (OVERLAY && window.innerHeight > window.innerWidth ? 'phone' : 'wide');
  var ROOT = document.documentElement;
  ROOT.classList.add(OVERLAY ? 'is-overlay' : 'is-door', 'layout-' + LAYOUT);
  if (STATIC) ROOT.classList.add('is-static');

  var TOPIC_TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'; // keccak256("Transfer(address,address,uint256)")
  var CHUNK = 10000;   // ≤ 10 000 blocks per eth_getLogs (sysadmin's rule; publicnode refuses > 50 000 — measured 5 Dec 2026)
  var MARGIN = 1000;   // blocks read before the estimated birth block — nothing can reach a fresh wallet before it exists, so extra is free
  var SAFETY = 25;     // blocks kept back from the logs node's own head (≈ 5 s at Base's 0.2 s blocks) so a lagging backend cannot skip a gift
  var C = {
    jam: '2026-12-06', since: '2026-12-05T14:18:50Z', give_url: 'https://ethereumbard.com/buskerbot/#give',
    books_url: 'https://busker-books.shakaverse.workers.dev/books/2026-12-06', busker_addr: null,
    usdc_base: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', rpc_head: 'https://mainnet.base.org', rpc_logs: 'https://base-rpc.publicnode.com',
    chat_feed: null, say_hi: 'ethereumbard.com/buskerbot', youtube_url: null, x_url: null, poll_s: 20
  };
  // a read-only window for the tests and for whoever debugs the stream from the OBS "Interact" window
  var S = window.__buskerLive = { start: function () { start(); }, overlay: OVERLAY, layout: LAYOUT, demo: DEMO, started: false, ticks: 0, books: null, booksErr: null, base: null, baseErr: null, chat: [], chatErr: null, shown: null, toasts: [], config: C };

  var $ = function (id) { return document.getElementById(id); };
  var isHttps = function (u) { return typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/.test(u); };
  var hex = function (n) { return '0x' + n.toString(16); };

  // ── fit the fixed broadcast canvas into its box ──────────────────────────────────────────────────────────
  function fit() {
    var box = $('stagebox'), st = $('stage');
    if (!box || !st) return;
    var W = LAYOUT === 'phone' ? 1080 : 1920, H = LAYOUT === 'phone' ? 1920 : 1080;
    var bw = box.clientWidth, bh = box.clientHeight;
    if (!bw || !bh) return;
    var s = Math.min(bw / W, bh / H);
    st.style.transform = 'translate(' + ((bw - W * s) / 2) + 'px,' + ((bh - H * s) / 2) + 'px) scale(' + s + ')';
  }

  // ── network helpers ───────────────────────────────────────────────────────────────────────────────────────
  function getJSON(url, opts, ms) {
    var ac = new AbortController();
    var t = setTimeout(function () { ac.abort(); }, ms || 8000);
    var o = { cache: 'no-store', credentials: 'omit', signal: ac.signal, referrerPolicy: 'no-referrer' };
    if (opts) for (var k in opts) o[k] = opts[k];
    return fetch(url, o).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).finally(function () { clearTimeout(t); });
  }
  function rpc(url, method, params) {
    return getJSON(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: method, params: params }) })
      .then(function (j) { if (!j || j.error) throw new Error((j && j.error && j.error.message) || 'rpc error'); return j.result; });
  }

  // ── 1 · the public books ──────────────────────────────────────────────────────────────────────────────────
  function num(v) { var n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v; return typeof n === 'number' && isFinite(n) && n >= 0 ? n : null; }
  function pick(list) { for (var i = 0; i < list.length; i++) { var n = num(list[i]); if (n !== null) return n; } return null; }
  function firstName(s) {
    var w = String(s || '').trim().split(/\s+/)[0] || '';
    w = w.replace(/[^\p{L}\p{M}'’-]/gu, '').slice(0, 16);
    return w || null;
  }
  // the contract the overlay reads (tolerant — the books lane may name the fields either way; anything else → null = "—")
  function readBooks(j) {
    if (!j || typeof j !== 'object' || Array.isArray(j)) return null;
    var t = (j.totals && typeof j.totals === 'object') ? j.totals : {};
    var g = (j.gifts && typeof j.gifts === 'object' && !Array.isArray(j.gifts)) ? j.gifts : {};
    var count = pick([j.count, j.gift_count, t.count, t.gifts, g.count]);
    var micro = pick([j.total_micro, t.total_micro, t.usdc_micro, g.total_micro]);
    var usd = micro !== null ? micro / 1e6 : pick([j.total_usdc, t.total_usdc, t.usdc, g.total_usdc]);
    if (count === null || usd === null) return null;
    var thanks = {};
    (Array.isArray(j.thanks) ? j.thanks : []).forEach(function (x) {
      if (x && typeof x.tx === 'string' && x.name) { var n = firstName(x.name); if (n) thanks[x.tx.toLowerCase()] = n; }
    });
    return { count: Math.floor(count), usd: usd, thanks: thanks, at: Date.now() };
  }
  function booksTick() {
    if (!isHttps(C.books_url)) return Promise.resolve();
    return getJSON(C.books_url).then(function (j) {
      var b = readBooks(j);
      S.books = b; S.booksErr = b ? null : 'shape';
    }, function (e) { S.books = null; S.booksErr = String(e && e.message || e); });
  }

  // ── 2 · Base, keyless: USDC Transfer(…, to = BuskerBot's wallet) since the wallet was born ──────────────
  var B = { topic: null, cursor: null, primed: false, seen: {}, count: 0, micro: 0n, busy: false, spb: null, sinceTs: 0 };
  function baseTick() {
    if (!C.busker_addr || B.busy) return Promise.resolve();
    B.busy = true;
    if (!B.topic) B.topic = '0x' + '0'.repeat(24) + C.busker_addr.slice(2).toLowerCase();
    return rpc(C.rpc_logs, 'eth_blockNumber', []).then(function (h) {
      var head = parseInt(h, 16) - SAFETY;
      if (!(head > 0)) throw new Error('no head');
      if (B.cursor !== null) return scan(head);
      // first tick: find the wallet's birth block (measured block time, not assumed — Base runs 0.2 s blocks now)
      return Promise.all([
        rpc(C.rpc_head, 'eth_getBlockByNumber', [hex(head), false]),
        rpc(C.rpc_head, 'eth_getBlockByNumber', [hex(head - 10000), false])
      ]).then(function (r) {
        var t1 = parseInt(r[0].timestamp, 16), t0 = parseInt(r[1].timestamp, 16);
        var spb = (t1 - t0) / 10000;
        if (!(spb > 0.05 && spb < 30)) throw new Error('block time?');
        B.spb = spb; B.sinceTs = Math.floor(Date.parse(C.since) / 1000) || 0;
        var back = Math.ceil(Math.max(0, t1 - B.sinceTs) / spb) + MARGIN;
        B.cursor = Math.max(0, head - back) - 1; B.from = B.cursor + 1;
        return scan(head);
      });
    }).then(function () {
      if (!B.primed) B.primed = true;      // history counted silently; from now on a new log = a thank-you toast
      S.base = { count: B.count, usd: Number(B.micro) / 1e6, micro: B.micro.toString(), from: B.from, cursor: B.cursor, at: Date.now() }; S.baseErr = null;
    }, function (e) { S.baseErr = String(e && e.message || e); })
      .finally(function () { B.busy = false; });
  }
  function scan(head) {
    var from = B.cursor + 1;
    if (from > head) return Promise.resolve();
    var to = Math.min(head, from + CHUNK - 1);
    return rpc(C.rpc_logs, 'eth_getLogs', [{ fromBlock: hex(from), toBlock: hex(to), address: C.usdc_base, topics: [TOPIC_TRANSFER, null, B.topic] }])
      .then(function (logs) {
        if (!Array.isArray(logs)) throw new Error('logs?');
        logs.forEach(addLog);
        B.cursor = to;
        return scan(head);
      });
  }
  function addLog(l) {
    if (!l || l.removed || !l.transactionHash || !Array.isArray(l.topics) || l.topics.length < 3) return;
    var key = l.transactionHash.toLowerCase() + ':' + l.logIndex;
    if (B.seen[key]) return;
    if (l.blockTimestamp && parseInt(l.blockTimestamp, 16) < B.sinceTs) return;
    var v; try { v = BigInt(l.data); } catch (e) { return; }
    if (v <= 0n) return;                                // zero-value "address poisoning" transfers are not gifts
    B.seen[key] = 1; B.count += 1; B.micro += v;
    if (B.primed) toast(l.transactionHash.toLowerCase(), '0x' + l.topics[1].slice(-40));
  }

  // ── 3 · the chat bubble (read-only, public opt-in lines only) ────────────────────────────────────────────
  function clean(s, n) { return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n); }
  function chatTick() {
    if (!isHttps(C.chat_feed)) { S.chat = []; return Promise.resolve(); }
    return getJSON(C.chat_feed).then(function (j) {
      var lines = (j && Array.isArray(j.lines)) ? j.lines : [];
      S.chat = lines.filter(function (x) { return x && x.text; }).slice(-3).map(function (x) { return { name: clean(x.name, 24) || 'a friend', text: clean(x.text, 140) }; });
      S.chatErr = null;
    }, function (e) { S.chat = []; S.chatErr = String(e && e.message || e); });
  }

  // ── render ────────────────────────────────────────────────────────────────────────────────────────────────
  function fmtUsd(u) { return u >= 10000 ? Math.round(u).toLocaleString('en-US') : u.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function bkkTime(ms) { try { return new Date(ms).toLocaleTimeString('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }
  function render() {
    var shown = S.books ? { src: 'books', count: S.books.count, usd: S.books.usd, at: S.books.at }
      : (S.base && B.primed) ? { src: 'base', count: S.base.count, usd: S.base.usd, at: S.base.at } : null;
    if (DEMO) shown = { src: 'demo', count: 3, usd: 21, at: Date.now() };
    S.shown = shown;
    $('t-count').textContent = shown ? shown.count.toLocaleString('en-US') : '—';
    $('t-count-w').textContent = shown && shown.count === 1 ? 'gift' : 'gifts';
    $('t-total').textContent = shown ? fmtUsd(shown.usd) : '—';
    fitText(document.querySelector('.ticker .v'), LAYOUT === 'phone' ? 36 : 44, 22);
    $('t-src').textContent = !shown ? 'the books open with the jam'
      : shown.src === 'books' ? 'from the public books · ' + bkkTime(shown.at) + ' Bangkok'
      : shown.src === 'base' ? 'read from Base · USDC to BuskerBot\'s wallet · ' + bkkTime(shown.at)
      : 'DEMO — sample numbers, not real gifts';
    var ol = $('c-lines'); ol.textContent = '';
    var lines = DEMO ? [{ name: 'DEMO', text: 'aloha from Chiang Mai 🌺' }, { name: 'DEMO', text: 'play the moon song!' }, { name: 'DEMO', text: 'sample lines — the real bubble shows only public, opted-in lines' }] : S.chat;
    lines.forEach(function (x) { var li = document.createElement('li'), b = document.createElement('b'); b.textContent = x.name + ': '; li.appendChild(b); li.appendChild(document.createTextNode(x.text)); ol.appendChild(li); });
    ol.hidden = lines.length === 0;
    var hi = $('c-hi'); hi.textContent = 'say hi at '; var sp = document.createElement('span'); sp.textContent = C.say_hi; hi.appendChild(sp);
  }

  // shrink a one-line box until its words fit (big numbers never leave the card, never get cut)
  function fitText(el, max, min) {
    if (!el) return;
    var px = max;
    el.style.fontSize = px + 'px';
    while (el.scrollWidth > el.clientWidth + 1 && px > min) { px -= 2; el.style.fontSize = px + 'px'; }
  }

  // ── thank-you toast: one at a time, 3 s on screen, slow fade, its own slot (never over words) ────────────
  var TQ = [], tBusy = false;
  function toast(tx, from) {
    var name = ANON ? null : (S.books && S.books.thanks[tx]) || null;
    enqueue(ANON ? 'friend' : name || 'friend');
  }
  function enqueue(who) {
    S.toasts.push(who);
    if (TQ.length < 12) TQ.push(who);
    if (!tBusy) nextToast();
  }
  function nextToast() {
    var who = TQ.shift(), el = $('toast');
    if (!who || !el) { tBusy = false; return; }
    tBusy = true;
    $('toast-who').textContent = who;
    $('toast-who').className = 'who' + (/^0x/.test(who) ? ' addr' : '');
    fitText(el, LAYOUT === 'phone' ? 28 : 32, 18);
    el.setAttribute('aria-hidden', 'false'); el.classList.add('on');
    setTimeout(function () {            // 0.9 s fade in + 3 s held
      el.classList.remove('on');
      setTimeout(function () { el.setAttribute('aria-hidden', 'true'); nextToast(); }, 1500);   // 0.9 s fade out + a breath
    }, 3900);
  }

  // ── the loop: single flight, poll_s apart ─────────────────────────────────────────────────────────────────
  function loop() {
    S.ticks += 1;
    Promise.allSettled([booksTick(), baseTick(), chatTick()]).then(render).finally(function () {
      setTimeout(loop, Math.max(10, C.poll_s) * 1000);
    });
  }
  function start() {
    if (S.started) return;
    S.started = true;
    if (DEMO) { render(); var n = 0, names = ['Tom', '0x…c934', 'Aya']; enqueue(names[0] + ' · demo'); setInterval(function () { enqueue(names[++n % 3] + ' · demo'); }, 12000); return; }
    loop();
  }
  function loadConfig() {
    return getJSON('live.config.json', null, 5000).then(function (j) {
      if (!j || typeof j !== 'object') return;
      ['jam', 'since', 'say_hi'].forEach(function (k) { if (typeof j[k] === 'string' && j[k].length < 120) C[k] = j[k]; });
      ['books_url', 'rpc_head', 'rpc_logs', 'chat_feed', 'youtube_url', 'x_url', 'give_url'].forEach(function (k) { if (j[k] === null || isHttps(j[k])) C[k] = j[k]; });
      if (typeof j.busker_addr === 'string' && /^0x[0-9a-fA-F]{40}$/.test(j.busker_addr)) C.busker_addr = j.busker_addr;
      if (typeof j.usdc_base === 'string' && /^0x[0-9a-fA-F]{40}$/.test(j.usdc_base)) C.usdc_base = j.usdc_base;
      if (num(j.poll_s) !== null) C.poll_s = Math.min(120, Math.max(10, num(j.poll_s)));
    }).catch(function () { /* the defaults above stand */ });
  }

  // ── the door: watch links + the tap that starts the live counter (L10) ───────────────────────────────────
  function door() {
    var pv = $('preview'), box = $('stagebox');
    if (pv && box) pv.appendChild(box);
    if (pv && LAYOUT === 'phone') pv.style.aspectRatio = '9 / 16';
    function watch(id, url, re, label) {
      var el = $(id);
      if (!el || !url || !re.test(url)) return;
      var a = document.createElement('a'); a.className = 'btn'; a.href = url; a.rel = 'noopener'; a.textContent = label;
      el.replaceWith(a);
    }
    watch('w-yt', C.youtube_url, /^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//, '▶ Watch on YouTube');
    watch('w-x', C.x_url, /^https:\/\/(x\.com|twitter\.com)\//, '𝕏 Watch on X');
    var cap = document.querySelector('.cap');
    if (cap && !DEMO) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'btn ghost'; b.id = 'go-live-counter';
      b.textContent = '▶ show the live counter'; b.style.marginLeft = '8px';
      b.addEventListener('click', function () { b.disabled = true; b.textContent = 'live counter on · reads every ' + C.poll_s + ' s'; start(); });
      cap.appendChild(document.createTextNode(' Nothing is read until you tap: '));
      cap.appendChild(b);
    }
  }

  function boot() {
    fit();
    window.addEventListener('resize', fit);
    if (window.ResizeObserver) new ResizeObserver(fit).observe($('stagebox'));
    loadConfig().then(function () {
      render();
      if (!OVERLAY) door();
      fit();
      if ((OVERLAY || DEMO) && !STATIC) start();
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
