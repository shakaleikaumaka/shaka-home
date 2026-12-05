// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Shaka Lei Kaumaka & the Open Source Orchestra ʻohana
// fields.mjs — the small checks every busker file shares (pure, browser- and Worker-safe).
// A slug follows the kit's packages/orchestra-roster rule (SLUG_RE there): lower-case a–z, 0–9 and "-", 1–32, never starting or ending with "-".
// An address is accepted ONLY in its EIP-55 form: toChecksumAddress(a) === a (https://eips.ethereum.org/EIPS/eip-55). That form can be all-lower-case when every
// letter's keccak nibble is < 8 — BuskerBot's own wallet 0x508b5a898d631247c7305d192a06019550b21947 is such an address (7 letters, odds 1 in 128), so "all lower
// case" is never refused for being lower case: it is refused only when it is NOT the checksum form.
import { toChecksumAddress } from './lib/address.mjs';

export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/;
export const PARENT_RE = /^(?:[a-z0-9-]{1,63}\.)+eth$/;
export const JAM_RE = /^\d{4}-\d{2}-\d{2}$/;
export const ADDR_RE = /^0x[0-9a-fA-F]{40}$/;
export const SIG_RE = /^0x[0-9a-fA-F]{130}$/;

export function checkSlug(slug) {
  if (typeof slug !== 'string') return { ok: false, reason: 'a slug is a string' };
  if (slug.length > 32) return { ok: false, reason: 'a slug is at most 32 characters (got ' + slug.length + ')' };
  if (!SLUG_RE.test(slug)) return { ok: false, reason: 'a slug is lower-case a–z, 0–9 and "-", never starting or ending with "-"' };
  return { ok: true };
}
/** { ok, addr, reason }: ok only when `addr` is exactly its EIP-55 form. */
export function checkAddr(addr) {
  if (typeof addr !== 'string' || !ADDR_RE.test(addr)) return { ok: false, reason: 'an address is 0x + 40 hex characters' };
  const sum = toChecksumAddress(addr);
  if (sum !== addr) return { ok: false, reason: 'the address is not in its EIP-55 checksum form (that would be ' + sum + ') — paste it exactly as the wallet shows it' };
  return { ok: true, addr: sum };
}
/** EIP-55 form of any well-formed address (wallets often answer eth_requestAccounts in lower case). */
export function checksum(addr) { return toChecksumAddress(addr); }
