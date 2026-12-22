// Optional browser companion. Playwright comes from an external validation image,
// never from the application dependency tree. All experimental writes are mocked.
import assert from 'node:assert/strict';
import { installRuntimeHelpers, assertResourceErrors } from './browser-runtime.mjs';
import { runUserFlow } from './user-flow-browser.mjs';
const { chromium } = await import(process.env.FLOW_TEST_PLAYWRIGHT_MODULE || '/workspace/node_modules/playwright/index.mjs');
const base = process.env.FLOW_TEST_BASE_URL || 'http://localhost:3000';
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const context = await browser.newContext();
await installRuntimeHelpers(context);
const page = await context.newPage();
const devtools = await context.newCDPSession(page);
const executionContexts = new Map();
devtools.on('Runtime.executionContextCreated', ({ context }) => executionContexts.set(context.id, context));
devtools.on('Runtime.executionContextDestroyed', ({ executionContextId }) => executionContexts.delete(executionContextId));
devtools.on('Runtime.executionContextsCleared', () => executionContexts.clear());
await devtools.send('Runtime.enable');
const errors = [], dialogs = [], writes = [], warnings = [], expectedSaveErrors = [], expectedSaveDialogs = [], resourceErrors = [];
let expectSaveFailure = false, failNextSnapshot = false;
page.on('console', async message => {
  if (message.type() === 'warning') warnings.push(message.text());
  if (message.type() === 'error') {
    const text = message.text();
    if (text.startsWith('Failed to load resource:')) resourceErrors.push(`${text} ${JSON.stringify(message.location())}`);
    else if (expectSaveFailure && /Error while saving UserData|status code 503/.test(text)) expectedSaveErrors.push(text);
    else {
      const expected = expectSaveFailure;
      const details = await Promise.all(message.args().map(arg => arg.evaluate(value => ({ status: value?.response?.status, url: value?.config?.url })).catch(() => ({}))));
      if (expected && details.some(value => value.status === 503 && value.url?.includes('/userdata/'))) expectedSaveErrors.push(text);
      else errors.push(text);
    }
  }
});
page.on('pageerror', e => errors.push(e.message));
page.on('dialog', async dialog => {
  if (expectSaveFailure && dialog.message().includes('[Code 462-SAVE]')) expectedSaveDialogs.push(dialog.message());
  else dialogs.push(dialog.message());
  await dialog.dismiss();
});
const flow = await context.request.get(`${base}/v1/flows/flow1`).then(r => r.json());
const tasks = await context.request.get(`${base}/v1/tasks`).then(r => r.json());
assert(Array.isArray(tasks) && tasks.length >= 2);
const assigned = tasks.slice(0, 2).reverse();
let shuffles = 0, releaseSnapshot;
let pendingSnapshot = new Promise(resolve => { releaseSnapshot = resolve; });
let latestSnapshot;
await context.route('**/v1/**', async route => {
  const request = route.request(), path = new URL(request.url()).pathname;
  if (path === '/v1/tasks/shuffle') {
    shuffles++;
    return route.fulfill({ json: assigned });
  }
  if (request.method() !== 'GET') {
    assert.equal(request.method(), 'POST', 'Unexpected mutation method');
    const body = request.postDataJSON();
    writes.push({ path, body });
    if (path.startsWith('/v1/userdata/')) {
      if (failNextSnapshot) {
        failNextSnapshot = false;
        return route.fulfill({ status: 503, json: { message: 'Expected regression save failure' } });
      }
      await pendingSnapshot;
      latestSnapshot = body;
    }
    return route.fulfill({ json: { message: 'Flow regression controlled IO', status: 'OK' } });
  }
  return route.continue();
});
await context.addInitScript(({ flow }) => {
  // Wrapping addEventListener inside the sandbox would run the test's
  // callbacks in the article's blocked script context instead of the SPA.
  if (window !== window.top) return;
  if (!localStorage.getItem('flow-regression-seeded')) {
    const user = { username: 'flow-browser-fixture', roles: ['ROLE_USER'] };
    localStorage.setItem('leticia-user', JSON.stringify(user));
    localStorage.setItem('leticia-vuex', JSON.stringify({
      auth: { user, status: { loggedIn: true } }, sessionFlow: flow,
      stageIndex: null, flowIndex: flow.stages.findIndex(s => s.path === '/challenge'),
      tasks: [], stages: [], bookmarkList: [], currentRoute: {},
      timerTime: 600, timerDuration: 600000, timerStatus: 'paused'
    }));
    localStorage.setItem('flow-regression-seeded', '1');
  }
  const intervals = new Map(), handlers = new Map();
  const originalSet = window.setInterval, originalClear = window.clearInterval;
  window.setInterval = function(fn, ms, ...args) {
    const id = originalSet(fn, ms, ...args); intervals.set(id, ms); return id;
  };
  window.clearInterval = function(id) { intervals.delete(id); return originalClear(id); };
  const add = window.addEventListener, remove = window.removeEventListener;
  window.addEventListener = function(type, fn, ...args) {
    if (!handlers.has(type)) handlers.set(type, new Set()); handlers.get(type).add(fn);
    return add.call(this, type, fn, ...args);
  };
  window.removeEventListener = function(type, fn, ...args) {
    handlers.get(type)?.delete(fn); return remove.call(this, type, fn, ...args);
  };
  window.flowTestCounts = () => ({ buffers: [...intervals.values()].filter(ms => ms === 15000).length,
    trackers: ['mousemove', 'click', 'scroll'].map(type => handlers.get(type)?.size || 0) });
}, { flow });
async function navigate(path) {
  await page.evaluate(async path => { await window.flowTestRuntime.globals().$router.push(path); }, path);
}
async function state() { return page.evaluate(() => JSON.parse(JSON.stringify(window.flowTestRuntime.globals().$store.state))); }
async function settled() { await page.waitForTimeout(150); }
const trackerTypes = ['mousemove', 'click', 'scroll'];
async function iframeTrackers(objectId) {
  const { listeners } = await devtools.send('DOMDebugger.getEventListeners', { objectId });
  return trackerTypes.map(type => listeners.filter(listener => listener.type === type).length);
}

try {
  await page.goto(`${base}/challenge`);
  await page.waitForFunction(() => window.flowTestRuntime?.app()?.config.globalProperties.$store.state.stageIndex === 0);
  assert.equal(new URL(page.url()).pathname, '/challenge', 'Navigation preceded initial snapshot');
  assert.equal(writes.filter(w => w.path.startsWith('/v1/userdata/')).length, 1);
  releaseSnapshot(); pendingSnapshot = Promise.resolve();
  await page.waitForURL('**/ready?task=*');
  assert.equal(shuffles, 1);
  const initial = await state(), order = initial.tasks.map(t => t.searchTaskId);
  assert.deepEqual(order, assigned.map(t => t.searchTaskId));
  assert.equal(latestSnapshot.state.stageIndex, 0);
  console.log('OK Browser: assignment snapshot precedes navigation; actual native Vue 3 mounted');

  await page.reload(); await page.waitForURL('**/ready?task=*');
  for (let i = 0; i < 3; i++) {
    await navigate('/user-hub');
    await page.locator('#leticia-content .btn-success').click();
    await page.waitForURL('**/ready?task=*');
  }
  assert.equal(shuffles, 1); assert.deepEqual((await state()).tasks.map(t => t.searchTaskId), order);
  // A failed write must roll back and leave the current route/snapshot intact.
  expectSaveFailure = true; failNextSnapshot = true;
  const savedBeforeFailure = JSON.parse(JSON.stringify(latestSnapshot));
  await page.locator('#leticia-content .btn-success').click();
  await page.waitForFunction(() => window.flowTestRuntime.globals().$store.state.stageIndex === 0);
  await settled();
  assert.equal(expectedSaveDialogs.length, 1); assert(expectedSaveErrors.length >= 1);
  assert.equal(new URL(page.url()).pathname, '/ready'); assert.deepEqual(latestSnapshot, savedBeforeFailure);
  expectSaveFailure = false;
  const beforeAdvance = writes.filter(w => w.path.startsWith('/v1/userdata/')).length;
  pendingSnapshot = new Promise(resolve => { releaseSnapshot = resolve; });
  await page.locator('#leticia-content .btn-success').dblclick(); await settled();
  assert.equal(new URL(page.url()).pathname, '/ready'); assert.equal((await state()).stageIndex, 1);
  assert.equal(writes.filter(w => w.path.startsWith('/v1/userdata/')).length, beforeAdvance + 1);
  releaseSnapshot(); pendingSnapshot = Promise.resolve();
  await page.waitForURL('**/description?task=*'); await settled();
  console.log('OK Browser: failed save rolls back without navigation; pending save prevents double advance');
  assert.equal((await state()).stageIndex, 1);
  assert.equal(latestSnapshot.state.stageIndex, 1);
  console.log('OK Browser: reload/reentry keeps task order and index 0; one click advances once');

  const timer = await page.evaluate(() => {
    const a = window.flowTestRuntime.root();
    const nav = window.flowTestRuntime.component('navbar');
    window.flowTestTimer = nav.timer;
    return a.$store.state.timerTime;
  });
  const task = order[0];
  const search = `/search?task=${encodeURIComponent(task)}&q=javascript&p=1`;
  await navigate(search); await page.locator('.result-title').first().waitFor();
  const counts = await page.evaluate(() => window.flowTestCounts());
  assert.equal(counts.buffers, 1);
  const iframeRealms = new Set();
  for (let i = 0; i < 3; i++) {
    const before = writes.length;
    const href = await page.locator('.result-title').first().getAttribute('href');
    const docId = new URL(href, base).searchParams.get('id');
    await page.locator('.result-title').first().click(); await page.waitForURL('**/page?id=*');
    await page.locator('#page-iframe').waitFor();
    await page.frameLocator('#page-iframe').locator('body').waitFor();
    const frame = await page.locator('#page-iframe').elementHandle().then(element => element.contentFrame());
    assert(frame, 'Missing attached document frame');
    await frame.waitForLoadState('load');
    const frameLayout = await page.locator('#page-iframe').evaluate(element => ({
      height: element.getBoundingClientRect().height,
      available: window.innerHeight - document.querySelector('nav.navbar').getBoundingClientRect().height
    }));
    assert(frameLayout.height >= frameLayout.available - 20, 'Document iframe lost the full-height layout');
    await settled();
    // Resolve window in the iframe's own realm. Inspecting the parent's
    // contentWindow WindowProxy does not reveal these native listeners.
    const { frameTree } = await devtools.send('Page.getFrameTree');
    const iframe = frameTree.childFrames.find(child => child.frame.url === frame.url());
    const realm = [...executionContexts.values()].find(c =>
      c.auxData?.frameId === iframe?.frame.id && c.auxData?.isDefault);
    assert(realm, 'Missing iframe execution context');
    iframeRealms.add(realm.id);
    assert.equal([...iframeRealms].filter(id => executionContexts.has(id)).length, 1, 'Previous iframe realm survived');
    const { result, exceptionDetails } = await devtools.send('Runtime.evaluate', {
      expression: 'window', contextId: realm.id, objectGroup: 'flow-test-iframe-trackers'
    });
    assert.equal(exceptionDetails, undefined);
    assert.deepEqual(await iframeTrackers(result.objectId), [1, 1, 1], `Iframe trackers in cycle ${i + 1}`);
    if (i === 0) {
      // Positive control: this measurement must detect an extra real listener.
      await page.evaluate(() => {
        window.flowTestIframeProbe = () => {};
        document.getElementById('page-iframe').contentWindow.addEventListener('click', window.flowTestIframeProbe);
      });
      assert.deepEqual(await iframeTrackers(result.objectId), [1, 2, 1], 'Iframe duplicate-listener control');
      await page.evaluate(() => {
        document.getElementById('page-iframe').contentWindow.removeEventListener('click', window.flowTestIframeProbe);
        delete window.flowTestIframeProbe;
      });
      assert.deepEqual(await iframeTrackers(result.objectId), [1, 1, 1]);
    }
    const current = await state(); assert.equal(current.lastVisitedDoc.docId_s, docId);
    const iframeSrc = await page.locator('#page-iframe').getAttribute('src');
    assert(iframeSrc.endsWith(current.lastVisitedDoc.path_s));
    assert.equal(await page.evaluate(() => Object.keys(window.flowTestRuntime.globals().$router.currentRoute.value.params).length), 0);
    const enter = writes.slice(before).filter(w => w.body.type === 'PageEnter');
    assert.equal(enter.length, 1); assert.equal(enter[0].body.url, new URL(page.url()).pathname + new URL(page.url()).search);
    const click = writes.slice(before).filter(w => w.body.type === 'SearchResultClick');
    assert.equal(click.length, 1); assert(click[0].body.url.includes('/search?'));
    const exits = writes.slice(before).filter(w => w.body.type === 'PageExit');
    assert.equal(exits.length, 1); assert.equal(exits[0].body.url, search);
    await page.goBack(); await page.locator('.result-title').first().waitFor(); await settled();
    assert.deepEqual(await page.evaluate(() => window.flowTestCounts()), counts);
    // Removing the iframe destroys its realm, so the old native target can no
    // longer be inspected. Assert actual context disposal instead of claiming
    // a listener count on a dead Window or on its parent-side WindowProxy.
    assert.equal([...iframeRealms].filter(id => executionContexts.has(id)).length, 0, `Live iframe realms after cycle ${i + 1}`);
    const afterBack = await devtools.send('Page.getFrameTree');
    assert.equal(afterBack.frameTree.childFrames?.length || 0, 0);
    console.log(`OK Browser: iframe cycle ${i + 1}: native mousemove/click/scroll = 1/1/1; after back no live iframe realm`);
  }
  const afterTimer = await page.evaluate(() => {
    const a = window.flowTestRuntime.root(), nav = window.flowTestRuntime.component('navbar');
    return { same: nav.timer === window.flowTestTimer, remaining: a.$store.state.timerTime };
  });
  assert(afterTimer.same); assert(afterTimer.remaining <= timer && afterTimer.remaining > timer - 30);
  console.log('OK Browser: three Search/document/back cycles; correct id/URL; one click/enter/exit; stable trackers and timer');

  await page.locator('.result-title').first().click(); await page.waitForURL('**/page?id=*');
  const selected = (await state()).lastVisitedDoc;
  await page.reload(); await page.locator('#page-iframe').waitFor();
  assert.equal(new URL(page.url()).searchParams.get('id'), selected.docId_s);
  assert((await page.locator('#page-iframe').getAttribute('src')).endsWith(selected.path_s));
  console.log('OK Browser: document reload restores the matching persisted selection');

  await navigate('/page?id=regression-mismatch');
  assert.equal(await page.locator('#page-iframe').count(), 0);
  assert.equal(await page.evaluate(() => window.flowTestCounts().buffers), 0);
  assert.equal((await state()).lastVisitedDoc.docId_s === 'regression-mismatch', false);
  await page.reload(); await settled(); assert.equal(await page.locator('#page-iframe').count(), 0);
  console.log('OK Browser: mismatch/reload fails visibly without displaying another document');

  // Count requests separately from intentional submissions, including browser history.
  const searchGets = [];
  const captureSearch = request => {
    const url = new URL(request.url());
    if (url.pathname === '/v1/search') searchGets.push([url.searchParams.get('q'), url.searchParams.get('p')]);
  };
  const searchStart = writes.length;
  page.on('request', captureSearch);
  await navigate(`/search?task=${task}`);
  const input = page.locator('#query-box');
  await input.fill('javascript');
  await input.press('Enter');
  await page.locator('#serp-results').waitFor();
  await page.locator('#serp-search .btn-success').click();
  await settled();
  assert.deepEqual(searchGets, [['javascript', '1']]);
  await navigate(`/search?task=${task}&q=javascript&p=2`);
  await page.locator('#serp-empty').waitFor();
  await input.fill('event');
  await input.press('Enter');
  await page.locator('#serp-results').waitFor();
  await page.goBack();
  await page.locator('#serp-empty').waitFor();
  assert.equal(await input.inputValue(), 'javascript');
  await page.goForward();
  await page.locator('#serp-results').waitFor();
  assert.equal(await input.inputValue(), 'event');
  // Check URL serialization independently of Solr's query syntax.
  const special = 'C++ & C#';
  await page.route('**/v1/search?**', route => route.fulfill({ json: { result: { numFound: 0, docs: [] } } }), { times: 1 });
  await input.fill(special);
  await input.press('Enter');
  await page.locator('#serp-empty').waitFor();
  await settled();
  page.off('request', captureSearch);
  assert.deepEqual(searchGets, [
    ['javascript', '1'], ['javascript', '2'], ['event', '1'], ['javascript', '2'], ['event', '1'], [special, '1']
  ]);
  assert.deepEqual(writes.slice(searchStart).filter(w => w.body.type === 'SearchQuery')
    .map(w => w.body.details.query), ['javascript', 'javascript', 'event', special]);

  // Hold a real Axios request in Chromium while a second search supersedes it.
  let releaseSearch;
  const held = new Promise(resolve => { releaseSearch = resolve; });
  await page.route('**/v1/search?**', async route => {
    await held;
    await route.fulfill({ json: { result: { numFound: 0, docs: [] } } });
  }, { times: 1 });
  const pending = page.waitForRequest('**/v1/search?**');
  await input.fill('event');
  await input.press('Enter');
  const first = await pending;
  assert.equal(new URL(first.url()).searchParams.get('q'), 'event');
  const cancelled = page.waitForEvent('requestfailed', request => request === first);
  try {
    await input.fill('keydown');
    await input.press('Enter');
    await page.locator('#serp-results').waitFor();
  } finally {
    releaseSearch();
  }
  assert.match((await cancelled).failure().errorText, /ABORTED/);
  assert.equal(await input.inputValue(), 'keydown');
  assert.equal(await page.locator('#serp-results').isVisible(), true);
  console.log('OK Browser: Axios aborts the previous request and keeps the latest results');
  await navigate('/page?id=regression-mismatch');
  console.log('OK Browser: one GET per confirmed search change, one action per submit, correct back/forward');

  // Temporary routes mount both real Search templates in the existing app.
  // Isolate the extended leaf from its challenge coordinator and intercept only
  // its outgoing navigation. The browser back checks above use the real routes.
  const paginationGets = [];
  let pageOneResult;
  await page.route('**/v1/search?**', async route => {
    const url = new URL(route.request().url());
    const pageNumber = Number(url.searchParams.get('p'));
    paginationGets.push([url.searchParams.get('q'), pageNumber]);
    const response = await route.fetch();
    const data = await response.json();
    if (pageNumber === 1) pageOneResult = data.result;
    if (pageNumber === 2) data.result = { ...data.result, numFound: 25, docs: pageOneResult.docs.slice(0, 1) };
    return route.fulfill({ response, json: data });
  });
  const clickPolicies = await page.evaluate(async () => {
    const runtime = window.flowTestRuntime, root = runtime.root();
    const router = runtime.globals().$router, push = router.push.bind(router);
    const returnRoute = router.currentRoute.value.fullPath;
    const cases = [
      { name: 'normal', type: 'click', button: 0 },
      { name: 'Ctrl', type: 'click', button: 0, ctrlKey: true },
      { name: 'Cmd', type: 'click', button: 0, metaKey: true },
      { name: 'Shift', type: 'click', button: 0, shiftKey: true },
      { name: 'middle', type: 'auxclick', button: 1 }
    ];
    const results = [], searchChecks = [];
    const doc = root.$store.state.lastVisitedDoc;
    const href = router.resolve({ name: 'page', query: { id: doc.docId_s } }).href;
    const reference = document.createElement('a');
    reference.href = href;
    for (const path of ['/search', '/extended-challenge/search']) {
      const fixturePath = '/__flow-regression/search';
      const config = router.getRoutes().find(record => record.path === path);
      const removeRoute = router.addRoute({ path: fixturePath, component: config.components.default });
      let requestedPage;
      router.push = async location => {
        const resolved = router.resolve(location);
        if (resolved.path === '/page') {
          requestedPage = resolved.href;
          return;
        }
        if (resolved.path === path) return push({ path: fixturePath, query: resolved.query });
        return push(location);
      };
      try {
        await push({ path: fixturePath, query: { q: 'javascript', p: '1' } });
        await root.$nextTick();
        const search = runtime.component('search');
        const actions = [];
        search.sender.sendGenericAction = async action => { actions.push(action); return { data: {} }; };

        // Real search on each retained template. The corpus has five hits,
        // so expose page two with a test-only total to exercise pagination.
        const waitForSearch = async () => {
          const until = Date.now() + 5000;
          while (search.serpStatus === 'loading' && Date.now() < until) await new Promise(resolve => setTimeout(resolve, 20));
          if (search.serpStatus === 'loading') throw new Error(`Search did not settle: ${path}`);
          await root.$nextTick();
        };
        await waitForSearch();
        const found = { total: search.numResults, rendered: search.$el.querySelectorAll('.result-title').length };
        search.numResults = 25; await root.$nextTick();
        const second = [...search.$el.querySelectorAll('.pagination button')].find(button => button.textContent.trim() === '2');
        if (!second) throw new Error(`Missing pagination control: ${path}`);
        search.query = 'unsubmitted draft';
        second.click();
        const until = Date.now() + 5000;
        while (Number(router.currentRoute.value.query.p) !== 2 && Date.now() < until) {
          await new Promise(resolve => setTimeout(resolve, 20));
        }
        await waitForSearch();
        const current = search.$el.querySelector('.pagination .active .visually-hidden');
        const pageTwo = { path, ...found, page: Number(router.currentRoute.value.query.p),
          accessibleName: current?.parentElement.textContent.trim().replace(/\s+/g, ' '),
          controls: current?.parentElement.getAttribute('aria-controls'),
          paginationActions: actions.filter(a => a.type === 'Pagination').length };

        const removeGuard = router.beforeEach(to => (to.path === fixturePath && Number(to.query.p) === 3) ? false : undefined);
        try {
          const third = [...search.$el.querySelectorAll('.pagination button')].find(button => button.textContent.trim() === '3');
          if (!third) throw new Error(`Missing second-page pagination controls: ${path}`);
          third.click();
          const deadline = Date.now() + 5000;
          while (search.paginationNavigation && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20));
          pageTwo.cancelled = { routePage: Number(router.currentRoute.value.query.p), selected: search.currentPage,
            actions: actions.filter(a => a.type === 'Pagination' && a.details.page === 3).length };
        } finally {
          removeGuard();
        }
        searchChecks.push(pageTwo);

        // Start the click-policy checks on a fresh Search view.
        await push(returnRoute);
        await push(fixturePath);
        await root.$nextTick();
        const vm = runtime.component('search'), container = vm.$el;
        vm.sender.sendGenericAction = async action => { actions.push(action); return { data: {} }; };
        vm.searchResults = [doc]; vm.serpStatus = 'results'; vm.displayFullSearch = false;
        await root.$nextTick();
        const link = container.querySelector('.result-title');
        let referenceLogs, referencePage;
        reference.onclick = event => {
          referenceLogs++;
          if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.defaultPrevented || event.button !== 0) return;
          event.preventDefault();
          referencePage = href;
        };
        reference.onauxclick = event => event.preventDefault();
        for (const click of cases) {
          referenceLogs = 0; referencePage = null;
          const priorEvent = new MouseEvent(click.type, { ...click, bubbles: true, cancelable: true });
          let referencePrevented;
          reference.addEventListener(click.type, event => {
            referencePrevented = event.defaultPrevented;
            event.preventDefault();
          }, { once: true });
          reference.dispatchEvent(priorEvent);
          results.push({ path, variant: 'previous', click: click.name, spa: referencePage === href, prevented: referencePrevented, logs: referenceLogs });

          actions.length = 0; requestedPage = null;
          const event = new MouseEvent(click.type, { ...click, bubbles: true, cancelable: true });
          // Let the component handle the click, then prevent native navigation
          // for modified clicks without changing the observed cancellation.
          let prevented;
          const suppressNativeNavigation = event => { prevented = event.defaultPrevented; event.preventDefault(); };
          container.addEventListener(click.type, suppressNativeNavigation, { once: true });
          link.dispatchEvent(event);
          container.removeEventListener(click.type, suppressNativeNavigation);
          await root.$nextTick();
          results.push({ path, variant: 'current', click: click.name, spa: requestedPage === href, prevented: prevented ?? event.defaultPrevented, logs: actions.length });
        }
      } finally {
        router.push = push;
        await push(returnRoute);
        removeRoute();
      }
    }
    return { results, searchChecks };
  });
  await page.unroute('**/v1/search?**');
  assert.deepEqual(paginationGets, [
    ['javascript', 1], ['javascript', 2], ['javascript', 1], ['javascript', 2]
  ]);
  for (const search of clickPolicies.searchChecks) {
    assert.deepEqual({ total: search.total, rendered: search.rendered, page: search.page, paginationActions: search.paginationActions }, { total: 5, rendered: 5, page: 2, paginationActions: 1 }, search.path);
    assert.equal(search.accessibleName, '2 (current page)', search.path);
    assert.equal(search.controls, 'serp-results', search.path);
    assert.deepEqual(search.cancelled, { routePage: 2, selected: 2, actions: 1 }, search.path);
  }
  for (const current of clickPolicies.results.filter(r => r.variant === 'current')) {
    const previous = clickPolicies.results.find(r => r.variant === 'previous' && r.path === current.path && r.click === current.click);
    const policy = ({ spa, prevented, logs }) => ({ spa, prevented, logs });
    assert.deepEqual(policy(current), policy(previous), `${current.path}: ${current.click} changed navigation policy`);
    assert.deepEqual(policy(current), current.click === 'normal'
      ? { spa: true, prevented: true, logs: 1 }
      : current.click === 'middle' ? { spa: false, prevented: true, logs: 0 }
      : { spa: false, prevented: false, logs: 1 });
  }
  console.log('OK Browser: both Search templates render five results, paginate with one GET/action, and restore the accessible current page after cancellation');
  console.log('OK Browser: both Search templates preserve normal/Ctrl/Cmd/Shift/middle click policy against previous BLink/Router 3');

  // Verify the font files actually load from each offline MDN snapshot.
  await devtools.send('Network.enable');
  await devtools.send('Network.setCacheDisabled', { cacheDisabled: true });
  await navigate(search);
  const fonts = [];
  const captureFont = response => {
    if (response.request().resourceType() === 'font') fonts.push(response);
  };
  page.on('response', captureFont);
  for (const id of ['doc01', 'doc02', 'doc03', 'doc04', 'doc05']) {
    fonts.length = 0;
    const visitStart = writes.length;
    await page.locator(`.result-title[href$="id=${id}"]`).click();
    await checkOfflineLink(id);
    const loaded = await page.frameLocator('#page-iframe').locator('h1').evaluate(async heading => {
      const faces = heading.ownerDocument.fonts;
      const families = await Promise.all(['Inter', 'JetBrains Mono'].map(async family => {
        const matches = await faces.load(`16px "${family}"`, 'A');
        return matches.length > 0 && matches.every(face => face.status === 'loaded');
      }));
      await faces.ready;
      return families;
    });
    assert.deepEqual(loaded, [true, true], `Missing Inter or JetBrains Mono in ${id}`);
    assert(fonts.length >= 2, `Missing font requests in ${id}`);
    for (const response of fonts) {
      assert.equal(response.status(), 200, response.url());
      assert(response.url().startsWith(new URL(`/assets/documents/${id}/`, base).href), response.url());
    }
    await page.goBack();
    await page.locator('#serp-results').waitFor();
    const clicks = writes.slice(visitStart).filter(w => w.path === '/v1/mouseactions/buffer')
      .flatMap(w => w.body).filter(event => event.source === 'Page' && event.type === 'MouseClick');
    assert.equal(clicks.length, 1, `Expected one click on leaving ${id}`);
    assert.equal(new URL(clicks[0].url).searchParams.get('id'), id);
  }
  page.off('response', captureFont);
  console.log('OK Browser: clicks on all five offline articles keep the sandbox and document intact');
  console.log('OK Browser: all five MDN documents load Inter and JetBrains Mono locally without cache');

  await navigate('/typing');
  assert.match(await page.locator('.progress').innerText(), /0%\s*completed/);
  await page.locator('#leticia-content input').fill(await page.locator('#sample-text').innerText());
  await page.locator('#leticia-content .btn-primary').click();
  assert.match(await page.locator('.progress').innerText(), /33%\s*completed/);
  assert.equal(await page.evaluate(() => window.flowTestRuntime.component('typing-test').sampleIndex), 1);
  console.log('OK Browser: TypingTest translated progress updates with real input and Next control');

  await runUserFlow(browser, base, flow, tasks);
  assertResourceErrors(resourceErrors, true);
  assert.equal(errors.length, 0, [...new Set(errors.map(e => e.split('\n')[0]))].join('; ')); assert.deepEqual(dialogs, []);
  console.log('Browser warnings:', JSON.stringify([...new Set(warnings)]));
  console.log('Resource console messages:', JSON.stringify([...new Set(resourceErrors)]));
  console.log(`Flow browser checks passed. ${writes.length} intercepted POSTs; zero server writes; shuffle mocked (${shuffles}).`);
} finally {
  if (errors.length) console.error('Browser errors:', JSON.stringify([...new Set(errors.map(e => e.split('\n')[0]))]));
  await context.close(); await browser.close();
}

async function checkOfflineLink(id) {
  const iframe = page.locator('#page-iframe');
  assert.equal(await iframe.getAttribute('sandbox'), 'allow-same-origin');
  await page.waitForFunction(() => {
    const doc = document.querySelector('#page-iframe')?.contentDocument;
    return doc?.readyState === 'complete' && !!doc.querySelector('h1');
  });
  // Inspect from the parent before Playwright injects helpers into the sandbox.
  const target = await iframe.evaluate(frame => {
    const doc = frame.contentDocument;
    if (doc.querySelector('a[href], area[href], [onclick], script')) throw new Error('Active content in viewer');
    const link = [...doc.querySelectorAll('main p a')].find(a => a.getClientRects().length && a.innerText.trim());
    if (!link) throw new Error('Missing article link text');
    link.scrollIntoView({ block: 'center', behavior: 'instant' });
    const rect = link.getClientRects()[0], outer = frame.getBoundingClientRect();
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    if (!link.contains(doc.elementFromPoint(x, y))) throw new Error('Link text is covered');
    return { x: x + outer.left, y: y + outer.top, url: doc.URL };
  });
  assert(new URL(target.url).pathname.startsWith(`/assets/documents/${id}/`));
  await page.mouse.click(target.x, target.y);
  await settled();
  assert.equal(await iframe.evaluate(frame => frame.contentDocument.URL), target.url);
  assert.equal(new URL(page.url()).searchParams.get('id'), id);

  const scroll = page.waitForRequest(request => {
    if (!request.url().endsWith('/v1/scrollactions') || request.method() !== 'POST') return false;
    const event = request.postDataJSON();
    return event.source === 'Page' && event.url === `/page?id=${id}` && event.y_scr === 300;
  }, { timeout: 5000 });
  await iframe.evaluate(frame => frame.contentWindow.scrollTo({ left: 0, top: 300, behavior: 'instant' }));
  assert.equal((await scroll).postDataJSON().x_scr, 0);
}
