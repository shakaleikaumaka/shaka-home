// oso-gift-rail v1.2 unit tests — the v1.1 suite UNCHANGED (the /base lane must behave byte for byte as before), then the busker lane (v1.2, 5 Dec 2026).
// The facilitator is MOCKED here on purpose (unit level); the REAL cross-origin proof is tests/live-cors.mjs (un-mocked preflight).
import assert from 'node:assert/strict';
import worker, { pinBase, buskerPayee, toChecksumAddress, keccak256Hex } from '../worker.js';

const PAYTO = '0x25965899f4600b3AA5362ee4f34be95E5E62c934', USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const now = Math.floor(Date.now() / 1000);
function good(over = {}) {
  const auth = { from: '0x1111111111111111111111111111111111111111', to: PAYTO, value: '10000', validAfter: '0', validBefore: String(now + 300), nonce: '0x' + 'ab'.repeat(32) };
  return {
    x402Version: 1,
    paymentPayload: { x402Version: 1, scheme: 'exact', network: 'base', payload: { signature: '0x' + 'cd'.repeat(65), authorization: auth } },
    paymentRequirements: { scheme: 'exact', network: 'base', maxAmountRequired: '10000', resource: 'https://shakaleikaumaka.com/x402-bless.json', description: 'agent gift rail 🤖', mimeType: 'application/json', payTo: PAYTO, maxTimeoutSeconds: 300, asset: USDC, extra: { name: 'USD Coin', version: '2' } },
    ...over,
  };
}
const clone = (o) => JSON.parse(JSON.stringify(o));
let calls = [], queue = [];
globalThis.fetch = async (url, init) => { calls.push({ url: String(url), init }); const next = queue.shift(); if (next instanceof Error) throw next; return next || new Response(JSON.stringify({ isValid: true, payer: '0x1111111111111111111111111111111111111111' }), { status: 200 }); };
const post = (path, body, env = {}, headers = {}) => worker.fetch(new Request('https://gift-rail.opensourceorchestra.org' + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) }), env, {});
let n = 0; const t = async (name, fn) => { calls = []; queue = []; try { await fn(); n++; console.log('✓', name); } catch (e) { console.log('✗', name, '\n  ', e.message); process.exitCode = 1; } };

await t('OPTIONS preflight → 204 + CORS + Max-Age (what the browser needs and PayAI never gave)', async () => {
  const r = await worker.fetch(new Request('https://gift-rail.opensourceorchestra.org/base/verify', { method: 'OPTIONS', headers: { origin: 'https://shakaleikaumaka.com', 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' } }), {}, {});
  assert.equal(r.status, 204); assert.equal(r.headers.get('access-control-allow-origin'), '*');
  assert.match(r.headers.get('access-control-allow-headers'), /content-type/i); assert.match(r.headers.get('access-control-allow-methods'), /POST/); assert.equal(r.headers.get('access-control-max-age'), '86400');
});
await t('valid verify → rebuilt upstream body, filtered reply, CORS', async () => {
  queue.push(new Response(JSON.stringify({ isValid: true, payer: '0xabc', secret: 'x', html: '<img src=x onerror=1>' }), { status: 200 }));
  const r = await post('/base/verify', good()); const j = await r.json();
  assert.equal(r.status, 200); assert.equal(j.isValid, true); assert.equal(j.secret, undefined); assert.equal(j.html, undefined); assert.equal(r.headers.get('access-control-allow-origin'), '*');
  assert.equal(calls.length, 1); assert.equal(calls[0].url, 'https://facilitator.payai.network/verify');
  const up = JSON.parse(calls[0].init.body); assert.equal(up.paymentRequirements.payTo, PAYTO); assert.equal(up.paymentRequirements.asset, USDC); assert.equal(up.paymentPayload.payload.authorization.to, PAYTO);
  assert.equal(calls[0].init.headers.authorization, undefined);
});
await t('unknown fields from the visitor never reach the facilitator', async () => {
  const b = good(); b.paymentRequirements.evil = 'x'; b.paymentPayload.payload.authorization.evil = 'y'; b.extra = { hostile: 1 };
  await post('/base/verify', b); const up = JSON.parse(calls[0].init.body);
  assert.equal(JSON.stringify(up).includes('evil'), false); assert.equal(JSON.stringify(up).includes('hostile'), false);
});
for (const [name, mut, reason] of [
  ['wrong payTo (money cannot be redirected)', (b) => { b.paymentRequirements.payTo = '0x2222222222222222222222222222222222222222'; }, 'proxy_pin_payTo'],
  ['authorization.to ≠ payTo', (b) => { b.paymentPayload.payload.authorization.to = '0x2222222222222222222222222222222222222222'; }, 'proxy_pin_to'],
  ['wrong asset', (b) => { b.paymentRequirements.asset = '0x2222222222222222222222222222222222222222'; }, 'proxy_pin_asset'],
  ['wrong network', (b) => { b.paymentRequirements.network = 'polygon'; }, 'proxy_pin_network'],
  ['wrong scheme', (b) => { b.paymentPayload.scheme = 'upto'; }, 'proxy_pin_scheme'],
  ['wrong version', (b) => { b.x402Version = 2; }, 'proxy_pin_version'],
  ['dust amount (< $0.001)', (b) => { b.paymentPayload.payload.authorization.value = '999'; b.paymentRequirements.maxAmountRequired = '999'; }, 'proxy_pin_amount'],
  ['absurd amount (> $1000)', (b) => { b.paymentPayload.payload.authorization.value = '1000000001'; b.paymentRequirements.maxAmountRequired = '1000000001'; }, 'proxy_pin_amount'],
  ['value ≠ maxAmountRequired', (b) => { b.paymentRequirements.maxAmountRequired = '20000'; }, 'proxy_pin_amount_match'],
  ['non-numeric value', (b) => { b.paymentPayload.payload.authorization.value = '1e4'; }, 'proxy_pin_value'],
  ['bad from', (b) => { b.paymentPayload.payload.authorization.from = '0x12'; }, 'proxy_pin_from'],
  ['bad nonce', (b) => { b.paymentPayload.payload.authorization.nonce = '0x12'; }, 'proxy_pin_nonce'],
  ['bad signature', (b) => { b.paymentPayload.payload.signature = 'nope'; }, 'proxy_pin_signature'],
  ['validBefore a week away', (b) => { b.paymentPayload.payload.authorization.validBefore = String(now + 7 * 86400); }, 'proxy_pin_validity'],
  ['missing authorization', (b) => { delete b.paymentPayload.payload.authorization; }, 'proxy_pin_shape'],
]) {
  await t('refuses: ' + name, async () => {
    const b = clone(good()); mut(b); const r = await post('/base/verify', b); const j = await r.json();
    assert.equal(r.status, 400); assert.equal(j.isValid, false); assert.equal(j.invalidReason, reason); assert.equal(calls.length, 0, 'facilitator must not be called');
    const s = await (await post('/base/settle', b)).json(); assert.equal(s.success, false); assert.equal(s.errorReason, reason); assert.equal(calls.length, 0);
  });
}
await t('smart-wallet length signatures (ERC-1271) are allowed', async () => { const b = good(); b.paymentPayload.payload.signature = '0x' + 'ef'.repeat(300); const r = await post('/base/verify', b); assert.equal(r.status, 200); assert.equal(calls.length, 1); });
await t('bad JSON → 400 in the verify shape', async () => { const r = await post('/base/verify', '{nope'); const j = await r.json(); assert.equal(r.status, 400); assert.equal(j.invalidReason, 'proxy_bad_json'); });
await t('oversize body → 413', async () => { const r = await post('/base/verify', JSON.stringify({ pad: 'x'.repeat(9000) })); assert.equal(r.status, 413); assert.equal((await r.json()).invalidReason, 'proxy_too_large'); });
await t('GET /base/verify → 405 JSON', async () => { const r = await worker.fetch(new Request('https://x/base/verify'), {}, {}); assert.equal(r.status, 405); await r.json(); });
await t('facilitator returns HTML → JSON 502 (clients never see a SyntaxError)', async () => { queue.push(new Response('<html>oops</html>', { status: 502 })); const r = await post('/base/verify', good()); const j = await r.json(); assert.equal(r.status, 502); assert.equal(j.invalidReason, 'proxy_upstream_bad_reply'); });
await t('facilitator unreachable → JSON 502, honest message', async () => { queue.push(new Error('boom')); const r = await post('/base/settle', good()); const j = await r.json(); assert.equal(r.status, 502); assert.equal(j.success, false); assert.equal(j.errorReason, 'proxy_upstream_unreachable'); assert.match(j.errorMessage, /nothing left your wallet/); });
await t('settle success: only a 64-hex transaction survives', async () => {
  queue.push(new Response(JSON.stringify({ success: true, transaction: '0x' + 'ab'.repeat(32), network: 'base', payer: '0x1' }), { status: 200 }));
  let j = await (await post('/base/settle', good())).json(); assert.equal(j.success, true); assert.equal(j.transaction, '0x' + 'ab'.repeat(32));
  queue.push(new Response(JSON.stringify({ success: true, transaction: '"><script>x</script>' }), { status: 200 }));
  j = await (await post('/base/settle', good())).json(); assert.equal(j.success, true); assert.equal(j.transaction, '');
});
await t('settle: settlement_pending is retried server-side (idempotent) until it lands', async () => {
  const p = () => new Response(JSON.stringify({ success: false, errorReason: 'settlement_pending' }), { status: 202 });
  queue.push(p(), p(), new Response(JSON.stringify({ success: true, transaction: '0x' + 'cd'.repeat(32) }), { status: 200 }));
  const t0 = Date.now(); const j = await (await post('/base/settle', good())).json();
  assert.equal(j.success, true); assert.equal(calls.length, 3); assert.ok(Date.now() - t0 >= 4800, 'slept between polls');
  assert.deepEqual(JSON.parse(calls[0].init.body), JSON.parse(calls[2].init.body), 'identical body on every poll');
});
await t('kill switch BASE_PAUSED → proxy_paused (503), facilitator untouched', async () => { const r = await post('/base/verify', good(), { BASE_PAUSED: '1' }); const j = await r.json(); assert.equal(r.status, 503); assert.equal(j.invalidReason, 'proxy_paused'); assert.equal(calls.length, 0); assert.equal(r.headers.get('access-control-allow-origin'), '*'); });
await t('rate limiter says no → 429 JSON with CORS', async () => { const r = await post('/base/verify', good(), { GIFT_LIMITER: { limit: async () => ({ success: false }) } }); assert.equal(r.status, 429); assert.equal((await r.json()).invalidReason, 'proxy_rate_limited'); assert.equal(calls.length, 0); });
await t('a broken limiter binding never blocks a gift (fails open)', async () => { const r = await post('/base/verify', good(), { GIFT_LIMITER: { limit: async () => { throw new Error('x'); } } }); assert.equal(r.status, 200); });
await t('/health is honest', async () => { const r = await worker.fetch(new Request('https://x/health'), {}, {}); const j = await r.json(); assert.equal(j.ok, true); assert.equal(j.version, '1.2'); assert.equal(j.base.open, true); assert.equal(j.base.payTo, PAYTO); });
await t('Tempo lane unchanged: no key → pending note', async () => { const r = await post('/tempo/verify', { any: 1 }); const j = await r.json(); assert.equal(j.pending, true); });
await t('unknown route → 404 JSON listing lanes', async () => { const r = await worker.fetch(new Request('https://x/nope'), {}, {}); assert.equal(r.status, 404); assert.ok((await r.json()).lanes.includes('/base/settle')); });
await t('pinBase exported helper agrees', async () => { assert.ok(pinBase(good(), now).up); assert.equal(pinBase({}, now).bad, 'proxy_pin_shape'); });


// ───────────────────────────── v1.2 · the busker lane: BuskerBot's own wallet as the pinned payee of /busker/* ─────────────────────────────
const HEX40 = /^0x[0-9a-fA-F]{40}$/;
const BUSKER = toChecksumAddress('0x' + 'ab'.repeat(20));                 // a fixture address in EIP-55 form (the real one lands in /shared/busker/ADDRESS.txt)
const ENV_B = { PAYTO_BUSKER: BUSKER };
function goodBusker(over = {}) { const b = good(over); b.paymentRequirements.payTo = BUSKER; b.paymentPayload.payload.authorization.to = BUSKER; return b; }

await t('keccak-256 vectors pin the inlined hash (keccak256("") · "abc") and EIP-55 reproduces the EIP\'s own example', async () => {
  assert.equal(keccak256Hex(''), '0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470');
  assert.equal(keccak256Hex('abc'), '0x4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45');
  assert.equal(toChecksumAddress('0x5aaeb6053f3e94c9b9a09f33669435e7ef1beaed'), '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed');   // https://eips.ethereum.org/EIPS/eip-55 test case 1
  assert.equal(toChecksumAddress(PAYTO.toLowerCase()), PAYTO, 'osoartist.eth\'s address is itself in EIP-55 form');
  assert.equal(toChecksumAddress('0x12'), null);
});
// BuskerBot's REAL wallet (/shared/busker/ADDRESS.txt, minted 2026-12-05T14:18:50Z): its all-lowercase form IS its EIP-55 checksum (every letter's keccak
// nibble is < 8). The check is `toChecksum(a) === a`, never "mixed case required" — this vector pins that, and its upper-case twin must be refused.
const REAL = '0x508b5a898d631247c7305d192a06019550b21947';
await t('EIP-55 vector: BuskerBot\'s real address — all-lowercase IS its checksum → accepted; the all-UPPERCASE twin → busker_unset', async () => {
  assert.equal(toChecksumAddress(REAL), REAL);
  assert.deepEqual(buskerPayee({ PAYTO_BUSKER: REAL }), { payTo: REAL });
  assert.equal(buskerPayee({ PAYTO_BUSKER: '0x' + REAL.slice(2).toUpperCase() }).bad, 'busker_unset');
  const b = good(); b.paymentRequirements.payTo = REAL; b.paymentPayload.payload.authorization.to = REAL;
  const r = await post('/busker/verify', b, { PAYTO_BUSKER: REAL }); assert.equal(r.status, 200); assert.equal(calls.length, 1);
  const up = JSON.parse(calls[0].init.body); assert.equal(up.paymentRequirements.payTo, REAL); assert.equal(up.paymentPayload.payload.authorization.to, REAL);
  const h = await (await worker.fetch(new Request('https://x/health'), { PAYTO_BUSKER: REAL }, {})).json(); assert.equal(h.busker.payTo, REAL); assert.equal(h.busker.payeeSet, true);
});
await t('busker: a gift signed with the checksummed-UPPER-case or any-case `to` of the real address still pins (case-insensitive compare, as /base does)', async () => {
  const b = good(); b.paymentRequirements.payTo = REAL.toUpperCase().replace('0X', '0x'); b.paymentPayload.payload.authorization.to = REAL;
  const r = await post('/busker/verify', b, { PAYTO_BUSKER: REAL }); assert.equal(r.status, 200);
  assert.equal(JSON.parse(calls[0].init.body).paymentRequirements.payTo, REAL, 'the upstream body always carries the pinned form');
});
await t('busker: PAYTO_BUSKER absent → 503 busker_unset in both shapes, facilitator untouched, CORS on', async () => {
  const r = await post('/busker/verify', goodBusker(), {}); const j = await r.json();
  assert.equal(r.status, 503); assert.equal(j.isValid, false); assert.equal(j.invalidReason, 'busker_unset'); assert.match(j.invalidMessage, /nothing left your wallet/); assert.equal(r.headers.get('access-control-allow-origin'), '*');
  const s = await post('/busker/settle', goodBusker(), {}); const sj = await s.json(); assert.equal(s.status, 503); assert.equal(sj.success, false); assert.equal(sj.errorReason, 'busker_unset');
  assert.equal(calls.length, 0);
});
for (const [name, val] of [['all-lowercase form of an address whose EIP-55 form is mixed-case', BUSKER.toLowerCase()], ['one flipped case', BUSKER.slice(0, -1) + (BUSKER.at(-1) === BUSKER.at(-1).toLowerCase() ? BUSKER.at(-1).toUpperCase() : BUSKER.at(-1).toLowerCase())], ['too short', BUSKER.slice(0, 41)], ['not hex', '0x' + 'zz'.repeat(20)], ['the osoartist.eth address (the busker lane must not alias /base)', PAYTO], ['empty string', ''], ['whitespace', '   ']]) {
  await t('busker: PAYTO_BUSKER ' + name + ' → busker_unset (a typo can never become a payee)', async () => {
    const env = { PAYTO_BUSKER: val };
    assert.equal(buskerPayee(env).bad, 'busker_unset');
    const b = good(); if (HEX40.test(val)) { b.paymentRequirements.payTo = val; b.paymentPayload.payload.authorization.to = val; }
    const r = await post('/busker/verify', b, env); assert.equal(r.status, 503); assert.equal((await r.json()).invalidReason, 'busker_unset'); assert.equal(calls.length, 0);
    const h = await (await worker.fetch(new Request('https://x/health'), env, {})).json(); assert.equal(h.busker.payeeSet, false); assert.equal(h.busker.open, false); assert.equal(h.busker.payTo, null); assert.equal(h.busker.reason, 'busker_unset');
  });
}
await t('busker: valid verify → upstream body rebuilt with BuskerBot\'s address as payTo AND authorization.to; filtered reply; CORS', async () => {
  queue.push(new Response(JSON.stringify({ isValid: true, payer: '0xabc', secret: 'x' }), { status: 200 }));
  const r = await post('/busker/verify', goodBusker(), ENV_B); const j = await r.json();
  assert.equal(r.status, 200); assert.equal(j.isValid, true); assert.equal(j.secret, undefined); assert.equal(r.headers.get('access-control-allow-origin'), '*');
  assert.equal(calls.length, 1); assert.equal(calls[0].url, 'https://facilitator.payai.network/verify');
  const up = JSON.parse(calls[0].init.body); assert.equal(up.paymentRequirements.payTo, BUSKER); assert.equal(up.paymentPayload.payload.authorization.to, BUSKER); assert.equal(up.paymentRequirements.asset, USDC);
  assert.equal(JSON.stringify(up).includes(PAYTO), false, 'osoartist.eth\'s address appears nowhere in a busker relay');
});
await t('busker: settle success relays only a 64-hex transaction; settlement_pending retried with the identical busker body', async () => {
  const p = () => new Response(JSON.stringify({ success: false, errorReason: 'settlement_pending' }), { status: 202 });
  queue.push(p(), new Response(JSON.stringify({ success: true, transaction: '0x' + 'ee'.repeat(32), network: 'base' }), { status: 200 }));
  const j = await (await post('/busker/settle', goodBusker(), ENV_B)).json();
  assert.equal(j.success, true); assert.equal(j.transaction, '0x' + 'ee'.repeat(32)); assert.equal(calls.length, 2);
  assert.deepEqual(JSON.parse(calls[0].init.body), JSON.parse(calls[1].init.body)); assert.equal(JSON.parse(calls[1].init.body).paymentRequirements.payTo, BUSKER);
});
await t('pin refusal: a body signed for osoartist.eth sent to /busker → proxy_pin_payTo (and never relayed)', async () => {
  const r = await post('/busker/verify', good(), ENV_B); const j = await r.json(); assert.equal(r.status, 400); assert.equal(j.invalidReason, 'proxy_pin_payTo'); assert.equal(calls.length, 0);
  const s = await (await post('/busker/settle', good(), ENV_B)).json(); assert.equal(s.errorReason, 'proxy_pin_payTo'); assert.equal(calls.length, 0);
});
await t('pin refusal: a body signed for BuskerBot sent to /base → proxy_pin_payTo (the lanes never cross)', async () => {
  const r = await post('/base/verify', goodBusker(), ENV_B); const j = await r.json(); assert.equal(r.status, 400); assert.equal(j.invalidReason, 'proxy_pin_payTo'); assert.equal(calls.length, 0);
});
await t('pin refusal: requirements name BuskerBot but authorization.to is someone else → proxy_pin_to', async () => {
  const b = goodBusker(); b.paymentPayload.payload.authorization.to = '0x2222222222222222222222222222222222222222';
  const r = await post('/busker/verify', b, ENV_B); assert.equal((await r.json()).invalidReason, 'proxy_pin_to'); assert.equal(calls.length, 0);
});
for (const [name, mut, reason] of [
  ['wrong asset', (b) => { b.paymentRequirements.asset = '0x2222222222222222222222222222222222222222'; }, 'proxy_pin_asset'],
  ['wrong network', (b) => { b.paymentRequirements.network = 'polygon'; }, 'proxy_pin_network'],
  ['dust amount', (b) => { b.paymentPayload.payload.authorization.value = '999'; b.paymentRequirements.maxAmountRequired = '999'; }, 'proxy_pin_amount'],
  ['absurd amount', (b) => { b.paymentPayload.payload.authorization.value = '1000000001'; b.paymentRequirements.maxAmountRequired = '1000000001'; }, 'proxy_pin_amount'],
  ['value ≠ maxAmountRequired', (b) => { b.paymentRequirements.maxAmountRequired = '20000'; }, 'proxy_pin_amount_match'],
  ['bad signature', (b) => { b.paymentPayload.payload.signature = 'nope'; }, 'proxy_pin_signature'],
  ['validBefore a week away', (b) => { b.paymentPayload.payload.authorization.validBefore = String(now + 7 * 86400); }, 'proxy_pin_validity'],
]) {
  await t('busker refuses: ' + name, async () => {
    const b = clone(goodBusker()); mut(b); const r = await post('/busker/verify', b, ENV_B); const j = await r.json();
    assert.equal(r.status, 400); assert.equal(j.isValid, false); assert.equal(j.invalidReason, reason); assert.equal(calls.length, 0);
  });
}
await t('kill switches are separate: BUSKER_PAUSED pauses /busker only; BASE_PAUSED pauses /base only', async () => {
  let r = await post('/busker/verify', goodBusker(), { ...ENV_B, BUSKER_PAUSED: '1' }); let j = await r.json(); assert.equal(r.status, 503); assert.equal(j.invalidReason, 'proxy_paused'); assert.match(j.invalidMessage, /BuskerBot/); assert.equal(calls.length, 0);
  r = await post('/base/verify', good(), { ...ENV_B, BUSKER_PAUSED: '1' }); assert.equal(r.status, 200); assert.equal(calls.length, 1);
  calls = [];
  r = await post('/busker/verify', goodBusker(), { ...ENV_B, BASE_PAUSED: '1' }); assert.equal(r.status, 200); assert.equal(calls.length, 1);
  r = await post('/base/verify', good(), { ...ENV_B, BASE_PAUSED: '1' }); j = await r.json(); assert.equal(r.status, 503); assert.equal(j.invalidReason, 'proxy_paused'); assert.match(j.invalidMessage, /osoartist\.eth/);
  const h = await (await worker.fetch(new Request('https://x/health'), { ...ENV_B, BUSKER_PAUSED: '1' }, {})).json(); assert.equal(h.busker.open, false); assert.equal(h.busker.payeeSet, true); assert.equal(h.base.open, true);
});
await t('busker: rate limiter and body caps apply the same way (429 · 413 · bad JSON · GET 405)', async () => {
  let r = await post('/busker/verify', goodBusker(), { ...ENV_B, GIFT_LIMITER: { limit: async () => ({ success: false }) } }); assert.equal(r.status, 429); assert.equal((await r.json()).invalidReason, 'proxy_rate_limited');
  r = await post('/busker/verify', JSON.stringify({ pad: 'x'.repeat(9000) }), ENV_B); assert.equal(r.status, 413);
  r = await post('/busker/settle', '{nope', ENV_B); assert.equal((await r.json()).errorReason, 'proxy_bad_json');
  r = await worker.fetch(new Request('https://x/busker/verify'), ENV_B, {}); assert.equal(r.status, 405); await r.json();
  assert.equal(calls.length, 0);
});
await t('/health reports the busker lane honestly when set: open, payeeSet, the (public) address, asset, network', async () => {
  const h = await (await worker.fetch(new Request('https://x/health'), ENV_B, {})).json();
  assert.deepEqual(h.busker, { open: true, payeeSet: true, payTo: BUSKER, asset: USDC, network: 'base' }); assert.equal(h.version, '1.2');
  assert.deepEqual(h.base, { open: true, payTo: PAYTO, asset: USDC, network: 'base' }, 'the base block is unchanged');
});
await t('404 lists the busker lanes too', async () => { const r = await worker.fetch(new Request('https://x/nope'), {}, {}); const l = (await r.json()).lanes; assert.ok(l.includes('/busker/verify') && l.includes('/busker/settle')); });
await t('busker: PAYTO_BUSKER with surrounding whitespace is trimmed and accepted (a pasted secret-put value)', async () => {
  const env = { PAYTO_BUSKER: ' ' + BUSKER + '\n' }; assert.equal(buskerPayee(env).payTo, BUSKER);
  const r = await post('/busker/verify', goodBusker(), env); assert.equal(r.status, 200); assert.equal(calls.length, 1);
});
console.log(`\n${n} passed${process.exitCode ? ' — FAILURES ABOVE' : ' ✅'}`);
