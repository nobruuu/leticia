// Real build smoke in Chromium. Playwright is supplied by the validation image.
// Only browser-local persistence is changed; experimental API writes are blocked.
import assert from 'node:assert/strict';
const { chromium } = await import(process.env.FLOW_TEST_PLAYWRIGHT_MODULE || '/workspace/node_modules/playwright/index.mjs');
const base = process.env.FLOW_TEST_BASE_URL || 'http://localhost:3000';
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const context = await browser.newContext();
const page = await context.newPage();
const errors = [], warnings = [], externalImages = [];
page.on('request', request => {
  if (request.resourceType() !== 'image') return;
  const url = new URL(request.url());
  if (['http:', 'https:'].includes(url.protocol) && url.origin !== new URL(base).origin) {
    externalImages.push(url.origin);
  }
});
let blockedWrites = 0;
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => {
  if (message.type() === 'warning') warnings.push(message.text());
  if (message.type() === 'error' && !message.text().startsWith('Failed to load resource:')) errors.push(message.text());
});
await context.route('**/v1/**', route => {
  if (route.request().method() === 'GET') return route.continue();
  blockedWrites++;
  return route.fulfill({ json: { message: 'Bootstrap test blocked experimental write' } });
});
// Plain JSON saved under the same key by vuex-persist 2.x. Omit some fields
// intentionally to check that missing values still come from the store.
const savedProgress = {
  stageIndex: 0, hasAcceptedConsent: true,
  tasks: [{ searchTaskId: 'task02' }, { searchTaskId: 'task01' }],
  bookmarkList: [{ docId_s: 'doc01' }],
  timerTime: 1768, timerStatus: 'paused'
};
await context.addInitScript(progress => {
  if (!localStorage.getItem('bootstrap-regression-seeded')) {
    localStorage.setItem('leticia-vuex', JSON.stringify(progress));
    localStorage.setItem('bootstrap-regression-seeded', '1');
  }
}, savedProgress);
async function checkProgress(accepted) {
  const progress = await page.evaluate(keys => {
    const state = document.getElementById('app').__vue_app__.config.globalProperties.$store.state;
    return Object.fromEntries(keys.map(key => [key, state[key]]));
  }, [...Object.keys(savedProgress), 'stages']);
  assert.deepEqual(progress, { ...savedProgress, hasAcceptedConsent: accepted, stages: [] });
}
async function snapshot() {
  return page.evaluate(() => {
    const app = document.getElementById('app').__vue_app__;
    const root = app._container._vnode.component.proxy;
    return {
      vue: app.version, native: typeof app.config.compatConfig === 'undefined', mounted: root.$el.isConnected,
      path: root.$router.currentRoute.value.path,
      name: root.$router.currentRoute.value.name,
      stageIndex: root.$store.state.stageIndex,
      accepted: root.$store.state.hasAcceptedConsent,
      title: root.$t('home.title'),
      cookies: typeof root.$cookies.get,
      components: Object.keys(app._context.components)
    };
  });
}
async function navigate(path) {
  await page.evaluate(path => {
    const app = document.getElementById('app').__vue_app__;
    return app.config.globalProperties.$router.push(path);
  }, path);
}
try {
  await page.goto(base + '/');
  await page.waitForSelector('#app #leticia-app');
  let current = await snapshot();
  assert.equal(current.vue, '3.5.45'); assert.equal(current.native, true); assert.equal(current.mounted, true);
  assert.equal(current.path, '/'); assert.equal(current.stageIndex, 0); assert.equal(current.accepted, true);
  await checkProgress(true);
  assert(current.title && current.title !== 'home.title');
  assert((await page.locator('#leticia-app').innerText()).includes(current.title));
  assert.equal(await page.locator('nav.navbar[data-bs-theme=dark]').count(), 1);
  assert.equal(current.cookies, 'function');
  assert(current.components.includes('font-awesome-icon') && current.components.includes('v-select'));
  console.log('OK Vue 3 root, BootstrapVueNext navbar, Vuex restore, i18n and retained plugins');
  await navigate('/oauth'); assert.equal((await snapshot()).path, '/oauth');
  await navigate('/register');
  await page.waitForSelector('form[name="register-form"]');
  await page.waitForSelector('svg#profile-img');
  await navigate('/login'); await page.waitForSelector('#input-password');
  await page.waitForSelector('svg#profile-img');
  assert.deepEqual(externalImages, [], 'Authentication must not request external images');
  console.log('OK local avatars on registration and login');
  assert.equal((await snapshot()).path, '/login');
  const form = page.locator('form[name="login-form"]');
  const email = form.locator('input#login-email');
  const password = form.locator('#input-password');
  assert.equal(await email.evaluate(el => el.validity.valueMissing), true);
  assert.equal(await password.evaluate(el => el.validity.valueMissing), true);
  await email.fill('invalid-email');
  await password.fill('fixture-password');
  assert.equal(await email.evaluate(el => el.validity.typeMismatch), true);
  await form.getByRole('button', { name: 'Login', exact: true }).click();
  assert.equal((await snapshot()).path, '/login');
  await email.fill('fixture@example.invalid');
  assert.equal(await form.evaluate(el => el.checkValidity()), true);
  console.log('OK Router navigates /, /oauth and /login; login inputs mounted');
  await navigate('/bootstrap-regression-missing');
  assert.equal((await snapshot()).name, 'not-found');
  await navigate('/login');
  await page.evaluate(() => {
    const app = document.getElementById('app').__vue_app__;
    app.config.globalProperties.$store.commit({ type: 'setAcceptedConsent', state: false });
  });
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('leticia-vuex')).hasAcceptedConsent), false);
  await page.reload(); await page.waitForSelector('#input-password');
  current = await snapshot(); assert.equal(current.accepted, false); assert.equal(current.stageIndex, 0);
  await checkProgress(false);
  console.log('OK Vuex JSON: stage zero, task order, bookmark, paused timer and missing defaults preserved');
  assert.equal(errors.length, 0, [...new Set(errors.map(e => e.split('\n')[0]))].join('; ')); assert.equal(blockedWrites, 0);
  console.log('OK catch-all, Vuex localStorage write/reload, no fatal bootstrap exceptions, no experimental writes');
  console.log('Browser warnings:', JSON.stringify([...new Set(warnings)]));
} finally {
  if (errors.length) console.error('Browser errors:', JSON.stringify([...new Set(errors.map(e => e.split('\n')[0]))]));
  await context.close(); await browser.close();
}
