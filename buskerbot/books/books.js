// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Shaka Lei Kaumaka & the Open Source Orchestra ʻohana
// /buskerbot/books/ — reads GET <api>/books/<jam> ONCE on load (the books are public; the page says so) and again only when the visitor taps "read again".
// Every value from the network is shown with textContent; a transaction link is built only from a 64-hex hash.
// ?jam= is taken ONLY when it is a rehearsal id — the rule of packages/busker/fields.mjs (REHEARSAL_RE, pageJam; test/rehearsal.test.mjs holds the two
//   regexes equal): a link can open practice books, never another jam day's; anything else keeps the page's own jam (the config). A rehearsal says so.
const REHEARSAL_RE = /^rehearsal-[0-9a-z-]{1,40}$/;
const CFG0 = JSON.parse(document.getElementById('books-config').textContent);
const QJAM = new URLSearchParams(location.search).get('jam');
const CFG = { ...CFG0, jam: REHEARSAL_RE.test(QJAM || '') ? QJAM : CFG0.jam };
const $ = (id) => document.getElementById(id);
if (REHEARSAL_RE.test(CFG.jam)) { $('rehearsal-id').textContent = CFG.jam; $('rehearsal').hidden = false; $('jam-day').textContent = CFG.jam + ' (a rehearsal)'; }
const el = (tag, attrs, kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v); for (const k of kids || []) e.append(k); return e; };
const usdc = (s) => { if (typeof s !== 'string' || !/^\d+\.\d{6}$/.test(s)) return '—'; const [w, f] = s.split('.'); const t = f.replace(/0+$/, ''); return w + '.' + (t.length >= 2 ? t : (t + '00').slice(0, 2)); }; // "12.340000" → "12.34", "33.333333" stays exact
const STATUS = { paid: '✅ paid', sending: '⏳ sending', claimed: '✍️ claimed', unclaimed: 'not claimed yet' };
const HASH = /^0x[0-9a-fA-F]{64}$/;

function show(b) {
  $('min-min').textContent = String(b.rule && b.rule.min_minutes || '36.9').slice(0, 6);
  if (b.rule) $('rule').textContent = 'The rule: at least ' + String(b.rule.min_minutes).slice(0, 6) + ' minutes on stage, and a yes to a seat <slug>.' + String(b.parent || '').slice(0, 40) + ' on ENS. Equal shares in whole micro-USDC; the odd micro-units go round by turns. Gifts count from ' + String(b.rule.window_start).slice(0, 20) + ' to ' + String(b.rule.window_end).slice(0, 20) + ' (UTC).';
  const g = b.gifts, s = b.split;
  $('s-count').textContent = g ? String(g.count) : '—';
  $('s-total').textContent = g ? usdc(g.total_usdc) : '—';
  $('s-total-l').textContent = g ? 'USDC in the books' + (g.read_at ? ' · read ' + String(g.read_at).slice(11, 16) + ' UTC' : '') : 'USDC — BuskerBot reads Base soon';
  $('s-share').textContent = s && s.share_usdc ? usdc(s.share_usdc) : '—';
  $('s-share-l').textContent = s && s.share_usdc ? 'the equal share (USDC) for each artist in the split' : 'the equal share — computed after the jam';
  const artists = Array.isArray(b.artists) ? b.artists : [];
  $('s-eligible').textContent = s ? String(s.eligible) : String(artists.filter((a) => a.eligible).length);
  $('who').replaceChildren(...artists.map((a) => {
    const st = STATUS[a.status] ? a.status : 'unclaimed';
    const meta = [String(a.minutes || '0.0').slice(0, 6) + ' min', a.eligible ? 'in the split' : 'not in the split (yet)'];
    if (a.share_usdc) meta.push('share ' + usdc(a.share_usdc) + ' USDC');
    if (a.paid_usdc) meta.push('paid ' + usdc(a.paid_usdc) + ' USDC');
    const m = el('span', { class: 'meta' }, [meta.join(' · ')]);
    for (const t of (a.txs || []).filter((x) => HASH.test(x))) m.append(' · ', el('a', { href: CFG.explorer_tx + t, rel: 'noopener' }, ['tx ' + t.slice(0, 10) + '…']));
    return el('li', {}, [el('span', { class: 'seat' }, [String(a.seat || a.slug).slice(0, 80)]), el('span', { class: 'st ' + st }, [STATUS[st]]), el('span', { class: 'name' }, [String(a.name || '').slice(0, 80)]), m]);
  }));
  if (!artists.length) $('who').replaceChildren(el('li', {}, [el('span', { class: 'name' }, ['No artist has said yes to a seat yet — names appear here after they do.'])]));
  const un = Number(b.unnamed) || 0;
  $('unnamed').hidden = un === 0;
  $('unnamed').textContent = un === 1 ? 'One more artist is on today\'s roster without a yes to a seat yet — not named here (consent first).' : un + ' more artists are on today\'s roster without a yes to a seat yet — not named here (consent first).';
  $('sum').hidden = !(s && s.sha256);
  if (s && s.sha256) $('sum').textContent = 'split.json sha256 ' + String(s.sha256).slice(0, 64);
  $('updated').textContent = b.updated_at ? 'books updated ' + String(b.updated_at).slice(0, 16).replace('T', ' ') + ' UTC' : '';
  if (b.honest) $('honest').textContent = String(b.honest).slice(0, 400);
}
async function read() {
  $('state').className = 'state'; $('state').textContent = '📒 reading the books…'; $('again').disabled = true;
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 15000);
  try {
    const r = await fetch(CFG.api + '/books/' + encodeURIComponent(CFG.jam), { signal: ac.signal });
    const j = await r.json().catch(() => null);
    if (r.status === 404) { $('state').textContent = '📒 the books of this jam open when the roster is in — soon.'; return; }
    if (!r.ok || !j || !j.ok) throw new Error('status ' + r.status);
    show(j); $('state').textContent = '';
  } catch { $('state').className = 'state bad'; $('state').textContent = '⚠️ the books are resting for a moment — tap “read the books again”.'; }
  finally { clearTimeout(t); $('again').disabled = false; }
}
$('again').addEventListener('click', read);
read();
