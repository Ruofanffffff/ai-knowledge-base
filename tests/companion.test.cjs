// node --test tests/companion.test.cjs (after prisma generate). Uses a new, isolated SQLite file.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

let core;
before(async () => {
  core = await import('../shared/companion.mjs');
});
const now = Date.UTC(2026, 11, 14, 10);
const day = 86400000;
const note = (id, content, age = 0) => ({ id, content, createdAt: now - age * day, status: 'inbox' });
const writing = [note('early', '我喜欢写作，先说重点', 12), note('recent', '今天在写作时我出门散步了。')];
const photo = [note('camera', '我喜欢拍照', 14), note('street', '今天出门拍照了。')];

test('questions, mixed instructions, cancellations and navigation are never captures', () => {
  for (const [input, kind] of [
    ['以前写作卡住时，我做了什么？', 'ask'],
    ['今天我去了哪里', 'ask'],
    ['明天几点开会', 'ask'],
    ['帮我收藏卡住就先走十分钟', 'star'],
    ['记下我今天做了什么？', 'clarify'],
    ['上次散步那件事，帮我处理一下。', 'clarify'],
    ['今天的想法帮我发给他', 'clarify'],
    ['今天备份后再删除', 'clarify'],
    ['帮我收藏《完整标题》', 'star'],
    ['收藏《标题》并分享', 'clarify'],
    ['不要保存我今天的记录', 'stop'],
    ['我今天有点累，想安静一会儿', 'moment'],
    ['今天又去街角拍照了', 'record'],
    ['打开思链', 'go'],
    ['', 'stop'],
  ])
    assert.equal(core.route(input).kind, kind, input);
  assert.equal(core.route('打开我的档案').path, '/portrait');
});

test('only distinct admissible originals count at the 7/90 day boundaries', () => {
  const a = note('a', '阅读');
  const invalid = [
    note('x', '朋友说喜欢阅读', 14),
    note('y', '我不喜欢阅读', 12),
    note('z', '阅读', 90),
    { ...note('s', '阅读', 10), sourceType: 'short_video' },
    { ...note('d', '阅读', 8), deleted: true },
    note('q', '怎么阅读？', 13),
    note('link', 'https://example.invalid 阅读', 22),
    note('future', '阅读', -7),
  ];
  const snapshot = (arr) => core.snapshot(arr, core.initial(), now).view;
  const single = snapshot([a, a, ...invalid]);
  assert.deepEqual(single.interests, []);
  assert.deepEqual(single.traces[0].ids, ['a']);
  assert.deepEqual(snapshot([a, note('b', '阅读', 7)]).interests, ['阅读']);
  assert.deepEqual(snapshot([a, note('b', '阅读', 6.99)]).interests, []);
  assert.deepEqual(snapshot([a, note('b', '阅读', 8), note('b', '改掉主题', 8)]).interests, []);
});

test('preference corrections, pause, style and clear survive recomputation without altering sources', () => {
  const notes = [...writing, ...photo];
  const original = JSON.stringify(notes);
  let p = core.initial();
  const update = (type, value) => {
    p = core.change(notes, p, { type, value, rev: p.rev }, now);
    return core.snapshot(notes, p, now).view;
  };
  assert.equal(update('exclude', '摄影').interests.includes('摄影'), false);
  assert.equal(update('restore', '摄影').interests.includes('摄影'), true);
  assert.equal(update('style', '分步说明').style, '分步说明');
  assert.equal(update('style', '').styleId, 'early');
  assert.equal(update('pin', '阅读').interests[0], '阅读');
  assert.deepEqual(update('learn', false).interests, ['阅读']);
  assert.throws(() => update('clear', false));
  assert.deepEqual(update('clear', true).traces, []);
  assert.ok(!p.letters && !p.chat && !p.learn);
  assert.equal(JSON.stringify(notes), original);
});

test('answers are grounded, personalisation can be bypassed and moment is not persisted', () => {
  const ctx = core.snapshot(writing, core.initial(), now);
  assert.ok(core.answer('以前写作怎么做？', writing, ctx).ids.includes('recent'));
  assert.deepEqual(core.answer('以前怎么拍照？', writing, ctx).ids, []);
  assert.equal(core.answer('只有十分钟', writing, ctx).why, '写作');
  assert.match(core.answer('只有十分钟', writing, ctx, false, '有点累').why, /近况/);
  assert.equal(core.answer('只有十分钟', writing, ctx, true, '有点累').why, '通用建议');
  assert.doesNotMatch(JSON.stringify(ctx), /有点累|出门散步/);
});

test('letter reminders require explicit opt-in, matching evidence, no unread, quiet hours and cooldown', () => {
  const view = core.snapshot(writing, core.initial(), now).view;
  const p = core.initial();
  assert.equal(core.due(p, view, now, 0), undefined);
  p.letters = true;
  assert.equal(core.due(p, view, now, 180), undefined);
  assert.equal(core.due(p, view, now, -720), undefined);
  assert.ok(core.due(p, view, now, 120));
  const sent = core.change(writing, p, { type: 'check', rev: 0, offset: 0 }, now);
  assert.ok(sent.unread);
  assert.equal(core.snapshot([], sent, now).p.unread, '');
  assert.equal(core.due(sent, view, now + 4 * day, 0), undefined);
  const seen = core.change(writing, sent, { type: 'read', value: true, id: sent.unread, rev: 1 }, now);
  assert.equal(core.due(seen, view, now + day, 0), undefined);
  for (const gap of [1, 3]) {
    const pick = core.due({ ...seen, gap }, view, now + gap * day, 0);
    assert.ok(pick && pick !== sent.unread);
  }
});

test('stale or ambiguous bookmarks never apply and undo requires the new revision', () => {
  const n = note('1', '卡住就先走十分钟');
  const p = core.initial();
  const cmd = {
    type: 'star',
    title: core.titleOf(n),
    version: core.noteVersion(n),
    id: n.id,
    rev: 0,
    value: true,
  };
  for (const notes of [[], [n, { ...n, id: '2' }], [{ ...n, id: '2' }], [{ ...n, content: '新内容' }]]) {
    assert.throws(() => core.change(notes, p, cmd, now), { status: 409 });
  }
  const saved = core.change([n], p, cmd, now);
  assert.throws(() => core.change([n], saved, cmd, now), { status: 409 });
  assert.deepEqual(core.change([n], saved, { ...cmd, value: false, rev: 1 }, now).stars, []);
  assert.throws(() => core.change([n], p, { rev: 0, type: 'delete' }, now), { status: 400 });
});

test('Express and Prisma isolate identities, deduplicate captures, validate ownership and expire edited sources', async (t) => {
  const root = path.join(__dirname, '..');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'shisi-companion-'));
  const schema = path.join(temp, 'schema.prisma');
  // Some SQLite schema engines require an existing empty file on the first db push.
  const fixture = path.join(temp, 'fixture.db');
  fs.writeFileSync(fixture, '', { flag: 'wx' });
  const url = 'file:' + fixture;
  const source = fs.readFileSync(path.join(root, 'prisma/schema.prisma'), 'utf8');
  assert.match(source, /url\s*=\s*"file:\.\.\/data\/knowledge_graph\.db"/);
  fs.writeFileSync(
    schema,
    source.replace(/url\s*=\s*"file:\.\.\/data\/knowledge_graph\.db"/, 'url = "' + url + '"')
  );
  execFileSync(
    process.execPath,
    [require.resolve('prisma/build/index.js'), 'db', 'push', '--schema', schema, '--skip-generate'],
    { cwd: temp, stdio: 'pipe' }
  );
  const { PrismaClient } = require('@prisma/client');
  const db = new PrismaClient({ datasourceUrl: url });
  t.after(async () => {
    await db.$disconnect();
    fs.rmSync(temp, { recursive: true, force: true });
  });
  // All replacements are confined to this test process, including Note DAL's default connection.
  function stub(key, exports) {
    const file = require.resolve(key);
    const previous = require.cache[file];
    require.cache[file] = { filename: file, loaded: true, exports };
    t.after(() => {
      if (previous) require.cache[file] = previous;
      else delete require.cache[file];
    });
  }
  stub('@prisma/client', {
    PrismaClient: class {
      constructor() {
        return db;
      }
    },
  });
  stub('../services/authService', {
    authMiddleware(req, res, next) {
      const id = req.get('X-Fixture');
      if (!id) return res.sendStatus(401);
      req.user = { id };
      next();
    },
    requirePermission(code) {
      return (req, res, next) =>
        code !== 'document:write' || req.user.id === 'denied' ? res.sendStatus(403) : next();
    },
  });
  let collected = 0;
  stub('../services/fragmentCollector', {
    collect: async () => {
      collected++;
    },
  });
  stub('../services/wiki/wikiDAL', { createSource: async () => {} });
  stub('../services/notes/attachmentDAL', {});
  const express = require('express');
  const app = express();
  app.use(require('../middleware/apiCors'));
  app.use(express.json());
  app.use('/notes', require('../routes/notesRoutes'));
  app.use('/companion', require('../routes/companionRoutes')(db));
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  t.after(() => server.close());
  const client = require('supertest')(server);
  const read = (id) => client.get('/companion').set('X-Fixture', id);
  const write = (id, cmd) => client.patch('/companion').set('X-Fixture', id).send(cmd);
  const create = (id, content) =>
    client
      .post('/notes')
      .set('X-Fixture', id)
      .send({ content, status: 'inbox', captureId: 'same-test-capture-01' });
  await client.get('/companion').expect(401);
  await client.patch('/companion').send({ rev: 0, type: 'chat', value: true }).expect(401);
  await write('one', { rev: '0', type: 'chat', value: true }).expect(400);
  await write('denied', { rev: 0, type: 'chat', value: true }).expect(403);
  const content = '今天我出门拍照了。';
  const first = (await create('one', content).expect(201)).body.data;
  assert.equal((await create('one', content).expect(200)).body.data.id, first.id);
  await create('one', '已变更').expect(409);
  assert.notEqual((await create('two', content).expect(201)).body.data.id, first.id);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(collected, 2);
  const old = await db.note.create({
    data: {
      userId: 'one',
      content: '我上周在街角拍照',
      tags: '[]',
      createdAt: new Date(Date.now() - 9 * day),
    },
  });
  const state = (await read('one').expect(200)).body;
  assert.deepEqual(state.view.interests, ['摄影']);
  assert.ok(!JSON.stringify(state).includes('街角'));
  assert.deepEqual((await read('two')).body.view.interests, []);
  const star = {
    type: 'star',
    rev: 0,
    id: first.id,
    title: core.titleOf(first),
    version: first.updatedAt,
    value: true,
  };
  await write('two', { ...star, userId: 'one' }).expect(409);
  await write('one', { rev: 0, type: 'setUserId', value: 'two' }).expect(400);
  const duplicate = await db.note.create({ data: { userId: 'one', content, tags: '[]' } });
  await write('one', star).expect(409);
  await db.note.delete({ where: { id: duplicate.id } });
  const original = await db.note.findUnique({ where: { id: first.id } });
  const starred = await write('one', star).expect(200);
  assert.deepEqual(starred.body.p.stars, [first.id]);
  await write('one', star).expect(409);
  const undo = await write('one', { ...star, rev: 1, value: false }).expect(200);
  assert.deepEqual(undo.body.p.stars, []);
  await write('one', { ...star, rev: 2 }).expect(200);
  await write('one', { type: 'exclude', value: '摄影', rev: 3 }).expect(200);
  assert.deepEqual((await read('one')).body.p.excluded, ['摄影']);
  await write('one', { type: 'restore', value: '摄影', rev: 4 }).expect(200);
  assert.deepEqual((await read('one')).body.p.excluded, []);
  await write('one', { type: 'letters', value: true, rev: 5 }).expect(200);
  assert.equal((await read('one')).body.p.letters, true);
  assert.deepEqual(await db.note.findUnique({ where: { id: first.id } }), original);
  await db.note.update({ where: { id: first.id }, data: { content: '我修改了这条记录' } });
  await write('one', { ...star, rev: 6, value: false }).expect(409);
  assert.deepEqual((await read('one')).body.view.interests, []);
  await db.note.deleteMany({ where: { userId: 'one', id: { in: [first.id, old.id] } } });
  const deleted = (await read('one')).body;
  assert.deepEqual(deleted.view.traces, []);
  assert.deepEqual(deleted.p.stars, []);
  assert.equal((await read('two')).body.p.rev, 0);
});

test('companion PATCH preflight allows JSON and authorization without changing the origin policy', async () => {
  const app = require('express')();
  app.use(require('../middleware/apiCors'));
  const origin = 'https://app.example.test';
  const res = await require('supertest')(app)
    .options('/api/companion')
    .set('Origin', origin)
    .set('Access-Control-Request-Method', 'PATCH')
    .set('Access-Control-Request-Headers', 'authorization,content-type')
    .expect(204)
    .expect('Access-Control-Allow-Origin', origin)
    .expect('Access-Control-Allow-Credentials', 'true');
  const headers = res.headers['access-control-allow-headers'].toLowerCase().split(/,\s*/);
  assert.ok(headers.includes('authorization') && headers.includes('content-type'));
  assert.ok(res.headers['access-control-allow-methods'].split(/,\s*/).includes('PATCH'));
});
