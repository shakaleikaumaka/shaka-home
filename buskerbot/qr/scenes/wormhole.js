// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Shaka Lei Kaumaka & the Open Source Orchestra ʻohana
// wormhole.js 🌈 — a psychedelic rainbow kaleidoscope journey through a wormhole, an epic backdrop that feels like it breathes to music.
// One <canvas>. A corkscrew tunnel: rainbow rings fly toward the viewer (radius ∝ 1/depth, so they crowd thin and dense toward the centre),
// each ring's centre rides a slowly turning helix so the far end swirls; a deep dark vanishing point with a glowing rim; glowing ring
// edges (an additive second pass, no shadowBlur); light streaks flying outward past the viewer; an edge vignette. Drawn once per frame into
// one wedge, stamped 8× (6× on a phone) with mirror symmetry (the kaleidoscope), the whole turning slowly. A soft beat at opts.bpm
// (default 92) swells speed, scale and spin — never brightness. No audio access, no network, no deps.
// Photosensitivity: bands are oklch colours at near-constant lightness (hue changes, luminance barely does; hsl fallback), ≤ ~1.4 bands
// pass any point per second, the pulse never touches luminance → measured local flashes stay far under 2/s (tests/run.mjs, 3×3 cells).
// DPR cap 1.5 (phones 1.25). Pauses when the tab is hidden. opts.reduced → slow drift (÷ 8, no pulse). opts.phone → 6 segments, fewer rings.
// Built by Open Source Orchestra: Shaka Lei Kaumaka & the AI ʻohana (machines wrote this).
(function (w) {
  'use strict';
  var TAU = Math.PI * 2, Z_NEAR = 0.035, Z_FAR = 1, K = 0.085, E = 0.04, TW = 4.2, HSTEP = 23;   // radius = K·R/z ; helix E·R·z ; twist TW rad per unit depth
  var OK = (function () { try { return !!(w.CSS && w.CSS.supports && w.CSS.supports('color', 'oklch(0.7 0.2 30)')); } catch (e) { return false; } })();
  function fill(h, hi) { h = ((h % 360) + 360) % 360; return OK ? 'oklch(' + (hi ? 0.665 : 0.625) + ' 0.19 ' + h.toFixed(0) + ')' : 'hsl(' + h.toFixed(0) + ',90%,' + (hi ? 55 : 50) + '%)'; }
  function glow(h) { h = ((h % 360) + 360) % 360; return OK ? 'oklch(0.92 0.1 ' + h.toFixed(0) + ' / 0.55)' : 'hsla(' + h.toFixed(0) + ',100%,85%,.55)'; }
  var S = null;
  function mount(container, opts) {
    if (S) unmount();
    opts = opts || {};
    var st = { c: container, raf: 0, on: [], ro: null, reduced: !!opts.reduced, phone: !!opts.phone, bpm: opts.bpm > 0 ? +opts.bpm : 92,
      t: 0, last: 0, rot: 0, k: 0, hue: Math.random() * 360, hi: false, oldStyle: container.getAttribute('style') };
    if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
    var cv = document.createElement('canvas');
    cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;background:#0b0a2a';
    cv.setAttribute('aria-hidden', 'true'); container.appendChild(cv);
    st.cv = cv; st.ctx = cv.getContext('2d', { alpha: false }); st.wedge = document.createElement('canvas'); st.wctx = st.wedge.getContext('2d');
    st.seg = st.phone ? 6 : 8; st.a = TAU / st.seg;
    st.n = st.phone ? 24 : 32; st.dz = (Z_FAR - Z_NEAR) / st.n;
    st.rings = [];
    for (var i = st.n - 1; i >= 0; i--) st.rings.push(newRing(st, Z_NEAR + (i + 0.5) * st.dz));   // far ones first so hues run in order
    st.sparks = []; var ns = st.phone ? 22 : 44;
    for (i = 0; i < ns; i++) st.sparks.push({ a: Math.random() * TAU, z: Z_NEAR + Math.random() * (Z_FAR - Z_NEAR), s: 0.6 + Math.random() * 0.8 });
    S = st;
    function listen(t, ev, fn) { t.addEventListener(ev, fn); st.on.push([t, ev, fn]); }
    function size() {
      var cw = container.clientWidth || 1, ch = container.clientHeight || 1, dpr = Math.min(w.devicePixelRatio || 1, st.phone ? 1.25 : 1.5);
      st.w = cw; st.h = ch; st.dpr = dpr; cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
      st.R = Math.hypot(cw, ch) / 2 + 3;                       // the wedge must reach the corners
      st.over = 1.5 / st.R;                                     // wedge overlap = 1.5 px at the rim: hides AA hairlines, never shows un-mirrored content
      st.m = Math.ceil(st.R * Math.sin(st.over)) + 3;          // margin above the apex for the overlap
      st.bw = Math.ceil((st.R + 2) * dpr); st.bh = Math.ceil((st.R * Math.sin(Math.min(st.a, Math.PI / 2)) + 2 * st.m) * dpr);
      st.wedge.width = st.bw; st.wedge.height = st.bh;
      var v = st.wctx.createRadialGradient(0, 0, Math.min(cw, ch) * 0.3, 0, 0, st.R);   // edge vignette about the apex = the screen centre:
      v.addColorStop(0, 'rgba(11,10,42,0)'); v.addColorStop(1, 'rgba(11,10,42,.55)'); st.vig = v;    // rotation-invariant, so it is baked into the wedge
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
  function newRing(st, z) {   // the next colour in the rainbow sequence; bands alternate two near-equal lightnesses
    st.hue = (st.hue + HSTEP) % 360; st.hi = !st.hi;
    return { z: z, f: fill(st.hue, st.hi), g: glow(st.hue) };
  }
  function step(st, dt) {
    var phase = st.t * st.bpm / 60, c = 0.5 + 0.5 * Math.cos(TAU * phase);
    st.k = st.reduced ? 0 : c * c * c * c;                              // a soft beat: a short swell on each count, long rest
    var slow = st.reduced ? 0.125 : 1;
    var v = st.dz * (0.9 + 0.9 * st.k) * slow;                           // mean ≈ 1.2 bands/s past any point (≤ 1.8 at the peak)
    for (var i = 0; i < st.rings.length; i++) {
      var r = st.rings[i]; r.z -= v * dt;
      if (r.z < Z_NEAR) { var nr = newRing(st, r.z + (Z_FAR - Z_NEAR)); st.rings[i] = nr; }
    }
    for (i = 0; i < st.sparks.length; i++) {
      var p = st.sparks[i]; p.z -= v * dt * 2.4 * p.s;
      if (p.z < Z_NEAR * 0.6) { p.z = Z_FAR; p.a = Math.random() * TAU; }
    }
    st.rot += dt * (0.05 + 0.14 * st.k) * slow;
    st.tw = (st.tw || 0) + dt * 0.35 * slow;                            // the helix turns: the far end swirls
  }
  function draw(st) {
    var R = st.R, dpr = st.dpr, wc = st.wctx, a = st.a, t = st.t, m = st.m, slow = st.reduced ? 0.125 : 1, i, r, rad, cx, cy;
    // 1) one wedge (apex at (0, m)): the tunnel, off-centre so the mirrors make a kaleidoscope
    wc.setTransform(dpr, 0, 0, dpr, 0, m * dpr);
    wc.globalCompositeOperation = 'source-over';
    wc.save(); wc.beginPath(); wc.moveTo(0, 0); wc.arc(0, 0, R + 1, -st.over, a + st.over); wc.closePath(); wc.clip();
    var ox = 0.1 * R * Math.cos(t * 0.19 * slow), oy = 0.1 * R * Math.sin(t * 0.15 * slow) + 0.05 * R, tw = st.tw || 0;
    function ctr(z) { var f = 1 - 0.85 * z; return [ox * f + E * R * z * Math.cos(tw + TW * z), oy * f + E * R * z * Math.sin(tw + TW * z)]; }   // near rings off-axis (kaleidoscope lobes), the far end on the axis (one hole)
    var rings = st.rings.slice().sort(function (p, q) { return p.z - q.z; });   // near (big) first, far (small) on top
    var first = 0;   // skip rings that already cover the whole wedge, except the last of them (it is the background)
    for (i = 0; i < rings.length; i++) { if (K * R / rings[i].z > R * 1.35) first = i; else break; }
    if (K * R / rings[first].z <= R * 1.35) { wc.fillStyle = '#0b0a2a'; wc.fillRect(-2, -m - 2, R + 4, R + 2 * m + 4); }   // nothing covers it yet: clear
    var pts = [];
    for (i = first; i < rings.length; i++) {
      r = rings[i]; rad = K * R / r.z; var o = ctr(r.z); pts.push([o[0], o[1], rad, r]);
      wc.fillStyle = r.f; wc.beginPath(); wc.arc(o[0], o[1], rad, 0, TAU); wc.fill();
    }
    // the vanishing point: deep and dark, with a glowing rim
    var far = K * R / Z_FAR, fo = ctr(Z_FAR), g = wc.createRadialGradient(fo[0], fo[1], 0, fo[0], fo[1], far * 1.6);
    g.addColorStop(0, 'rgba(4,2,14,1)'); g.addColorStop(0.45, 'rgba(8,4,26,.96)'); g.addColorStop(0.8, 'rgba(20,8,48,.55)'); g.addColorStop(1, 'rgba(20,8,48,0)');
    wc.fillStyle = g; wc.beginPath(); wc.arc(fo[0], fo[1], far * 1.6, 0, TAU); wc.fill();
    // additive pass: glowing ring edges (thicker toward the viewer), the rim of the hole, streaks flying past
    wc.globalCompositeOperation = 'lighter';
    for (i = 0; i < pts.length; i++) {
      var q = pts[i], lw = Math.max(0.6, Math.min(5, q[2] * 0.012));
      wc.strokeStyle = q[3].g; wc.lineWidth = lw; wc.beginPath(); wc.arc(q[0], q[1], q[2], 0, TAU); wc.stroke();
    }
    wc.strokeStyle = 'rgba(190,120,255,.22)'; wc.lineWidth = far * 0.22; wc.beginPath(); wc.arc(fo[0], fo[1], far * 0.78, 0, TAU); wc.stroke();
    wc.strokeStyle = 'rgba(255,226,250,.6)'; wc.lineWidth = 1.6; wc.beginPath(); wc.arc(fo[0], fo[1], far * 0.74, 0, TAU); wc.stroke();
    wc.lineCap = 'round';
    for (i = 0; i < st.sparks.length; i++) {
      var p = st.sparks[i], po = ctr(p.z), d1 = K * R / p.z, d0 = K * R / (p.z * 1.22), ca = Math.cos(p.a), sa = Math.sin(p.a);
      var x1 = po[0] + ca * d1, y1 = po[1] + sa * d1;
      if (y1 < -m - 40 || x1 < -40 || x1 > R + 40 || y1 > R + 40) continue;
      wc.strokeStyle = 'rgba(255,246,233,' + Math.min(0.85, 0.05 / p.z).toFixed(2) + ')'; wc.lineWidth = Math.min(3, 0.5 + 0.06 / p.z);
      wc.beginPath(); wc.moveTo(po[0] + ca * d0, po[1] + sa * d0); wc.lineTo(x1, y1); wc.stroke();
    }
    wc.globalCompositeOperation = 'source-over'; wc.fillStyle = st.vig; wc.fillRect(-2, -m - 2, R + 4, R + 2 * m + 4);
    wc.restore();
    // 2) the kaleidoscope: stamp the wedge seg times, every other one mirrored; the beat scales the whole thing a little
    var c = st.ctx, W = st.w, H = st.h, bw = st.bw, bh = st.bh;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.translate(W / 2, H / 2);   // no background fill: the overlapping stamps cover every pixel (R reaches past the corners) c.rotate(st.rot); var s = 1 + 0.035 * st.k; c.scale(s, s);
    for (i = 0; i < st.seg; i++) {
      c.save();
      if (i & 1) { c.rotate((i + 1) * a); c.scale(1, -1); } else c.rotate(i * a);
      c.drawImage(st.wedge, 0, 0, bw, bh, 0, -m, bw / dpr, bh / dpr);
      c.restore();
    }
  }
  function unmount() {
    var st = S; if (!st) return; S = null;
    if (st.raf) w.cancelAnimationFrame(st.raf); st.raf = 0;
    if (st.ro) st.ro.disconnect();
    st.on.forEach(function (l) { l[0].removeEventListener(l[1], l[2]); });
    while (st.c.firstChild) st.c.removeChild(st.c.firstChild);
    if (st.oldStyle === null) st.c.removeAttribute('style'); else st.c.setAttribute('style', st.oldStyle);
  }
  if (w.QRScenes) w.QRScenes.register('wormhole', { emoji: '🌈', label: 'Psychedelic Wormhole Rainbow Kaleidoscope', mount: mount, unmount: unmount });
})(window);
