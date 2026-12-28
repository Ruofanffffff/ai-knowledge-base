// Run with node --test tests/paperTopics.test.cjs after installing frontend dependencies.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { normalizeTags } = require('../services/notes/tagExtractor');
const frontend = path.resolve(__dirname, '../Note-taking app frontend（V2.0）');
const esbuild = require(require.resolve('esbuild', { paths: [frontend] }));
let model;
before(async () => {
  const result = await esbuild.build({
    entryPoints: [path.join(frontend, 'src/app/paper/topics.ts')],
    write: false,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'es2022',
  });
  const out = { exports: {} };
  new Function('module', 'exports', result.outputFiles[0].text)(out, out.exports);
  model = out.exports;
});
const page = (slug, sources = []) => ({ slug, title: slug, sources });
const ref = (id, type = 'note', sourceId = 'n1') => ({ id, sourceType: type, sourceId, title: '同名' });
test('shared sources group note revisions without merging same-titled notes or documents', () => {
  const pages = model.buildTopics(
    [
      page('a', [ref('one'), ref('two', 'note_edit')]),
      page('b', [ref('two', 'note_edit')]),
      page('c', [ref('three', 'document')]),
      page('d', [ref('four', 'note', 'n2')]),
    ],
    [{ id: 'n1', title: '现在的标题' }]
  );
  const links = model.connections(pages);
  assert.equal(pages[0].sources.size, 1);
  assert.deepEqual([...links.get('a')], ['b']);
  assert.deepEqual([...links.get('b')], ['a']);
  assert.equal(links.get('c').size, 0);
  assert.equal(links.get('d').size, 0);
  const source = model.shared(pages[1], pages[0])[0];
  assert.equal(source.path, '/siku/n1');
  assert.equal(source.title, '现在的标题');
  assert.equal([...pages[2].sources.values()][0].path, '/documents/n1');
});
test('legacy JSON ids reconcile with enriched refs, ignoring malformed or unsafe targets', () => {
  const pages = model.buildTopics(
    [
      { ...page('a', '["one","one",null]'), related: '["b","b","../unsafe","a"]' },
      page('b', [ref('one')]),
      page('c', [ref('bad', 'note', '../outside')]),
      page('d', '{bad'),
      page('../x'),
    ],
    []
  );
  assert.equal(pages.length, 4);
  assert.deepEqual(pages[0].related, ['b']);
  assert.equal(model.shared(pages[0], pages[1])[0].path, '/siku/n1');
  assert.equal([...pages[2].sources.values()][0].path, undefined);
  assert.equal(pages[3].sources.size, 0);
});
test('manual links and experiences survive backend tag validation and reload', () => {
  const rows = [
    page('学习-计划'),
    page('学习_计划'),
    page('阅读'),
    { ...page('长标题'.repeat(24)), id: '89dc7bb0-2bb0-4f32-8595-27e1a8c7205a' },
  ];
  const tags = rows.map(model.associationTag);
  assert.deepEqual(normalizeTags(tags), tags);
  const n = { id: 'n1', tags: normalizeTags(['原有标签', ...tags]) };
  const e = { id: 'n2', tags: normalizeTags([model.lessonTag, tags[0]]) };
  const pages = model.buildTopics(rows, [n, e]);
  assert.equal(pages[0].lessons[0].id, e.id);
  assert.equal(pages[0].sources.size, 1);
  assert.equal(model.connections(pages).get('阅读').size, 3);
  assert.equal(model.buildTopics(rows, [{ ...n, tags: n.tags.slice(0, 1) }, e])[0].sources.size, 0);
  assert.equal(n.tags[0], '原有标签');
});
test('guest tags create only local topics, deduplicating tags and ignoring server entries', () => {
  const pages = model.buildTopics(
    [page('remote')],
    [
      { id: 'local-1', tags: ['散步', '散步', '阅读'] },
      { id: 'local-2', tags: [model.lessonTag, '散步'] },
    ],
    true
  );
  assert.deepEqual(
    pages.map((t) => t.title),
    ['散步', '阅读']
  );
  assert.equal(model.shared(...pages).length, 1);
  assert.equal(pages[0].lessons.length, 1);
  assert.equal(pages[0].sources.size, 1);
});
test('large graphs stay bounded, prioritize real neighbors and can center any page', () => {
  const pages = model.buildTopics(
    Array.from({ length: 207 }, (_, i) => page('topic' + i, [ref(String(i), 'note', 'n' + (i % 89))])),
    []
  );
  const links = model.connections(pages);
  let order = [];
  for (const topic of pages) {
    const group = model.group(pages, topic, links.get(topic.slug), order);
    order = group.map((t) => t.slug);
    assert.equal(group[0], topic);
    assert.equal(new Set(order).size, 6);
    for (const target of links.get(topic.slug)) assert(order.includes(target));
  }
  assert.deepEqual(model.group(pages.slice(0, 1), pages[0], new Set(), order), [pages[0]]);
});
