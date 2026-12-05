// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Shaka Lei Kaumaka & the Open Source Orchestra ʻohana
// photos.js 📸 — full-bleed photo shuffle for /buskerbot/qr: Fisher–Yates once, 2.2 s cadence, crossfade (opacity) with a slight
// Ken Burns drift (transform ≤ 4 %), a small credit line bottom-right (kept out of the 180 px QR safe box), pauses while hovered
// (only on devices that really hover — a tap on a phone never freezes it), while focused, or when the tab is hidden.
// opts.photos = [{ src, credit, who, fit? }] (the page's consented pool, photos/pool.json). A bare file name ("x.webp") lives in
// opts.photosBase (default "photos/"); a src with a path is relative to the page. Empty → the 7 photos already on the page.
// who:"ohana" (the ʻohana's drawings, square on cream) → object-fit:contain on that cream, never cropped; photos → cover. fit overrides.
// Credit shown = the attribution (the part after the last " — "), with the subject first when it is short; every change also fires
// a `qrscene:credit` CustomEvent on window ({ text, full, src }) so the page can show it elsewhere; opts.credit === false hides mine.
// opts.reduced → no drift, 5 s cadence, opacity-only crossfade. opts.dim (0–1) → a dark veil over the photos.
// No network beyond the same-origin photo files, no deps. COMPOSITOR LAW: only transform/opacity move; two <img> layers alternate.
// Built by Open Source Orchestra: Shaka Lei Kaumaka & the AI ʻohana (machines wrote this).
(function (w) {
  'use strict';
  var FALLBACK = ['shaka-uke-smile', 'shaka-live', 'cannes-shaka-drums', 'portrait-shaka', 'fox-mask-shaka', 'shaka-uke-hands', 'circle-shaka']
    .map(function (n) { return { src: n + '.webp', credit: 'Shaka Lei Kaumaka, from his own pages', who: 'shaka' }; });
  var CADENCE = 2200, FADE = 700, REDUCED_CADENCE = 5000, KB = 0.04, CREAM = '#F8EFE2';   // ms, ms, ms, max Ken Burns scale delta (4 %)
  var CSS = '.qrs-ph{position:absolute;inset:0;overflow:hidden;background:#14213D;pointer-events:none}' +
    '.qrs-ph img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transform:translate3d(0,0,0) scale(1);transform-origin:50% 50%;will-change:opacity,transform;transition:opacity ' + FADE + 'ms ease}' +
    '.qrs-ph img.fit{object-fit:contain;background:' + CREAM + '}.qrs-ph img.on{opacity:1}.qrs-ph .veil{position:absolute;inset:0;background:#14213D}' +
    '.qrs-ph .cr{position:absolute;left:max(192px,45%);right:12px;bottom:10px;margin:0;text-align:right;font:12px/1.75 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#FFF6E9}' +
    '.qrs-ph .cr span{padding:3px 9px;border-radius:9px;background:rgba(20,33,61,.62);-webkit-box-decoration-break:clone;box-decoration-break:clone}' +
    '.qrs-ph .cr:empty,.qrs-ph .cr span:empty{display:none}';

  function shuffle(n) {   // Fisher–Yates with crypto randomness (same shape as qr.js)
    var order = [], i, j, t;
    for (i = 0; i < n; i++) order.push(i);
    var rnd = new Uint32Array(Math.max(n, 1));
    if (w.crypto && w.crypto.getRandomValues) w.crypto.getRandomValues(rnd); else for (i = 0; i < n; i++) rnd[i] = Math.floor(Math.random() * 4294967296);
    for (i = n - 1; i > 0; i--) { j = rnd[i] % (i + 1); t = order[i]; order[i] = order[j]; order[j] = t; }
    return order;
  }
  function ensureCss() {
    if (document.getElementById('qrs-photos-css')) return;
    var s = document.createElement('style'); s.id = 'qrs-photos-css'; s.textContent = CSS; document.head.appendChild(s);
  }
  function validPhotos(list) {   // same-origin files only (relative paths, or absolute on this origin) — no network elsewhere
    if (!Array.isArray(list)) return [];
    return list.filter(function (p) { return p && typeof p.src === 'string' && p.src && (!/^[a-z][a-z0-9+.-]*:|^\/\//i.test(p.src) || p.src.indexOf(location.origin + '/') === 0); });
  }
  function resolveSrc(src, base) { return src.indexOf('/') >= 0 ? src : base + src; }   // pool.json names are bare files inside photos/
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

  var S = null;   // the one mounted state (a backdrop shows one scene at a time)
  function mount(container, opts) {
    if (S) unmount();
    opts = opts || {};
    var photos = validPhotos(opts.photos); if (!photos.length) photos = FALLBACK;
    var base = typeof opts.photosBase === 'string' ? opts.photosBase : 'photos/';
    ensureCss();
    var st = { c: container, timers: [], on: [], photos: photos, base: base, order: shuffle(photos.length), k: 0, active: 0, paused: false, pre: null,
      reduced: !!opts.reduced, cadence: opts.reduced ? REDUCED_CADENCE : (opts.cadence > 0 ? opts.cadence : CADENCE), oldStyle: container.getAttribute('style') };
    if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
    var root = document.createElement('div'); root.className = 'qrs-ph';
    st.imgs = [document.createElement('img'), document.createElement('img')];
    st.imgs.forEach(function (im) { im.alt = ''; im.decoding = 'async'; im.draggable = false; root.appendChild(im); });
    if (opts.dim > 0) { var v = document.createElement('div'); v.className = 'veil'; v.style.opacity = String(Math.min(1, opts.dim)); root.appendChild(v); }
    st.credit = document.createElement('p'); st.credit.className = 'cr'; st.cspan = document.createElement('span'); st.credit.appendChild(st.cspan);
    if (opts.credit === false) st.credit.style.display = 'none';
    root.appendChild(st.credit);
    container.appendChild(root); st.root = root; S = st;

    function listen(t, ev, fn) { t.addEventListener(ev, fn); st.on.push([t, ev, fn]); }
    function later(fn, ms) { var id = w.setTimeout(function () { st.timers.splice(st.timers.indexOf(id), 1); fn(); }, ms); st.timers.push(id); return id; }
    function clearTimers() { st.timers.forEach(function (id) { w.clearTimeout(id); }); st.timers = []; }
    function photoAt(k) { return st.photos[st.order[k % st.order.length]]; }
    function show(k) {
      var p = photoAt(k), next = st.imgs[1 - st.active], prev = st.imgs[st.active], src = resolveSrc(p.src, st.base);
      var go = function () {
        if (S !== st) return;
        next.onload = next.onerror = null;
        next.classList.toggle('fit', fitOf(p)); place(next, p);
        if (!st.reduced) {   // Ken Burns: start at a slight offset, drift to scale 1 over the slide (transform only)
          var dx = (Math.random() * 2 - 1) * KB * 50, dy = (Math.random() * 2 - 1) * KB * 50, dur = st.cadence + FADE;
          next.style.transition = 'opacity ' + FADE + 'ms ease, transform 0ms';
          next.style.transform = 'translate3d(' + dx.toFixed(2) + '%,' + dy.toFixed(2) + '%,0) scale(' + (1 + KB) + ')';
          void next.offsetWidth;   // flush so the next transform change animates
          next.style.transition = 'opacity ' + FADE + 'ms ease, transform ' + dur + 'ms linear';
          next.style.transform = 'translate3d(0,0,0) scale(1)';
        }
        next.classList.add('on'); prev.classList.remove('on');
        var text = creditOf(p); st.cspan.textContent = text;
        try { w.dispatchEvent(new CustomEvent('qrscene:credit', { detail: { scene: 'photos', text: text, full: p.credit || '', src: src } })); } catch (e) { /* no CustomEvent: fine */ }
        st.active = 1 - st.active;
        st.pre = new Image(); st.pre.decoding = 'async'; st.pre.src = resolveSrc(photoAt(st.k).src, st.base);   // warm the next one (same origin)
      };
      if (next.src !== new URL(src, location.href).href) { next.onload = go; next.onerror = go; next.src = src; } else { next.onload = next.onerror = null; go(); }
    }
    function tick() { show(st.k++); schedule(); }
    function schedule() { if (st.paused || document.hidden || S !== st) return; later(tick, st.cadence); }
    function pause() { st.paused = true; clearTimers(); }
    function resume() { st.paused = false; if (!st.timers.length) schedule(); }
    if (w.matchMedia && w.matchMedia('(hover: hover)').matches) { listen(container, 'mouseenter', pause); listen(container, 'mouseleave', resume); }
    listen(container, 'focusin', pause); listen(container, 'focusout', resume);
    listen(document, 'visibilitychange', function () { if (document.hidden) clearTimers(); else if (!st.paused && !st.timers.length) schedule(); });
    show(st.k++); schedule();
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
  if (w.QRScenes) w.QRScenes.register('photos', { emoji: '📸', label: 'Photos', mount: mount, unmount: unmount, creditOf: creditOf, resolveSrc: resolveSrc });
})(window);
