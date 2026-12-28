import assert from 'node:assert/strict';
import { test } from 'node:test';
import { howIs, inviteIn, isDeaf, plain, statusOf } from '../src/status.ts';

const view = (o: object) => JSON.stringify(o);

test('text from elsewhere is one harmless line', () => {
  assert.equal(plain('a\nb\u202ec\u2028d\u0000', 80), 'a b c d');
  assert.equal(plain('  lab  ', 80), 'lab');
  assert.equal(plain('abcdef', 3), 'abc…');
  assert.equal(plain('😀😀😀', 2), '😀😀…');
  assert.equal(plain('a\ud800b', 80), 'a b');
  assert.equal(plain(7, 80), '');
});

test('networks keep their place, and what is missing is empty', () => {
  const s = statusOf({ on: true, trouble: '', view: view({ state: 'ok', line: 'Connected', networks: [{ id: '2', name: 'b' }, { id: '3', name: 'a', on: false }, { id: '1', name: 'a', allowDNS: true }, null] }) });
  assert.deepEqual(s.networks.map(n => n.id), ['1', '3', '2']);
  assert.deepEqual(s.networks.map(n => n.on), [true, false, true]);
  assert.deepEqual(s.networks[0]?.allowed, { allowManaged: false, allowGlobal: false, allowDefault: false, allowDNS: true });
  assert.deepEqual([s.problems, s.slow, s.address], [[], [], '']);
});

test('a node that cannot answer yet is starting', () => {
  const files = view({ state: 'off', line: 'Vein is off', help: 'x', networks: [{ id: '1', name: 'lab' }] });
  const s = statusOf({ on: true, trouble: '', view: files });
  assert.deepEqual([s.state, s.line, s.help, s.networks.length, isDeaf(s)], ['starting', 'Connecting…', '', 1, true]);
  assert.equal(statusOf({ on: true, trouble: '', view: 'no JSON' }).state, 'starting');
});

test('why it ended is said, with its networks', () => {
  const files = view({ state: 'off', line: 'Vein is off', help: 'x', networks: [{ id: '1', name: 'lab' }] });
  const s = statusOf({ on: false, trouble: 'Another VPN is on.', view: files });
  assert.deepEqual([s.line, s.help, s.networks.length], ['Vein is off', 'Another VPN is on.', 1]);
  assert.equal(statusOf({ on: false, trouble: '', view: files }).help, 'x');
  assert.equal(statusOf({ on: false, trouble: '', view: '[]' }).line, 'Vein does not answer');
});

test('an invite is found in a text around it', () => {
  assert.equal(inviteIn(' Join us:\n vein1/2kv8rqh37ns1dc5t000g/aorta/id/  see you/later '), 'vein1/2kv8rqh37ns1dc5t000g/aorta/id/');
  assert.equal(inviteIn('Join us: vein2/2kv8rqh37ns1dc5t000g/aorta/id/key/ see you'), 'vein2/2kv8rqh37ns1dc5t000g/aorta/id/key/');
  assert.equal(inviteIn('Join us: vein2-secret/2kv8rqh37ns1dc5t000g/t/aorta/id/key/ see you'), 'vein2-secret/2kv8rqh37ns1dc5t000g/t/aorta/id/key/');
  assert.equal(inviteIn('It starts with vein1/ and goes into Vein:\nvein1/2kv8rqh37ns1dc5t000g/aorta/id/'), 'vein1/2kv8rqh37ns1dc5t000g/aorta/id/');
  assert.equal(inviteIn('It starts with vein1/, see docs/guide/join/\nvein1/2kv8rqh37ns1dc5t000g/aorta/id/'), 'vein1/2kv8rqh37ns1dc5t000g/aorta/id/');
  // A mail program breaks long lines.
  assert.equal(inviteIn('Join: vein1/2kv8rqh37ns1dc5t000g/def/KEY\n  REST@1.2.3.4:9797/ see you'), 'vein1/2kv8rqh37ns1dc5t000g/def/KEYREST@1.2.3.4:9797/');
  assert.equal(inviteIn('vein1-secret/x'), 'vein1-secret/x');
  assert.equal(inviteIn('  0123456789  '), '0123456789');
  assert.equal(inviteIn('   '), '');
});

test('how a network is', () => {
  const n = statusOf({ on: true, trouble: '', view: view({ state: 'ok', networks: [{ id: '1', name: 'lab', state: 'ok', line: 'Connected', addresses: ['10.0.0.2'] }] }) }).networks[0]!;
  assert.deepEqual(howIs(n, true, false), { text: 'Connected · 10.0.0.2', bad: false });
  assert.deepEqual(howIs(n, true, true), { text: 'Connecting…', bad: false });
  assert.deepEqual(howIs(n, false, true), { text: 'Off', bad: false });
  assert.deepEqual(howIs({ ...n, state: 'waiting', line: 'Waits for approval' }, true, false), { text: 'Waits for approval', bad: true });
});
