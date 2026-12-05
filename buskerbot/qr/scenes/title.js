// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Shaka Lei Kaumaka & the Open Source Orchestra ʻohana
// title.js 🔤 — title mode for /buskerbot/qr: big type cycling "Shaka Lei Kaumaka" → "the AI ʻohana" → "Open Source Orchestra"
// (2.6 s each, soft scale-in — transform/opacity only) over the consented photos, dimmed 45 %. The photo changes WITH the words, so it
// always matches them: under "Shaka Lei Kaumaka" a photo from who:"shaka", under "the AI ʻohana" one of the ʻohana's drawings (who:"ohana"),
// under "Open Source Orchestra" who:"orchestra" (each group its own Fisher–Yates queue); an empty group → any photo. (A free-running 2.2 s
// photo clock drifted against the 2.6 s titles and put the wrong photo behind the words most of the time — so the title is the clock.)
// The type lives in a zone that ends 200 px above the bottom, so the QR safe box (180×180 px bottom-left) and the bottom 64 px stay clear;
// the small credit line sits bottom-right, left edge ≥ 192 px. Photo logic = photos.js (same resolver, credit rule, fit rule), copied so
// this file stands alone. Fonts: the page's vendored Bricolage Grotesque / Plus Jakarta Sans (same-origin ../fonts/*.woff2, SIL OFL 1.1)
// with system fallbacks. Fires `qrscene:credit` like photos.js; opts.credit === false hides the line. No deps, no network beyond same-origin files.
// Built by Open Source Orchestra: Shaka Lei Kaumaka & the AI ʻohana (machines wrote this).
(function (w) {
  'use strict';
  var TITLES = ['Shaka Lei Kaumaka', 'the AI ʻohana', 'Open Source Orchestra'], WHO = ['shaka', 'ohana', 'orchestra'];
  var TITLE_MS = 2600, FADE = 700, REDUCED_TITLE_MS = 5200, DIM = 0.45, SAFE_BOTTOM = 200, CREAM = '#F8EFE2';
  var FALLBACK = ['shaka-uke-smile', 'shaka-live', 'cannes-shaka-drums', 'portrait-shaka', 'fox-mask-shaka', 'shaka-uke-hands', 'circle-shaka']
    .map(function (n) { return { src: n + '.webp', credit: 'Shaka Lei Kaumaka, from his own pages', who: 'shaka' }; });
  var CSS = '@font-face{font-family:"Bricolage Grotesque";font-style:normal;font-weight:400 800;font-display:swap;src:url("../fonts/bricolage-grotesque-latin.woff2") format("woff2")}' +
    '@font-face{font-family:"Plus Jakarta Sans";font-style:normal;font-weight:400 800;font-display:swap;src:url("../fonts/plus-jakarta-sans-latin.woff2") format("woff2")}' +
    '.qrs-ti{position:absolute;inset:0;overflow:hidden;background:#14213D;pointer-events:none}' +
    '.qrs-ti img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;will-change:opacity;transition:opacity ' + FADE + 'ms ease}' +
    '.qrs-ti img.fit{object-fit:contain;background:' + CREAM + '}.qrs-ti img.on{opacity:1}' +
    '.qrs-ti .veil{position:absolute;inset:0;background:#14213D;opacity:' + DIM + '}' +
    '.qrs-ti .zone{position:absolute;left:0;right:0;top:0;bottom:' + SAFE_BOTTOM + 'px;display:grid;place-items:center;padding:0 6%;background:radial-gradient(ellipse 62% 42% at 50% 50%,rgba(20,33,61,.55),rgba(20,33,61,0))}' +
    '.qrs-ti .t{margin:0;max-width:100%;text-align:center;font-family:"Bricolage Grotesque","Plus Jakarta Sans",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;font-weight:800;font-size:clamp(2.3rem,9.5vw,6.8rem);line-height:1.04;letter-spacing:-.02em;color:#FFF6E9;text-shadow:0 2px 28px rgba(20,33,61,.7),0 0 2px rgba(20,33,61,.9);text-wrap:balance;will-change:transform,opacity;opacity:0}' +
    '.qrs-ti .t.go{animation:qrsTi ' + TITLE_MS + 'ms cubic-bezier(.2,.7,.2,1) forwards}' +
    '.qrs-ti.reduced .t{transition:opacity ' + FADE + 'ms ease}.qrs-ti.reduced .t.go{animation:none;opacity:1}' +
    '.qrs-ti .cr{position:absolute;left:max(192px,45%);right:12px;bottom:10px;margin:0;text-align:right;font:12px/1.75 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#FFF6E9}' +
    '.qrs-ti .cr span{padding:3px 9px;border-radius:9px;background:rgba(20,33,61,.62);-webkit-box-decoration-break:clone;box-decoration-break:clone}.qrs-ti .cr span:empty{display:none}' +
    '@keyframes qrsTi{0%{opacity:0;transform:scale(.9)}16%{opacity:1;transform:scale(1)}84%{opacity:1;transform:scale(1.02)}100%{opacity:0;transform:scale(1.04)}}' +
    '@media(prefers-reduced-motion:reduce){.qrs-ti .t.go{animation:none;opacity:1;transition:opacity ' + FADE + 'ms ease}}';

  function shuffle(n) {
    var order = [], i, j, t;
    for (i = 0; i < n; i++) order.push(i);
    var rnd = new Uint32Array(Math.max(n, 1));
    if (w.crypto && w.crypto.getRandomValues) w.crypto.getRandomValues(rnd); else for (i = 0; i < n; i++) rnd[i] = Math.floor(Math.random() * 4294967296);
    for (i = n - 1; i > 0; i--) { j = rnd[i] % (i + 1); t = order[i]; order[i] = order[j]; order[j] = t; }
    return order;
  }
  function ensureCss() {
    if (document.getElementById('qrs-title-css')) return;
    var s = document.createElement('style'); s.id = 'qrs-title-css'; s.textContent = CSS; document.head.appendChild(s);
  }
  function validPhotos(list) {
    if (!Array.isArray(list)) return [];
    return list.filter(function (p) { return p && typeof p.src === 'string' && p.src && (!/^[a-z][a-z0-9+.-]*:|^\/\//i.test(p.src) || p.src.indexOf(location.origin + '/') === 0); });
  }
  function resolveSrc(src, base) { return src.indexOf('/') >= 0 ? src : base + src; }
  function creditOf(p) {
    var c = String(p.credit || ''), parts = c.split(' — ');
    if (parts.length < 2) return c;
    var first = parts[0], last = parts[parts.length - 1];
    return first.length <= 24 ? first + ' · ' + last : last;
  }
  function fitOf(p) { return p.fit === 'contain' || (p.fit !== 'cover' && p.who === 'ohana'); }
  // a photo with words burned into its bottom edge (they would sit under the QR = covered words): its box reaches below the screen
  // so the bottom `crop` fraction is never shown (≥ 4 % margin for the drift). pool item `crop:{bottom:f}` wins over this small table.
  var CROP_BOTTOM = { 'fox-mask-shaka.webp': 0.18 };   // "🦊🙏 Manifestation prayer · shakaleikaumaka.com/metamask" at 89–97 % of its height
  function cropOf(p) { var c = p.crop && +p.crop.bottom; if (!(c > 0)) c = CROP_BOTTOM[String(p.src).split('/').pop()] || 0; return Math.min(0.4, c); }
  function place(img, p) {
    var c = cropOf(p);
    img.style.height = c ? (100 / (1 - c)).toFixed(3) + '%' : '';
    img.style.objectPosition = c ? '50% 100%' : '';
  }

  var S = null;
  function mount(container, opts) {
    if (S) unmount();
    opts = opts || {};
    var photos = validPhotos(opts.photos); if (!photos.length) photos = FALLBACK;
    ensureCss();
    var st = { c: container, timers: [], on: [], photos: photos, base: typeof opts.photosBase === 'string' ? opts.photosBase : 'photos/', ti: 0, cur: 0, active: 0, pre: null,
      reduced: !!opts.reduced, oldStyle: container.getAttribute('style') };
    st.titleMs = st.reduced ? REDUCED_TITLE_MS : TITLE_MS;
    // one shuffled queue per group (+ "all"), each walked in order and reshuffled when it runs out
    st.q = {}; ['all'].concat(WHO).forEach(function (g) {
      var idx = []; photos.forEach(function (p, i) { if (g === 'all' || p.who === g) idx.push(i); });
      st.q[g] = { idx: idx, order: shuffle(idx.length), k: 0 };
    });
    if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
    var root = document.createElement('div'); root.className = 'qrs-ti' + (st.reduced ? ' reduced' : '');
    st.imgs = [document.createElement('img'), document.createElement('img')];
    st.imgs.forEach(function (im) { im.alt = ''; im.decoding = 'async'; im.draggable = false; root.appendChild(im); });
    var veil = document.createElement('div'); veil.className = 'veil'; root.appendChild(veil);
    var zone = document.createElement('div'); zone.className = 'zone'; st.h = document.createElement('p'); st.h.className = 't'; st.h.setAttribute('lang', 'en'); zone.appendChild(st.h); root.appendChild(zone);
    st.credit = document.createElement('p'); st.credit.className = 'cr'; st.cspan = document.createElement('span'); st.credit.appendChild(st.cspan);
    if (opts.credit === false) st.credit.style.display = 'none';
    root.appendChild(st.credit);
    container.appendChild(root); st.root = root; S = st;

    function listen(t, ev, fn) { t.addEventListener(ev, fn); st.on.push([t, ev, fn]); }
    function later(fn, ms) { var id = w.setTimeout(function () { st.timers.splice(st.timers.indexOf(id), 1); fn(); }, ms); st.timers.push(id); return id; }
    function clearTimers() { st.timers.forEach(function (id) { w.clearTimeout(id); }); st.timers = []; }
    function take(peek) {   // the next photo for the words on screen now
      var q = st.q[WHO[st.cur]]; if (!q || !q.idx.length) q = st.q.all;
      if (q.k >= q.order.length) { q.order = shuffle(q.idx.length); q.k = 0; }
      var p = st.photos[q.idx[q.order[q.k]]]; if (!peek) q.k++; return p;
    }
    function showPhoto() {
      var p = take(false), next = st.imgs[1 - st.active], prev = st.imgs[st.active], src = resolveSrc(p.src, st.base);
      var go = function () {
        if (S !== st) return;
        next.onload = next.onerror = null;
        next.classList.toggle('fit', fitOf(p)); place(next, p); next.classList.add('on'); prev.classList.remove('on'); st.active = 1 - st.active;
        var text = creditOf(p); st.cspan.textContent = text;
        try { w.dispatchEvent(new CustomEvent('qrscene:credit', { detail: { scene: 'title', text: text, full: p.credit || '', src: src } })); } catch (e) { /* fine */ }
        st.pre = new Image(); st.pre.decoding = 'async'; st.pre.src = resolveSrc(take(true).src, st.base);
      };
      if (next.src !== new URL(src, location.href).href) { next.onload = go; next.onerror = go; next.src = src; } else { next.onload = next.onerror = null; go(); }
    }
    function showTitle(i) {
      var el = st.h;
      st.cur = i % TITLES.length;
      el.classList.remove('go'); el.style.opacity = st.reduced ? '0' : '';
      el.textContent = TITLES[st.cur];
      void el.offsetWidth;   // restart the animation from frame 0
      el.classList.add('go'); if (st.reduced) el.style.opacity = '1';
      if (st.reduced) later(function () { el.style.opacity = '0'; }, st.titleMs - FADE);
    }
    function titleTick() { showTitle(st.ti++); showPhoto(); later(titleTick, st.titleMs); }   // words and photo change together
    function start() { if (st.timers.length || S !== st) return; later(titleTick, st.titleMs); }
    listen(document, 'visibilitychange', function () { if (document.hidden) clearTimers(); else start(); });
    showTitle(st.ti++); showPhoto(); start();
  }
  function unmount() {
    var st = S; if (!st) return; S = null;
    st.timers.forEach(function (id) { w.clearTimeout(id); });
    st.on.forEach(function (l) { l[0].removeEventListener(l[1], l[2]); });
    st.imgs.forEach(function (im) { im.onload = im.onerror = null; });
    st.pre = null;
    while (st.c.firstChild) st.c.removeChild(st.c.firstChild);
    if (st.oldStyle === null) st.c.removeAttribute('style'); else st.c.setAttribute('style', st.oldStyle);
  }
  if (w.QRScenes) w.QRScenes.register('title', { emoji: '🔤', label: 'Title', mount: mount, unmount: unmount, titles: TITLES });
})(window);
