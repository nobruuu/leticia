// From src/: node --experimental-vm-modules tests/regression/signup-email.mjs
// Exercise the manual signup chain without initializing server databases or providers.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { readFile } from 'node:fs/promises';
import { SourceTextModule, SyntheticModule } from 'node:vm';

const email = 'signup-test@leticia.invalid';
const credentials = [{ email: 'provider@leticia.invalid', provider: 'fixture' }];
const writes = [];
const secret = randomBytes(32).toString('hex');
const userId = '1234567890abcdef12345678';
let signupToken;
class Record {
  constructor(fields) { Object.assign(this, fields); }
  async save() { writes.push(this); }
}
class User extends Record {
  _id = userId;
  static findOne() { return { exec: async () => null }; }
  async populate(path) {
    assert.equal(path, 'roles');
    await Promise.resolve();
    this.roles = [{ name: 'user' }];
    return this;
  }
}
class Credential extends Record {
  static findOne(filter) {
    return { exec: async () => credentials.find(record => record.email === filter.email &&
      (!filter.password?.$exists || record.password !== undefined)) };
  }
  async save() { await super.save(); credentials.push(this); }
}
const db = {
  user: User, credential: Credential, userdata: Record,
  role: { findOne: () => ({ exec: () => ({ _id: 'role' }) }) },
  sessionflow: { findOne: () => ({ exec: () => ({}) }) }
};
const mocks = {
  '../models/index.js': { default: db },
  '../config/auth.js': { default: { secret } },
  '../constants.js': {},
  '../sessionFlow.js': { selectSessionFlow: () => ({}) },
  '../utils.js': { consoleError() {} },
  'human-readable-random-string': { default: () => 'fixture-user' },
  jsonwebtoken: { default: jwt },
  bcryptjs: { default: { hashSync: value => 'fixture-' + value, compareSync: (value, digest) => digest === 'fixture-' + value } }
};
async function load(file) {
  const mod = new SourceTextModule(await readFile(new URL('../../server/' + file, import.meta.url), 'utf8'));
  await mod.link(key => new SyntheticModule(Object.keys(mocks[key]), function () {
    for (const [name, value] of Object.entries(mocks[key])) this.setExport(name, value);
  }));
  await mod.evaluate();
  return mod.namespace;
}
const { default: verify } = await load('middlewares/verifySignup.js');
const { register } = await load('controllers/auth.js');
function signup(email, password) {
  const req = { body: { email, password } };
  return new Promise(resolve => {
    const res = {
      status(code) { this.code = code; return this; },
      cookie(name, value) {
        if (name === 'jwt') {
          const data = JSON.parse(value);
          assert.deepEqual(data.roles, ['ROLE_USER']);
          signupToken = data.accessToken;
        }
      },
      send(body) { resolve([this.code, body]); }
    };
    verify.checkDuplicateUsername(req, res, () => verify.checkRolesExisted(req, res, () => register(req, res)));
  });
}
assert.equal((await signup(email, 'first'))[0], 201);
const count = writes.length;
const duplicate = [401, { accessToken: null, message: 'Email already registered' }];
assert.deepEqual(await signup(email, 'different'), duplicate);
assert.deepEqual(await signup(email, 'first'), duplicate);
assert.equal(writes.length, count);
// Provider-only identities retain the prior manual signup behavior.
assert.equal((await signup('provider@leticia.invalid', 'manual'))[0], 201);
const beforeFailure = writes.length;
Credential.findOne = () => ({ exec: async () => { throw new Error('Lookup unavailable'); } });
assert.deepEqual(await signup(email, 'first'), [500, { message: 'Authentication failed' }]);
assert.equal(writes.length, beforeFailure);
User.findOne = () => ({ exec: async () => ({ username: 'taken' }) });
assert.equal((await signup(email, 'first'))[0], 400);
User.findOne = () => ({ exec: async () => { throw new Error('Lookup unavailable'); } });
assert.deepEqual(await signup(email, 'first'), [500, { message: 'Registration failed' }]);
assert.equal(writes.length, beforeFailure);
console.log('OK manual signup, duplicates, provider-only fixture and failed lookup (controlled IO)');

const { default: auth } = await load('middlewares/authJWT.js');
function identify(token) {
  const req = { headers: { 'x-access-token': token } };
  return new Promise(resolve => {
    const res = { status: code => ({ send: () => resolve(code) }) };
    auth.verifyToken(req, res, () => resolve(req.userId));
  });
}
assert.equal(await identify(signupToken), userId);
assert.equal(await identify(), 403);
assert.equal(await identify(jwt.sign({ id: userId }, secret)), 401);
assert.equal(await identify(jwt.sign({ data: { id: 'invalid' } }, secret)), 401);
assert.equal(await identify(jwt.sign({ data: { id: userId } }, randomBytes(32))), 401);
assert.equal(await identify(jwt.sign({ data: { id: userId } }, secret, { expiresIn: -1 })), 401);
console.log('OK signup JWT identity, missing token, malformed identity, wrong key and expiration');

async function adminCheck() {
  const res = {
    status(code) { this.code = code; return this; },
    send(body) { this.body = body; }
  };
  let calls = 0;
  await auth.isAdmin({ userId: 'fixture-user' }, res, () => { calls++; });
  return [res.code, calls];
}

User.findById = () => ({ exec: async () => null });
assert.deepEqual(await adminCheck(), [403, 0]);
User.findById = () => ({ exec: async () => ({ roles: ['role'] }) });
db.role.find = () => ({ exec: async () => [{ name: 'user' }] });
assert.deepEqual(await adminCheck(), [403, 0]);
db.role.find = () => ({ exec: async () => [{ name: 'admin' }] });
assert.deepEqual(await adminCheck(), [undefined, 1]);
db.role.find = () => ({ exec: async () => { throw new Error('Lookup unavailable'); } });
assert.deepEqual(await adminCheck(), [500, 0]);
console.log('OK admin middleware, missing user, ordinary user and failed role lookup (controlled IO)');
