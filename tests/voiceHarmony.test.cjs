// Exercise the actual browser-side ArkWeb adapter. No microphone, network or HAP required.
const { test, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const frontend = path.resolve(__dirname, '../Note-taking app frontend（V2.0）');
const esbuild = require(require.resolve('esbuild', { paths: [frontend] }));
let hearLine, SpeechService, supportsConversation, subscribeVoices;

before(async () => {
  const result = await esbuild.build({
    stdin: {
      contents:
        "export { hearLine, supportsConversation, subscribeVoices } from './voiceAudio'; export { SpeechService } from './speechService';",
      resolveDir: path.join(frontend, 'src/app/services'),
    },
    write: false,
    bundle: true,
    platform: 'browser',
    format: 'esm',
    target: 'es2022',
    define: { 'import.meta.env': '{}' },
  });
  ({ hearLine, SpeechService, supportsConversation, subscribeVoices } = await import(
    'data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64')
  ));
});

afterEach(() => {
  delete global.window;
});

function bridge({ legacy = false, ready = true } = {}) {
  const state = { id: '', cancels: [], stops: [] };
  global.window = {
    setTimeout,
    shisiHarmony: {
      startSpeech() {},
      stopSpeech() {
        queueMicrotask(() => emit('end'));
      },
    },
  };
  const emit = (kind, text = '', extra = {}) => {
    const result = kind === 'partial' || kind === 'final';
    const payload = legacy
      ? { text, message: text }
      : {
          sessionId: state.id,
          text,
          ...(result && {
            segmentIndex: 0,
            isFinal: kind === 'final',
            isLast: kind === 'final',
          }),
          ...extra,
        };
    window.__shisiSpeechEvent?.(result && !legacy ? 'result' : kind, JSON.stringify(payload));
  };
  if (!legacy)
    Object.assign(window.shisiHarmony, {
      startSpeechV2(lang, id) {
        state.id = id;
        if (ready) emit('start');
      },
      stopSpeechV2(id) {
        state.stops.push(id);
        queueMicrotask(() => emit('end', '', { sessionId: id }));
      },
      cancelSpeechV2(id) {
        state.cancels.push(id);
      },
    });
  return Object.assign(emit, { state });
}

const listen = (control = new AbortController()) => hearLine(control.signal, () => {});

for (const [isFinal, isLast] of [
  [false, false],
  [false, true],
  [true, false],
  [true, true],
]) {
  test('only a confirmed last segment and end can complete speech ' + [isFinal, isLast], async () => {
    const emit = bridge();
    const result = listen();
    emit('result', '确认保存', { isFinal, isLast, segmentIndex: 0 });
    emit('end');
    if (isFinal && isLast) assert.equal(await result, '确认保存');
    else await assert.rejects(result, /incomplete speech/);
  });
}

test('Harmony waits for start, discards unready results and bounds error details', async () => {
  const emit = bridge({ ready: false });
  const changes = [],
    errors = [],
    finals = [];
  await SpeechService.startListening(
    { requireFinal: true },
    {
      onListeningChange: (v) => changes.push(v),
      onError: (e) => errors.push(e),
      onFinal: (v) => finals.push(v),
    }
  );
  assert.deepEqual(changes, []);
  emit('error', 'private message', { stage: 'permission', errorCode: 17, message: 'private message' });
  assert.deepEqual(changes, [false]);
  assert.match(errors[0], /权限.*17/);
  assert.doesNotMatch(errors[0], /private/);
  emit('final', '确认保存');
  assert.deepEqual(finals, []);
  assert.deepEqual(emit.state.cancels, [emit.state.id]);
  const result = listen();
  emit('final', '确认收藏');
  emit('start');
  emit('end');
  await assert.rejects(result, /incomplete speech/);
});

test('Harmony keeps confirmed segments and replaces the current partial only', async () => {
  const emit = bridge();
  const result = listen();
  emit('final', '不用保存，', { isLast: false });
  emit('final', '不用保存，', { isLast: false });
  emit('partial', '确认保存', { segmentIndex: 1 });
  emit('final', '取消', { segmentIndex: 1 });
  emit('end');
  assert.equal(await result, '不用保存，取消');
});

test('Harmony rejects missing segments, missing flags and conflicting finals', async () => {
  for (const invalid of [
    { segmentIndex: 1 },
    { isLast: undefined },
    { isFinal: 'true' },
    { isLast: 1 },
    null,
  ]) {
    const emit = bridge();
    const result = listen();
    if (!invalid) emit('final', '取消');
    emit('final', '确认收藏', invalid || {});
    emit('end');
    await assert.rejects(result, /incomplete speech/);
  }
});

test('Harmony abort during startup cancels immediately, late events cannot reach another listener', async () => {
  const emit = bridge({ ready: false });
  const controller = new AbortController();
  const old = listen(controller);
  const sessionId = emit.state.id;
  controller.abort();
  assert.deepEqual(emit.state.cancels, [sessionId]);
  await assert.rejects(old, { name: 'AbortError' });
  const fresh = listen();
  assert.ok(emit.state.id && emit.state.id !== sessionId);
  emit('start', '', { sessionId });
  emit('final', '允许查资料', { sessionId });
  emit('end', '', { sessionId });
  emit('start');
  emit('final', '取消');
  emit('end');
  assert.equal(await fresh, '取消');
});

test('Harmony finish waits for final then end and concurrent stops share the result', async () => {
  const emit = bridge();
  const finals = [];
  window.shisiHarmony.stopSpeechV2 = (id) => {
    emit.state.stops.push(id);
    queueMicrotask(() => {
      emit('final', '完成');
      emit('end');
    });
  };
  const handle = await SpeechService.startListening(
    { requireFinal: true },
    { onFinal: (v) => finals.push(v) }
  );
  await Promise.all([handle.stop(), handle.stop()]);
  assert.deepEqual(finals, ['完成']);
  assert.deepEqual(emit.state.stops, [emit.state.id]);
  assert.deepEqual(emit.state.cancels, []);
});

test('Harmony failure on stop cancels and refuses the provisional final', async () => {
  const emit = bridge();
  window.shisiHarmony.stopSpeechV2 = () => {
    throw Error('private');
  };
  const finals = [],
    errors = [];
  const handle = await SpeechService.startListening(
    { requireFinal: true },
    {
      onFinal: (v) => finals.push(v),
      onError: (v) => errors.push(v),
    }
  );
  emit('final', '确认保存');
  await handle.stop();
  emit('end');
  assert.deepEqual(finals, []);
  assert.deepEqual(emit.state.cancels, [emit.state.id]);
  assert.match(errors[0], /停止/);
});

test('legacy only supports editable drafts and never declares readiness on early start', async () => {
  const emit = bridge({ legacy: true });
  const changes = [],
    drafts = [];
  const handle = await SpeechService.startListening(
    {},
    {
      onListeningChange: (v) => changes.push(v),
      onFinal: (v) => drafts.push(v),
    }
  );
  emit('start');
  emit('start');
  assert.deepEqual(changes, []);
  emit('partial', '待校对');
  await handle.stop();
  assert.deepEqual(drafts, ['待校对']);
  const strict = await SpeechService.startListening({ requireFinal: true }, {});
  assert.equal(strict.started, false);
});

for (const phrase of ['确认保存', '允许查资料']) {
  test('Harmony partial followed by end cannot authorize ' + phrase, async () => {
    const emit = bridge();
    const shown = [];
    const result = hearLine(new AbortController().signal, (text) => shown.push(text));
    emit('partial', phrase);
    emit('end');
    await assert.rejects(result, /incomplete speech/);
    assert.deepEqual(shown, [phrase]);
    assert.equal(window.__shisiSpeechEvent, undefined);
  });
}

test('Harmony uses the corrected final once and ignores callbacks after end', async () => {
  const emit = bridge();
  const result = hearLine(new AbortController().signal, () => {});
  const late = window.__shisiSpeechEvent;
  emit('partial', '确认保存');
  emit('final', '取消');
  emit('final', '取消');
  emit('end');
  late('final', JSON.stringify({ text: '确认保存' }));
  assert.equal(await result, '取消');
});

test('Harmony does not use an earlier final when a later fragment is unfinished', async () => {
  const emit = bridge();
  const result = hearLine(new AbortController().signal, () => {});
  emit('final', '确认保存');
  emit('partial', '等一下');
  emit('end');
  await assert.rejects(result, /incomplete speech/);
});

test('Harmony cannot authorize a final when the recorder never confirms stop', async () => {
  const emit = bridge();
  window.shisiHarmony.stopSpeechV2 = () => {};
  const result = hearLine(new AbortController().signal, () => {});
  emit('final', '确认收藏');
  await assert.rejects(result, /incomplete speech/);
  assert.deepEqual(emit.state.cancels, [emit.state.id]);
  assert.equal(window.__shisiSpeechEvent, undefined);
});

test('Harmony manual dictation retains its draft on stop for editing', async () => {
  const emit = bridge();
  const drafts = [];
  const handle = await SpeechService.startListening({}, { onFinal: (text) => drafts.push(text) });
  emit('partial', '待核对的句子');
  await handle.stop();
  assert.deepEqual(drafts, ['待核对的句子']);
});

test('abort after ready bypasses normal finish, even once the handle is available', async () => {
  const emit = bridge();
  const controller = new AbortController();
  const promise = listen(controller);
  await Promise.resolve();
  emit('final', '确认保存');
  controller.abort();
  await assert.rejects(promise, { name: 'AbortError' });
  assert.deepEqual(emit.state.stops, []);
  assert.deepEqual(emit.state.cancels, [emit.state.id]);
  assert.equal(window.__shisiSpeechEvent, undefined);
});

test('startup and recording deadlines cancel once and allow a fresh session', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const ready of [false, true]) {
    const emit = bridge({ ready });
    const errors = [];
    const h = await SpeechService.startListening(
      { maxDurationMs: 24000 },
      { onError: (e) => errors.push(e) }
    );
    t.mock.timers.tick(ready ? 24000 : 12000);
    await h.stop();
    assert.equal(errors.length, 1);
    assert.match(errors[0], /超时/);
    assert.deepEqual(emit.state.cancels, [emit.state.id]);
    assert.equal(window.__shisiSpeechEvent, undefined);
  }
});

test('replacement cancels the old session and ignores callbacks with its id', async () => {
  const emit = bridge();
  const drafts = [];
  const first = await SpeechService.startListening({}, { onFinal: () => assert.fail('stale final') });
  const sessionId = emit.state.id;
  await SpeechService.startListening({}, { onFinal: (text) => drafts.push(text) });
  assert.deepEqual(emit.state.cancels, [sessionId]);
  await first.stop();
  emit('final', '旧草稿', { sessionId });
  emit('end', '', { sessionId });
  emit('final', '新草稿');
  emit('end');
  assert.deepEqual(drafts, ['新草稿']);
});

test('10 seconds of silence requests finish and cannot submit empty input', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const emit = bridge();
  const result = listen();
  await Promise.resolve();
  t.mock.timers.tick(10000);
  await assert.rejects(result, /incomplete speech/);
  assert.deepEqual(emit.state.stops, [emit.state.id]);
  assert.deepEqual(emit.state.cancels, []);
});

test('only local Chinese voices enable a session bridge, and subscriptions can detach', () => {
  for (const legacy of [true, false]) {
    bridge({ legacy });
    const synth = new EventTarget();
    window.speechSynthesis = synth;
    window.SpeechSynthesisUtterance = class {};
    const events = [];
    const detach = subscribeVoices(() => events.push(supportsConversation()));
    for (const [lang, localService] of [
      ['zh-CN', false],
      ['en-US', true],
      ['zh_Hans', true],
    ]) {
      synth.getVoices = () => [{ lang, localService }];
      synth.dispatchEvent(new Event('voiceschanged'));
    }
    detach();
    synth.dispatchEvent(new Event('voiceschanged'));
    assert.deepEqual(events, [false, false, !legacy]);
    synth.getVoices = () => {
      throw new Error('synthesis disabled');
    };
    assert.equal(supportsConversation(), false);
  }
});
