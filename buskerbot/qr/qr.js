// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Shaka Lei Kaumaka & the Open Source Orchestra ʻohana
// qr.js — two small things, nothing else: (1) shuffle the photos once on load (Fisher–Yates; the crossfade itself is CSS),
// keeping each photo's credit line in step; (2) the ✕ that folds the QR in place. No network, no timers, no rAF.
(function () {
  'use strict';
  function shuffle(n) {
    var order = [], i, j, t;
    for (i = 0; i < n; i++) order.push(i);
    var rnd = new Uint32Array(n);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(rnd); else for (i = 0; i < n; i++) rnd[i] = Math.floor(Math.random() * 4294967296);
    for (i = n - 1; i > 0; i--) { j = rnd[i] % (i + 1); t = order[i]; order[i] = order[j]; order[j] = t; }
    return order;
  }
  var slides = document.getElementById('slides'), credit = document.getElementById('credit');
  if (slides && credit) {
    var imgs = Array.prototype.slice.call(slides.querySelectorAll('.slide'));
    var caps = Array.prototype.slice.call(credit.querySelectorAll('span'));
    if (imgs.length === caps.length && imgs.length > 1) {
      var order = shuffle(imgs.length);
      order.forEach(function (k) { slides.appendChild(imgs[k]); credit.appendChild(caps[k]); });   // same permutation for both
    }
  }
  var qr = document.getElementById('qr'), x = document.getElementById('qr-x');
  if (qr && x) {
    x.addEventListener('click', function () {
      var folded = qr.classList.toggle('folded');
      x.setAttribute('aria-pressed', folded ? 'true' : 'false');
      x.setAttribute('aria-label', folded ? 'Show the QR code' : 'Fold the QR code');
      x.textContent = folded ? '▣' : '✕';
    });
  }
})();
