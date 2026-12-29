// Run only with a disposable mongod on loopback. See README.md.
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import express from 'express';
import { assert, json, request } from './helpers.mjs';

assert(process.env.REGRESSION_ALLOW_WRITES === '1' &&
  process.argv.length === 3 && process.argv[2] === '--write',
  'Requires REGRESSION_ALLOW_WRITES=1 and --write');
const port = process.env.REGRESSION_MONGO_TEST_PORT;
assert(/^\d{1,5}$/.test(port) && +port > 0 && +port <= 65535, 'Set REGRESSION_MONGO_TEST_PORT');
const prefix = 'regression-' + randomUUID();
console.log('Writing disposable databases with prefix', prefix);
const url = 'mongodb://127.0.0.1:' + port + '/' + prefix;
process.env.MONGODB_DATA_URL = url + '-data';
process.env.MONGODB_USER_URL = url + '-user';

const { default: db, initializeDatabase } = await import('../../server/models/index.js');
try {
  await initializeDatabase();
  assert.equal(db.dataDb.name, prefix + '-data');
  assert.equal(db.userDb.name, prefix + '-user');
  const data = db.dataDb.db;
  const users = db.userDb.db;
  const counter = { configName: 'TaskRequestCount' };
  const configs = data.collection('serverconfigs');
  assert.equal((await configs.findOne(counter)).numberValue, 0);
  const roles = await data.collection('roles').find().sort({ name: 1 }).toArray();
  assert.deepEqual(roles.map(role => role.name), ['admin', 'user']);

  await configs.updateOne(counter, { $inc: { numberValue: 3 } });
  await initializeDatabase();
  assert.equal(await configs.countDocuments(counter), 1);
  assert.equal((await configs.findOne(counter)).numberValue, 3);
  assert.deepEqual(await data.collection('roles').find().sort({ name: 1 }).toArray(), roles);
  console.log('OK initial roles and counter preserved on repeated initialization');

  const username = 'fixture';
  const user = await db.user.create({ username, roles: [roles[1]._id] });
  await user.populate('roles');
  assert.equal(user.roles[0].name, 'user');
  await db.credential.create({ username, email: 'fixture@leticia.invalid' });
  assert.equal(await data.collection('users').countDocuments({ username }), 1);
  assert.equal(await users.collection('credentials').countDocuments({ username }), 1);
  assert.equal(await data.collection('credentials').countDocuments({}), 0);
  assert.equal(await users.collection('users').countDocuments({}), 0);
  console.log('OK populated roles and separate user/credential databases');

  for (const [model, key] of [[db.document, 'docId'], [db.sessionflow, 'sessionFlowId']]) {
    await model.init();
    const indexes = await model.listIndexes();
    assert(indexes.some(index => index.unique && index.key[key] === 1), key);
  }
  console.log('OK unique indexes for documents and session flows');

  // Exercise only these two routers against the disposable databases.
  const app = express();
  app.use(express.json());
  app.use('/tasks', (await import('../../server/routes/tasks.js')).default);
  app.use('/userdata', (await import('../../server/routes/userdata.js')).default);
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port;
    await db.searchtask.create({ searchTaskId: 'A', title: 'A', description: 'fixture' });
    const tasks = json(await request(new URL('/tasks/shuffle?username=fixture', base)));
    assert.deepEqual(tasks.map(task => task.searchTaskId), ['A']);
    assert.equal((await configs.findOne(counter)).numberValue, 4);
    const requests = await data.collection('taskrequests').find({ username }).toArray();
    assert.equal(requests.length, 1);
    assert.equal(requests[0].taskRequestNumber, 4);
    assert.deepEqual(requests[0].taskOrder, ['A']);

    for (const stageIndex of [0, 1]) {
      const body = { username, state: { stageIndex }, sessionFlow: { stages: ['fixture'] } };
      json(await request(new URL('/userdata/fixture', base), { method: 'POST', body }));
      const snapshots = await data.collection('userdata').find({ username }).toArray();
      assert.equal(snapshots.length, 1);
      assert.deepEqual(snapshots[0].state, body.state);
      assert.deepEqual(snapshots[0].sessionFlow, body.sessionFlow);
    }
    console.log('OK assignment uses incremented counter and progress updates one snapshot');
  } finally {
    server.close();
  }
} finally {
  await Promise.all([db.dataDb.close(), db.userDb.close()]);
}
