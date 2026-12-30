import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import express from 'express';
import SolrIndex from '../../server/components/solrIndex.js';

async function listen(t, handler) {
  const server = createServer(handler).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  return server.address().port;
}

test('the same search route recovers from Solr errors and keeps the query intact', async t => {
  const query = 'C++ & C# ñ';
  const requests = [];
  const port = await listen(t, (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    requests.push(url);
    if (requests.length === 1) return res.writeHead(503).end('private upstream details');
    if (requests.length === 2) return res.end('not JSON');
    if (requests.length === 3) return req.socket.destroy();
    res.end(JSON.stringify({
      responseHeader: { status: 0, params: { q: url.searchParams.get('q') } },
      response: {
        start: 10, numFound: 12,
        docs: [
          { id: 'a', _root_: 'a', body_t: 'text', snippet_t: 'fallback' },
          { id: 'b', snippet_t: 'fallback' }
        ]
      },
      highlighting: { a: { body_t: ['one', 'two'] } }
    }));
  });

  // Constants are read when the route is imported. Never contact a configured core.
  process.env.SOLR_HOST = '127.0.0.1';
  process.env.SOLR_PORT = String(port);
  process.env.SOLR_CORE = 'sample';
  const router = (await import('../../server/routes/search.js')).default;
  const web = await listen(t, express().use('/v1/search', router));
  const search = () => fetch(`http://127.0.0.1:${web}/v1/search?q=${encodeURIComponent(query)}&p=2`,
    { signal: AbortSignal.timeout(5000) });

  for (const failure of ['503', 'invalid JSON', 'socket closed']) {
    const res = await search();
    assert.equal(res.status, 500, failure);
    const body = await res.json();
    assert.equal(body.statusCode, 500);
    assert.doesNotMatch(JSON.stringify(body), /private upstream details/);
  }
  const response = await search();
  assert.equal(response.status, 200);
  const { result } = await response.json();
  assert.deepEqual(result, {
    query, start: 10, numFound: 12,
    docs: [
      { id: 'a', ranking: 11, searchSnippet: 'one ... two' },
      { id: 'b', ranking: 12, searchSnippet: 'fallback' }
    ]
  });
  for (const url of requests) {
    assert.equal(url.pathname, '/solr/sample/select');
    for (const [key, value] of Object.entries({
      q: query, 'hl.q': query, 'hl.method': 'original', 'hl.snippets': '3',
      defType: 'dismax', qf: 'title_t^1.5 body_t^1 keywords_t^2', start: '10', rows: '10'
    })) assert.equal(url.searchParams.get(key), value, key);
  }
});

test('an unresponsive index times out', async t => {
  const port = await listen(t, () => {});
  const index = new SolrIndex({ host: '127.0.0.1', port, core: 'sample', timeoutMs: 100 });
  await assert.rejects(index.search('slow'), { name: 'TimeoutError' });
});

test('updates use JSON, commit changes and delete a single literal document ID', async t => {
  const writes = [];
  const port = await listen(t, async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    writes.push({ method: req.method, path: req.url, body: JSON.parse(body) });
    res.end(JSON.stringify({ responseHeader: { status: 0 } }));
  });
  const index = new SolrIndex({ host: '127.0.0.1', port, core: 'sample' });
  const doc = { docId_s: 'x*' };
  await index.addOne(doc);
  await index.addMany([doc, { docId_s: 'y' }]);
  await index.deleteOne(doc.docId_s);
  await index.deleteAll();
  assert.deepEqual(writes.map(w => w.body), [
    [doc], [doc, { docId_s: 'y' }], { delete: { query: '{!term f=docId_s}x*' } }, { delete: { query: 'id:*' } }
  ]);
  for (const write of writes) {
    assert.equal(write.method, 'POST');
    assert.equal(write.path, '/solr/sample/update?commit=true&wt=json');
  }
});
