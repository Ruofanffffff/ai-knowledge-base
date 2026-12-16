// Exercise the actual browser-side ArkWeb adapter. No microphone, network or HAP required.
const { test, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const frontend = path.resolve(__dirname, '../Note-taking app frontend（V2.0）');
const esbuild = require(require.resolve('esbuild', { paths: [frontend] }));
let hearLine, SpeechService;

before(async () => {
  const result = await esbuild.build({
    stdin: {
      contents: "export { hearLine } from './voiceAudio'; export { SpeechService } from './speechService';",
      resolveDir: path.join(frontend, 'src/app/services'),
    },
    write: false,
    bundle: true,
    platform: 'browser',
    format: 'esm',
    target: 'es2022',
    define: { 'import.meta.env': '{}' },
  });
  ({ hearLine, SpeechService } = await import(
    'data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64')
  ));
});

afterEach(() => { delete global.window; });

function bridge() {
  global.window = {
    setTimeout,
    shisiHarmony: {
      startSpeech() {},
      stopSpeech() { queueMicrotask(() => emit('end')); },
    },
  };
  const emit = (kind, text = '') => window.__shisiSpeechEvent?.(kind, JSON.stringify({ text }));
  return emit;
}

for (const phrase of ['确认保存', '允许查资料']) {
  test('Harmony partial followed by end cannot authorize ' + phrase, async () => {
    const emit = bridge();
    const shown = [];
    const result = hearLine(new AbortController().signal, text => shown.push(text));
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
  window.shisiHarmony.stopSpeech = () => {};
  const result = hearLine(new AbortController().signal, () => {});
  emit('final', '确认收藏');
  await assert.rejects(result, /incomplete speech/);
  assert.equal(window.__shisiSpeechEvent, undefined);
});

test('Harmony manual dictation retains its draft on stop for editing', async () => {
  const emit = bridge();
  const drafts = [];
  const handle = await SpeechService.startListening({}, { onFinal: text => drafts.push(text) });
  emit('partial', '待核对的句子');
  await handle.stop();
  assert.deepEqual(drafts, ['待核对的句子']);
});
