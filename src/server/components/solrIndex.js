// Based on NEURONE implementation by Daniel Gacitúa
// https://github.com/NEURONE-IL/neurone

const DOCS_PER_PAGE = 10;

class SolrIndex {
  constructor({ host, port, core, timeoutMs }) {
    this.base = `http://${host}:${port}/solr/${encodeURIComponent(core)}/`;
    this.timeoutMs = timeoutMs;
  }

  async request(endpoint, params = {}, body) {
    const url = new URL(endpoint, this.base);
    url.search = new URLSearchParams({ ...params, wt: 'json' });

    const response = await fetch(url, {
      redirect: 'error',
      signal: AbortSignal.timeout(this.timeoutMs ?? (body === undefined ? 15000 : 60000)),
      ...(body === undefined ? {} : {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      })
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`Solr ${endpoint} returned HTTP ${response.status}`);
    }
    const result = await response.json();
    if (result.responseHeader?.status !== 0 || result.error || result.errors?.length) {
      throw new Error(`Solr ${endpoint} failed`);
    }
    return result;
  }

  ping() {
    return this.request('admin/ping');
  }

  addOne(docObj) {
    return this.addMany([docObj]);
  }

  addMany(docArray) {
    if (!Array.isArray(docArray)) throw new TypeError('Expected an array of documents');
    return this.request('update', { commit: true }, docArray);
  }

  deleteOne(docId) {
    // Match the literal ID, including any characters special to the query parser.
    return this.request('update', { commit: true }, {
      delete: { query: `{!term f=docId_s}${docId}` }
    });
  }

  deleteAll() {
    return this.request('update', { commit: true }, { delete: { query: 'id:*' } });
  }

  async search(queryString, pageStart = 1) {
    const { response, responseHeader, highlighting } = await this.request('select', {
      q: queryString,
      defType: 'dismax',
      qf: 'title_t^1.5 body_t^1 keywords_t^2',
      hl: 'on',
      // Solr 10 defaults to a different highlighter. Preserve the original snippets.
      'hl.method': 'original',
      'hl.q': queryString,
      'hl.fl': 'body_t',
      'hl.snippets': 3,
      'hl.simple.pre': '<em class="hl">',
      'hl.simple.post': '</em>',
      'hl.fragmenter': 'regex',
      'hl.regex.slop': 0.2,
      start: (pageStart - 1) * DOCS_PER_PAGE,
      rows: DOCS_PER_PAGE
    });

    const docs = response.docs.map(({ body_t, snippet_t, _root_, ...doc }, index) => ({
      ...doc,
      searchSnippet: highlighting?.[doc.id]?.body_t?.join(' ... ') || snippet_t,
      ranking: response.start + index + 1
    }));
    return { query: responseHeader.params.q, numFound: response.numFound, start: response.start, docs };
  }

  changeLocale(localeCode, addOperation) {
    const textField = {
      type: `text_${localeCode}`, indexed: true, stored: true, termVectors: true, termPositions: true
    };
    return this.request('schema', {}, {
      [addOperation ? 'add-field' : 'replace-field']: [
        { name: 'title_t', ...textField },
        { name: 'body_t', ...textField },
        { name: 'keywords_t', ...textField, multiValued: true },
        { name: 'relevant_s', type: 'string', indexed: false, stored: true, multiValued: true,
          termVectors: false, termPositions: false }
      ]
    });
  }
}

export default SolrIndex;
