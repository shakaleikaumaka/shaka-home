// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Shaka Lei Kaumaka & the Open Source Orchestra ʻohana
// payee.mjs — WHICH wallet this door gives to. The door chooses with ONE attribute on its page, `data-payee` on <main> (busker | osoartist); the table of
// payees lives in prices.json → "payees". Every other ʻohana door has no data-payee and no such table, and keeps osoartist.eth (the ONE ADDRESS law, amended
// 5 Dec 2026 21:10 BKK: "…except BuskerBot's own wallet for the busker door"). Pure: no network, no DOM — stage.js and the tests call the same function.
// FAIL CLOSED: an unknown choice, an address that is not exactly its EIP-55 form, a rail outside the two the ʻohana runs, or a prices.json that disagrees with
// itself ⇒ { bad } and the card offers nothing (better no gift tonight than a gift to a typo).
export const RAILS = Object.freeze({
  busker: 'https://gift-rail.opensourceorchestra.org/busker',   // oso-gift-rail v1.2: pinned to PAYTO_BUSKER (BuskerBot's own wallet)
  osoartist: 'https://gift-rail.opensourceorchestra.org/base',  // oso-gift-rail v1.1+: pinned to osoartist.eth
});
export const DEFAULT_PAYEE = 'osoartist';
const own = (o, k) => o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);

/** → { key, name, evm, rail, books, since, sinceBlock, line, short } or { bad } */
export function resolvePayee(P, choice, isChecksumAddress) {
  const key = choice == null || choice === '' ? DEFAULT_PAYEE : String(choice);
  if (!own(RAILS, key)) return { bad: `this page asks for payee "${key.slice(0, 20)}", which is not one of: ${Object.keys(RAILS).join(', ')}` };
  if (!own(P, 'payees') || !own(P.payees, key)) {
    // a prices.json from before 5 Dec (no table): only the osoartist default may fall back to its top-level payTo
    if (key === DEFAULT_PAYEE && P && typeof P.payTo === 'string' && isChecksumAddress(P.payTo)) return finish(key, { name: P.payToName || 'osoartist.eth', evm: P.payTo, rail: RAILS.osoartist });
    return { bad: `prices.json has no "payees.${key}" entry — nothing can be given from this page until it does` };
  }
  const e = P.payees[key];
  if (!e || typeof e !== 'object' || typeof e.evm !== 'string' || !isChecksumAddress(e.evm)) return { bad: `payees.${key}: the address is not exactly its EIP-55 checksummed form` };
  if (e.rail !== RAILS[key]) return { bad: `payees.${key}: the gift rail must be ${RAILS[key]}` };
  if (typeof P.payTo === 'string' && P.payTo.toLowerCase() !== e.evm.toLowerCase()) return { bad: `prices.json disagrees with itself: payTo ≠ payees.${key}.evm — fix one of them; nothing can be given until they match` };
  if (e.since !== undefined && !(typeof e.since === 'string' && Number.isFinite(Date.parse(e.since)))) return { bad: `payees.${key}.since is not an ISO time` };
  if (e.since_block !== undefined && !(Number.isSafeInteger(e.since_block) && e.since_block > 0)) return { bad: `payees.${key}.since_block is not a block number` };
  return finish(key, e);
}
function finish(key, e) {
  return Object.freeze({
    key, name: String(e.name || key).slice(0, 60), evm: e.evm, rail: e.rail, books: typeof e.books === 'string' && /^\/[a-z0-9/_-]*$/i.test(e.books) ? e.books : null,
    since: e.since || null, sinceBlock: e.since_block || null, line: String(e.line || '').slice(0, 220), short: e.evm.slice(0, 6) + '…' + e.evm.slice(-4),
  });
}
/** the door's choice, read from the page: <main data-payee="…"> (or any element carrying it); absent ⇒ the default (osoartist) */
export function payeeChoice(doc) {
  const el = doc && (doc.querySelector('main[data-payee]') || doc.querySelector('[data-payee]'));
  return el ? el.getAttribute('data-payee') : null;
}
