// node --test tests/voiceDialogue.test.cjs after installing the frontend dependencies.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const frontend = path.resolve(__dirname, '../Note-taking app frontend（V2.0）');
const esbuild = require(require.resolve('esbuild', { paths: [frontend] }));
let respond;
before(async () => {
  const compiled = await esbuild.build({
    entryPoints: [path.join(frontend, 'src/app/services/voiceDialogue.ts')],
    write: false,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'es2022',
  });
  ({ respond } = await import(
    'data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].contents).toString('base64')
  ));
});

function session() {
  const writes = [],
    calls = [],
    stars = [];
  const control = new AbortController();
  const model = {
    account: true,
    ready: true,
    notes: [{ id: 'n', status: 'inbox', content: '周末去散步', updatedAt: '2026-12-14T10:00:00Z', createdAt: 1 }],
    p: { rev: 1, stars: [], chat: true },
    view: { interests: [] },
  };
  let last;
  const handlers = {
    model,
    agent: true,
    signal: control.signal,
    ask: async (...args) => {
      calls.push(args);
      return { kind: 'answer', text: '试着写一句 [S1]。', sources: [], steps: [] };
    },
    save: async (text, id) => {
      writes.push({ text, id });
      return true;
    },
    star: async (target, value) => {
      stars.push({ target, value });
      model.p.rev++;
      return true;
    },
  };
  return {
    writes,
    calls,
    stars,
    control,
    model,
    handlers,
    async say(text) {
      last = await respond(text, last, handlers);
      return last;
    },
  };
}

test('recording reads back the exact draft; only a separate, explicit confirmation writes once', async () => {
  const { say, writes } = session();
  await say('记一下');
  const draft = '下次散步时留意街角的花';
  assert.ok((await say(draft)).say.includes(draft));
  await say('再说一遍');
  assert.equal(writes.length, 0);
  await say('确认保存。');
  await say('确认保存');
  assert.equal(writes.length, 1);
  assert.equal(writes[0].text, draft);
  assert.match(writes[0].id, /^[a-f0-9]{32}$/);
});

test('negative, vague, unrelated, compound and stale confirmations never write', async () => {
  for (const line of [
    '是',
    '确认',
    '好',
    '取消',
    '别保存',
    '确认收藏',
    '确认保存吗？',
    '确认保存然后转发',
    '新话题',
  ]) {
    const { say, writes } = session();
    await say('帮我记一下明天去散步');
    await say(line);
    await say('确认保存');
    assert.equal(writes.length, 0, line);
  }
  const { say, writes } = session();
  await say('记一下，' + '想'.repeat(200));
  await say('确认保存');
  assert.equal(writes.length, 0);
});

test('bookmark confirmation, undo and navigation use only the exact pending target', async () => {
  const { say, stars } = session();
  await say('帮我收藏周末去散步');
  assert.equal(stars.length, 0);
  await say('确认收藏');
  await say('撤销收藏');
  await say('撤销收藏');
  assert.deepEqual(
    stars.map((s) => [s.target.id, s.target.rev, s.value]),
    [
      ['n', 1, true],
      ['n', 2, false],
    ]
  );
  await say('打开思链');
  await say('取消');
  assert.equal((await say('确认打开')).path, undefined);
  await say('打开思链');
  assert.equal((await say('确认打开')).path, '/sichain');
});

test('cloud authorization is single-use, rechecks the profile, and excludes old answers', async () => {
  const { say, calls, model } = session();
  await say('问云端，怎么开始写作？');
  await say('好');
  assert.equal(calls.length, 0);
  await say('问云端，怎么开始写作？');
  await say('允许资料和偏好');
  assert.deepEqual(calls[0][1], { consent: true, library: true, profile: true });
  await say('再短一点');
  assert.equal(calls.length, 1);
  await say('只发问题');
  assert.deepEqual(calls[1][1], { consent: true, library: false, profile: false });
  assert.deepEqual(calls[1][3], { consent: true, previousInputs: ['怎么开始写作？'] });
  await say('再短一点');
  model.p.chat = false;
  await say('允许用偏好');
  assert.equal(calls.length, 2);
  await say('问云端，我现在有点累');
  await say('只发问题');
  assert.equal(calls.length, 2);
});

test('cloud follow-up remains read-only even on a malformed response', async () => {
  const { say, writes, handlers } = session();
  await say('问云端，搜写作');
  await say('只发问题');
  await say('可以具体一点吗？');
  handlers.ask = async () => ({ kind: 'capture', text: 'unexpected', steps: [], sources: [] });
  assert.match((await say('只发问题')).text, /追问只能查询/);
  await say('确认保存');
  assert.equal(writes.length, 0);
});

test('spoken exit, manual fallback and cancellation preempt any pending action', async () => {
  const { say, writes, control } = session();
  await say('记一下，明天要去图书馆');
  assert.equal((await say('结束对话')).exit, 'end');
  assert.equal((await say('改用文字')).exit, 'manual');
  await say('记一下，明天要去图书馆');
  control.abort();
  await assert.rejects(say('确认保存'));
  assert.equal(writes.length, 0);
});

test('invalid revisions fail closed and the conversation can continue', async () => {
  const { say, model, stars } = session();
  model.notes[0].updatedAt = 'invalid-date';
  assert.match((await say('帮我收藏周末去散步')).text, /刷新/);
  await say('确认收藏');
  assert.equal(stars.length, 0);
  assert.match((await say('你好')).text, /我在/);
});
