// Differential A/B: the v1.1 worker (the live one, copied from /shared/kb/busker/src/gift-rail/worker.js) vs v1.2 — every request a card can make to
// /base/*, /tempo/*, OPTIONS, GET, 404 must produce the SAME status, the SAME headers and the SAME body (modulo the timestamp in /health, whose
// `base` block alone is compared, since v1.2 adds `busker` and bumps `version`). The facilitator is mocked identically for both.
import assert from 'node:assert/strict';
import v11 from './worker-v1.1.js';
import v12 from '../worker.js';
const PAYTO = '0x25965899f4600b3AA5362ee4f34be95E5E62c934', USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const now = Math.floor(Date.now() / 1000);
const good = () => ({ x402Version: 1, paymentPayload: { x402Version: 1, scheme: 'exact', network: 'base', payload: { signature: '0x' + 'cd'.repeat(65), authorization: { from: '0x1111111111111111111111111111111111111111', to: PAYTO, value: '10000', validAfter: '0', validBefore: String(now + 300), nonce: '0x' + 'ab'.repeat(32) } } }, paymentRequirements: { scheme: 'exact', network: 'base', maxAmountRequired: '10000', resource: 'https://shakaleikaumaka.com/x402-bless.json', description: 'agent gift rail 🤖', mimeType: 'application/json', payTo: PAYTO, maxTimeoutSeconds: 300, asset: USDC, extra: { name: 'USD Coin', version: '2' } } });
const mut = (f) => { const b = good(); f(b); return b; };
const corpus = [
  ['OPTIONS /base/verify', () => new Request('https://x/base/verify', { method: 'OPTIONS' }), {}],
  ['GET /base/verify', () => new Request('https://x/base/verify'), {}],
  ['GET /nope', () => new Request('https://x/nope'), {}],
  ['POST /tempo/verify no key', () => new Request('https://x/tempo/verify', { method: 'POST', body: '{}' }), {}],
  ['POST /base/verify good', () => new Request('https://x/base/verify', { method: 'POST', body: JSON.stringify(good()) }), {}],
  ['POST /base/settle good', () => new Request('https://x/base/settle', { method: 'POST', body: JSON.stringify(good()) }), {}],
  ['POST /base/verify paused', () => new Request('https://x/base/verify', { method: 'POST', body: JSON.stringify(good()) }), { BASE_PAUSED: '1' }],
  ['POST /base/verify bad json', () => new Request('https://x/base/verify', { method: 'POST', body: '{nope' }), {}],
  ['POST /base/verify too large', () => new Request('https://x/base/verify', { method: 'POST', body: JSON.stringify({ pad: 'x'.repeat(9000) }) }), {}],
  ['POST /base/verify wrong payTo', () => new Request('https://x/base/verify', { method: 'POST', body: JSON.stringify(mut((b) => { b.paymentRequirements.payTo = '0x' + '22'.repeat(20); })) }), {}],
  ['POST /base/verify wrong to', () => new Request('https://x/base/verify', { method: 'POST', body: JSON.stringify(mut((b) => { b.paymentPayload.payload.authorization.to = '0x' + '22'.repeat(20); })) }), {}],
  ['POST /base/verify dust', () => new Request('https://x/base/verify', { method: 'POST', body: JSON.stringify(mut((b) => { b.paymentPayload.payload.authorization.value = '1'; b.paymentRequirements.maxAmountRequired = '1'; })) }), {}],
  ['POST /base/settle rate limited', () => new Request('https://x/base/settle', { method: 'POST', body: JSON.stringify(good()) }), { GIFT_LIMITER: { limit: async () => ({ success: false }) } }],
  ['POST /base/verify with PAYTO_BUSKER set (must not change /base)', () => new Request('https://x/base/verify', { method: 'POST', body: JSON.stringify(good()) }), { PAYTO_BUSKER: '0xAbAbaBaBABabABabAbAbABAbABabababaBaBABaB' }],
];
const upstreamReply = () => new Response(JSON.stringify({ isValid: true, success: true, transaction: '0x' + 'ab'.repeat(32), payer: '0x1', junk: 1 }), { status: 200 });
let upstreamCalls = [];
globalThis.fetch = async (url, init) => { upstreamCalls.push([String(url), init && init.body]); return upstreamReply(); };
const snap = async (r) => ({ status: r.status, headers: Object.fromEntries([...r.headers.entries()].sort()), body: await r.text() });
let n = 0;
for (const [name, mk, env] of corpus) {
  upstreamCalls = []; const a = await snap(await v11.fetch(mk(), { ...env }, {})); const ua = upstreamCalls;
  upstreamCalls = []; const b = await snap(await v12.fetch(mk(), { ...env }, {})); const ub = upstreamCalls;
  if (name === 'GET /nope') b.body = b.body.replace('"/busker/verify","/busker/settle",', '');   // the ONE intended difference: the 404's lane list names the two new lanes
  assert.deepEqual(b, a, name + ': response differs'); assert.deepEqual(ub, ua, name + ': upstream calls differ');
  n++; console.log('= same', name, a.status);
}
const ha = JSON.parse(await (await v11.fetch(new Request('https://x/health'), {}, {})).text()), hb = JSON.parse(await (await v12.fetch(new Request('https://x/health'), {}, {})).text());
assert.deepEqual(hb.base, ha.base); assert.equal(hb.lane, ha.lane); assert.equal(hb.tempoKey, ha.tempoKey); n++; console.log('= same /health.base', JSON.stringify(hb.base));
console.log(`\n${n} differential cases identical ✅ (v1.1 → v1.2, /base and /tempo byte for byte)`);
