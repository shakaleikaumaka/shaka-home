// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Shaka Lei Kaumaka & the Open Source Orchestra ʻohana
// cosmos.js 🌌 — magic and the cosmos, a journey through space: a starfield with depth (3 layers), warp streaks that swell every ~12 s,
// drifting nebula clouds (soft radial gradients, additive, pre-rendered once), a passing planet or moon every ~20 s, an occasional shooting
// star, and a slow "magic" sparkle shimmer. Deep indigo/violet with gold. One <canvas>, DPR cap 1.5, pauses when the tab is hidden.
// opts.reduced → slow drift (÷ 8), no warp swells, no shooting stars, twinkle almost still. opts.phone → fewer stars, streaks, sparkles.
// Photosensitivity: twinkles are per-star, ≤ 0.8 Hz and small; nothing fills the frame with a sudden luminance change. No network, no deps.
// Built by Open Source Orchestra: Shaka Lei Kaumaka & the AI ʻohana (machines wrote this).
(function (w) {
  'use strict';
  var TAU = Math.PI * 2, S = null, D0 = 0.06;   // D0 = where a flying star is born (fraction of the half-diagonal)
  var GOLD = '255,214,112', VIOLET = '124,58,237', ROSE = '233,58,138', TEAL = '0,158,142';
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function mount(container, opts) {
    if (S) unmount();
    opts = opts || {};
    var st = { c: container, raf: 0, on: [], ro: null, reduced: !!opts.reduced, phone: !!opts.phone, t: 0, last: 0, oldStyle: container.getAttribute('style'),
      warpAt: 7, warp: 0, planetAt: 0, planets: 0, planet: null, shootAt: 4, shoot: null, sparkles: [] };
    if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
    var cv = document.createElement('canvas');
    cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;background:#0b0a2a';
    cv.setAttribute('aria-hidden', 'true'); container.appendChild(cv);
    st.cv = cv; st.ctx = cv.getContext('2d', { alpha: false });
    var counts = st.phone ? [70, 45, 24] : [170, 110, 55];
    st.layers = counts.map(function (n, L) {
      var stars = [];
      for (var i = 0; i < n; i++) stars.push({ x: Math.random(), y: Math.random(), a: Math.random() * TAU, d: Math.exp(rnd(Math.log(D0), 0)), r: [0.6, 1.0, 1.6][L] * rnd(0.7, 1.3), ph: Math.random() * TAU, f: rnd(0.25, 0.8), c: Math.random() < 0.15 ? GOLD : (Math.random() < 0.1 ? '200,180,255' : '255,246,233') });
      // the far layer drifts sideways (fraction of width per second); the nearer two fly toward the viewer: distance grows by e^(fly·t),
      // log-uniform distances stay log-uniform under that flow, so the field never bunches up
      return { stars: stars, v: [0.004, 0.011, 0.024][L], fly: [0, 0.06, 0.11][L] };
    });
    st.streaks = []; var ns = st.phone ? 14 : 32;
    for (var i = 0; i < ns; i++) st.streaks.push({ a: Math.random() * TAU, d: Math.random(), s: rnd(0.6, 1.4) });
    var nsp = st.phone ? 10 : 22;
    for (i = 0; i < nsp; i++) st.sparkles.push({ x: Math.random(), y: Math.random(), ph: Math.random() * TAU, f: rnd(0.15, 0.4), r: rnd(5, 11) });
    st.nebulae = [
      { x: 0.25, y: 0.35, r: 0.55, c: VIOLET, a: 0.55, vx: 0.004, vy: 0.002 },
      { x: 0.72, y: 0.6, r: 0.5, c: ROSE, a: 0.32, vx: -0.003, vy: 0.0025 },
      { x: 0.55, y: 0.2, r: 0.4, c: TEAL, a: 0.26, vx: 0.002, vy: -0.003 },
      { x: 0.4, y: 0.8, r: 0.35, c: GOLD, a: 0.16, vx: -0.002, vy: -0.002 }
    ];
    S = st;
    function listen(t, ev, fn) { t.addEventListener(ev, fn); st.on.push([t, ev, fn]); }
    function size() {
      var cw = container.clientWidth || 1, ch = container.clientHeight || 1, dpr = Math.min(w.devicePixelRatio || 1, 1.5);
      st.w = cw; st.h = ch; st.dpr = dpr; cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
      var c = st.ctx; st.bg = c.createLinearGradient(0, 0, 0, ch); st.bg.addColorStop(0, '#0b0a2a'); st.bg.addColorStop(0.6, '#1a1446'); st.bg.addColorStop(1, '#2a1250');
      var m = Math.max(cw, ch);
      st.galaxy = galaxySprite(); st.gx = st.phone ? 0.72 : 0.8; st.gy = st.phone ? 0.6 : 0.24; st.gr = Math.min(cw, ch) * (st.phone ? 0.42 : 0.36);
      st.nebulae.forEach(function (n) {   // pre-render each cloud once: a soft radial gradient sprite (drawn additively each frame)
        var px = 192, sp = document.createElement('canvas'); sp.width = sp.height = px;   // a soft gradient needs few pixels; scaling up is free
        var g = sp.getContext('2d'), gr = g.createRadialGradient(px / 2, px / 2, 0, px / 2, px / 2, px / 2);
        gr.addColorStop(0, 'rgba(' + n.c + ',' + n.a + ')'); gr.addColorStop(0.45, 'rgba(' + n.c + ',' + (n.a * 0.35) + ')'); gr.addColorStop(1, 'rgba(' + n.c + ',0)');
        g.fillStyle = gr; g.fillRect(0, 0, px, px); n.sprite = sp; n.px = n.r * m * 2;
      });
    }
    size();
    if (w.ResizeObserver) { st.ro = new ResizeObserver(function () { if (S === st) size(); }); st.ro.observe(container); } else listen(w, 'resize', size);
    function start() { if (!st.raf) { st.last = 0; st.raf = w.requestAnimationFrame(frame); } }
    function stop() { if (st.raf) { w.cancelAnimationFrame(st.raf); st.raf = 0; } }
    listen(document, 'visibilitychange', function () { if (document.hidden) stop(); else start(); });
    function frame(now) {
      st.raf = w.requestAnimationFrame(frame);
      var dt = st.last ? Math.min(0.05, (now - st.last) / 1000) : 0.016; st.last = now; st.t += dt;
      step(st, dt); draw(st);
    }
    start();
  }
  function galaxySprite() {   // a two-armed logarithmic spiral of soft dots around a warm core (additive), 256 px, painted once
    var px = 256, h = px / 2, sp = document.createElement('canvas'); sp.width = sp.height = px;
    var g = sp.getContext('2d'); g.globalCompositeOperation = 'lighter';
    var core = g.createRadialGradient(h, h, 0, h, h, h * 0.36); core.addColorStop(0, 'rgba(255,240,210,.95)'); core.addColorStop(0.4, 'rgba(255,214,112,.45)'); core.addColorStop(1, 'rgba(124,58,237,0)');
    g.fillStyle = core; g.fillRect(0, 0, px, px);
    for (var arm = 0; arm < 2; arm++) for (var i = 0; i < 420; i++) {
      var u = i / 420, th = arm * Math.PI + u * 3.4 * Math.PI, rr = h * (0.06 + 0.86 * u), jit = (1 - u * 0.5) * 9;
      var x = h + Math.cos(th) * rr + rnd(-jit, jit), y = h + Math.sin(th) * rr + rnd(-jit, jit), a = 0.5 * (1 - u) + 0.08, rad = rnd(0.6, 2.2) * (1.2 - u * 0.6);
      g.fillStyle = Math.random() < 0.25 ? 'rgba(' + ROSE + ',' + a.toFixed(2) + ')' : (Math.random() < 0.5 ? 'rgba(200,180,255,' + a.toFixed(2) + ')' : 'rgba(255,246,233,' + a.toFixed(2) + ')');
      g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill();
    }
    return sp;
  }
  function ease(u) { return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; }
  function step(st, dt) {
    var slow = st.reduced ? 0.125 : 1, t = st.t, W = st.w, H = st.h;
    // warp swell: every ~12 s the streaks stretch for 3 s (speed only — brightness is capped)
    if (!st.reduced && t > st.warpAt) { st.warp = Math.min(1, st.warp + dt / 1.2); if (t > st.warpAt + 3) { st.warpAt = t + rnd(9, 14); } }
    else st.warp = Math.max(0, st.warp - dt / 1.5);
    var drift = slow * (1 + 1.6 * st.warp);
    st.layers.forEach(function (L) {
      var g = L.fly ? Math.exp(L.fly * drift * dt) : 1;
      L.stars.forEach(function (s) {
        if (!L.fly) { s.x -= L.v * drift * dt; if (s.x < -0.02) { s.x += 1.04; s.y = Math.random(); } return; }
        s.d *= g; if (s.d > 1.02) { s.d = D0 * (1 + Math.random() * 0.3); s.a = Math.random() * TAU; }
      });
    });
    st.streaks.forEach(function (k) { k.d += dt * (0.08 + 0.55 * st.warp) * k.s * slow; if (k.d > 1) { k.d -= 1; k.a = Math.random() * TAU; } });
    st.nebulae.forEach(function (n) { n.x += n.vx * dt * slow; n.y += n.vy * dt * slow; if (n.x < -0.3 || n.x > 1.3) n.vx = -n.vx; if (n.y < -0.3 || n.y > 1.3) n.vy = -n.vy; });
    // a planet or moon passes every ~20 s
    if (!st.planet && t > st.planetAt) {
      var first = !st.planets++, kind = first ? 'ringed' : ['planet', 'moon', 'ringed'][Math.floor(Math.random() * 3)], r = rnd(0.07, 0.15) * Math.min(W, H);
      st.planet = { kind: kind, r: r, x: first ? rnd(0.14, 0.24) * W : -r * 2.2, y: first ? rnd(0.18, 0.3) * H : rnd(0.14, 0.5) * H, v: rnd(22, 38) * slow, hue: Math.random() < 0.5 ? GOLD : (Math.random() < 0.5 ? ROSE : TEAL), tilt: rnd(-0.5, 0.5) };
    }
    if (st.planet) { st.planet.x += st.planet.v * dt; if (st.planet.x > W + st.planet.r * 2.4) { st.planet = null; st.planetAt = t + rnd(14, 24); } }
    // an occasional shooting star (0.7 s), never in reduced motion
    if (!st.reduced && !st.shoot && t > st.shootAt) st.shoot = { x: rnd(0.1, 0.9) * W, y: rnd(0.05, 0.45) * H, a: rnd(0.5, 1.1) * (Math.random() < 0.5 ? 1 : -1), u: 0, len: rnd(90, 160) };
    if (st.shoot) { st.shoot.u += dt / 0.7; if (st.shoot.u > 1) { st.shoot = null; st.shootAt = t + rnd(4, 9); } }
  }
  function draw(st) {
    var c = st.ctx, W = st.w, H = st.h, t = st.t, dpr = st.dpr, slow = st.reduced ? 0.125 : 1;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = st.bg; c.fillRect(0, 0, W, H);
    // nebulae: additive sprites, breathing very slowly (period ≥ 20 s)
    c.globalCompositeOperation = 'lighter';
    st.nebulae.forEach(function (n, i) {
      var s = 1 + 0.08 * Math.sin(t * 0.25 * slow + i), d = n.px * s;
      c.globalAlpha = 0.9 + 0.1 * Math.sin(t * 0.2 * slow + i * 2);
      c.drawImage(n.sprite, n.x * W - d / 2, n.y * H - d / 2, d, d);
    });
    // the spiral galaxy, far away: a tilted disc turning once in ~3.5 min (still additive)
    c.save(); c.globalAlpha = 0.85; c.translate(st.gx * W, st.gy * H); c.rotate(-0.35); c.scale(1, 0.52); c.rotate(t * 0.03 * slow);
    c.drawImage(st.galaxy, -st.gr, -st.gr, st.gr * 2, st.gr * 2); c.restore();
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    // stars: 3 depth layers (far drifts, near two fly out of the vanishing point); twinkle = small per-star alpha wobble ≤ 0.8 Hz
    var cx = W * 0.5, cy = H * 0.42, Rm = Math.hypot(W, H) * 0.6;
    st.layers.forEach(function (L, li) {
      L.stars.forEach(function (s) {
        var a = 0.55 + 0.35 * Math.sin(t * s.f * TAU * (st.reduced ? 0.2 : 1) + s.ph) * (li === 0 ? 0.5 : 1), x, y, r = s.r;
        if (L.fly) { x = cx + Math.cos(s.a) * s.d * Rm; y = cy + Math.sin(s.a) * s.d * Rm; r = s.r * (0.45 + 1.1 * s.d); a *= Math.min(1, 0.15 + (s.d - D0) * 4); }
        else { x = s.x * W; y = s.y * H; }
        if (x < -4 || y < -4 || x > W + 4 || y > H + 4) return;
        c.fillStyle = 'rgba(' + s.c + ',' + a.toFixed(2) + ')';
        if (r < 1.3) c.fillRect(x - r, y - r, r * 2, r * 2);   // tiny stars: a rect is a dot, and far cheaper than a path
        else { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
      });
    });
    // warp streaks: radial lines from a point a little above centre; length grows with the swell
    c.lineCap = 'round';
    st.streaks.forEach(function (k) {
      var d0 = k.d * Rm, len = (6 + 40 * k.d) * (0.5 + 2.2 * st.warp) * k.s, x0 = cx + Math.cos(k.a) * d0, y0 = cy + Math.sin(k.a) * d0;
      c.strokeStyle = 'rgba(255,246,233,' + (0.08 + 0.3 * k.d).toFixed(2) + ')'; c.lineWidth = 0.6 + 1.4 * k.d;
      c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0 + Math.cos(k.a) * len, y0 + Math.sin(k.a) * len); c.stroke();
    });
    // the passing planet / moon / ringed world
    var p = st.planet;
    if (p) {
      var g = c.createRadialGradient(p.x - p.r * 0.35, p.y - p.r * 0.35, p.r * 0.1, p.x, p.y, p.r);
      if (p.kind === 'moon') { g.addColorStop(0, '#FFF6E9'); g.addColorStop(0.7, '#cbbfae'); g.addColorStop(1, '#5a5570'); }
      else { g.addColorStop(0, 'rgba(' + p.hue + ',1)'); g.addColorStop(0.75, 'rgba(' + p.hue + ',.75)'); g.addColorStop(1, 'rgba(20,16,50,.95)'); }
      if (p.kind === 'ringed') { c.save(); c.translate(p.x, p.y); c.rotate(p.tilt); c.strokeStyle = 'rgba(' + GOLD + ',.55)'; c.lineWidth = p.r * 0.14; c.beginPath(); c.ellipse(0, 0, p.r * 1.9, p.r * 0.45, 0, Math.PI, TAU); c.stroke(); c.restore(); }
      c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, p.r, 0, TAU); c.fill();
      if (p.kind === 'moon') { c.fillStyle = 'rgba(90,85,112,.45)'; [[-0.3, -0.2, 0.18], [0.25, 0.1, 0.12], [0.05, 0.45, 0.1], [-0.45, 0.35, 0.08]].forEach(function (k) { c.beginPath(); c.arc(p.x + k[0] * p.r, p.y + k[1] * p.r, k[2] * p.r, 0, TAU); c.fill(); }); }
      if (p.kind === 'ringed') { c.save(); c.translate(p.x, p.y); c.rotate(p.tilt); c.strokeStyle = 'rgba(' + GOLD + ',.75)'; c.lineWidth = p.r * 0.14; c.beginPath(); c.ellipse(0, 0, p.r * 1.9, p.r * 0.45, 0, 0, Math.PI); c.stroke(); c.restore(); }
    }
    // shooting star
    var sh = st.shoot;
    if (sh) {
      var u = sh.u, dx = Math.cos(sh.a), dy = Math.sin(Math.abs(sh.a)) * 0.6 + 0.2, L = sh.len, hx = sh.x + dx * L * 2 * u, hy = sh.y + dy * L * 2 * u, fade = Math.sin(u * Math.PI);
      var sg = c.createLinearGradient(hx - dx * L, hy - dy * L, hx, hy); sg.addColorStop(0, 'rgba(' + GOLD + ',0)'); sg.addColorStop(1, 'rgba(255,246,233,' + (0.9 * fade).toFixed(2) + ')');
      c.strokeStyle = sg; c.lineWidth = 2; c.beginPath(); c.moveTo(hx - dx * L, hy - dy * L); c.lineTo(hx, hy); c.stroke();
    }
    // magic: slow gold sparkles (four-point stars) fading in and out, ≤ 0.4 Hz
    st.sparkles.forEach(function (s) {
      var a = Math.max(0, Math.sin(t * s.f * TAU * (st.reduced ? 0.3 : 1) + s.ph)), r = s.r * (0.6 + 0.4 * a), x = s.x * W, y = s.y * H;
      if (a < 0.02) return;
      c.strokeStyle = 'rgba(' + GOLD + ',' + (0.85 * a).toFixed(2) + ')'; c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(x - r, y); c.lineTo(x + r, y); c.moveTo(x, y - r); c.lineTo(x, y + r); c.stroke();
      c.fillStyle = 'rgba(255,246,233,' + a.toFixed(2) + ')'; c.beginPath(); c.arc(x, y, 1.4, 0, TAU); c.fill();
    });
  }
  function unmount() {
    var st = S; if (!st) return; S = null;
    if (st.raf) w.cancelAnimationFrame(st.raf); st.raf = 0;
    if (st.ro) st.ro.disconnect();
    st.on.forEach(function (l) { l[0].removeEventListener(l[1], l[2]); });
    while (st.c.firstChild) st.c.removeChild(st.c.firstChild);
    if (st.oldStyle === null) st.c.removeAttribute('style'); else st.c.setAttribute('style', st.oldStyle);
  }
  if (w.QRScenes) w.QRScenes.register('cosmos', { emoji: '🌌', label: 'Universe Explorer', mount: mount, unmount: unmount });
})(window);
