// No API/Mongo writes. Exercise the actual Vue 3 component scripts with controlled IO.
import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { SourceTextModule, SyntheticModule } from 'node:vm';
import { createRenderer, reactive, watch } from 'vue';
import lodash from 'lodash';
import EventBus from '../../client/modules/eventBus.js';
import * as coordinator from '../../client/modules/challengeCoordinator.js';
import { selectSessionFlow } from '../../server/sessionFlow.js';

const clone = value => JSON.parse(JSON.stringify(value));
const tick = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const alerts = [];
globalThis.alert = message => alerts.push(message);
const requests = [];
let post = async () => ({ data: {} });
let get = async () => { throw new Error('Unexpected GET'); };
const axios = { post: (...args) => post(...args), get: (...args) => get(...args) };
const constants = { backendApiUrl: '/v1', backendUrl: '', currentSessionFlow: 'different-frontend-flow' };
const synthetic = values => new SyntheticModule(Object.keys(values), function() {
  for (const [key, value] of Object.entries(values)) this.setExport(key, value);
});
class Sender {
  sendGenericAction(action) { requests.push(action); return Promise.resolve({ data: {} }); }
}
class FakeTimer {
  static active = 0;
  start() { FakeTimer.active++; }
  stop() { if (!this.stopped) FakeTimer.active--; this.stopped = true; }
}
const mocks = {
  vue: { watch },
  axios: { default: axios }, lodash: { ...lodash, default: lodash },
  // The harness registers these components without rendering the SFC templates.
  'bootstrap-vue-next/components/BContainer': { BContainer: {}, BRow: {}, BCol: {} },
  'bootstrap-vue-next/components/BButton': { BButton: {} },
  'bootstrap-vue-next/components/BCard': { BCard: {}, BCardText: {} },
  'bootstrap-vue-next/components/BInputGroup': { BInputGroup: {} },
  'bootstrap-vue-next/components/BFormInput': { BFormInput: {} },
  'bootstrap-vue-next/components/BForm': { BForm: {} },
  User: { default: class {} },
  'bootstrap-vue-next/components/BPagination': { BPagination: {} },
  'bootstrap-vue-next/components/BImg': { BImg: {} },
  'bootstrap-vue-next/components/BLink': { BLink: {} },
  'bootstrap-vue-next/components/BModal': { BModal: {} },
  'bootstrap-vue-next/components/BNav': { BNavItem: {}, BNavText: {} },
  'bootstrap-vue-next/components/BNavbar': { BNavbar: {}, BNavbarBrand: {}, BNavbarNav: {} },
  'bootstrap-vue-next/components/BProgress': { BProgress: {}, BProgressBar: {} },
  Constants: constants, eventBus: { default: EventBus }, challengeCoordinator: coordinator,
  'bootstrap-vue-next/components/BFormRadio': { BFormRadioGroup: {} },
  'bootstrap-vue-next/components/BFormSelect': { BFormSelect: {} },
  'bootstrap-vue-next/components/BFormGroup': { BFormGroup: {} },
  'countries.json': { default: [] }, 'cities-CL.json': { default: [] },
  'typingTestSamples.json': { default: [] }, mark: { default: class {} }, 'string-similarity': { default: {} },
  Utils: { getVueArray: clone, getVueObject: clone, findNextWordPosition: null, getWordBoundsAtPosition: null,
    deepCopy: clone, getObjectFromArray: (a, k, v) => a.find(x => x[k] === v), isEmptyArray: a => !a?.length, isArray: Array.isArray, toHHMMSS: String, getNestedValue: (o, k) => lodash.get(o, k) },
  ActionSender: { default: Sender }, Timer: { default: FakeTimer },
  ActionHandler: { default: class {} }, KeystrokeHandler: { default: class {} },
  Bookmark: { default: class {} }, MouseHandler: { default: class {} }, ScrollHandler: { default: class {} }
};
async function component(name) {
  const filename = resolve('client/templates', name + '.vue');
  const source = (await readFile(filename, 'utf8')).match(/<script>([\s\S]*?)<\/script>/)[1];
  return (await loadModule(filename, source)).default;
}
async function loadModule(filename, source) {
  const module = new SourceTextModule(source, { identifier: filename });
  await module.link(async specifier => {
    const key = specifier.split('/').pop().replace(/\.js$/, '');
    if (mocks[key] || mocks[specifier]) return synthetic(mocks[key] || mocks[specifier]);
    if (specifier.endsWith('.png')) return synthetic({ default: '' });
    if (specifier.endsWith('.vue')) return synthetic({ default: {} });
    throw new Error(`Unmocked import ${specifier} in ${dirname(filename)}`);
  });
  await module.evaluate();
  return module.namespace;
}
const progressFile = resolve('client/modules/challengeProgress.js');
const progress = await loadModule(progressFile, await readFile(progressFile, 'utf8'));
mocks.challengeProgress = progress;
const searchFile = resolve('client/modules/searchResults.js');
mocks.searchResults = await loadModule(searchFile, await readFile(searchFile, 'utf8'));
// Mount actual Options API instances in Vue 3 without a browser or DOM mocks.
const renderer = createRenderer({
  createElement: () => ({ children: [] }),
  createText: text => ({ text }), createComment: text => ({ text }),
  setText: (node, text) => { node.text = text; },
  setElementText: (node, text) => { node.text = text; },
  parentNode: node => node.parent, nextSibling: () => null,
  patchProp: () => {},
  insert(node, parent) { node.parent = parent; parent.children.push(node); },
  remove(node) { node.parent.children.splice(node.parent.children.indexOf(node), 1); }
});
const applications = new WeakMap();
function instance(options, store, router = { replace: async () => {} }) {
  // Tests invoke the real mounted hook explicitly so deferred IO stays controlled.
  const { mounted, ...controlled } = options;
  const app = renderer.createApp({ ...controlled, render: () => null });
  Object.assign(app.config.globalProperties, {
    $store: store, $router: router, $route: { query: {} }, $i18n: { t: x => x }
  });
  const vm = app.mount({ children: [] });
  applications.set(vm, app);
  return vm;
}
function destroy(vm) { applications.get(vm).unmount(); }
const flow = { sessionFlowId: 'saved', stages: [
  { path: '/challenge', stages: [{ path: '/ready-ex', query: {} }, { path: '/search', query: {} }] },
  { path: '/end' }
] };
function store() {
  const state = { auth: { user: { username: 'flow-regression-fixture' }, status: { loggedIn: true } }, stageIndex: null, flowIndex: 0, tasks: [], stages: [], sessionFlow: clone(flow) };
  const getters = new Proxy({}, { get: (_, key) => key === 'userData' ? clone(state) : state[key] });
  return { state, getters, commit(p) {
    if (p.type === 'nextStageIndex') state.stageIndex++;
    else if (p.type === 'nextFlowIndex') state.flowIndex++;
    else state[({ setTasks: 'tasks', setStages: 'stages', setStageIndex: 'stageIndex', setFlowIndex: 'flowIndex', setSessionFlow: 'sessionFlow', setLastVisitedDoc: 'lastVisitedDoc' })[p.type]] = p.tasks ?? p.stages ?? p.amount ?? p.sessionFlow ?? p.doc;
  } };
}
async function check(name, fn) { await fn(); console.log('OK ' + name); }

for (const name of ['Login', 'Register']) {
  await check(`${name}: successful and rejected submissions keep credentials out of the console`, async () => {
    const options = await component('auth/' + name);
    // Let Node emit the VM modules warning before capturing application logs.
    await tick();
    for (const rejected of [false, true]) {
      const form = { email: 'auth-test@leticia.invalid', password: 'fixture-password' };
      const calls = [], paths = [];
      const authStore = store();
      authStore.state.auth.status.loggedIn = false;
      authStore.dispatch = async (action, payload) => {
        calls.push([action, payload]);
        // Axios errors can contain the full request body.
        if (rejected) throw Object.assign(new Error('Rejected'), { config: { data: JSON.stringify(payload) } });
        return { message: 'Accepted' };
      };
      const vm = instance(options, authStore, { push: path => paths.push(path) });
      const logs = ['log', 'error', 'warn', 'info', 'debug'].map(level => mock.method(console, level, () => {}));
      try {
        vm.form = { ...form };
        vm['handle' + name]();
        await tick();
        assert.deepEqual(calls, [['auth/' + name.toLowerCase(), form]]);
        assert.equal(vm.successful, !rejected);
        assert.equal(vm.message, rejected ? 'Rejected' : 'Accepted');
        assert.deepEqual(paths, rejected ? [] : ['/']);
        assert(logs.every(fn => fn.mock.callCount() === 0), 'Auth handlers must keep the console silent');
      } finally {
        for (const fn of logs) fn.mock.restore();
        destroy(vm);
      }
    }
  });
}

// Exercise the real submission methods. Both Axios errors and successful action
// responses may contain the entire original payload.
for (const [name, submit, endpoint] of [
  ['questionnaires/Demographic', 'submitDemographic', '/v1/demographic'],
  ['questionnaires/ExitSurvey', 'onSubmit', '/v1/answers'],
  ['questionnaires/TaskLoadIndex', 'onSubmit', '/v1/answers'],
  ['questionnaires/StroopTest', 'submitAnswers', '/v1/answers'],
  ['questionnaires/TypingTest', 'onSubmit', '/v1/actions'],
  ['queryPlanning/TaskForm', 'onSubmit', '/v1/answers'],
  ['search/TaskForm', 'onSubmit', '/v1/answers']
]) {
  await check(name + ': sends answers once without logging them on success or failure', async () => {
    const { methods } = await component(name);
    for (const reject of [false, true]) {
      const calls = [], previousPost = post, alertCount = alerts.length;
      post = async (url, data) => {
        calls.push([url, data]);
        if (reject) throw Object.assign(new Error('Rejected'), { config: { data } });
        return { data: { message: data } };
      };
      const vm = {
        loggedIn: true, currentUser: { username: 'fixture' }, formId: 'pretask',
        $route: { query: { task: 'task01', form: 'pretask' } },
        form: { age: 25 }, questions: [{ questionId: 'q', answer: 3 }],
        response: ['fixture'], sender: { sendTypingTestResponses: data => post('/v1/actions', data) },
        answers: [], colorRef: ['red'], lastTextIdx: 0, lastColorIdx: 0, initTime: Date.now(), displayNextElement() {}
      };
      const logs = ['log', 'error', 'warn', 'info', 'debug'].map(level => mock.method(console, level, () => {}));
      try {
        if (methods.selectAnswer) methods.selectAnswer.call(vm, {}, 'Match');
        methods[submit].call(vm, { preventDefault() {} });
        await tick();
        assert.equal(calls.length, 1);
        assert.equal(calls[0][0], endpoint);
        const data = calls[0][1];
        assert.equal((data.answers ?? data).length, 1);
        assert.equal(alerts.length - alertCount, Number(reject));
        assert(logs.every(fn => fn.mock.callCount() === 0), name + ' must keep answers out of the console');
      } finally {
        for (const fn of logs) fn.mock.restore();
        post = previousPost;
        alerts.length = alertCount;
      }
    }
  });
}

await check('EventBus: synchronous on/emit, payload identity, registration order, off', () => {
  const payload = { id: 4 }, calls = [];
  const first = p => { assert.equal(p, payload); calls.push(1); };
  const second = () => calls.push(2);
  EventBus.$on('regression-event', first).$on('regression-event', second).$emit('regression-event', payload);
  assert.deepEqual(calls, [1, 2]);
  EventBus.$off('regression-event', first).$emit('regression-event', payload);
  assert.deepEqual(calls, [1, 2, 2]);
  EventBus.$off('regression-event', second);
});

await check('Coordinator: reentry replaces only previous handler, pending advance runs once', async () => {
  let old = 0, current = 0, unrelated = 0;
  const wait = deferred();
  const other = () => unrelated++;
  EventBus.$on('leticia-next-challenge', other);
  coordinator.registerChallengeCoordinator(() => old++);
  coordinator.registerChallengeCoordinator(async () => { current++; await wait.promise; });
  EventBus.$emit('leticia-next-challenge'); EventBus.$emit('leticia-next-challenge');
  await tick();
  assert.equal(old, 0); assert.equal(current, 1); assert.equal(unrelated, 2);
  wait.resolve(); await coordinator.stopChallengeCoordinator();
  EventBus.$off('leticia-next-challenge', other);
});

await check('Direct reload restores only the assigned stage without a write or shuffle', async () => {
  const s = store(), timers = [], writes = [], paths = [];
  const router = { replace: route => paths.push(route.path) };
  s.state.sessionFlow.stages[0].timeLimit = 30;
  Object.assign(s.state, {
    tasks: [{ searchTaskId: 'task02' }], stageIndex: 0, timerTime: 1768,
    timerDuration: 1800000, timerStatus: 'running'
  });
  s.state.stages = progress.buildStages(s.getters);
  const ready = s.state.stages[0];
  const onTimer = data => timers.push(data);
  EventBus.$on('leticia-timer-create', onTimer);
  get = async () => assert.fail('Reload must not fetch tasks');
  post = async (_, data) => writes.push(data.state.stageIndex);
  try {
    for (const path of ['/user-hub', '/end', '/page', '/search']) {
      progress.restoreChallenge(s, router, { path, query: ready.query });
    }
    progress.restoreChallenge(s, router, { ...ready, query: { task: 'task01' } });
    const expected = s.state.stages;
    s.state.stages = [ready];
    progress.restoreChallenge(s, router, ready);
    s.state.stages = expected;
    for (const time of [null, -1, 1800000]) {
      s.state.timerTime = time;
      progress.restoreChallenge(s, router, ready);
    }
    s.state.timerTime = 1768;
    s.state.timerStatus = 'stopped';
    progress.restoreChallenge(s, router, ready);
    s.state.timerStatus = 'running';
    s.state.sessionFlow.stages[0].timeLimit = -1;
    progress.restoreChallenge(s, router, ready);
    s.state.sessionFlow.stages[0].timeLimit = 30;
    assert.equal(timers.length, 0);
    progress.restoreChallenge(s, router, ready);
    assert.deepEqual(timers, [{ totalTime: 1768, duration: 1800000 }]);
    assert.deepEqual(writes, []);
    EventBus.$emit('leticia-next-challenge');
    EventBus.$emit('leticia-next-challenge');
    await tick();
    assert.deepEqual(writes, [1]);
    assert.deepEqual(paths, ['/search']);
  } finally {
    EventBus.$off('leticia-timer-create', onTimer);
    await coordinator.stopChallengeCoordinator();
  }
});

const Challenge = await component('Challenge');
await check('Initial assignment persists stageIndex 0/tasks/stages/flow before navigation', async () => {
  const s = store(), saved = deferred(), navigation = [];
  get = async url => { assert(url.includes('/tasks/shuffle')); return { data: [{ searchTaskId: 'task02' }, { searchTaskId: 'task01' }] }; };
  post = async (_, data) => { requests.push(clone(data)); await saved.promise; return { data: {} }; };
  const vm = instance(Challenge, s, { replace: async route => navigation.push(clone(route)) });
  const mounting = Challenge.mounted.call(vm);
  await tick();
  assert.equal(s.state.stageIndex, 0); assert.equal(navigation.length, 0);
  assert.deepEqual(requests.at(-1).state.tasks.map(t => t.searchTaskId), ['task02', 'task01']);
  assert.equal(requests.at(-1).sessionFlow.sessionFlowId, 'saved');
  saved.resolve(); await mounting;
  assert.equal(navigation[0].query.task, 'task02'); destroy(vm);
  // Destroying Challenge must leave its coordinator available for sibling routes.
  EventBus.$emit('leticia-next-challenge'); await tick(); await coordinator.stopChallengeCoordinator();
  assert.equal(s.state.stageIndex, 1);
});

await check('Restore/reentry preserves index 0, task order and session flow without shuffle', async () => {
  const s = store(), navigation = [];
  s.state.tasks = [{ searchTaskId: 'task02' }, { searchTaskId: 'task01' }]; s.state.stageIndex = 0;
  post = async () => ({ data: {} }); get = async () => assert.fail('Restore must not fetch flow/tasks');
  let vm = instance(Challenge, s, { replace: async r => navigation.push(clone(r)) });
  s.state.stages = progress.buildStages(s.getters);
  const expected = clone(s.state.stages);
  for (let i = 0; i < 3; i++) {
    await Challenge.mounted.call(vm); destroy(vm);
    vm = instance(Challenge, s, { replace: async r => navigation.push(clone(r)) });
  }
  assert.deepEqual(clone(s.state.stages), expected); assert.equal(navigation.length, 3);
  EventBus.$emit('leticia-next-challenge'); await tick(); await coordinator.stopChallengeCoordinator();
  assert.equal(s.state.stageIndex, 1); destroy(vm);
});

await check('Mismatch/partial snapshot stops resume without shuffle or navigation', async () => {
  for (const partial of [false, true]) {
    const s = store(); s.state.tasks = [{ searchTaskId: 'task01' }];
    s.state.stageIndex = partial ? null : 0; s.state.stages = [{ path: '/incompatible' }];
    const vm = instance(Challenge, s, { replace: () => assert.fail('Invalid resume navigated') });
    const before = alerts.length; await Challenge.mounted.call(vm);
    assert.equal(alerts.length, before + 1); destroy(vm); await coordinator.stopChallengeCoordinator();
  }
});

await check('Authentication selects persisted flow and rejects assignment without one', () => {
  assert.equal(selectSessionFlow({ state: { stageIndex: 0 }, sessionFlow: flow }, { stages: [{ path: '/other' }] }), flow);
  assert.throws(() => selectSessionFlow({ state: { stageIndex: 0 }, sessionFlow: {} }, flow));
  assert.equal(selectSessionFlow({ state: {}, sessionFlow: {} }, flow), flow);
});

await check('Snapshots: slow internal write settles before global write; latest state wins', async () => {
  const s = store(), wait = deferred(), writes = [], navigation = [];
  s.state.tasks = [{ searchTaskId: 'task01' }]; s.state.stageIndex = 0;
  const vm = instance(Challenge, s, { replace: async r => navigation.push(r) });
  s.state.stages = progress.buildStages(s.getters);
  const App = await component('App'); instance(App, s, { replace: async r => navigation.push(r) });
  let persisted;
  post = async (_, data) => {
    const snapshot = clone(data); writes.push(snapshot);
    if (writes.length === 1) await wait.promise;
    persisted = snapshot; return { data: {} };
  };
  EventBus.$emit('leticia-next-challenge'); await tick();
  EventBus.$emit('leticia-next-stage'); EventBus.$emit('leticia-next-stage'); await tick();
  assert.equal(writes.length, 1); assert.equal(navigation.length, 0);
  wait.resolve(); await tick(); await tick();
  assert.equal(writes.length, 2); assert.equal(persisted.state.flowIndex, 1);
  assert.equal(persisted.state.stageIndex, 1); assert.equal(navigation.at(-1).path, '/end');
  destroy(vm); EventBus.$off('leticia-next-stage'); EventBus.$off('leticia-timeout');
});

await check('Failed snapshot blocks navigation and restores previous stage index', async () => {
  const s = store(); s.state.stageIndex = 0; s.state.tasks = [{ searchTaskId: 'task01' }];
  const vm = instance(Challenge, s, { replace: () => assert.fail('Failed save navigated') });
  s.state.stages = progress.buildStages(s.getters);
  post = async () => { throw new Error('Expected failed write'); };
  EventBus.$emit('leticia-next-challenge'); await tick(); await coordinator.stopChallengeCoordinator();
  assert.equal(s.state.stageIndex, 0); destroy(vm);
});

await check('Document click stores selection before Router navigation; no params.doc', async () => {
  for (const name of ['SearchModule', 'search/SearchModule']) {
    const Search = await component(name), s = store(), doc = { docId_s: 'doc02', path_s: '/documents/doc02' };
    const receiver = { $store: s, actionHandler: { searchResultClick: () => ({ type: 'SearchResultClick' }) }, sender: new Sender(), $router: { push: async route => {
      assert.equal(s.state.lastVisitedDoc, doc); assert.equal(route.query.id, doc.docId_s); assert.equal(route.params, undefined);
    } } };
    await Search.methods.searchResultClick.call(receiver, { preventDefault() {} }, doc);
    for (const click of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }, { defaultPrevented: true }]) {
      const modified = { ...receiver, $router: { push: () => assert.fail('Modified click must not use SPA navigation') } };
      await Search.methods.searchResultClick.call(modified, { ...click, preventDefault: () => assert.fail('Modified click must keep browser default') }, doc);
    }
  }
});

await check('Search follows the confirmed term and page once and ignores stale responses and errors', async () => {
  const calls = [], previousGet = get, before = alerts.length;
  get = (url, { params, signal }) => {
    assert.equal(url, '/v1/search');
    const pending = deferred();
    calls.push({ params, signal, ...pending });
    return pending.promise; // Simulate a transport that can settle even after abort.
  };
  const view = reactive({
    $route: { query: {} }, sendKeystrokeBuffer() {}, sendMouseBuffer() {}
  });
  const stop = mocks.searchResults.watchSearchResults(view);
  const navigate = async query => { view.$route.query = query; await tick(); };
  const response = id => ({ data: { result: { numFound: 1, docs: [{ docId_s: id }] } } });
  try {
    assert.equal(calls.length, 0);
    await navigate({ q: 'javascript', p: '1' });
    view.query = 'draft';
    await navigate({ q: 'javascript', p: '1', task: 'task01' });
    assert.equal(view.query, 'draft');
    assert.equal(calls[0].signal.aborted, false);
    await navigate({ q: 'javascript', p: '2' });
    await navigate({ q: 'event', p: '1' });
    assert.deepEqual(calls.map(c => c.params), [
      { q: 'javascript', p: 1 }, { q: 'javascript', p: 2 }, { q: 'event', p: 1 }
    ]);
    assert.deepEqual(calls.map(c => c.signal.aborted), [true, true, false]);
    calls[2].resolve(response('current'));
    await tick();
    calls[0].resolve(response('stale'));
    calls[1].reject(new Error('Superseded'));
    await tick();
    assert.equal(view.searchResults[0].docId_s, 'current');
    assert.equal(view.serpStatus, 'results');
    assert.equal(view.query, 'event');
    await navigate({ q: 'javascript', p: '2' });
    assert.equal(view.query, 'javascript');
    assert.equal(view.currentPage, 2);
    await navigate({});
    assert(view.displayFullSearch && calls[3].signal.aborted);
    await navigate({ q: '*' });
    assert.equal(calls.length, 4);
    await navigate({ q: 'event' });
  } finally {
    stop();
    get = previousGet;
  }
  assert(calls[4].signal.aborted);
  calls[4].reject(new Error('Unmounted'));
  await tick();
  assert.equal(alerts.length, before);
});

await check('Pagination ignores repeats and restores the confirmed page after failed or replaced navigation', async () => {
  for (const name of ['SearchModule', 'search/SearchModule']) {
    const Search = await component(name);
    const navigation = [];
    const actions = [];
    const receiver = {
      currentPage: 1,
      paginationNavigation: null,
      query: 'unsubmitted draft',
      taskId: 'task01',
      $route: { query: { q: 'javascript', p: '1' } },
      actionHandler: { pagination: (_, page) => ({ type: 'Pagination', page }) },
      sender: { sendGenericAction: async action => { actions.push(action); return { data: {} }; } },
      $router: { push: location => {
        const wait = deferred();
        navigation.push({ location, ...wait });
        return wait.promise;
      } },
      queryPage: Search.methods.queryPage
    };
    const paginate = page => Search.methods.pagination.call(receiver, page);
    const cancelled = paginate(2);
    await paginate('2');
    assert.deepEqual(actions, [{ type: 'Pagination', page: 2 }]);
    assert.equal(navigation.length, 1);
    navigation[0].resolve({ type: 4 }); // Vue Router aborted navigation.
    await cancelled;
    assert.equal(receiver.currentPage, 1);

    const replaced = paginate(2), latest = paginate(3);
    navigation[1].resolve({ type: 8 }); // A subsequent navigation replaced it.
    await replaced;
    assert.equal(receiver.currentPage, 3);
    assert.equal(navigation[2].location.path, name === 'SearchModule' ? '/search' : '/extended-challenge/search');
    assert.deepEqual(navigation[2].location.query, { task: 'task01', q: 'javascript', p: 3 });
    receiver.$route.query.p = '3';
    navigation[2].resolve();
    await latest;
    assert.equal(receiver.currentPage, 3);

    const rejected = paginate(2);
    const rejectError = new Error('Expected navigation error');
    const errors = [], report = console.error;
    try {
      console.error = (...args) => errors.push(args);
      navigation[3].reject(rejectError);
      await rejected;
    } finally {
      console.error = report;
    }
    assert.equal(errors[0]?.[1], rejectError);
    assert.equal(receiver.currentPage, 3);
    assert.deepEqual(actions.map(action => action.page), [2, 2, 3, 2]);
  }
});

await check('DisplayPage only accepts selected document matching query.id; invalid teardown is safe', async () => {
  const Page = await component('search/DisplayPage');
  const s = store(), vm = instance(Page, s);
  s.state.lastVisitedDoc = { docId_s: 'doc01', path_s: '/doc01' };
  vm.$route.query.id = 'doc01'; vm.visitPage(); assert.equal(vm.renderPage, true); assert.equal(vm.doc.docId_s, 'doc01');
  for (const id of ['doc02', undefined, ['doc01']]) {
    vm.$route.query.id = id; vm.visitPage(); assert.equal(vm.renderPage, false); assert.equal(vm.pageUrl, '');
  }
  s.state.lastVisitedDoc = null; vm.$route.query.id = 'doc01'; vm.visitPage(); assert.equal(vm.renderPage, false);
  destroy(vm);
});

await check('DisplayPage flushes only pending mouse events on document change and unmount', async () => {
  const vm = instance(await component('search/DisplayPage'), store());
  const batches = [];
  vm.sender = { sendMouseBuffer: async batch => { batches.push(batch); return { data: {} }; } };
  vm.mouseBuffer.push({ type: 'MouseClick', url: '/page?id=doc01' });
  vm.stopTracking();
  vm.stopTracking();
  vm.mouseBuffer.push({ type: 'MouseMovement', url: '/page?id=doc02' });
  vm.sendMouseBuffer(); // Periodic flush.
  vm.mouseBuffer.push({ type: 'MouseClick', url: '/page?id=doc02' });
  destroy(vm);
  assert.deepEqual(batches, [
    [{ type: 'MouseClick', url: '/page?id=doc01' }],
    [{ type: 'MouseMovement', url: '/page?id=doc02' }],
    [{ type: 'MouseClick', url: '/page?id=doc02' }]
  ]);
});

await check('UserHub saves once before starting timer/navigation on repeated resume clicks', async () => {
  const Hub = await component('hubs/UserHub'), s = store(), wait = deferred();
  s.state.sessionFlow.stages[0].timeLimit = 30; s.state.timerTime = 600;
  let saves = 0, timers = 0, navigations = 0;
  post = async () => { saves++; await wait.promise; return { data: {} }; };
  const handler = () => timers++;
  EventBus.$on('leticia-timer-create', handler);
  const vm = instance(Hub, s, { replace: async () => navigations++ });
  const pending = vm.resumeStudy(); vm.resumeStudy(); await tick();
  assert.equal(saves, 1); assert.equal(timers, 0); assert.equal(navigations, 0);
  wait.resolve(); await pending;
  assert.equal(timers, 1); assert.equal(navigations, 1);
  EventBus.$off('leticia-timer-create', handler); destroy(vm);
});

await check('Navbar timer creation stops previous instance', async () => {
  const Navbar = await component('Navbar'), vm = instance(Navbar, store());
  for (let i = 0; i < 4; i++) EventBus.$emit('leticia-timer-create', { totalTime: 60 });
  assert.equal(FakeTimer.active, 1); EventBus.$emit('leticia-timer-stop'); assert.equal(FakeTimer.active, 0);
  destroy(vm);
});
console.log('Flow directed component checks passed (controlled IO, no database writes).');
