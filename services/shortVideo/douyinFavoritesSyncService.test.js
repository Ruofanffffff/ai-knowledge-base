const { syncFavorites } = require('./douyinFavoritesSyncService');

function favorite(videoId, title = `视频${videoId}`) {
  return {
    videoId: String(videoId),
    canonicalUrl: `https://www.douyin.com/video/${videoId}`,
    shareUrl: `https://www.iesdouyin.com/share/video/${videoId}/`,
    title,
    description: title,
    coverUrl: `https://img.example/${videoId}.jpg`,
    authorName: '作者',
    createTime: 1,
    stats: { diggCount: 1, commentCount: 2, shareCount: 3, collectCount: 4 },
  };
}

function fakeDal(overrides = {}) {
  const calls = [];
  return {
    calls,
    countSourcesSince: async () => 0,
    findLatestByUrl: async () => null,
    createSource: async (input) => {
      calls.push(['createSource', input]);
      return { id: `source-${input.normalizedUrl.split('/').pop()}`, ...input };
    },
    createArtifact: async (input) => {
      calls.push(['createArtifact', input]);
      return { id: 'artifact-1', ...input };
    },
    updateSource: async (id, patch) => {
      calls.push(['updateSource', id, patch]);
      return { id, ...patch };
    },
    ...overrides,
  };
}

function fakeCli(items) {
  return {
    listFavorites: async () => items,
    buildMetaFromFavorite: (f) => ({ ok: true, finalUrl: f.canonicalUrl, title: f.title, image: f.coverUrl }),
  };
}

test('syncFavorites creates one source per new favorite and reuses the meta artifact', async () => {
  const dal = fakeDal({
    findLatestByUrl: async (_userId, url) => (url.endsWith('/222') ? { id: 'existing' } : null),
  });
  const cli = fakeCli([favorite(111), favorite(222)]);

  const result = await syncFavorites(
    { userId: 'owner-1', ownerId: 'owner-1', count: 10, dailyLimit: 30 },
    { dal, cli, now: new Date('2026-12-13T10:00:00Z') }
  );

  expect(result.created).toHaveLength(1);
  expect(result.created[0].sourceId).toBe('source-111');
  expect(result.skipped).toHaveLength(1);
  expect(result.skipped[0].reason).toBe('existing');

  const create = dal.calls.find(([name]) => name === 'createSource');
  expect(create[1].status).toBe('preparing');
  expect(create[1].normalizedUrl).toBe('https://www.douyin.com/video/111');
  expect(create[1].ingestLevel).toBe('L3');

  const artifact = dal.calls.find(([name]) => name === 'createArtifact');
  expect(artifact[1].kind).toBe('meta');
  expect(JSON.parse(artifact[1].payload).title).toBe('视频111');

  const queued = dal.calls.find(([name, , patch]) => name === 'updateSource' && patch.status === 'queued');
  expect(queued).toBeTruthy();
  expect(dal.calls.indexOf(artifact)).toBeLessThan(dal.calls.indexOf(queued));
});

test('syncFavorites skips duplicate favorites inside the same response', async () => {
  const dal = fakeDal();
  const cli = fakeCli([favorite(111), favorite(111, '重复标题')]);

  const result = await syncFavorites(
    { userId: 'owner-1', ownerId: 'owner-1', count: 10, dailyLimit: 30 },
    { dal, cli, now: new Date('2026-12-13T10:00:00Z') }
  );

  expect(result.created).toHaveLength(1);
  expect(result.skipped).toHaveLength(1);
  expect(result.skipped[0].reason).toBe('duplicate');
});

test('syncFavorites respects the daily limit', async () => {
  const dal = fakeDal({ countSourcesSince: async () => 3 });
  const cli = fakeCli([favorite(111)]);

  const result = await syncFavorites(
    { userId: 'owner-1', ownerId: 'owner-1', count: 10, dailyLimit: 3 },
    { dal, cli, now: new Date('2026-12-13T10:00:00Z') }
  );

  expect(result.limited).toBe(true);
  expect(result.created).toHaveLength(0);
  expect(dal.calls.some(([name]) => name === 'createSource')).toBe(false);
});

test('syncFavorites rejects users other than the configured owner', async () => {
  let error = null;
  try {
    await syncFavorites(
      { userId: 'someone-else', ownerId: 'owner-1', count: 10 },
      { dal: fakeDal(), cli: fakeCli([favorite(111)]) }
    );
  } catch (e) {
    error = e;
  }

  expect(error).toBeTruthy();
  expect(error.code).toBe('DOUYIN_ACCOUNT_FORBIDDEN');
});
