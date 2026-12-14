const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('./core.js');

function storage() {
  const items = new Map();
  return { getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, value), removeItem: key => items.delete(key) };
}

test('two purposes isolate demo records, note changes, revocation and pending requests', async () => {
  const data = storage(), pending = storage();
  const create = purpose => core.createPurposeConsole({ purpose, mode: 'demo', storage: data, pendingStorage: pending });
  const desktop = create('desktop'), cloud = create('cloud-computer');
  const a = await desktop.issuer.issue();
  assert.equal((await cloud.adapter.listPage()).items.length, 0);
  const b = await cloud.issuer.issue();
  assert.notEqual(a.id, b.id);
  await cloud.adapter.updateNote(b.id, '仅云电脑');
  await cloud.adapter.revoke(b.id);
  assert.equal((await desktop.adapter.listPage()).items[0].id, a.id);
  assert.equal((await desktop.adapter.listPage()).items[0].status, 'active');
  assert.equal((await cloud.adapter.listPage({ status: 'revoked' })).items[0].note, '仅云电脑');
  await assert.rejects(() => desktop.adapter.updateNote(b.id, '串用'), /没有找到/);
  assert.equal((await create('desktop').adapter.listPage()).items[0].id, a.id);
});

test('API purposes use separate request journals and endpoints with the original admin cookie scope', async () => {
  const pending = storage(), data = storage(), calls = [];
  const seen = new Map();
  let fail = true;
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    if (fail) throw new TypeError('offline');
    const key = init.headers['Idempotency-Key'];
    const item = { id: `${url}:${key}`, code: 'ABC234', status: 'active', createdAt: new Date().toISOString() };
    if (seen.has(url)) assert.equal(key, seen.get(url));
    else seen.set(url, key);
    return { ok: true, json: async () => item };
  };
  const create = purpose => core.createPurposeConsole({ purpose, mode: 'api', basePath: '/api/desktop-access/invites', storage: data, pendingStorage: pending, fetchImpl });
  const desktop = create('desktop'), cloud = create('cloud-computer');
  await assert.rejects(desktop.issuer.issue(), /网络/);
  await assert.rejects(cloud.issuer.issue(), /网络/);
  const desktopID = calls[0].init.headers['Idempotency-Key'], cloudID = calls[1].init.headers['Idempotency-Key'];
  assert.notEqual(desktopID, cloudID);
  fail = false;
  await create('cloud-computer').issuer.issue();
  assert.equal(calls[2].url, '/api/desktop-access/invites/cloud-computer');
  assert.equal(calls[2].init.headers['Idempotency-Key'], cloudID);
  assert.equal(desktop.issuer.hasPending(), true);
  await create('desktop').issuer.issue();
  assert.equal(calls[3].url, '/api/desktop-access/invites');
  assert.equal(calls[3].init.headers['Idempotency-Key'], desktopID);
  for (const { init } of calls) assert.equal(init.credentials, 'same-origin');
});
