const test = require('node:test');
const assert = require('node:assert');
const { io: connect } = require('socket.io-client');
const { spawn } = require('node:child_process');
const path = require('node:path');

const TRADE_SERVICE_TOKEN = 'ts-'.padEnd(40, 'a');
const TRADE_PROCESSOR_TOKEN = 'tp-'.padEnd(40, 'b');
const FRONT_END = 'http://localhost:18093';

const PORT = 28000 + Math.floor(Math.random() * 1000);
const url = `http://localhost:${PORT}`;
const sockets = [];
let feed;

// Runs index.js as a black box, the same way `npm start` does.
function startFeed(env) {
  return spawn(process.execPath, [path.join(__dirname, '..', 'index.js')], {
    env: { PATH: process.env.PATH, TRADE_FEED_PORT: String(PORT), ...env },
    stdio: ['ignore', 'pipe', 'pipe']
  });
}

test.before(async () => {
  feed = startFeed({
    TRADE_FEED_TRADE_SERVICE_TOKEN: TRADE_SERVICE_TOKEN,
    TRADE_FEED_TRADE_PROCESSOR_TOKEN: TRADE_PROCESSOR_TOKEN,
    TRADE_FEED_ALLOWED_ORIGINS: FRONT_END
  });
  await new Promise((resolve, reject) => {
    feed.stdout.on('data', (d) => { if (d.toString().includes('server running')) resolve(); });
    feed.once('exit', (code) => reject(new Error(`trade-feed exited with ${code}`)));
  });
});

test.after(() => {
  sockets.forEach((s) => s.close());
  feed.kill();
});

function client(opts = {}) {
  const s = connect(url, { transports: ['websocket'], forceNew: true, reconnection: false, ...opts });
  sockets.push(s);
  return s;
}

function connected(s) {
  return new Promise((resolve, reject) => {
    s.once('connect', resolve);
    s.once('connect_error', reject);
  });
}

function connectError(s) {
  return new Promise((resolve, reject) => {
    s.once('connect', () => reject(new Error('connection was accepted')));
    s.once('connect_error', resolve);
  });
}

function emit(s, event, arg) {
  return new Promise((resolve) => s.timeout(1000).emit(event, arg, (err, res) => resolve(err ? 'no reply' : res)));
}

// Collects non-System messages a socket receives.
function inbox(s) {
  const messages = [];
  s.on('publish', (m) => { if (m.from !== 'System') messages.push(m); });
  return messages;
}

const settle = () => new Promise((r) => setTimeout(r, 200));

const order = { topic: '/trades', type: 'TradeOrder', payload: { accountId: 22214, security: 'IBM', side: 'Sell', quantity: 1000000 } };

async function processor() {
  const s = client({ auth: { token: TRADE_PROCESSOR_TOKEN } });
  await connected(s);
  const messages = inbox(s);
  assert.deepStrictEqual(await emit(s, 'subscribe', '/trades'), { ok: true });
  return messages;
}

test('anonymous client cannot publish a TradeOrder to /trades', async () => {
  const booked = await processor();
  const attacker = client();
  await connected(attacker);
  const res = await emit(attacker, 'publish', { ...order, from: 'trade-service' });
  await settle();
  assert.deepStrictEqual(res, { ok: false, message: 'forbidden' });
  assert.strictEqual(booked.length, 0);
});

test('anonymous client cannot subscribe to /* or /trades and sees no orders', async () => {
  const spy = client();
  await connected(spy);
  const seen = inbox(spy);
  assert.deepStrictEqual(await emit(spy, 'subscribe', '/*'), { ok: false, message: 'forbidden' });
  assert.deepStrictEqual(await emit(spy, 'subscribe', '/trades'), { ok: false, message: 'forbidden' });

  const tradeService = client({ auth: { token: TRADE_SERVICE_TOKEN } });
  await connected(tradeService);
  assert.deepStrictEqual(await emit(tradeService, 'publish', order), { ok: true });
  await settle();
  assert.strictEqual(seen.length, 0);
});

test('anonymous client cannot forge position updates', async () => {
  const viewer = client();
  await connected(viewer);
  const seen = inbox(viewer);
  await emit(viewer, 'subscribe', '/accounts/22214/positions');
  const attacker = client();
  await connected(attacker);
  const res = await emit(attacker, 'publish', { topic: '/accounts/22214/positions', type: 'Position', payload: { quantity: 1 } });
  await settle();
  assert.deepStrictEqual(res, { ok: false, message: 'forbidden' });
  assert.strictEqual(seen.length, 0);
});

test('handshake from a foreign browser origin is refused', async () => {
  const s = client({ extraHeaders: { Origin: 'http://evil.example' } });
  await connectError(s);
});

test('connection with a wrong token is refused', async () => {
  const s = client({ auth: { token: 'not-a-real-token' } });
  const err = await connectError(s);
  assert.strictEqual(err.message, 'unauthorized');
});

test('trade-service may only publish TradeOrders to /trades', async () => {
  const tradeService = client({ auth: { token: TRADE_SERVICE_TOKEN } });
  await connected(tradeService);
  assert.deepStrictEqual(
    await emit(tradeService, 'publish', { topic: '/accounts/22214/positions', type: 'Position', payload: {} }),
    { ok: false, message: 'forbidden' });
  assert.deepStrictEqual(await emit(tradeService, 'subscribe', '/trades'), { ok: false, message: 'forbidden' });
});

test('trade-processor cannot inject orders into /trades', async () => {
  const tp = client({ auth: { token: TRADE_PROCESSOR_TOKEN } });
  await connected(tp);
  assert.deepStrictEqual(await emit(tp, 'publish', order), { ok: false, message: 'forbidden' });
});

test('happy path: trade-service order reaches trade-processor and its updates reach the front end', async () => {
  const booked = await processor();
  const tradeService = client({ auth: { token: TRADE_SERVICE_TOKEN } });
  await connected(tradeService);
  const ui = client({ extraHeaders: { Origin: FRONT_END } });
  await connected(ui);
  const uiSeen = inbox(ui);
  assert.deepStrictEqual(await emit(ui, 'subscribe', '/accounts/22214/trades'), { ok: true });

  assert.deepStrictEqual(await emit(tradeService, 'publish', { ...order, from: 'spoofed' }), { ok: true });
  await settle();
  assert.strictEqual(booked.length, 1);
  assert.strictEqual(booked[0].from, 'trade-service');
  assert.deepStrictEqual(booked[0].payload, order.payload);

  const tp = client({ auth: { token: TRADE_PROCESSOR_TOKEN } });
  await connected(tp);
  const trade = { topic: '/accounts/22214/trades', type: 'Trade', payload: { id: 't1', accountId: 22214 } };
  assert.deepStrictEqual(await emit(tp, 'publish', trade), { ok: true });
  await settle();
  assert.strictEqual(uiSeen.length, 1);
  assert.strictEqual(uiSeen[0].from, 'trade-processor');
  assert.deepStrictEqual(uiSeen[0].payload, trade.payload);
});

test('a malformed subscribe topic is rejected without crashing the server', async () => {
  const attacker = client();
  await connected(attacker);
  assert.deepStrictEqual(await emit(attacker, 'subscribe', { toString() { throw new Error('boom'); } }), { ok: false, message: 'forbidden' });
  assert.deepStrictEqual(await emit(attacker, 'publish', 42), { ok: false, message: 'forbidden' });
  // The server is still alive and still enforcing auth.
  const viewer = client();
  await connected(viewer);
  assert.deepStrictEqual(await emit(viewer, 'subscribe', '/accounts/22214/trades'), { ok: true });
});

test('a viewer may subscribe to a negative account id', async () => {
  const viewer = client();
  await connected(viewer);
  assert.deepStrictEqual(await emit(viewer, 'subscribe', '/accounts/-100/positions'), { ok: true });
});

for (const [name, env] of [
  ['no service tokens', {}],
  ['identical service tokens', { TRADE_FEED_TRADE_SERVICE_TOKEN: TRADE_SERVICE_TOKEN, TRADE_FEED_TRADE_PROCESSOR_TOKEN: TRADE_SERVICE_TOKEN }]
]) {
  test(`server refuses to start with ${name}`, async () => {
    const child = spawn(process.execPath, [path.join(__dirname, '..', 'index.js')], {
      env: { PATH: process.env.PATH, TRADE_FEED_PORT: String(PORT + 1000), ...env }
    });
    const exited = await Promise.race([
      new Promise((resolve) => child.once('exit', (code) => resolve(code !== 0))),
      new Promise((resolve) => setTimeout(() => resolve(false), 3000))
    ]);
    child.kill();
    assert.ok(exited, 'trade-feed started without valid service tokens');
  });
}
