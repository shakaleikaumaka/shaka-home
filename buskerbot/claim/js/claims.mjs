// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Shaka Lei Kaumaka & the Open Source Orchestra ʻohana
// claims.mjs — the artist's claim and the ENS seat consent: two EIP-191 personal_sign texts (https://eips.ethereum.org/EIPS/eip-191 — the digest is
// keccak256("\x19Ethereum Signed Message:\n" + byteLength + message), as the kit's packages/gift-rail/src/wallets.mjs personalMessageHash).
// The claim text, exactly (BUSKERBOT-WALLET brief, decision 4) — 8 lines, LF, nothing else:
//   ohana-claim/0.1 · jam: <YYYY-MM-DD | rehearsal-…> · slug: <slug> · to: <0xEIP55> · token: <USDC|ETH|cbBTC|DAI> · chain: base · nonce: <uuid4> · ts: <ISO-8601 UTC>
// The consent text, exactly — 7 lines:
//   ohana-seat-consent/0.1 · jam: … · slug: … · name: <slug>.<parent> · by: <0xEIP55 signer> · ts: … · I consent to a seat <slug>.<parent> — my name on the books.
// WHO MAY CLAIM (amendment A1 of the brief, 14:5xZ — the "/bind" rule): a claim is PAYABLE only when its signer is the slug's BOUND roster address (`to` may then be
// any address). A slug whose roster row has no address yet (a wallet created live, on stage) accepts a claim signed by the wallet that receives (`to` == signer) and
// marks it `pending_bind`: nothing is paid and no name goes public until a human binds the slug to that address (Worker POST /bind, ADMIN). "signer == to" alone is
// never enough — it would let any stranger claim any slug to their own wallet.
// Pure functions: no network, no key, no clock unless given. Browser- and Worker-safe (the claim page builds its text with claimText/consentText from a copy of this file).
import { keccak256 } from './lib/keccak.mjs';
import { concat, utf8, bytesToHex } from './lib/bytes.mjs';
import { recoverAddress } from './lib/secp256k1.mjs';
import { toChecksumAddress } from './lib/address.mjs';
import { checkSlug, checkAddr, JAM_RE, SIG_RE } from './fields.mjs';
// the words of fields.mjs JAM_WORDS, kept here so this file links against an older fields.mjs a browser may still hold for ≤ 10 min after a deploy (test/rehearsal.test.mjs: equal)
export const JAM_WHY = 'jam is a day YYYY-MM-DD or a rehearsal id rehearsal-<1–40 of a–z 0–9 ->';

export const CLAIM_SPEC = 'ohana-claim/0.1';
export const CONSENT_SPEC = 'ohana-seat-consent/0.1';
export const TOKENS = Object.freeze(['USDC', 'ETH', 'cbBTC', 'DAI']); // the claim page's picker; the rail lane's payout-builder owns the token addresses + the swap
export const CHAINS = Object.freeze(['base']);                       // Base only tonight; other networks "soon, by bridge" (the page says so)
export const MAX_AGE_MS = 7 * 24 * 3600 * 1000;
const UUID4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const TS_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
const CLAIM_FIELDS = ['jam', 'slug', 'to', 'token', 'chain', 'nonce', 'ts'];
const CONSENT_FIELDS = ['jam', 'slug', 'name', 'by', 'ts'];

export function personalMessageHash(message) { const body = utf8(message); return keccak256(concat(utf8('\x19Ethereum Signed Message:\n' + body.length), body)); }
/** The signer of a personal_sign signature, EIP-55. LOW-S only (one statement, one valid signature string). Throws on anything malformed. */
export function recoverPersonalSign(message, signature) { return toChecksumAddress(recoverAddress(personalMessageHash(message), signature, { strictLowS: true })); }
/** claim_id = keccak256 of the claim text's bytes (0x…64 hex) — anyone can recompute it from the text. */
export function claimIdOf(message) { return bytesToHex(keccak256(utf8(message))); }

/** The exact claim text (the page and the tests call this same function, so the bytes cannot drift). */
export function claimText({ jam, slug, to, token, chain = 'base', nonce, ts }) {
  return [CLAIM_SPEC, 'jam: ' + jam, 'slug: ' + slug, 'to: ' + to, 'token: ' + token, 'chain: ' + chain, 'nonce: ' + nonce, 'ts: ' + ts].join('\n');
}
export function consentSentence(slug, parent) { return 'I consent to a seat ' + slug + '.' + parent + ' — my name on the books.'; }
/** The exact ENS seat consent text. */
export function consentText({ jam, slug, parent, by, ts }) {
  return [CONSENT_SPEC, 'jam: ' + jam, 'slug: ' + slug, 'name: ' + slug + '.' + parent, 'by: ' + by, 'ts: ' + ts, consentSentence(slug, parent)].join('\n');
}

function parseLines(text, spec, fields, trailer) {
  if (typeof text !== 'string') return { ok: false, reason: 'the message is a string' };
  if (text.length > 1024) return { ok: false, reason: 'the message is longer than 1024 characters' };
  if (/\r/.test(text)) return { ok: false, reason: 'lines end with LF only' };
  const lines = text.split('\n');
  const want = 1 + fields.length + (trailer ? 1 : 0);
  if (lines.length !== want) return { ok: false, reason: 'the message has ' + lines.length + ' lines; the spec has ' + want };
  if (lines[0] !== spec) return { ok: false, reason: 'the first line is not ' + spec };
  const out = {};
  for (let i = 0; i < fields.length; i++) {
    const pre = fields[i] + ': ';
    if (!lines[i + 1].startsWith(pre)) return { ok: false, reason: 'line ' + (i + 2) + ' is not "' + fields[i] + ': …"' };
    const v = lines[i + 1].slice(pre.length);
    if (!v || v !== v.trim()) return { ok: false, reason: fields[i] + ' is empty or padded with spaces' };
    out[fields[i]] = v;
  }
  if (trailer) out.sentence = lines[lines.length - 1];
  return { ok: true, fields: out };
}

/** Parse + check a claim text's fields (no signature, no roster). → { ok, claim } | { ok:false, reason } */
export function parseClaim(text) {
  const p = parseLines(text, CLAIM_SPEC, CLAIM_FIELDS, false); if (!p.ok) return p;
  const f = p.fields;
  if (!JAM_RE.test(f.jam)) return { ok: false, reason: JAM_WHY };
  const s = checkSlug(f.slug); if (!s.ok) return { ok: false, reason: 'slug: ' + s.reason };
  const a = checkAddr(f.to); if (!a.ok) return { ok: false, reason: 'to: ' + a.reason };
  if (!TOKENS.includes(f.token)) return { ok: false, reason: 'token is one of ' + TOKENS.join(', ') };
  if (!CHAINS.includes(f.chain)) return { ok: false, reason: 'chain is "base" tonight (other networks: soon, by bridge)' };
  if (!UUID4_RE.test(f.nonce)) return { ok: false, reason: 'nonce is a lower-case uuid4' };
  if (!TS_RE.test(f.ts) || Number.isNaN(Date.parse(f.ts))) return { ok: false, reason: 'ts is ISO-8601 UTC (…Z)' };
  return { ok: true, claim: f };
}
/** Parse + check a consent text's fields against a parent name. */
export function parseConsent(text, parent) {
  const p = parseLines(text, CONSENT_SPEC, CONSENT_FIELDS, true); if (!p.ok) return p;
  const f = p.fields;
  if (!JAM_RE.test(f.jam)) return { ok: false, reason: JAM_WHY };
  const s = checkSlug(f.slug); if (!s.ok) return { ok: false, reason: 'slug: ' + s.reason };
  if (f.name !== f.slug + '.' + parent) return { ok: false, reason: 'name is not ' + f.slug + '.' + parent };
  const a = checkAddr(f.by); if (!a.ok) return { ok: false, reason: 'by: ' + a.reason };
  if (!TS_RE.test(f.ts) || Number.isNaN(Date.parse(f.ts))) return { ok: false, reason: 'ts is ISO-8601 UTC (…Z)' };
  if (f.sentence !== consentSentence(f.slug, parent)) return { ok: false, reason: 'the consent sentence is not the one the page shows' };
  return { ok: true, consent: f };
}
function recoverOrReason(message, signature) {
  if (typeof signature !== 'string' || !SIG_RE.test(signature)) return { reason: 'the signature is 0x + 130 hex characters (65 bytes)' };
  try { return { signer: recoverPersonalSign(message, signature) }; } catch (e) { return { reason: 'the signature does not recover a signer (' + String(e && e.message || e).slice(0, 60) + ')' }; }
}

/**
 * Verify a claim { message, signature } against a validated roster (roster.mjs). `now` = ms; `nonceUsed(nonce) → bool`.
 * → { ok:true, claim: { …fields, signer, claim_id, binding: 'bound' | 'pending_bind' } } | { ok:false, reason, code }.
 * bound: the roster row has an address and the signer IS it (`to` may differ). pending_bind: the row has no address yet and the signer is `to`.
 */
export function verifyClaim({ message, signature }, { roster, jam, now = Date.now(), nonceUsed = () => false }) {
  const p = parseClaim(message); if (!p.ok) return { ...p, code: 'bad_claim' };
  const c = p.claim;
  if (c.jam !== jam) return { ok: false, code: 'wrong_jam', reason: 'the claim is for jam ' + c.jam + '; these books are ' + jam };
  const artist = roster.artists.find((a) => a.slug === c.slug);
  if (!artist) return { ok: false, code: 'unknown_slug', reason: 'slug "' + c.slug + '" is not on the roster of ' + jam };
  if (!(Math.abs(now - Date.parse(c.ts)) <= MAX_AGE_MS)) return { ok: false, code: 'stale', reason: 'ts is more than 7 days from now' };
  const r = recoverOrReason(message, signature); if (r.reason) return { ok: false, code: 'bad_signature', reason: r.reason };
  let binding;
  if (artist.addr) {
    if (r.signer !== artist.addr) return { ok: false, code: 'not_bound_signer', reason: 'the signer is not the address bound to "' + c.slug + '" — sign with that wallet (`to` may be another address)' };
    binding = 'bound';
  } else {
    if (r.signer !== c.to) return { ok: false, code: 'unbound_needs_self', reason: '"' + c.slug + '" has no address on the roster yet: sign with the wallet that receives (`to`), then a human binds it' };
    binding = 'pending_bind';
  }
  if (nonceUsed(c.nonce)) return { ok: false, code: 'replay', reason: 'this nonce was already used (a replayed claim)' };
  return { ok: true, claim: { ...c, signer: r.signer, claim_id: claimIdOf(message), binding } };
}

/**
 * Verify an ENS seat consent { message, signature } for a roster row. The signer must be `by:`; and `by:` must be the row's bound address
 * (→ 'bound') or, for a row without an address yet, anything the signer controls (→ 'pending_bind': it counts only after the slug is bound to that address).
 * `maxAgeMs` = null skips the freshness check (a consent kept in roster.json stays a consent).
 */
export function verifyConsent({ message, signature }, { roster, jam, now = Date.now(), maxAgeMs = MAX_AGE_MS }) {
  const p = parseConsent(message, roster.parent); if (!p.ok) return { ...p, code: 'bad_consent' };
  const f = p.consent;
  if (f.jam !== jam) return { ok: false, code: 'wrong_jam', reason: 'the consent is for jam ' + f.jam + '; these books are ' + jam };
  const artist = roster.artists.find((a) => a.slug === f.slug);
  if (!artist) return { ok: false, code: 'unknown_slug', reason: 'slug "' + f.slug + '" is not on the roster of ' + jam };
  if (maxAgeMs !== null && !(Math.abs(now - Date.parse(f.ts)) <= maxAgeMs)) return { ok: false, code: 'stale', reason: 'ts is more than 7 days from now' };
  const r = recoverOrReason(message, signature); if (r.reason) return { ok: false, code: 'bad_signature', reason: r.reason };
  if (r.signer !== f.by) return { ok: false, code: 'signer_not_by', reason: 'the consent is not signed by the address on its "by:" line' };
  if (artist.addr && f.by !== artist.addr) return { ok: false, code: 'not_bound_signer', reason: 'the consent is not signed by the address bound to "' + f.slug + '"' };
  return { ok: true, consent: { ...f, signer: r.signer, binding: artist.addr ? 'bound' : 'pending_bind' } };
}
