// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Shaka Lei Kaumaka & the Open Source Orchestra ʻohana
// exact-out.mjs — "pay in ETH, the artists receive EXACTLY the menu price in USDC": the gifter side of the busker door (rail lane, 5 Dec 2026).
// The giver's OWN wallet sends one transaction to Uniswap's Universal Router on Base; inside it the router
//   WRAP_ETH(ADDRESS_THIS, amountInMax)                                          wraps the ETH the giver sent (msg.value = amountInMax) into WETH it holds for this tx
//   V3_SWAP_EXACT_OUT(payee, usdcOut, amountInMax, path USDC‖fee‖WETH, false)       swaps just enough WETH for EXACTLY usdcOut USDC, paid straight to the payee
//   UNWRAP_WETH(MSG_SENDER, 0)                                                     every unused wei goes back to the giver as ETH, in the same transaction
// so the payee (BuskerBot's own wallet on the busker door) receives exactly the price; the giver pays at most the quote + the slippage (default 1 %) + gas.
// Nothing of ours is in the path and this module holds no key: it quotes (read-only, two sources that must agree) and returns { to, data, value }.
// Sources, verified 5 Dec 2026 (never from memory):
//   commands + input encodings ... https://github.com/Uniswap/universal-router/blob/2.0.0/contracts/base/Dispatcher.sol  (V3_SWAP_EXACT_OUT = abi.decode(inputs,
//                                  (address, uint256, uint256, bytes, bool)); WRAP_ETH / UNWRAP_WETH = (address, uint256)) · .../2.0.0/contracts/libraries/Commands.sol
//                                  (V3_SWAP_EXACT_OUT 0x01, WRAP_ETH 0x0b, UNWRAP_WETH 0x0c)
//   exact output = path REVERSED .. https://github.com/Uniswap/universal-router/blob/2.0.0/contracts/modules/uniswap/v3/V3SwapRouter.sol ("exact output swaps are executed
//                                  in reverse order": the path's first token is the OUTPUT) · payerIsUser=false ⇒ the router pays with the WETH it holds
//   leftover refund .............. https://github.com/Uniswap/universal-router/blob/2.0.0/contracts/modules/Payments.sol  (unwrapWETH9 sends ALL the router's WETH as ETH)
//   QuoterV2 exact-output single . https://github.com/Uniswap/v3-periphery/blob/main/contracts/interfaces/IQuoterV2.sol  (QuoteExactOutputSingleParams: tokenIn, tokenOut,
//                                  amount, fee, sqrtPriceLimitX96 → amountIn, sqrtPriceX96After, initializedTicksCrossed, gasEstimate)
//   addresses .................... ./addresses.mjs (QuoterV2, UniversalRouter "UniversalRouterV2", WETH, USDC — each cited there)
// Note (5 Dec 2026): Uniswap's Trading API moved to Universal Router 2.1.2 on 21 Oct 2026 (it adds a uint256[] minHopPriceX36 to V3 swaps). The 2.0 router used here is
// an immutable deployed contract; the rail lane's live test SIMULATES the built transaction against the chain's current state before anyone relies on it.
import { BASE, ROUTER_FLAG } from './addresses.mjs';
import { COMMAND, SWAP_SIG, encodeTuple, encodeCall, v3Path, selectorOf } from './abi.mjs';
import { isAddress, sameAddress, toChecksumAddress } from '../address.mjs';
import { bytesToHex, hexToBytes, bytesToBigInt } from '../bytes.mjs';
import { formatAtomic } from '../amounts.mjs';

export const V3_SWAP_EXACT_OUT = 0x01;             // Commands.sol @2.0.0
export const EXACT_OUT_SIG = 'quoteExactOutputSingle((address,address,uint256,uint24,uint160))';
export const FEE_TIERS = Object.freeze([100, 500, 3000, 10000]);
export const DEFAULT_SLIPPAGE_BIPS = 100n;         // 1 %: the most the giver can pay above the quote; anything unused comes back in the same transaction
export const MAX_SLIPPAGE_BIPS = 300n;
export const DEFAULT_DEADLINE_S = 15 * 60;
export const READ_ONLY = Object.freeze(['eth_chainId', 'eth_blockNumber', 'eth_call']);
export const LAG_BLOCKS = 15n;                      // 3 s of Base at 0.2 s per block (see quoteExactOutputSingle)

export class ExactOutRefused extends Error { constructor(code, message, detail) { super(message); this.name = 'ExactOutRefused'; this.code = code; this.detail = detail; } }
const refuse = (code, m, d) => new ExactOutRefused(code, m, d);

/** QuoterV2.quoteExactOutputSingle calldata (sqrtPriceLimitX96 = 0: no limit) */
export function quoteExactOutCalldata({ tokenIn = BASE.weth, tokenOut = BASE.usdc, amountOut, fee = 500 }) {
  if (!isAddress(tokenIn) || !isAddress(tokenOut)) throw new TypeError('quoteExactOutCalldata: tokens must be addresses');
  if (!FEE_TIERS.includes(Number(fee))) throw new RangeError('quoteExactOutCalldata: fee must be one of ' + FEE_TIERS.join(', '));
  if (BigInt(amountOut) <= 0n) throw new RangeError('quoteExactOutCalldata: amountOut must be above zero');
  return encodeCall(EXACT_OUT_SIG, ['address', 'address', 'uint256', 'uint24', 'uint160'], [tokenIn, tokenOut, BigInt(amountOut), Number(fee), 0n]);
}
/** a read-only source from an EIP-1193 provider (the giver's wallet) */
export function providerSource(provider, name = 'your wallet') {
  return { name, request: (method, params) => { if (!READ_ONLY.includes(method)) throw refuse('not_read_only', 'refused to send ' + method); return provider.request({ method, params }); } };
}
/** a read-only https JSON-RPC source for the BROWSER (no custom headers: only what a CORS preflight to a public RPC allows) — Node passes its own fetchImpl */
export function browserRpcSource(url, { fetchImpl = (...a) => globalThis.fetch(...a), timeoutMs = 12_000 } = {}) {
  const u = new URL(url); if (u.protocol !== 'https:' || u.username || u.password) throw refuse('rpc_config', 'a public https RPC without credentials');
  let id = 0;
  return {
    name: u.hostname,
    async request(method, params) {
      if (!READ_ONLY.includes(method)) throw refuse('not_read_only', 'refused to send ' + method);
      const ac = new AbortController(); const t = setTimeout(() => ac.abort(), timeoutMs);
      try {
        const r = await fetchImpl(u.href, { method: 'POST', signal: ac.signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) });
        const j = await r.json(); if (!j || j.error || !('result' in j)) throw new Error((j && j.error && j.error.message) || 'no result'); return j.result;
      } catch (e) { throw refuse(e && e.name === 'AbortError' ? 'timeout' : 'rpc', u.hostname + ': ' + String((e && e.message) || e).slice(0, 140)); }
      finally { clearTimeout(t); }
    },
  };
}
const hexQ = (x, what) => { if (typeof x !== 'string' || !/^0x[0-9a-fA-F]{1,64}$/.test(x)) throw refuse('bad_shape', what + ': a hex quantity was expected'); return BigInt(x); };
function decode4(hex) {
  const b = hexToBytes(hex); if (b.length !== 128) throw refuse('bad_shape', 'the quoter returned ' + b.length + ' bytes, not 4 words');
  const w = (i) => bytesToBigInt(b.subarray(i * 32, i * 32 + 32));
  return { amountIn: w(0), sqrtPriceX96After: w(1), initializedTicksCrossed: Number(w(2)), gasEstimate: w(3) };
}

/**
 * Quote how much `tokenIn` buys EXACTLY `amountOut` of `tokenOut` on Base, through ≥ 2 sources that must agree byte for byte at the same block
 * (the LOWER of their heads). → { amountIn, block, fee, tokenIn, tokenOut, amountOut, sources, returnData }. Refuses on any failure or disagreement.
 */
export async function quoteExactOutputSingle({ tokenIn = BASE.weth, tokenOut = BASE.usdc, amountOut, fee = 500, sources, quoter = BASE.quoterV2 } = {}) {
  if (!Array.isArray(sources) || sources.length < 2) throw refuse('too_few_sources', 'a quote needs two independent sources');
  const data = quoteExactOutCalldata({ tokenIn, tokenOut, amountOut, fee });
  const ask = async (s, m, p) => { try { return await s.request(m, p); } catch (e) { throw refuse(e.code || 'rpc', s.name + ': ' + String(e.message || e).slice(0, 160)); } };
  const ids = await Promise.all(sources.map((s) => ask(s, 'eth_chainId', [])));
  ids.forEach((id, i) => { if (hexQ(id, 'chain id') !== BigInt(BASE.chainId)) throw refuse('wrong_chain', sources[i].name + ' is not on Base (chain ' + hexQ(id, 'chain') + ')'); });
  const heads = (await Promise.all(sources.map((s) => ask(s, 'eth_blockNumber', [])))).map((h) => hexQ(h, 'block'));
  // Base makes a block every 0.2 s and a public RPC is many nodes behind one name: the node that answers eth_call can be a few blocks behind the one that
  // answered eth_blockNumber ("block not found", measured 5 Dec 2026 on mainnet.base.org). So ask about a block LAG_BLOCKS (3 s) below the lower head,
  // and once more LAG_BLOCKS further back if a node has not seen it yet. The quote is still one exact block, the same for every source.
  let block = heads.reduce((m, b) => (b < m ? b : m)) - LAG_BLOCKS, rets;
  for (let attempt = 0; ; attempt++) {
    const tag = '0x' + block.toString(16);
    try { rets = await Promise.all(sources.map((s) => ask(s, 'eth_call', [{ to: quoter, data }, tag]))); break; }
    catch (e) { if (attempt === 0 && /block not found|header not found|unknown block|not available/i.test(e.message)) { block -= LAG_BLOCKS; continue; } throw e; }
  }
  rets.forEach((r, i) => { if (typeof r !== 'string' || !/^0x([0-9a-fA-F]{2})*$/.test(r)) throw refuse('bad_shape', sources[i].name + ': eth_call did not return hex'); });
  for (let i = 1; i < rets.length; i++) if (rets[i].toLowerCase() !== rets[0].toLowerCase()) throw refuse('quotes_disagree', `${sources[0].name} and ${sources[i].name} quoted differently at block ${block} — refused`, { [sources[0].name]: rets[0], [sources[i].name]: rets[i] });
  const d = decode4(rets[0]);
  if (d.amountIn <= 0n) throw refuse('empty_quote', 'the pool quoted nothing');
  return { ...d, block, fee: Number(fee), tokenIn, tokenOut, amountOut: BigInt(amountOut), sources: sources.map((s) => s.name), returnData: rets[0], calldata: data };
}

/** the payee must be one checksummed address that is not zero, a router flag, the router or a token */
export function payeeProblem(payee) {
  if (!isAddress(payee, { requireChecksum: true })) return 'the payee is not exactly its EIP-55 checksummed form';
  for (const x of ['0x0000000000000000000000000000000000000000', ROUTER_FLAG.MSG_SENDER, ROUTER_FLAG.ADDRESS_THIS, BASE.universalRouter, BASE.weth, BASE.usdc, BASE.quoterV2]) if (sameAddress(payee, x)) return 'the payee may not be zero, a router flag, the router or a token';
  return null;
}

/**
 * Build the giver's transaction: ETH in, EXACTLY `usdcOut` USDC to `payee`, the unused ETH back to the giver. Never signs, never sends.
 * → { to, data, value, valueHex, chainId, deadline, amountInMax, usdcOut, payee, fee, commands, inputs, preview }
 */
export function buildEthGiftExactOut({ usdcOut, quote, payee, slippageBips = DEFAULT_SLIPPAGE_BIPS, nowSec = Math.floor(Date.now() / 1000), deadlineSec = DEFAULT_DEADLINE_S } = {}) {
  const p = payeeProblem(payee); if (p) throw refuse('bad_payee', p);
  const out = BigInt(usdcOut); if (out <= 0n || out > 1_000_000_000n) throw refuse('bad_amount', 'a gift is above 0 and at most 1000 USDC');
  if (!quote || typeof quote.amountIn !== 'bigint' || quote.amountIn <= 0n) throw refuse('no_quote', 'an agreed quote is required');
  if (quote.amountOut !== out) throw refuse('quote_mismatch', 'the quote was for another amount');
  if (!sameAddress(quote.tokenIn, BASE.weth) || !sameAddress(quote.tokenOut, BASE.usdc)) throw refuse('quote_mismatch', 'the quote is not WETH → USDC');
  const slip = BigInt(slippageBips); if (slip < 0n || slip > MAX_SLIPPAGE_BIPS) throw refuse('slippage', 'slippage must be 0…' + MAX_SLIPPAGE_BIPS + ' bips');
  const amountInMax = (quote.amountIn * (10_000n + slip) + 9_999n) / 10_000n;   // rounded UP: never below the quote
  const deadline = BigInt(nowSec) + BigInt(deadlineSec);
  const fee = Number(quote.fee);
  const commands = new Uint8Array([COMMAND.WRAP_ETH, V3_SWAP_EXACT_OUT, COMMAND.UNWRAP_WETH]);
  const inputs = [
    encodeTuple(['address', 'uint256'], [ROUTER_FLAG.ADDRESS_THIS, amountInMax]),
    encodeTuple(['address', 'uint256', 'uint256', 'bytes', 'bool'], [toChecksumAddress(payee), out, amountInMax, v3Path(BASE.usdc, fee, BASE.weth), false]),
    encodeTuple(['address', 'uint256'], [ROUTER_FLAG.MSG_SENDER, 0n]),
  ];
  const data = encodeCall(SWAP_SIG.execute, ['bytes', 'bytes[]', 'uint256'], [commands, inputs, deadline]);
  const tx = { to: BASE.universalRouter, data, value: amountInMax, valueHex: '0x' + amountInMax.toString(16), chainId: BASE.chainId, deadline, amountInMax, usdcOut: out, payee: toChecksumAddress(payee), fee, commands: bytesToHex(commands), inputs: inputs.map(bytesToHex), quoteBlock: quote.block };
  tx.preview = previewLines(tx, quote);
  return tx;
}

/** what the wallet will be asked, in plain words, before eth_sendTransaction */
export function previewLines(tx, quote) {
  const eth = (n) => formatAtomic(n, 18) + ' ETH', usdc = (n) => formatAtomic(n, 6) + ' USDC';
  return [
    `Your wallet sends at most ${eth(tx.amountInMax)} on Base (chain ${tx.chainId}) to Uniswap's Universal Router ${tx.to} — call execute(bytes,bytes[],uint256), selector ${selectorOf(SWAP_SIG.execute)}.`,
    `Inside that one transaction Uniswap swaps just enough of it for exactly ${usdc(tx.usdcOut)} (pool fee ${tx.fee / 10_000} %), paid straight to ${tx.payee}.`,
    `Quoted at block ${quote.block} by ${quote.sources.join(' and ')}: ${eth(quote.amountIn)}; you allowed up to 1 % more. Every unused wei comes back to your wallet as ETH in the same transaction.`,
    `It expires at unix time ${tx.deadline}. You pay Base gas (a fraction of a cent). Nothing of ours holds anything: the page built this call and holds no key; your wallet signs it.`,
  ];
}
