import assert from 'node:assert/strict';
import { installRuntimeHelpers, assertResourceErrors } from './browser-runtime.mjs';

// A separate, fresh browser user journey. Identity cookies and all mutations are
// fixtures; forms, rules, search, documents, controls and router run the real build.
export async function runUserFlow(browser, base, flow, tasks) {
  const userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
  const context = await browser.newContext({ userAgent });
  await installRuntimeHelpers(context);
  const page = await context.newPage();
  const errors = [], warnings = [], dialogs = [], writes = [], resourceErrors = [];
  const user = { username: 'flow-user-fixture', email: 'regression-flow@leticia.invalid', roles: ['ROLE_USER'], accessToken: 'fixture-token' };
  const assigned = tasks.slice(0, 2).reverse();
  let shuffles = 0, persisted;
  page.on('pageerror', e => errors.push(`${page.url()} ${e.stack || e.message}`));
  page.on('console', message => {
    if (message.type() === 'warning') warnings.push(message.text());
    if (message.type() === 'error') {
      if (message.text().startsWith('Failed to load resource:')) resourceErrors.push(`${message.text()} ${JSON.stringify(message.location())}`);
      else errors.push(`${page.url()} ${message.text()} ${JSON.stringify(message.location())}`);
    }
  });
  page.on('dialog', async dialog => { dialogs.push(dialog.message()); await dialog.dismiss(); });
  await context.route('**/v1/**', async route => {
    const request = route.request(), path = new URL(request.url()).pathname;
    if (path === '/v1/tasks/shuffle') { shuffles++; return route.fulfill({ json: assigned }); }
    if (request.method() === 'GET') return route.continue();
    assert.equal(request.method(), 'POST');
    const body = request.postDataJSON(); writes.push({ path, body });
    if (path === '/v1/auth/login') {
      assert.equal(request.url(), new URL('/v1/auth/login', base).href);
      assert.equal(body.email, user.email);
      assert.equal(body.password, 'fixture-password');
      await context.addCookies(Object.entries({ jwt: user, userdata: {}, sessionflow: flow }).map(([name, value]) => ({
        name, value: encodeURIComponent(JSON.stringify(value)), url: base
      })));
      return route.fulfill({ status: 201, json: { message: 'User Logged In Successfully!', email: user.email } });
    }
    if (path.startsWith('/v1/userdata/')) persisted = body;
    return route.fulfill({ json: { message: 'User-flow fixture accepted', status: 'OK' } });
  });
  await context.addInitScript(() => {
    // Record what the new document actually found on disk, before Vue mounts.
    window.savedSeconds = JSON.parse(localStorage.getItem('leticia-vuex') || 'null')?.timerTime;
    const active = new Map(), peaks = { timer: 0, buffer: 0 }, start = window.setInterval, stop = window.clearInterval;
    window.setInterval = (fn, ms, ...args) => {
      const id = start(fn, ms, ...args); active.set(id, ms);
      if (ms === 1000) window.flowClockStartedAt ??= performance.now();
      peaks.timer = Math.max(peaks.timer, [...active.values()].filter(value => value === 1000).length);
      peaks.buffer = Math.max(peaks.buffer, [...active.values()].filter(value => value === 15000).length);
      return id;
    };
    window.clearInterval = id => { active.delete(id); return stop(id); };
    window.flowUserIntervals = () => [...active.values()];
    window.flowUserPeaks = () => ({ ...peaks });
  });
  const state = () => page.evaluate(() => JSON.parse(JSON.stringify(window.flowTestRuntime.globals().$store.state)));
  const navigate = path => page.evaluate(path => window.flowTestRuntime.globals().$router.push(path), path);
  const expectPath = path => page.waitForURL(url => url.pathname === path);
  const postCount = path => writes.filter(w => w.path === path).length;
  const capture = name => process.env.FLOW_TEST_ARTIFACT_DIR
    ? page.screenshot({ path: `${process.env.FLOW_TEST_ARTIFACT_DIR}/${name}.png`, fullPage: true })
    : Promise.resolve();
  async function reloadTimedStage(path) {
    const before = await state();
    const snapshots = postCount('/v1/userdata/' + user.username);
    await page.reload();
    await expectPath(path);
    await page.locator('#leticia-content').waitFor();
    const saved = await page.evaluate(() => window.savedSeconds);
    assert(saved > 0 && saved <= before.timerTime);
    await page.waitForFunction(seconds => {
      const s = window.flowTestRuntime.globals().$store.state;
      return s.timerStatus === 'running' && s.timerTime < seconds;
    }, saved, { timeout: 5000 });
    // The document iframe can keep page.reload() waiting while the clock runs.
    const { after, elapsedMs } = await page.evaluate(() => ({
      after: JSON.parse(JSON.stringify(window.flowTestRuntime.globals().$store.state)),
      elapsedMs: performance.now() - window.flowClockStartedAt
    }));
    assert(saved - after.timerTime <= Math.ceil(elapsedMs / 1000),
      `Clock advanced ${saved - after.timerTime}s in ${elapsedMs}ms on ${path}`);
    assert.equal(after.timerDuration, before.timerDuration);
    // An empty login snapshot omits these keys. Vuex supplies defaults on reload.
    assert.deepEqual(after.bookmarkList, before.bookmarkList ?? []);
    assert.deepEqual(after.currentTask, before.currentTask ?? null);
    for (const key of ['flowIndex', 'stageIndex', 'tasks', 'stages']) {
      assert.deepEqual(after[key], before[key], key);
    }
    assert.equal(await page.evaluate(() => window.flowUserIntervals().filter(ms => ms === 1000).length), 1);
    assert.equal(shuffles, 1);
    assert.equal(postCount('/v1/userdata/' + user.username), snapshots);
    console.log(`OK Reload ${path}: ${saved} -> ${after.timerTime}s, one clock and unchanged assignment`);
  }
  async function chooseSelect(id, text) {
    const input = page.locator(`#${id} input.vs__search`);
    await input.fill(text); await page.locator(`#${id} [role="option"]`).filter({ hasText: text }).first().click();
  }
  async function answerForm(form, count) {
    await page.waitForSelector(`${form} input[type=radio]`);
    const groups = await page.locator(`${form} input[type=radio]`).evaluateAll(inputs => [...new Set(inputs.map(input => input.name))]);
    assert.equal(groups.length, count);
    for (const name of groups) await page.locator(`${form} input[type=radio][name="${name}"][value="3"]`).check({ force: true });
    assert.equal(await page.locator(form).evaluate(el => el.checkValidity()), true);
    await page.locator(`${form} button[type=submit]`).click();
  }
  try {
    await page.goto(base + '/search'); await expectPath('/oauth');
    await page.getByRole('link', { name: 'Login with Email', exact: true }).click();
    await expectPath('/login');
    const email = page.locator('input#login-email');
    await email.fill('invalid-email'); await page.locator('#input-password').fill('fixture-password');
    assert.equal(await email.evaluate(el => el.validity.typeMismatch), true);
    await page.getByRole('button', { name: 'Login', exact: true }).click();
    assert.equal(postCount('/v1/auth/login'), 0, 'Invalid native login form submitted');
    await email.fill(user.email);
    assert.equal(await page.locator('form[name="login-form"]').evaluate(el => el.checkValidity()), true);
    const loginLog = page.waitForResponse(res => new URL(res.url()).pathname === '/v1/userlog' && res.request().method() === 'POST');
    await page.getByRole('button', { name: 'Login', exact: true }).click();
    await expectPath('/user-hub'); assert.equal(postCount('/v1/auth/login'), 1);
    await loginLog;
    const logs = writes.filter(w => w.path === '/v1/userlog');
    assert.equal(logs.length, 1);
    const login = logs[0].body;
    assert.equal(login.type, 'Login');
    assert.equal(login.username, user.username);
    assert.equal(login.userAgent, userAgent);
    assert.equal(login.browser, 'Chrome 130.0.0.0');
    assert.equal(login.operatingSystem, 'Windows 10');
    assert.equal(typeof login.device, 'string');
    const sessionCookies = ['jwt', 'userdata', 'sessionflow'];
    assert.equal((await context.cookies(base)).some(c => sessionCookies.includes(c.name)), false);
    assert.equal((await state()).auth.user.username, user.username);
    assert.match(await page.locator('.progress').innerText(), /0%\s*completed/);
    for (const [locale, label, progress] of [
      ['es', 'Ir a la prueba', /0%\s*completado/],
      ['en', 'Go to test', /0%\s*completed/]
    ]) {
      await page.evaluate(lang => { window.flowTestRuntime.root().$i18n.locale = lang; }, locale);
      await page.getByRole('button', { name: label, exact: true }).waitFor();
      assert.match(await page.locator('.progress').innerText(), progress);
    }
    console.log('OK User flow: auth guard, native login validation, one API submission, translated progress');
    await page.locator('#leticia-content .btn-success').click(); await expectPath('/consent');
    const consentFrame = await page.locator('.ratio-16x9 iframe').boundingBox();
    assert(consentFrame && Math.abs(consentFrame.width / consentFrame.height - 16 / 9) < 0.015,
      'Consent document must retain its 16:9 aspect ratio');
    await page.locator('button[type=submit]').click(); assert.equal(postCount('/v1/consent'), 0);
    await page.locator('[name="consent-name"]').fill('Regression Fixture');
    await page.locator('[name="consent-email"]').fill(user.email);
    await page.locator('#checkbox-accept').check({ force: true });
    await page.locator('button[type=submit]').click(); await expectPath('/demographic');
    assert.equal((await state()).hasAcceptedConsent, true);
    for (const id of ['sex', 'handedness', 'language', 'keyboard', 'searchengine', 'student', 'dyslexia', 'colorblindness']) {
      await page.locator(`#input-${id} input[type=radio]`).first().check({ force: true });
    }
    await page.locator('#input-age').fill('25'); await page.locator('#input-education').selectOption('Undergraduate');
    await chooseSelect('input-country', 'Argentina');
    await page.locator('#input-region').fill('Buenos Aires');
    await page.locator('#input-city').fill('La Plata');
    await chooseSelect('input-country', 'Chile');
    const missingSelection = id => page.locator(`#${id} input.vs__search`).evaluate(el => el.validity.valueMissing);
    assert.equal(await missingSelection('input-region'), true);
    assert.equal(await missingSelection('input-city'), true);
    await chooseSelect('input-region', 'Antofagasta');
    await chooseSelect('input-city', 'Calama');
    await chooseSelect('input-region', 'Atacama');
    assert.equal(await missingSelection('input-city'), true);
    const city = page.locator('#input-city input.vs__search');
    await city.fill('Caldera');
    await page.locator('#input-city [role="option"]').filter({ hasText: 'Caldera' }).waitFor();
    await city.press('ArrowDown');
    await city.press('Enter');
    assert.equal(postCount('/v1/demographic'), 0, 'Selecting a city submitted the form');
    assert.equal(await page.locator('form').evaluate(el => el.checkValidity()), true);
    await capture('demographic');
    await page.locator('button[type=submit]').click(); await expectPath('/instructions');
    assert.equal(postCount('/v1/demographic'), 1);
    const demographic = writes.find(w => w.path === '/v1/demographic').body;
    assert.equal(demographic.answers.find(a => a.question === 'country').answer, 'Chile');
    assert.equal(demographic.answers.find(a => a.question === 'region').answer, 'Atacama');
    assert.equal(demographic.answers.find(a => a.question === 'city').answer, 'Caldera');
    await page.locator('#leticia-content .btn-success').click(); await expectPath('/ready');
    let current = await state(); const order = current.tasks.map(t => t.searchTaskId);
    assert.deepEqual(order, assigned.map(t => t.searchTaskId)); assert.equal(current.stageIndex, 0); assert.equal(current.flowIndex, 3);
    assert.equal(current.sessionFlow.sessionFlowId, flow.sessionFlowId); assert.equal(shuffles, 1);
    assert.deepEqual(persisted.state.stages, current.stages); assert.equal(persisted.state.stageIndex, 0);
    console.log('OK User flow: consent, demographic controls, instructions, initial assignment and persisted stage zero');
    const readyState = current;
    await reloadTimedStage('/ready');
    current = await state(); assert.deepEqual(current.tasks.map(t => t.searchTaskId), order); assert.equal(shuffles, 1);
    const intervals = await page.evaluate(() => window.flowUserIntervals());
    assert.equal(intervals.filter(ms => ms === 1000).length, 1);
    for (let taskIndex = 0; taskIndex < 2; taskIndex++) {
      const taskId = order[taskIndex];
      await page.locator('#leticia-content .btn-success').click(); await expectPath('/description');
      assert.equal((await state()).currentTask.searchTaskId, taskId);
      await page.locator('#leticia-content .btn-success').click(); await expectPath('/taskform');
      assert.equal(new URL(page.url()).searchParams.get('form'), 'pretask');
      await answerForm('#taskform', 3); await expectPath('/search');
      await page.locator('#query-box').fill('javascript');
      await page.locator('#query-box').press('Enter'); await page.locator('.result-title').first().waitFor();
      assert.equal(new URL(page.url()).searchParams.get('q'), 'javascript');
      assert.equal(await page.locator('.result-title').count(), 5);
      if (taskIndex === 0) {
        await reloadTimedStage('/search');
        await page.locator('.result-title').first().waitFor();
      }
      // Open actual BootstrapVue modal and close it with its real OK control.
      await capture(`search-${taskIndex + 1}`);
      await page.getByRole('button', { name: 'Current task', exact: true }).click();
      await page.locator('#current-task').waitFor({ state: 'visible' });
      await page.waitForFunction(() => getComputedStyle(document.getElementById('current-task')).opacity === '1');
      assert((await page.locator('#current-task').innerText()).includes(assigned[taskIndex].title));
      await capture(`task-modal-${taskIndex + 1}`);
      await page.locator('#current-task').getByRole('button', { name: 'OK', exact: true }).click();
      await page.locator('#current-task').waitFor({ state: 'hidden' });
      for (let docIndex = 0; docIndex < 3; docIndex++) {
        const link = page.locator('.result-title').nth(docIndex), href = await link.getAttribute('href');
        const id = new URL(href, base).searchParams.get('id');
        await link.click(); await expectPath('/page'); await page.locator('#page-iframe').waitFor();
        await page.frameLocator('#page-iframe').locator('h1').waitFor();
        assert.equal((await state()).lastVisitedDoc.docId_s, id);
        if (docIndex === 0) await capture(`document-${taskIndex + 1}`);
        await page.getByRole('button', { name: 'Bookmark', exact: true }).click();
        assert.equal((await state()).bookmarkList.length, docIndex + 1);
        if (docIndex === 0) {
          await page.getByRole('button', { name: 'Unbookmark', exact: true }).click(); assert.equal((await state()).bookmarkList.length, 0);
          await page.getByRole('button', { name: 'Bookmark', exact: true }).click(); assert.equal((await state()).bookmarkList.length, 1);
        }
        let resumedToSearch = false;
        if (taskIndex === 0 && docIndex === 0) {
          const bookmarked = (await state()).bookmarkList;
          await reloadTimedStage('/page'); await page.locator('#page-iframe').waitFor();
          assert.deepEqual((await state()).bookmarkList, bookmarked);
          assert.equal((await state()).lastVisitedDoc.docId_s, id);
          const remaining = (await state()).timerTime;
          await navigate('/user-hub');
          const paused = await state();
          assert.equal(paused.timerStatus, 'paused');
          await page.waitForTimeout(1100);
          assert.equal((await state()).timerTime, paused.timerTime);
          await page.locator('#leticia-content .btn-success').click(); await expectPath('/search');
          assert.equal(shuffles, 1); assert.deepEqual((await state()).tasks.map(t => t.searchTaskId), order);
          assert.deepEqual((await state()).bookmarkList, bookmarked);
          assert((await state()).timerTime <= remaining && (await state()).timerTime > remaining - 5);
          assert.equal((await page.evaluate(() => window.flowUserIntervals())).filter(ms => ms === 1000).length, 1);
          await page.locator('#query-box').fill('javascript'); await page.locator('#query-box').press('Enter');
          await page.locator('.result-title').first().waitFor(); resumedToSearch = true;
          console.log('OK User flow: document reload/bookmark restore, timer resume and same task assignment');
        }
        if (docIndex < 2 && !resumedToSearch) {
          await page.getByRole('button', { name: 'Go Back', exact: true }).click(); await expectPath('/search');
          assert.equal(new URL(page.url()).searchParams.get('q'), 'javascript'); await page.locator('.result-title').first().waitFor();
        }
      }
      assert.equal((await state()).bookmarkList.length, 3);
      if (taskIndex === 1) {
        await reloadTimedStage('/page');
        assert.equal(await page.getByRole('button', { name: 'Finish search', exact: true }).count(), 1);
      }
      await page.getByRole('button', { name: 'Finish search', exact: true }).click(); await expectPath('/nasa-tlx');
      assert.equal((await state()).bookmarkList.length, 0); await answerForm('#nasa-tlx', 6); await expectPath('/taskform');
      assert.equal(new URL(page.url()).searchParams.get('form'), 'posttask');
      await answerForm('#taskform', 3); await expectPath(taskIndex === 0 ? '/ready' : '/end');
      current = await state(); assert.equal(current.tasks[taskIndex].completed, true);
      assert.equal(current.stageIndex, (taskIndex + 1) * 6);
      console.log(`OK User flow: ${taskId}, pretask/search/modal/documents/bookmark/unbookmark/NASA-TLX/posttask complete`);
    }
    await capture('end');
    current = await state(); assert.equal(current.flowIndex, 4); assert(current.tasks.every(t => t.completed));
    assert.equal(current.timerStatus, null); assert.equal(current.timerTime, null);
    assert.equal(await page.evaluate(() => window.flowTestRuntime.component('navbar').timer), null);
    assert.equal((await page.evaluate(() => window.flowUserIntervals())).filter(ms => ms === 1000 || ms === 15000).length, 0);
    assert.deepEqual(await page.evaluate(() => window.flowUserPeaks()), { timer: 1, buffer: 1 });
    assert.equal(shuffles, 1); assert.equal(persisted.state.flowIndex, 4); assert.equal(persisted.state.stageIndex, 12);
    const answers = writes.filter(w => w.path === '/v1/answers'); assert.equal(answers.length, 6);
    for (const task of assigned) for (const form of ['pretask', 'nasatlx', 'posttask']) {
      const answer = answers.find(w => w.body.taskId === task.searchTaskId && w.body.formId === form)?.body;
      assert(answer); assert.equal(answer.username, user.username);
      assert(answer.answers.every(a => a.answer === 3));
      if (form === 'nasatlx') assert.equal(answer.score, 10);
    }
    const actions = writes.filter(w => w.path === '/v1/actions').map(w => w.body);
    for (const type of ['PageEnter','PageExit','SearchQuery','SearchResultClick','ShowTaskModal','FinishSearchStage']) assert(actions.some(a => a.type === type), type);
    for (const action of actions) {
      assert.equal(action.username, user.username); assert.equal(typeof action.clientTimestamp, 'number'); assert(action.url.startsWith('/'));
      if (action.type === 'PageEnter' || action.type === 'PageExit') assert.equal(action.url, action.details.fullPath);
      if (action.type === 'SearchResultClick') { assert(action.url.startsWith('/search?')); assert.equal(typeof action.details.ranking, 'number'); }
    }
    for (const {body} of writes.filter(w => w.path === '/v1/bookmarks')) { assert(body.url.startsWith('/page?id=')); assert(order.includes(body.task)); }
    assertResourceErrors(resourceErrors);
    assert.equal(errors.length, 0, [...new Set(errors.map(e => e.split('\n')[0]))].join('; ')); assert.deepEqual(dialogs, []);
    console.log(`OK Full user flow: two tasks, six answer payloads, final state/timer cleanup, ${writes.length} intercepted POSTs, no server writes`);
    // A short, local-only clock exercises expiry without changing the study limit.
    await page.evaluate(snapshot => {
      localStorage.setItem('leticia-vuex', JSON.stringify({ ...snapshot, timerTime: 2 }));
    }, readyState);
    const previousWrites = postCount('/v1/userdata/' + user.username);
    await page.goto(base + '/ready?task=' + order[0]);
    await page.waitForURL('**/end', { timeout: 7000 });
    assert.equal(dialogs.length, 1);
    assert.equal(writes.filter(w => w.body.type === 'TimeoutTriggered').length, 1);
    assert.equal(postCount('/v1/userdata/' + user.username), previousWrites + 1);
    assert.equal(persisted.state.flowIndex, 4);
    assert.equal(persisted.state.timerTime, null);
    assert.equal(shuffles, 1);
    assert.equal(await page.evaluate(() => window.flowUserIntervals().includes(1000)), false);
    assert.equal(errors.length, 0);
    console.log('OK Reload: one timeout event, one final snapshot, no remaining clock');
    console.log('User-flow resource console messages:', JSON.stringify([...new Set(resourceErrors)]));
    console.log('User-flow warnings:', JSON.stringify([...new Set(warnings)]));
  } finally {
    if (errors.length) console.error('User-flow errors:', JSON.stringify([...new Set(errors)]));
    await context.close();
  }
}
