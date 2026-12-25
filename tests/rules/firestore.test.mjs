// Checks firestore.rules against a running Firestore emulator.
// Usage: FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 node --test tests/rules/firestore.test.mjs
import assert from 'node:assert/strict';
import { before, test } from 'node:test';

const host = process.env.FIRESTORE_EMULATOR_HOST;
if (!host) throw new Error('Set FIRESTORE_EMULATOR_HOST: these tests only run on the emulator');
const project = 'demo-game-dnd';
const root = `projects/${project}/databases/(default)/documents`;
const url = `http://${host}/v1/${root}`;

const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
/** The emulator accepts unsigned tokens. */
function tokenOf(uid, email, verified = true) {
  const now = Math.floor(Date.now() / 1000);
  const claims = { sub: uid, user_id: uid, email, email_verified: verified, aud: project, iss: `https://securetoken.google.com/${project}`, iat: now, exp: now + 3600, auth_time: now };
  return `${b64({ alg: 'none', typ: 'JWT' })}.${b64(claims)}.`;
}
const ADMIN = 'owner';
const TESTER = tokenOf('ann', 'ann@example.com');
const OTHER_TESTER = tokenOf('bob', 'bob@example.com');
const UNVERIFIED = tokenOf('eve', 'ann@example.com', false);
const STRANGER = tokenOf('sam', 'sam@example.com');

async function call(token, method, path, body) {
  const headers = { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) };
  const res = await fetch(`${url}${path}`, { method, headers, body: body && JSON.stringify(body) });
  await res.text();
  return res.status;
}
const save = (token, uid, { slot = '1', fields = {}, omit = [], stamp = true } = {}) => {
  const all = { name: { stringValue: 'Ann' }, version: { integerValue: '1' }, state: { stringValue: '{}' }, ...fields };
  for (const key of omit) delete all[key];
  return call(token, 'POST', ':commit', {
    writes: [{
      update: { name: `${root}/saves/${uid}/slots/${slot}`, fields: all },
      ...(stamp && { updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }] }),
    }],
  });
};
const load = (token, uid, slot = '1') => call(token, 'GET', `/saves/${uid}/slots/${slot}`);
const list = (token, uid) => call(token, 'GET', `/saves/${uid}/slots`);
const remove = (token, uid, slot = '1') => call(token, 'DELETE', `/saves/${uid}/slots/${slot}`);

before(async () => {
  for (const email of ['ann@example.com', 'bob@example.com']) {
    assert.equal(await call(ADMIN, 'PATCH', `/testers/${email}`, { fields: {} }), 200);
  }
});

test('a tester writes, updates, reads, lists and deletes their own saves', async () => {
  for (const slot of ['1', '2', '3']) assert.equal(await save(TESTER, 'ann', { slot }), 200);
  assert.equal(await save(TESTER, 'ann', { fields: { name: { stringValue: 'à'.repeat(24) }, state: { stringValue: 'x'.repeat(100000) } } }), 200);
  assert.equal(await load(TESTER, 'ann'), 200);
  assert.equal(await list(TESTER, 'ann'), 200);
  for (const slot of ['1', '2', '3']) assert.equal(await remove(TESTER, 'ann', slot), 200);
});

test('there is no fourth slot', async () => {
  for (const slot of ['0', '4', 'extra']) assert.equal(await save(TESTER, 'ann', { slot }), 403);
});

test('another tester cannot touch those saves', async () => {
  assert.equal(await save(TESTER, 'ann'), 200);
  assert.equal(await load(OTHER_TESTER, 'ann'), 403);
  assert.equal(await list(OTHER_TESTER, 'ann'), 403);
  assert.equal(await save(OTHER_TESTER, 'ann'), 403);
  assert.equal(await remove(OTHER_TESTER, 'ann'), 403);
});

test('a verified player who is not in the tester list saves and loads', async () => {
  assert.equal(await save(STRANGER, 'sam'), 200);
  assert.equal(await load(STRANGER, 'sam'), 200);
  assert.equal(await list(STRANGER, 'sam'), 200);
  assert.equal(await load(STRANGER, 'ann'), 403);
});

test('unverified and signed-out players cannot save or load', async () => {
  for (const [token, uid] of [[UNVERIFIED, 'eve'], [null, 'nobody']]) {
    assert.equal(await save(token, uid), 403);
    assert.equal(await load(token, uid), 403);
    assert.equal(await list(token, uid), 403);
  }
});

test('a player who is not in the tester list can delete their saves', async () => {
  assert.equal(await remove(STRANGER, 'sam'), 200);
});

test('malformed saves are rejected', async () => {
  const bad = [
    { fields: { extra: { booleanValue: true } } },
    { fields: { name: { stringValue: '' } } },
    { fields: { name: { stringValue: 'x'.repeat(25) } } },
    { fields: { name: { integerValue: '1' } } },
    { fields: { version: { stringValue: '1' } } },
    { fields: { version: { integerValue: '0' } } },
    { fields: { state: { integerValue: '1' } } },
    { fields: { state: { stringValue: 'x'.repeat(100001) } } },
    { omit: ['name'] },
    { omit: ['state'] },
    { omit: ['version'] },
    { stamp: false },
    { stamp: false, fields: { updatedAt: { timestampValue: '2020-01-01T00:00:00Z' } } },
  ];
  for (const change of bad) assert.equal(await save(TESTER, 'ann', change), 403, JSON.stringify(change).slice(0, 80));
});

test('nobody can read or change the tester list, or write outside the slots', async () => {
  for (const token of [TESTER, STRANGER, null]) {
    assert.equal(await call(token, 'GET', '/testers/ann@example.com'), 403);
    assert.equal(await call(token, 'PATCH', '/testers/sam@example.com', { fields: {} }), 403);
    assert.equal(await call(token, 'GET', '/testers'), 403);
    assert.equal(await call(token, 'GET', '/saves'), 403);
    assert.equal(await call(token, 'PATCH', '/saves/ann', { fields: {} }), 403);
  }
});
