// Hold model writes open to verify the timing of the HTTP response.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { SourceTextModule, SyntheticModule } from 'node:vm';

for (const [file, path, model] of [
  ['keystrokes', '/', 'Keystroke'],
  ['mouseactions', '/buffer', 'MouseAction'],
  ['browserevents', '/buffer', 'BrowserEvent']
]) {
  test(file + ' acknowledges only confirmed batches', async () => {
    const handlers = new Map();
    const writes = [];
    const mocks = {
      express: { default: { Router: () => ({ post: (route, fn) => handlers.set(route, fn) }) } },
      '../utils.js': { consoleError() {} },
      ['../models/' + model + '.js']: { default: {
        create(event) {
          const write = Promise.withResolvers();
          writes.push({ event, ...write });
          return write.promise;
        }
      } }
    };
    const url = new URL('../../server/routes/' + file + '.js', import.meta.url);
    const mod = new SourceTextModule(await readFile(url, 'utf8'));
    await mod.link(key => new SyntheticModule(Object.keys(mocks[key]), function () {
      for (const [name, value] of Object.entries(mocks[key])) this.setExport(name, value);
    }));
    await mod.evaluate();

    const responses = [];
    const res = {
      status(code) { this.code = code; return this; },
      send(body) { responses.push({ code: this.code, body }); }
    };
    const send = handlers.get(path);
    const body = [{ i: 1 }, { i: 2 }];
    const before = Date.now();
    const pending = send({ body }, res);
    if (model === 'BrowserEvent') {
      assert.deepEqual(writes.map(w => w.event.i), [1, 2]);
      for (const { event } of writes) assert(event.serverTimestamp >= before && event.serverTimestamp <= Date.now());
    } else {
      assert.deepEqual(writes.map(w => w.event), body);
    }
    writes[1].resolve();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(responses.length, 0, 'Responded before the first write completed');
    writes[0].resolve();
    await pending;
    assert.deepEqual(responses.map(r => r.code), [200]);
    if (file === 'keystrokes') assert.deepEqual(responses[0].body.content, body);
    else assert.equal(responses[0].body.count, body.length);

    const failed = send({ body: [{ i: 3 }] }, res);
    writes[2].reject(new Error('fixture failure'));
    await failed;
    assert.deepEqual(responses.map(r => r.code), [200, 500]);
    assert(!JSON.stringify(responses[1]).includes('fixture failure'));
  });
}
