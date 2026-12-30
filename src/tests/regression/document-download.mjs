// From src/: node --experimental-test-module-mocks --test tests/regression/document-download.mjs
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { load } from 'cheerio';

test('preview and indexing keep the same searchable text and inert local HTML', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'leticia-download-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const documentPath = path.join(root, 'documents');
  const previewPath = path.join(root, 'preview');
  const documents = [], indexed = [];
  t.mock.module('../../server/constants.js', {
    exports: { documentPath, previewPath, solrHost: '127.0.0.1', solrPort: 0, solrCore: 'fixture' }
  });
  t.mock.module('../../server/models/Document.js', {
    exports: { default: { create: doc => documents.push(doc) } }
  });
  const { default: DocumentDownloader } = await import('../../server/components/documentDownloader.js');
  const downloader = new DocumentDownloader();
  downloader.index.addOne = doc => indexed.push(doc);

  const served = [];
  const server = createServer((req, res) => {
    served.push(req.url);
    if (req.url === '/style.css') return res.writeHead(302, { Location: '/local.css' }).end();
    if (req.url === '/local.css') return res.writeHead(200, { 'Content-Type': 'text/css' }).end('body { color: navy }');
    if (req.url !== '/index.html') return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html><html><head><meta charset="utf-8">
      <link rel="stylesheet" href="/style.css"></head><body>
      <p>Café &amp; té con <a href="/other" target="_blank">limón</a></p>
      <form method="post" action="/submit"><input id="query"><button type="submit">Enviar</button></form>
      <script>/* fixture */</script></body></html>`);
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.close(); server.closeAllConnections(); });
  const source = { docId: 'fixture', url: `http://127.0.0.1:${server.address().port}/index.html` };
  const preview = await downloader.previewDocument(source);
  assert.equal(documents.length, 0);
  assert.equal(indexed.length, 0);
  const doc = await downloader.indexDocument(source);
  assert.match(doc.body, /Café & té con limón/);
  assert.doesNotMatch(doc.body, /\/other|fixture/);
  assert.equal(preview.body, doc.body);
  assert.deepEqual(documents, [doc]);
  assert.equal(indexed.length, 1);
  assert.equal(indexed[0].body_t, doc.body);
  assert.equal(indexed[0].path_s, doc.path);
  assert.equal(served.filter(url => url === '/local.css').length, 2);
  assert(!served.includes('/other'));
  for (const item of [preview, doc]) {
    const file = path.join(root, path.relative('/assets', item.path));
    const $ = load(await readFile(file, 'utf8'));
    assert.equal($('a').text(), 'limón');
    assert.equal($('script, a[href], a[target], form[action], form[method], [type="submit"]').length, 0);
    assert.equal($('input[disabled], button[disabled]').length, 2);
    const css = path.resolve(path.dirname(file), $('link[rel="stylesheet"]').attr('href'));
    assert(css.startsWith(path.dirname(file) + path.sep));
    assert.match(await readFile(css, 'utf8'), /color: navy/);
  }
});
