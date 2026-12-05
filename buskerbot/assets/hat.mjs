// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Shaka Lei Kaumaka & the Open Source Orchestra ʻohana
// hat.mjs — "the hat, counted in public": the stage counter's Base reads, keyless, run only after the visitor taps (law L10). Pure apart from the
// injected `rpc(method, params, url)`; the same file runs in the browser (stage.js) and in Node (tests, and the one-off that pinned the birth block).
//   · Base makes a block every 0.2 s (measured 5 Dec 2026 on mainnet.base.org and base-rpc.publicnode.com: 100 000 blocks = 20 000 s; five consecutive
//     blocks share one integer-second timestamp). Nothing here assumes a block time: every "≈ N min" is computed from two measured blocks.
//   · The window starts at the payee's birth (BuskerBot's wallet: 2026-12-05T14:18:50Z). The start block is the FIRST block whose timestamp ≥ that time,
//     found by binary search over eth_getBlockByNumber (or taken from the door's config when it carries a pinned block, then re-checked with two reads).
//   · eth_getLogs is read in chunks of ≤ 10 000 blocks (mainnet.base.org is stricter than publicnode's 50 000 — sysadmin, measured 5 Dec 2026), a few at a
//     time; a chunk that fails is retried once on the other RPC; a window that still fails is COUNTED AS UNREAD and the page says so (never "0 gifts").
// Docs: JSON-RPC eth_getLogs / eth_getBlockByNumber — https://ethereum.org/en/developers/docs/apis/json-rpc/ · Base RPCs — https://docs.base.org/base-chain/network-information
export const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'; // keccak256("Transfer(address,address,uint256)") — pinned by a test
export const LOG_CHUNK = 10_000;
export const CONCURRENCY = 4;
const pad64 = (h) => ('0'.repeat(64) + String(h).replace(/^0x/, '').toLowerCase()).slice(-64);
const hex = (n) => '0x' + Math.max(0, Math.floor(n)).toString(16);

/** { number, timestamp } of block n (numbers as JS numbers: block heights and unix seconds fit easily) */
export async function blockAt(rpc, n, url) {
  const b = await rpc('eth_getBlockByNumber', [hex(n), false], url);
  if (!b || typeof b.timestamp !== 'string') throw new Error('block ' + n + ' not found');
  return { number: parseInt(b.number, 16), timestamp: parseInt(b.timestamp, 16) };
}

/** seconds per block, measured between the head and a block `span` below it (never a constant) */
export async function measureBlockTime(rpc, head, url, span = 100_000) {
  const lo = await blockAt(rpc, Math.max(0, head.number - span), url);
  const dt = head.timestamp - lo.timestamp, dn = head.number - lo.number;
  if (!(dn > 0) || !(dt > 0)) throw new Error('cannot measure the block time');
  return dt / dn;
}

/**
 * The first block whose timestamp ≥ `tsSec`: guess from the measured block time, bracket by doubling, then binary search (≈ 20 reads).
 * Returns { number, timestamp, reads }. Throws if tsSec is in the future of the head.
 */
export async function firstBlockAtOrAfter(rpc, tsSec, { url, head } = {}) {
  let reads = 0; const at = async (n) => { reads++; return blockAt(rpc, n, url); };
  const h = head || await at(parseInt(await rpc('eth_blockNumber', [], url), 16));
  if (tsSec > h.timestamp) throw new Error('that time is after the chain head');
  const bt = await measureBlockTime(rpc, h, url); reads++;
  const guess = Math.max(0, Math.round(h.number - (h.timestamp - tsSec) / bt));
  let lo = Math.max(0, guess - 64), hi = Math.min(h.number, guess + 64), step = 64;
  while (lo > 0 && (await at(lo)).timestamp >= tsSec) { step *= 2; hi = lo; lo = Math.max(0, lo - step); }
  while (hi < h.number && (await at(hi)).timestamp < tsSec) { step *= 2; lo = hi; hi = Math.min(h.number, hi + step); }
  // invariant: t(lo) < tsSec ≤ t(hi) (or lo = 0 / hi = head) — find the smallest n with t(n) ≥ tsSec
  while (hi - lo > 1) { const mid = Math.floor((lo + hi) / 2); if ((await at(mid)).timestamp >= tsSec) hi = mid; else lo = mid; }
  const first = (await at(lo)).timestamp >= tsSec ? lo : hi;
  const b = await at(first);
  return { number: b.number, timestamp: b.timestamp, reads, blockTime: bt };
}

/**
 * USDC Transfer logs TO `payee` from block `from` to `to` (inclusive), chunked. `urls` = [logs RPC, fallback RPC].
 * → { logs, chunks, unread: [[a,b]…], complete } — `complete` is false when any chunk stayed unread after its retry.
 */
export async function transfersTo(rpc, { token, payee, from, to, urls, chunk = LOG_CHUNK, concurrency = CONCURRENCY }) {
  const ranges = []; for (let a = from; a <= to; a += chunk) ranges.push([a, Math.min(to, a + chunk - 1)]);
  const filter = (a, b) => ({ address: token, topics: [TRANSFER_TOPIC, null, '0x' + pad64(payee)], fromBlock: hex(a), toBlock: hex(b) });
  const out = new Array(ranges.length); let next = 0;
  async function worker() {
    for (;;) {
      const i = next++; if (i >= ranges.length) return;
      const [a, b] = ranges[i];
      try { out[i] = await rpc('eth_getLogs', [filter(a, b)], urls[0]); }
      catch (e) { try { out[i] = await rpc('eth_getLogs', [filter(a, b)], urls[1] || urls[0]); } catch (e2) { out[i] = null; } }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, ranges.length) }, worker));
  const unread = ranges.filter((_, i) => !Array.isArray(out[i]));
  const logs = out.filter(Array.isArray).flat().filter((l) => l && typeof l.data === 'string' && Array.isArray(l.topics));
  return { logs, chunks: ranges.length, unread, complete: unread.length === 0 };
}

/** sum of the logs' amounts in token units (BigInt, exact) */
export const sumLogs = (logs) => logs.reduce((a, l) => a + BigInt(l.data), 0n);
/** "about N minutes / hours" from seconds — for labels computed from measured times */
export function aboutDuration(sec) {
  if (!(sec >= 0)) return 'an unknown time';
  if (sec < 90) return `${Math.round(sec)} s`;
  if (sec < 90 * 60) return `≈ ${Math.round(sec / 60)} min`;
  return `≈ ${(sec / 3600).toFixed(sec < 36_000 ? 1 : 0)} h`;
}
