// Run with node --experimental-vm-modules tests/regression/task-delete.mjs.
// Exercise the registered handler without opening a server or database connection.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { SourceTextModule, SyntheticModule } from 'node:vm';

const tasks = new Set(['A', 'B']);
const SearchTask = {
  deleteOne: ({ searchTaskId }) => ({ deletedCount: Number(tasks.delete(searchTaskId)) })
};
let remove;
const router = {
  get() {}, post() {},
  delete(path, handler) {
    assert.equal(path, '/:id');
    remove = handler;
  }
};
const mocks = {
  express: { default: { Router: () => router } },
  '../utils.js': { consoleLog: console.log, consoleError: console.error, shuffleArray: null, permute: null, roundRobinAllocation: null },
  '../models/SearchTask.js': { default: SearchTask },
  '../models/TaskRequest.js': { default: {} },
  '../models/ServerConfig.js': { default: {} }
};
const route = new SourceTextModule(await readFile(new URL('../../server/routes/tasks.js', import.meta.url), 'utf8'));
await route.link(name => new SyntheticModule(Object.keys(mocks[name]), function() {
  for (const [key, value] of Object.entries(mocks[name])) this.setExport(key, value);
}));
await route.evaluate();

for (const [id, deletedCount] of [['B', 1], ['missing', 0]]) {
  const response = {
    status(code) { this.code = code; return this; },
    send(body) { this.body = body; }
  };
  await remove({ params: { id } }, response);
  assert.equal(response.code, 200);
  assert.deepEqual(response.body, { deletedCount });
  assert.deepEqual([...tasks], ['A']);
}
console.log('OK DELETE /tasks/:id removes only B and preserves A for a missing ID (simulated model)');
