// Integration test for the parsers mounted on the real HTTP server.
// Only the two successful requests to /v1/actions should create records.
import { randomUUID } from 'node:crypto';
import { assert, configuration, failure } from './helpers.mjs';

async function main() {
  assert(process.env.REGRESSION_ALLOW_WRITES === '1' && process.argv.length === 3 && process.argv[2] === '--write',
    'Usar solo en una instancia aislada con REGRESSION_ALLOW_WRITES=1 y --write');
  const { base, timeout } = configuration();
  const username = 'regression-body-' + randomUUID();
  const details = { query: 'C++ & café', tags: ['one', 'two'] };
  const action = { username, type: 'RegressionBody', source: 'Regression', url: '/test', clientTimestamp: Date.now() };
  const json = 'application/json', form = 'application/x-www-form-urlencoded';
  async function post(path, type, body, status) {
    const response = await fetch(new URL(path, base), {
      method: 'POST', headers: { 'Content-Type': type }, body,
      redirect: 'error', signal: AbortSignal.timeout(timeout)
    });
    assert.equal(response.status, status, type + ' expected ' + status + ', received ' + response.status);
    if (status === 200) {
      const { message } = await response.json();
      assert.equal(message.username, username);
      assert.deepEqual(message.details, details);
    } else {
      await response.body?.cancel();
    }
  }

  await post('/v1/actions', json, JSON.stringify({ ...action, details }), 200);
  const fields = new URLSearchParams(action);
  fields.set('details[query]', details.query);
  for (const tag of details.tags) fields.append('details[tags][]', tag);
  await post('/v1/actions', form, fields.toString(), 200);
  console.log('OK JSON y formulario anidado con lista, acentos y caracteres especiales');

  // An unmatched path returns 404 only if the body passed the global parsers.
  const path = '/regression/unmatched-body';
  await post(path, json, '{', 400);
  const limit = 10 * 1024 * 1024;
  for (const type of [json, form]) {
    const sized = bytes => type === json ? '["' + 'a'.repeat(bytes - 4) + '"]' : 'a=' + 'a'.repeat(bytes - 2);
    await post(path, type, '', 404);
    await post(path, type, sized(limit), 404);
    await post(path, type, sized(limit + 1), 413);
  }
  console.log('OK JSON inválido, cuerpos vacíos y límite de 10 MiB para ambos formatos');
}

main().catch(failure);
