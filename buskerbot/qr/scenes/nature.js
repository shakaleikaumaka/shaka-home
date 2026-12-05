// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Shaka Lei Kaumaka & the Open Source Orchestra ʻohana
// nature.js 🌍 — exploring the globe: a slowly turning stylised globe (procedural continents, clouds, six biome markers) that zooms into
// a biome — forest, ocean, mountains, beach, tropical jungle, perfect valley — a layered parallax vignette (sky, far ridge, mid hills,
// near foliage/waves, drifting clouds, birds · fireflies · glints · butterflies as tiny movers) for ~14 s, then flies back out and on to
// the next one. All procedural (no images), one <canvas>; the static layers of each biome are painted ONCE into offscreen canvases and
// only moved (drawImage with offsets) each frame — the canvas version of the COMPOSITOR LAW. DPR cap 1.5, pauses when the tab is hidden.
// Palette = MuShaKa's cream / coral / teal / ocean / mango / hibiscus / leaf. opts.reduced → no zoom flights (soft cuts), movers ÷ 8, no pan.
// opts.phone → fewer movers and clouds. No network, no deps.
// Built by Open Source Orchestra: Shaka Lei Kaumaka & the AI ʻohana (machines wrote this).
(function (w) {
  'use strict';
  var TAU = Math.PI * 2, GLOBE = 4.5, ZOOM = 2, VIG = 14, CYCLE = GLOBE + ZOOM + VIG + ZOOM, OMEGA = (TAU / 6) / CYCLE;   // one marker per cycle
  var P = { cream: '#FFF6E9', bg2: '#FFEDD3', coral: '#FF4D2E', teal: '#009E8E', ocean: '#0284C7', mango: '#F59E0B', hib: '#E93A8A', leaf: '#16A34A', grape: '#7C3AED', navy: '#14213D', sand: '#F6D8A8' };
  var BIOMES = [
    { id: 'forest', lat: 0.35, sky: [P.cream, '#9fd8cf'], sun: [0.78, 0.22, 0.06, P.mango], far: { c: '#2a8f7f', b: 0.62, a: 0.10, f: 3, s: 11 }, mid: { c: '#1f7a4a', b: 0.72, a: 0.08, f: 5, s: 23 }, near: 'trees', nearC: '#0f5132', ground: '#14532d', clouds: 'rgba(255,255,255,.85)', movers: 'birds' },
    { id: 'ocean', lat: -0.25, sky: [P.bg2, '#7cc7ec'], sun: [0.3, 0.3, 0.07, P.coral], far: { c: P.teal, b: 0.58, a: 0.04, f: 4, s: 5 }, sea: [0.57, P.ocean, P.teal], near: 'waves', nearC: 'rgba(255,246,233,.7)', clouds: 'rgba(255,255,255,.9)', movers: 'glints' },
    { id: 'mountains', lat: 0.6, sky: [P.mango, P.cream], sun: [0.5, 0.36, 0.08, P.cream], far: { c: '#6d4fb3', b: 0.56, a: 0.22, f: 2.2, s: 7, peaky: 1, snow: 1 }, mid: { c: '#3b2a6b', b: 0.74, a: 0.12, f: 3.5, s: 17, peaky: 1 }, near: 'pines', nearC: P.navy, ground: '#e9eef7', clouds: 'rgba(255,246,233,.8)', movers: 'birds' },
    { id: 'beach', lat: 0.12, sky: [P.hib, P.mango], sun: [0.62, 0.5, 0.09, '#FFE08A'], sea: [0.55, P.ocean, P.teal], near: 'sand', nearC: P.sand, clouds: 'rgba(255,230,200,.8)', movers: 'birds' },
    { id: 'jungle', lat: -0.1, sky: [P.teal, P.bg2], moon: [0.72, 0.2, 0.045], far: { c: '#1b6b5a', b: 0.5, a: 0.12, f: 3, s: 29 }, mid: { c: '#166534', b: 0.62, a: 0.1, f: 6, s: 31 }, near: 'leaves', nearC: '#0f5132', ground: '#14532d', clouds: 'rgba(255,246,233,.5)', movers: 'fireflies' },
    { id: 'valley', lat: 0.48, sky: [P.cream, '#9ecbe8'], sun: [0.2, 0.2, 0.06, P.mango], far: { c: '#5fb880', b: 0.58, a: 0.09, f: 2.5, s: 41 }, mid: { c: P.leaf, b: 0.7, a: 0.1, f: 3.5, s: 43 }, river: 1, near: 'meadow', nearC: '#2f9e4f', clouds: 'rgba(255,255,255,.9)', movers: 'butterflies' }
  ];
  BIOMES.forEach(function (b, i) { b.lon = -OMEGA * (i * CYCLE + GLOBE); });   // marker i faces the viewer exactly when its zoom begins
  function n1(x, s) { return Math.sin(x * 1.3 + s) * 0.5 + Math.sin(x * 2.7 + s * 1.7) * 0.25 + Math.sin(x * 5.3 + s * 0.3) * 0.125; }
  function rng(seed) { var s = (seed * 2654435761) >>> 0 || 1; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function ease(u) { u = Math.max(0, Math.min(1, u)); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
  function layer(wpx, hpx) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(wpx)); c.height = Math.max(1, Math.round(hpx)); return c; }

  // ---- the globe: procedural continents as lat/lon blobs, projected orthographically each frame (a few polygons, cheap) ----
  // continents = clusters of wobbly spherical small-circles (true circles on the sphere → correct foreshortening at the limb)
  function dest(lat, lon, brg, d) { var s = Math.sin(lat) * Math.cos(d) + Math.cos(lat) * Math.sin(d) * Math.cos(brg), la = Math.asin(s); return [la, lon + Math.atan2(Math.sin(brg) * Math.sin(d) * Math.cos(lat), Math.cos(d) - Math.sin(lat) * s)]; }
  var LAND = (function () {
    var r = rng(7), L = [], cols = ['#2f9e4f', '#16A34A', '#7fb85a', '#3f8f4a', '#e3c38a'];
    function cluster(lat, lon, n, col, r0, r1) { for (var j = 0; j < n; j++) { var q = dest(lat, lon, r() * TAU, j ? 0.08 + r() * 0.24 : 0); L.push({ lat: q[0], lon: q[1], rho: r0 + r() * (r1 - r0), ph: r() * TAU, col: col }); } }
    for (var i = 0; i < 12; i++) cluster((r() - 0.5) * 2, r() * TAU, 3 + Math.floor(r() * 3), cols[i % 5], 0.12, 0.28);
    // each biome's marker stands on its own land, in its own colour (the ocean's marker stays at sea)
    var BC = { forest: '#1f7a4a', mountains: '#8a7fb0', beach: '#e3c38a', jungle: '#0f6b3a', valley: '#7fc26a' };
    BIOMES.forEach(function (b) { if (BC[b.id]) cluster(b.lat, b.lon, 3, BC[b.id], 0.14, 0.24); });
    return L;
  })();
  var CLOUDS = (function () { var r = rng(13), C = []; for (var i = 0; i < 14; i++) C.push({ lat: (r() - 0.5) * 2.6, lon: r() * TAU, rx: 0.12 + r() * 0.2, ry: 0.05 + r() * 0.06 }); return C; })();
  function proj(lat, lon, rot) { var cl = Math.cos(lat); return [cl * Math.sin(lon + rot), Math.sin(lat), cl * Math.cos(lon + rot)]; }
  function drawGlobe(c, cx, cy, R, rot, t, active, reduced) {
    var g = c.createRadialGradient(cx, cy, R * 0.92, cx, cy, R * 1.14); g.addColorStop(0, 'rgba(0,158,142,.35)'); g.addColorStop(1, 'rgba(0,158,142,0)');
    c.fillStyle = g; c.beginPath(); c.arc(cx, cy, R * 1.14, 0, TAU); c.fill();
    g = c.createRadialGradient(cx - R * 0.4, cy - R * 0.4, R * 0.1, cx, cy, R); g.addColorStop(0, '#4fb3e8'); g.addColorStop(0.6, P.ocean); g.addColorStop(1, '#0a5a8a');
    c.fillStyle = g; c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.fill();
    c.save(); c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.clip();
    LAND.forEach(function (b) {
      var ctr = proj(b.lat, b.lon, rot); if (ctr[2] < -0.3) return;   // wholly behind the globe
      c.fillStyle = b.col; c.beginPath();
      for (var j = 0; j < 18; j++) {
        var th = j / 18 * TAU, rr = b.rho * (1 + 0.2 * Math.sin(th * 3 + b.ph) + 0.08 * Math.sin(th * 5 + b.ph * 2));
        var q = dest(b.lat, b.lon, th, rr), p = proj(q[0], q[1], rot), x = p[0], y = p[1];
        if (p[2] < 0) { var d = Math.hypot(x, y) || 1; x /= d; y /= d; }   // over the limb → pinned to it (the clip keeps it round)
        c[j ? 'lineTo' : 'moveTo'](cx + x * R, cy - y * R);
      }
      c.closePath(); c.fill();
    });
    c.fillStyle = 'rgba(255,246,233,.95)';   // small ice caps
    c.beginPath(); c.ellipse(cx, cy - R * 0.97, R * 0.3, R * 0.07, 0, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(cx, cy + R * 0.98, R * 0.24, R * 0.05, 0, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,255,255,.55)';
    CLOUDS.forEach(function (k) { var p = proj(k.lat, k.lon, rot * 1.18); if (p[2] < 0.1) return; c.beginPath(); c.ellipse(cx + p[0] * R, cy - p[1] * R, k.rx * R * Math.max(0.2, p[2]), k.ry * R, 0, 0, TAU); c.fill(); });
    g = c.createRadialGradient(cx - R * 0.45, cy - R * 0.45, R * 0.2, cx, cy, R * 1.02); g.addColorStop(0, 'rgba(255,255,255,.18)'); g.addColorStop(0.55, 'rgba(20,33,61,0)'); g.addColorStop(1, 'rgba(20,33,61,.6)');
    c.fillStyle = g; c.fillRect(cx - R, cy - R, 2 * R, 2 * R);
    c.restore();
    BIOMES.forEach(function (b, i) {   // the six markers; the one we are about to visit wears a slow ring
      var p = proj(b.lat, b.lon, rot); if (p[2] < 0.05) return;
      var x = cx + p[0] * R, y = cy - p[1] * R;
      c.fillStyle = P.coral; c.beginPath(); c.arc(x, y, 3.5, 0, TAU); c.fill();
      c.fillStyle = P.cream; c.beginPath(); c.arc(x, y, 1.5, 0, TAU); c.fill();
      if (i === active) { var u = reduced ? 0.5 : (t * 0.6) % 1; c.strokeStyle = 'rgba(255,77,46,' + (0.9 * (1 - u)).toFixed(2) + ')'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 5 + 16 * u, 0, TAU); c.stroke(); }
    });
  }

  // ---- the biome vignette: static layers painted once, moved every frame ----
  function ridge(g, LW, H, spec, color) {
    var x, y; g.fillStyle = color || spec.c; g.beginPath(); g.moveTo(0, H);
    for (x = 0; x <= LW; x += 6) { var n = n1(x / LW * spec.f, spec.s); if (spec.peaky) n = Math.abs(n) * 1.6 - 0.5; y = (spec.b - spec.a * n) * H; g.lineTo(x, y); }
    g.lineTo(LW, H); g.closePath(); g.fill();
    if (spec.snow) { g.save(); g.beginPath(); g.rect(0, 0, LW, (spec.b - spec.a * 0.55) * H); g.clip(); g.globalAlpha = 0.85; ridge(g, LW, H, { c: 0, b: spec.b, a: spec.a, f: spec.f, s: spec.s, peaky: 1 }, P.cream); g.restore(); }
  }
  function tree(g, x, y, h, c, pine) {
    g.fillStyle = c;
    if (pine) { for (var k = 0; k < 3; k++) { var yy = y - h * (0.25 + 0.25 * k), ww = h * (0.42 - 0.1 * k); g.beginPath(); g.moveTo(x - ww, yy); g.lineTo(x, yy - h * 0.38); g.lineTo(x + ww, yy); g.closePath(); g.fill(); } g.fillRect(x - h * 0.04, y - h * 0.25, h * 0.08, h * 0.25); }
    else { g.fillRect(x - h * 0.05, y - h * 0.4, h * 0.1, h * 0.4); g.beginPath(); g.arc(x, y - h * 0.55, h * 0.3, 0, TAU); g.arc(x - h * 0.2, y - h * 0.42, h * 0.22, 0, TAU); g.arc(x + h * 0.2, y - h * 0.42, h * 0.22, 0, TAU); g.fill(); }
  }
  function palm(g, x, y, h, c) {
    g.strokeStyle = c; g.lineWidth = h * 0.06; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + h * 0.15, y - h * 0.5, x + h * 0.05, y - h); g.stroke();
    g.fillStyle = c; var tx = x + h * 0.05, ty = y - h;
    for (var k = 0; k < 6; k++) { var a = -Math.PI * 0.95 + k * 0.38; g.beginPath(); g.moveTo(tx, ty); g.quadraticCurveTo(tx + Math.cos(a) * h * 0.45, ty + Math.sin(a) * h * 0.45 - h * 0.12, tx + Math.cos(a) * h * 0.62, ty + Math.sin(a) * h * 0.62 + h * 0.1); g.quadraticCurveTo(tx + Math.cos(a) * h * 0.4, ty + Math.sin(a) * h * 0.4 + h * 0.02, tx, ty); g.fill(); }
  }
  function flowers(g, r, LW, y0, y1, n) { var cs = [P.hib, P.coral, P.cream, P.mango]; for (var i = 0; i < n; i++) { g.fillStyle = cs[i % 4]; g.beginPath(); g.arc(r() * LW, y0 + r() * (y1 - y0), 1.5 + r() * 2, 0, TAU); g.fill(); } }
  function waves(g, LW, y, amp, color, rows) {
    g.strokeStyle = color; g.lineWidth = 2; g.lineCap = 'round';
    for (var k = 0; k < rows; k++) { var yy = y + k * amp * 2.6; g.beginPath(); for (var x = 0; x <= LW; x += 5) g.lineTo(x, yy + Math.sin(x / (34 + 9 * k) + k * 1.7) * amp); g.stroke(); }
  }
  function build(st, b) {
    var W = st.w, H = st.h, dpr = st.dpr, LW = W * 1.3, r = rng(b.id.length * 97 + 5), L = {}, g;
    function mk(fn) { var c = layer(LW * dpr, H * dpr); var cx = c.getContext('2d'); cx.setTransform(dpr, 0, 0, dpr, 0, 0); fn(cx); return c; }
    L.sky = mk(function (g) {
      var gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, b.sky[0]); gr.addColorStop(1, b.sky[1]); g.fillStyle = gr; g.fillRect(0, 0, LW, H);
      if (b.sun) { var sx = b.sun[0] * LW, sy = b.sun[1] * H, sr = b.sun[2] * Math.min(LW, H * 1.6); var sg = g.createRadialGradient(sx, sy, sr * 0.8, sx, sy, sr * 3.2); sg.addColorStop(0, 'rgba(255,246,233,.55)'); sg.addColorStop(1, 'rgba(255,246,233,0)'); g.fillStyle = sg; g.fillRect(0, 0, LW, H); g.fillStyle = b.sun[3]; g.beginPath(); g.arc(sx, sy, sr, 0, TAU); g.fill(); }
      if (b.moon) { var mx = b.moon[0] * LW, my = b.moon[1] * H, mr = b.moon[2] * H; g.fillStyle = P.cream; g.beginPath(); g.arc(mx, my, mr, 0, TAU); g.fill(); g.fillStyle = b.sky[0]; g.beginPath(); g.arc(mx - mr * 0.45, my - mr * 0.2, mr * 0.85, 0, TAU); g.fill(); }
      if (b.sea) { var sg2 = g.createLinearGradient(0, b.sea[0] * H, 0, H); sg2.addColorStop(0, b.sea[1]); sg2.addColorStop(1, b.sea[2]); g.fillStyle = sg2; g.fillRect(0, b.sea[0] * H, LW, H); g.fillStyle = 'rgba(255,246,233,.35)'; g.fillRect(0, b.sea[0] * H, LW, 2); if (b.sun && b.id === 'beach') { g.fillStyle = 'rgba(255,224,138,.35)'; g.fillRect(b.sun[0] * LW - 30, b.sea[0] * H, 60, H * 0.3); } }
    });
    L.far = b.far ? mk(function (g) { ridge(g, LW, H, b.far); }) : null;
    L.mid = b.mid ? mk(function (g) { ridge(g, LW, H, b.mid); if (b.river) { g.strokeStyle = '#7cc7ec'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); for (var x = LW * 0.35; x <= LW; x += 8) g.lineTo(x, (0.78 + 0.14 * (x - LW * 0.35) / LW + 0.012 * Math.sin(x / 40)) * H); g.stroke(); } }) : null;
    L.near = mk(function (g) {
      var y0 = H * 0.86, x, i;
      if (b.near === 'trees' || b.near === 'pines') { g.fillStyle = b.ground; g.fillRect(0, y0, LW, H); for (x = -10; x < LW + 20; x += 26 + r() * 22) tree(g, x, y0 + 4 + r() * 10, 40 + r() * 70, b.nearC, b.near === 'pines' || r() < 0.4); }
      else if (b.near === 'leaves') { g.fillStyle = b.ground; g.fillRect(0, y0, LW, H); for (i = 0; i < 26; i++) { var lx = r() * LW, ly = H * (0.8 + r() * 0.3), lr = 50 + r() * 70, a = (r() - 0.5) * 2.4; g.fillStyle = i % 2 ? b.nearC : '#166534'; g.beginPath(); g.ellipse(lx, ly, lr, lr * 0.42, a, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,246,233,.18)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(lx - Math.cos(a) * lr, ly - Math.sin(a) * lr); g.lineTo(lx + Math.cos(a) * lr, ly + Math.sin(a) * lr); g.stroke(); } flowers(g, r, LW, H * 0.82, H, 14); }
      else if (b.near === 'sand') { g.fillStyle = b.nearC; g.beginPath(); g.moveTo(0, H); for (x = 0; x <= LW; x += 8) g.lineTo(x, H * (0.8 + 0.03 * n1(x / LW * 3, 2))); g.lineTo(LW, H); g.fill(); palm(g, LW * 0.08, H * 0.84, H * 0.42, '#3a2517'); palm(g, LW * 0.9, H * 0.86, H * 0.36, '#3a2517'); }
      else if (b.near === 'meadow') { ridge(g, LW, H, { c: b.nearC, b: 0.88, a: 0.05, f: 2, s: 3 }); flowers(g, r, LW, H * 0.86, H, st.phone ? 40 : 90); }
      else if (b.near === 'waves') { g.fillStyle = 'rgba(0,158,142,.35)'; g.fillRect(0, H * 0.78, LW, H); waves(g, LW, H * 0.7, 3, b.nearC, 4); }
    });
    var sun = b.sun ? [b.sun[0] * LW, b.sun[1] * H, b.sun[2] * Math.min(LW, H * 1.6)] : null;
    if (sun) {   // golden hour: a wide warm glow around the sun, painted into the sky once; the rays turn slowly (additive sprite)
      var sg = L.sky.getContext('2d'), gl = sg.createRadialGradient(sun[0], sun[1], sun[2], sun[0], sun[1], Math.max(LW, H) * 0.75);
      gl.addColorStop(0, 'rgba(255,168,72,.42)'); gl.addColorStop(0.5, 'rgba(255,128,80,.14)'); gl.addColorStop(1, 'rgba(255,128,80,0)');
      sg.fillStyle = gl; sg.fillRect(0, 0, LW, H);   // a golden tint (source-over), not added light — light skies stay coloured
      var rp = 384, rc = layer(rp, rp), rg = rc.getContext('2d'); rg.translate(rp / 2, rp / 2);
      for (var k = 0; k < 14; k++) { var a0 = k / 14 * TAU, wdt = 0.05 + (k % 3) * 0.03, grd = rg.createRadialGradient(0, 0, 0, 0, 0, rp / 2); grd.addColorStop(0, 'rgba(255,236,190,.42)'); grd.addColorStop(1, 'rgba(255,236,190,0)'); rg.fillStyle = grd; rg.beginPath(); rg.moveTo(0, 0); rg.arc(0, 0, rp / 2, a0, a0 + wdt); rg.closePath(); rg.fill(); }
      L.rays = rc; L.sun = [sun[0] - (LW - W) / 2, sun[1]]; L.raysR = Math.max(W, H) * 0.7;
    }
    if (b.sea) { L.shim = []; var nsh = st.phone ? 22 : 48; for (var q = 0; q < nsh; q++) L.shim.push({ x: r(), y: b.sea[0] + 0.012 + r() * (0.98 - b.sea[0]) * (b.id === 'beach' ? 0.45 : 0.9), ph: r() * TAU, f: 0.25 + r() * 0.45, w: 6 + r() * 18 }); }
    if (b.id === 'jungle') {
      L.fore = mk(function (g) {   // big hanging leaves at the top and the sides — a layer in front of everything, it pans fastest
        for (var i = 0; i < 16; i++) { var top = i < 9, lx = (top ? i / 8 : r()) * LW, ly = top ? -10 + r() * H * 0.12 : H * (0.25 + r() * 0.5), lr = 60 + r() * 80, a = top ? Math.PI / 2 + (r() - 0.5) * 0.9 : (lx < LW / 2 ? 0.3 : Math.PI - 0.3) + (r() - 0.5) * 0.6;
          if (!top && lx > LW * 0.2 && lx < LW * 0.8) lx = lx < LW / 2 ? r() * LW * 0.12 : LW * (0.88 + r() * 0.12);
          g.fillStyle = i % 3 ? '#0b3d24' : '#0f5132'; g.beginPath(); g.ellipse(lx + Math.cos(a) * lr * 0.6, ly + Math.sin(a) * lr * 0.6, lr, lr * 0.36, a, 0, TAU); g.fill();
          g.strokeStyle = 'rgba(255,246,233,.12)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(lx, ly); g.lineTo(lx + Math.cos(a) * lr * 1.5, ly + Math.sin(a) * lr * 1.5); g.stroke(); }
      });
      L.mist = (function () { var c = layer(512, 128), g = c.getContext('2d'), gr = g.createRadialGradient(256, 64, 8, 256, 64, 250); gr.addColorStop(0, 'rgba(255,246,233,.55)'); gr.addColorStop(1, 'rgba(255,246,233,0)'); g.setTransform(1, 0, 0, 0.25, 0, 48); g.fillStyle = gr; g.beginPath(); g.arc(256, 64, 250, 0, TAU); g.fill(); return c; })();
    }
    L.cloud = (function () { var c = layer(160 * dpr, 70 * dpr), g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = b.clouds; [[40, 45, 26], [75, 36, 34], [112, 44, 26], [60, 50, 20], [95, 52, 20]].forEach(function (k) { g.beginPath(); g.arc(k[0], k[1], k[2], 0, TAU); g.fill(); }); return c; })();
    L.clouds = []; var nc = st.phone ? 4 : 7; for (var i = 0; i < nc; i++) L.clouds.push({ x: r(), y: 0.06 + r() * 0.3, s: 0.6 + r() * 0.9, v: 0.006 + r() * 0.008 });
    L.movers = []; var nm = { birds: st.phone ? 3 : 5, glints: st.phone ? 10 : 20, fireflies: st.phone ? 12 : 26, butterflies: st.phone ? 4 : 7 }[b.movers];
    for (i = 0; i < nm; i++) L.movers.push({ x: r(), y: 0.1 + r() * 0.5, ph: r() * TAU, f: 0.3 + r() * 0.5, v: (0.02 + r() * 0.03) * (r() < 0.5 ? 1 : -1), s: 0.7 + r() * 0.7 });
    L.LW = LW; L.id = b.id; return L;
  }
  function drawVignette(st, c, b, L, tv, alpha) {
    var W = st.w, H = st.h, LW = L.LW, slow = st.reduced ? 0.125 : 1, pan = st.reduced ? 0 : (tv / VIG - 0.5) * W * 0.24, zoom = 1 + (st.reduced ? 0 : 0.025 * tv / VIG);
    c.save(); c.globalAlpha = alpha; c.translate(W / 2, H / 2); c.scale(zoom, zoom); c.translate(-W / 2, -H / 2);
    var x0 = -(LW - W) / 2;
    c.drawImage(L.sky, x0, 0, LW, H);
    if (L.rays) { c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = alpha * (b.id === 'beach' || b.id === 'mountains' ? 0.5 : 0.3); c.translate(L.sun[0] - pan * 0.1, L.sun[1]); c.rotate(tv * 0.025 * slow); c.drawImage(L.rays, -L.raysR, -L.raysR, L.raysR * 2, L.raysR * 2); c.restore(); }
    L.clouds.forEach(function (k) { var cx = ((k.x + tv * k.v * slow) % 1.2 - 0.1) * W, cw = 160 * k.s, ch = 70 * k.s; c.globalAlpha = alpha * 0.9; c.drawImage(L.cloud, cx - cw / 2, k.y * H - ch / 2, cw, ch); });
    c.globalAlpha = alpha;
    if (L.far) c.drawImage(L.far, x0 - pan * 0.25, 0, LW, H);
    if (L.shim) {   // light on the water: short dashes that glow and fade (≤ 0.7 Hz each), drifting with the far/mid parallax
      c.fillStyle = 'rgb(255,240,205)';
      for (var si = 0; si < L.shim.length; si++) { var sh = L.shim[si], sa = Math.max(0, Math.sin(tv * slow * sh.f * TAU + sh.ph)); if (sa < 0.05) continue; c.globalAlpha = alpha * 0.7 * sa; c.fillRect(((sh.x * LW - pan * 0.4 + x0) % LW + LW) % LW - (LW - W) / 2, sh.y * H, sh.w * sa, 1.6); }
      c.globalAlpha = alpha;
    }
    if (L.mid) c.drawImage(L.mid, x0 - pan * 0.55, 0, LW, H);
    if (L.mist) { c.globalAlpha = alpha * 0.8; for (var mi = 0; mi < 3; mi++) { var mw = W * 1.1, mx = ((tv * slow * (14 + mi * 6) + mi * W * 0.45) % (W + mw)) - mw * 0.55; c.drawImage(L.mist, mx, H * (0.56 + mi * 0.07), mw, mw * 0.25); } c.globalAlpha = alpha; }
    var bob = b.near === 'waves' ? [Math.sin(tv * 0.7 * slow) * 18, Math.sin(tv * 1.4 * slow) * 3] : [0, 0];
    c.drawImage(L.near, x0 - pan + bob[0], bob[1], LW, H);
    if (L.fore) c.drawImage(L.fore, x0 - pan * 1.15, 0, LW, H);
    // tiny movers
    var t = tv * slow;
    L.movers.forEach(function (m, i) {
      var x = ((m.x + t * m.v) % 1.1 + 1.1) % 1.1 * W - W * 0.05, y = (m.y + 0.02 * Math.sin(t * m.f * TAU + m.ph)) * H, a;
      if (b.movers === 'birds') { var fl = Math.sin(t * 7 * m.f + m.ph) * 0.55, s = 7 * m.s, d = m.v > 0 ? 1 : -1; c.strokeStyle = 'rgba(20,33,61,.8)'; c.lineWidth = 1.6; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - s * d, y - fl * s * 0.6); c.lineTo(x, y); c.lineTo(x + s * d, y - fl * s * 0.6); c.stroke(); }
      else if (b.movers === 'fireflies') { a = Math.max(0, Math.sin(t * m.f * TAU + m.ph)); if (a < 0.03) return; y = (0.55 + m.y * 0.6) * H; c.fillStyle = 'rgba(255,214,112,' + (0.9 * a).toFixed(2) + ')'; c.beginPath(); c.arc(x, y, 1.6 + 1.6 * a, 0, TAU); c.fill(); }
      else if (b.movers === 'glints') { a = Math.max(0, Math.sin(t * m.f * TAU * 1.6 + m.ph)); if (a < 0.03) return; y = (0.6 + m.y * 0.55) * H; c.fillStyle = 'rgba(255,246,233,' + (0.85 * a).toFixed(2) + ')'; c.fillRect(x - 3 * a, y - 0.7, 6 * a, 1.4); }
      else { var wf = Math.abs(Math.sin(t * 6 * m.f + m.ph)) * 0.8 + 0.2, bs = 5 * m.s; y = (0.5 + m.y * 0.6) * H; c.fillStyle = i % 2 ? P.hib : P.mango; c.beginPath(); c.ellipse(x - bs * wf * 0.5, y, bs * wf * 0.5, bs * 0.45, 0, 0, TAU); c.ellipse(x + bs * wf * 0.5, y, bs * wf * 0.5, bs * 0.45, 0, 0, TAU); c.fill(); }
    });
    c.restore();
  }

  var S = null;
  function mount(container, opts) {
    if (S) unmount();
    opts = opts || {};
    var st = { c: container, raf: 0, on: [], ro: null, reduced: !!opts.reduced, phone: !!opts.phone, t: 0, last: 0, built: -1, L: null, oldStyle: container.getAttribute('style') };
    if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
    var cv = document.createElement('canvas');
    cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;background:#FFF6E9';
    cv.setAttribute('aria-hidden', 'true'); container.appendChild(cv);
    st.cv = cv; st.ctx = cv.getContext('2d', { alpha: false }); S = st;
    var bi = typeof opts.biome === 'number' ? opts.biome : BIOMES.map(function (b) { return b.id; }).indexOf(opts.biome);   // opts.biome: start inside that biome (demo / tests)
    st.t = 6 * CYCLE - ZOOM - 1.6;   // open 1.6 s before a fly-out: within ~10 s you see out → the turning globe → in ("we're travelling the planet")
    if (bi >= 0) st.t = (bi % 6) * CYCLE + GLOBE + ZOOM + 1;
    if (opts.start > 0) st.t = +opts.start;   // seconds into the journey (tests: land on a zoom or a biome change)
    function listen(t, ev, fn) { t.addEventListener(ev, fn); st.on.push([t, ev, fn]); }
    function size() {
      var cw = container.clientWidth || 1, ch = container.clientHeight || 1, dpr = Math.min(w.devicePixelRatio || 1, 1.5);
      st.w = cw; st.h = ch; st.dpr = dpr; cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); st.built = -1;   // layers are re-painted for the new size
      st.bg = st.ctx.createLinearGradient(0, 0, 0, ch); st.bg.addColorStop(0, P.cream); st.bg.addColorStop(1, P.bg2);
    }
    size();
    if (w.ResizeObserver) { st.ro = new ResizeObserver(function () { if (S === st) size(); }); st.ro.observe(container); } else listen(w, 'resize', size);
    function start() { if (!st.raf) { st.last = 0; st.raf = w.requestAnimationFrame(frame); } }
    function stop() { if (st.raf) { w.cancelAnimationFrame(st.raf); st.raf = 0; } }
    listen(document, 'visibilitychange', function () { if (document.hidden) stop(); else start(); });
    function frame(now) {
      st.raf = w.requestAnimationFrame(frame);
      var dt = st.last ? Math.min(0.05, (now - st.last) / 1000) : 0.016; st.last = now; st.t += dt;
      draw(st);
    }
    start();
  }
  function draw(st) {
    var c = st.ctx, W = st.w, H = st.h, t = st.t, idx = Math.floor(t / CYCLE) % 6, p = t % CYCLE, b = BIOMES[idx];
    if (st.built !== idx) { st.L = build(st, b); st.built = idx; }
    c.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
    var Rg = Math.min(W * 0.4, H * 0.3), cx = W / 2, cy = H * 0.46, rot = OMEGA * t, u, tv = 0, a = 0;
    if (p < GLOBE) u = 0; else if (p < GLOBE + ZOOM) u = (p - GLOBE) / ZOOM; else if (p < GLOBE + ZOOM + VIG) { u = 1; tv = p - GLOBE - ZOOM; } else u = 1 - (p - GLOBE - ZOOM - VIG) / ZOOM;
    if (u < 1) {
      c.fillStyle = st.bg; c.fillRect(0, 0, W, H);
      var e = ease(u), sc = st.reduced ? 1 : 1 + e * e * 9, mp = proj(b.lat, 0, 0), mx = cx + mp[0] * Rg, my = cy - mp[1] * Rg;   // zoom about the marker
      c.save(); c.translate(mx, my); c.scale(sc, sc); c.translate(-mx, -my);
      drawGlobe(c, cx, cy, Rg, rot, t, idx, st.reduced);
      c.restore();
      a = st.reduced ? (u > 0.3 ? (u - 0.3) / 0.7 : 0) : (u > 0.45 ? (u - 0.45) / 0.55 : 0);
    } else a = 1;
    if (a > 0) drawVignette(st, c, b, st.L, tv, Math.min(1, a));
  }
  function unmount() {
    var st = S; if (!st) return; S = null;
    if (st.raf) w.cancelAnimationFrame(st.raf); st.raf = 0;
    if (st.ro) st.ro.disconnect();
    st.on.forEach(function (l) { l[0].removeEventListener(l[1], l[2]); });
    while (st.c.firstChild) st.c.removeChild(st.c.firstChild);
    if (st.oldStyle === null) st.c.removeAttribute('style'); else st.c.setAttribute('style', st.oldStyle);
  }
  if (w.QRScenes) w.QRScenes.register('nature', { emoji: '🌍', label: 'Mother Nature Explorer', mount: mount, unmount: unmount, biomes: BIOMES.map(function (b) { return b.id; }), timing: { globe: GLOBE, zoom: ZOOM, vignette: VIG, cycle: CYCLE } });
})(window);
