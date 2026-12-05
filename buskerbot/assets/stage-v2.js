// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Shaka Lei Kaumaka & the Open Source Orchestra ʻohana
// BuskerBot v2 — stage-v2.js: the gift slider only (arithmetic on the page, no request, no rAF). Everything else is stage.js (menu, gift card, counter).
// Canon split of the ʻohana's Reserve: artist 96.3 % · steward 3.69 % · Open Source Orchestra 0.01 % (held in its own agent wallet for its DAO — Shaka, 6 Dec 2026; MuShaKa's plan says the 0.01 % stays with the agent; the canon wins and the page says so).
const SPLIT = { a: 0.963, s: 0.0369, n: 0.0001 };
const $ = (id) => document.getElementById(id);
const money = (x) => x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function show(total) {
  const t = Math.max(0, Number(total) || 0);
  $('g-total').textContent = money(t);
  $('g-a').textContent = money(t * SPLIT.a);
  $('g-s').textContent = money(t * SPLIT.s);
  $('g-n').textContent = money(t * SPLIT.n);
}
const r = $('g-range');
if (r) { r.addEventListener('input', () => show(r.value)); show(r.value); }
