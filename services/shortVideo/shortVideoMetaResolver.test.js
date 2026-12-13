const { selectMetaArtifact, resolveMeta } = require('./shortVideoMetaResolver');

test('selectMetaArtifact returns the latest valid meta artifact', () => {
  const selected = selectMetaArtifact([
    { kind: 'meta', payload: JSON.stringify({ title: 'old' }) },
    { kind: 'transcript', payload: 'text' },
    { kind: 'meta', payload: JSON.stringify({ title: 'new' }) },
    { kind: 'meta', payload: 'not-json' },
  ]);

  expect(selected.title).toBe('new');
});

test('resolveMeta reuses an existing meta artifact without fetching again', async () => {
  let fetchCalls = 0;
  let createCalls = 0;
  const dal = {
    listArtifacts: async () => [
      { kind: 'meta', payload: JSON.stringify({ ok: true, title: '收藏标题', finalUrl: 'https://www.douyin.com/video/1' }) },
    ],
    createArtifact: async () => {
      createCalls += 1;
    },
  };
  const fetchMeta = async () => {
    fetchCalls += 1;
    return { ok: true, title: '网页抓取' };
  };

  const meta = await resolveMeta({ id: 's1', normalizedUrl: 'https://www.douyin.com/video/1' }, { dal, fetchMeta });

  expect(meta.title).toBe('收藏标题');
  expect(fetchCalls).toBe(0);
  expect(createCalls).toBe(0);
});

test('resolveMeta fetches and stores meta when no artifact exists', async () => {
  let stored = null;
  const dal = {
    listArtifacts: async () => [],
    createArtifact: async (input) => {
      stored = input;
    },
  };
  const fetchMeta = async (url) => ({ ok: true, title: '网页抓取', finalUrl: url });

  const meta = await resolveMeta({ id: 's1', normalizedUrl: 'https://www.douyin.com/video/1' }, { dal, fetchMeta });

  expect(meta.title).toBe('网页抓取');
  expect(stored.kind).toBe('meta');
  expect(stored.sourceId).toBe('s1');
  expect(JSON.parse(stored.payload).title).toBe('网页抓取');
});
