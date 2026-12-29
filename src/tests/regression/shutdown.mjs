import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createShutdown } from '../../server/shutdown.js';

test('both listeners drain before either database closes, even on repeated shutdown', async () => {
  const callbacks = [];
  const closed = [];
  const servers = [0, 1].map(() => ({ close: callback => callbacks.push(callback) }));
  const connections = ['data', 'user'].map(name => ({ close: async () => closed.push(name) }));
  const stop = createShutdown(servers, connections);
  const pending = stop();
  assert.equal(stop(), pending);
  assert.equal(callbacks.length, 2);
  callbacks[1]();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(closed, []);
  callbacks[0]();
  await pending;
  assert.deepEqual(closed, ['data', 'user']);
});

test('one HTTP listener, database failure reported after both close attempts', async () => {
  let closed = false;
  const stop = createShutdown([{ close: done => done() }], [
    { close: async () => { throw new Error('fixture'); } },
    { close: async () => { closed = true; } }
  ]);
  await assert.rejects(stop(), /shutdown failed/);
  assert(closed);
});
