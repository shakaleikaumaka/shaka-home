// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Shaka Lei Kaumaka & the Open Source Orchestra ʻohana
// qr.js — the page's own small machine: (1) the photos on the MacBook screen: shuffled once (Fisher–Yates), swapped every 2.4 s with a CSS
// crossfade, paused while you hover or focus the poster and while the tab is hidden; (2) the ✕ that folds the QR in place; (3) the clover
// friend's word (tap or focus); (4) the scene switcher: ?scene=desk|wormhole|nature|cosmos|photos|title (also #scene=…), keys 1–6, which
// lazy-loads scenes/registry.js + scenes/<name>.js (same origin) and mounts QRScenes.get(name) into #backdrop. No rAF here; the only
// requests are the scene scripts, and only when a scene other than the desk is asked for. Nothing is stored, nothing is sent.
(function () {
  'use strict';
  var doc = document, body = doc.body;
  var reduced = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var SCENES = ['desk', 'wormhole', 'nature', 'cosmos', 'photos', 'title'];
  var EMOJI = { desk: '🖥', wormhole: '🌈', nature: '🌍', cosmos: '🌌', photos: '📸', title: '🔤' };
  var NAME = { wormhole: 'Psychedelic Wormhole Rainbow Kaleidoscope', nature: 'Mother Nature Explorer', cosmos: 'Universe Explorer' }; // Shaka's own names for the three backdrops (5 Dec 2026)

  function shuffle(n) {
    var order = [], i, j, t;
    for (i = 0; i < n; i++) order.push(i);
    var rnd = new Uint32Array(n);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(rnd); else for (i = 0; i < n; i++) rnd[i] = Math.floor(Math.random() * 4294967296);
    for (i = n - 1; i > 0; i--) { j = rnd[i] % (i + 1); t = order[i]; order[i] = order[j]; order[j] = t; }
    return order;
  }

  // ── the photo pool (embedded by tools/build.py: photos/pool.json when present, else the inline seven)
  var pool = [];
  try { var pj = doc.getElementById('photo-pool'); if (pj) pool = JSON.parse(pj.textContent) || []; } catch (e) { pool = []; }

  // ── (1) the MacBook screen
  var slides = doc.getElementById('slides'), credit = doc.getElementById('credit');
  var show = { timer: 0, paused: false, i: 0, order: [], imgs: [], caps: [] };
  function ensureHref(img) { if (img && !img.getAttribute('href') && img.getAttribute('data-href')) img.setAttribute('href', img.getAttribute('data-href')); }
  function step() {
    var n = show.imgs.length; if (n < 2) return;
    var was = show.order[show.i]; show.i = (show.i + 1) % n; var now = show.order[show.i];
    ensureHref(show.imgs[now]); ensureHref(show.imgs[show.order[(show.i + 1) % n]]);   // this one and the next, just in time
    show.imgs[was].classList.remove('on'); show.imgs[now].classList.add('on');
    show.caps[was].classList.remove('on'); show.caps[now].classList.add('on');
  }
  function running() { return !show.paused && !doc.hidden && !body.classList.contains('scene-live'); }
  function tick() { if (running()) step(); }
  function start() { if (show.timer) return; show.timer = setInterval(tick, reduced ? 8000 : 2400); }
  if (slides && credit) {
    show.imgs = Array.prototype.slice.call(slides.querySelectorAll('.slide'));
    show.caps = Array.prototype.slice.call(credit.querySelectorAll('span'));
    if (show.imgs.length === show.caps.length && show.imgs.length > 1) {
      slides.classList.add('js'); credit.classList.add('js');
      show.order = shuffle(show.imgs.length);
      show.i = 0; var f = show.order[0];
      ensureHref(show.imgs[f]); ensureHref(show.imgs[show.order[1]]);
      show.imgs[f].classList.add('on'); show.caps[f].classList.add('on');
      var poster = doc.querySelector('.poster');
      if (poster) {
        poster.addEventListener('pointerenter', function () { show.paused = true; });
        poster.addEventListener('pointerleave', function () { show.paused = false; });
        poster.addEventListener('focusin', function () { show.paused = true; });
        poster.addEventListener('focusout', function () { show.paused = false; });
      }
      start();
    }
  }
  doc.addEventListener('visibilitychange', function () { body.classList.toggle('off', !!doc.hidden); });

  // ── (2) the ✕ that folds the QR
  var qr = doc.getElementById('qr'), x = doc.getElementById('qr-x');
  if (qr && x) {
    x.addEventListener('click', function () {
      var folded = qr.classList.toggle('folded');
      x.setAttribute('aria-pressed', folded ? 'true' : 'false');
      x.setAttribute('aria-label', folded ? 'Show the QR code' : 'Fold the QR code');
      x.textContent = folded ? '▣' : '✕';
    });
  }

  // ── (3) the clover friend's word: the hit-area and the caption sit where the drawing puts the clover (its own screen box)
  var clover = doc.getElementById('clover'), cbtn = doc.getElementById('clover-btn'), ccap = doc.getElementById('clover-cap'), posterEl = doc.querySelector('.poster');
  function placeClover() {
    if (!clover || !cbtn || !posterEl) return;
    var p = posterEl.getBoundingClientRect(), c = clover.getBoundingClientRect();
    if (!c.width) return;
    var w = Math.max(40, c.width + 8), h = Math.max(48, c.height + 8);
    cbtn.style.width = w + 'px'; cbtn.style.height = h + 'px';
    cbtn.style.left = (c.left - p.left + c.width / 2 - w / 2) + 'px'; cbtn.style.top = (c.top - p.top + c.height / 2 - h / 2) + 'px';
    if (ccap && !ccap.hidden) {
      ccap.style.visibility = 'hidden'; ccap.style.left = '0px'; ccap.style.top = '0px';
      var cw = ccap.offsetWidth, ch = ccap.offsetHeight;
      var left = c.left - p.left + c.width / 2 - cw / 2, top = c.top - p.top - ch - 6;
      left = Math.max(6, Math.min(p.width - cw - 6, left)); top = Math.max(6, top);
      ccap.style.left = left + 'px'; ccap.style.top = top + 'px'; ccap.style.visibility = '';
    }
  }
  if (clover && cbtn && ccap) {
    cbtn.hidden = false;
    cbtn.addEventListener('click', function () { var open = ccap.hidden; ccap.hidden = !open; cbtn.setAttribute('aria-expanded', open ? 'true' : 'false'); placeClover(); });
    cbtn.addEventListener('focus', function () { if (ccap.hidden) { ccap.hidden = false; cbtn.setAttribute('aria-expanded', 'true'); placeClover(); } });
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !ccap.hidden) { ccap.hidden = true; cbtn.setAttribute('aria-expanded', 'false'); } });
    addEventListener('resize', placeClover);
    placeClover();
    addEventListener('load', placeClover);
  }

  // ── (4) the scene switcher
  var backdrop = doc.getElementById('backdrop'), cap = doc.getElementById('scene-cap');
  var deskCap = cap ? cap.textContent : '';
  var current = null, currentName = 'desk', loading = null, sceneCredit = doc.getElementById('scene-credit');
  addEventListener('qrscene:credit', function (e) {
    if (!sceneCredit || !body.classList.contains('scene-live')) return;
    var d = (e && e.detail) || {}, t = String(d.text || '').trim();
    sceneCredit.textContent = t ? '📷 ' + t : ''; sceneCredit.hidden = !t;
    if (d.full) sceneCredit.title = String(d.full); else sceneCredit.removeAttribute('title');
  });
  function wanted() {                                                 // a valid #scene wins over ?scene= (a hash is changed in place, the query is older)
    var q = '', h = '';
    try { q = new URLSearchParams(location.search).get('scene') || ''; } catch (e) { q = ''; }
    h = (location.hash || '').replace(/^#(scene=)?/, '');
    h = String(h).toLowerCase(); q = String(q).toLowerCase();
    if (SCENES.indexOf(h) >= 0) return h;
    return SCENES.indexOf(q) >= 0 ? q : 'desk';
  }
  function opts() {
    // photosBase: pool.json names may be bare files inside photos/ (the scenes lane's contract); credit:false — the backdrop's bottom-right
    // corner sits under the words on this page, so the scene's credit is shown in the poster's top-left instead (from qrscene:credit)
    return { reduced: reduced, phone: !!(window.matchMedia && matchMedia('(max-width: 699px)').matches), photos: pool.slice(), photosBase: 'photos/', credit: false };
  }
  function script(src) {
    return new Promise(function (ok, no) {
      var s = doc.createElement('script'); s.src = src; s.async = true;
      s.onload = function () { ok(); }; s.onerror = function () { no(new Error('could not load ' + src)); };
      doc.head.appendChild(s);
    });
  }
  function registry() {
    if (window.QRScenes) return Promise.resolve();
    return script('scenes/registry.js').catch(function () { /* the scenes lane's registry is missing: a minimal one, so a scene file can still register */ })
      .then(function () {
        if (!window.QRScenes) {
          var m = {};
          window.QRScenes = { register: function (n, s) { m[n] = s; }, get: function (n) { return m[n]; }, list: function () { return Object.keys(m); } };
        }
      });
  }
  function load(name) {
    return registry().then(function () {
      var have = window.QRScenes.get(name);
      if (have) return have;
      return script('scenes/' + name + '.js').then(function () { return window.QRScenes.get(name) || null; });
    });
  }
  function setURL(name) {
    var path = location.pathname.replace(/^\/{2,}/, '/');                // '//x' would read as another host: keep one slash
    try { history.replaceState(null, '', path + (name === 'desk' ? '' : '?scene=' + name) + location.hash.replace(/^#(scene=)?(desk|wormhole|nature|cosmos|photos|title)$/, '')); } catch (e) { /* fine */ }
  }
  function unmountCurrent() {
    if (current && typeof current.unmount === 'function') { try { current.unmount(); } catch (e) { /* a scene's own error must not stop the page */ } }
    current = null;
    if (backdrop) backdrop.textContent = '';
    if (sceneCredit) { sceneCredit.hidden = true; sceneCredit.textContent = ''; }
  }
  function announce(name) {
    if (!cap) return;
    if (name === 'desk') { cap.textContent = deskCap; return; }
    var label = NAME[name] || (current && current.label) || name;
    cap.textContent = (EMOJI[name] || '') + ' ' + label + ' — the small code still gifts the artists and the Bard from any wallet, shared equally among the day\'s artists. Keys 1–6 or the frame\'s doors change the scene.';
  }
  function go(name) {
    if (SCENES.indexOf(name) < 0) name = 'desk';
    if (name === currentName && (name === 'desk' || current)) { setURL(name); return; }
    if (name === 'desk') {
      unmountCurrent(); body.classList.remove('scene-live'); currentName = 'desk'; setURL('desk'); announce('desk'); placeClover(); return;
    }
    var token = loading = {};
    load(name).then(function (scene) {
      if (loading !== token) return;                                   // a later choice won
      if (!scene || typeof scene.mount !== 'function') { console.warn('[qr] scene not available here: ' + name); announce('desk'); return; }
      unmountCurrent();
      body.classList.add('scene-live'); current = scene; currentName = name; setURL(name); announce(name);
      try { scene.mount(backdrop, opts()); } catch (e) { console.warn('[qr] scene failed to mount: ' + name); unmountCurrent(); body.classList.remove('scene-live'); currentName = 'desk'; setURL('desk'); announce('desk'); }
    }).catch(function () { if (loading === token) { console.warn('[qr] scene not available here: ' + name); announce('desk'); } });
  }
  if (backdrop) {
    doc.addEventListener('keydown', function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      var t = e.target, tag = t && t.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
      var k = e.key, n = (k >= '1' && k <= '6') ? SCENES[+k - 1] : null;
      if (n) { e.preventDefault(); go(n); }
    });
    addEventListener('hashchange', function () { go(wanted()); });
    addEventListener('popstate', function () { go(wanted()); });
    go(wanted());
  }
})();
