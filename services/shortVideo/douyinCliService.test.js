const {
  parseFavoriteItem,
  parseFavoritesResponse,
  buildMetaFromFavorite,
  toCanonicalDouyinUrl,
} = require('./douyinCliService');

function makeItem(overrides = {}) {
  return {
    ItemInfo: {
      BaseInfo: {
        Id: 1234567890123456789,
        CreateTime: 1797095738,
        Desc: '测试视频标题 #测试',
        Caption: '#测试',
        ItemTitle: '测试视频标题',
        OpenUserId: 'open-author-1',
      },
      ShareInfo: {
        Url: 'https://www.iesdouyin.com/share/video/1234567890123456789/?region=CN&mid=1',
      },
      VideoInfo: {
        Cover: {
          UrlList: ['https://img.example/cover.jpg'],
        },
      },
      StatisticsInfo: {
        CommentCountI64: 1100,
        DiggCountI64: 55737,
        ShareCountI64: 11847,
        CollectCount: 43636,
      },
    },
    RelatedUserInfo: {
      'author-key': {
        BaseInfo: {
          OpenId: 'open-author-1',
          Nickname: '测试作者',
        },
      },
    },
    ...overrides,
  };
}

test('parseFavoriteItem extracts video metadata and canonical url', () => {
  const parsed = parseFavoriteItem(makeItem());

  expect(parsed.videoId).toBe('1234567890123456789');
  expect(parsed.canonicalUrl).toBe('https://www.douyin.com/video/1234567890123456789');
  expect(parsed.title).toBe('测试视频标题');
  expect(parsed.description).toBe('测试视频标题 #测试');
  expect(parsed.coverUrl).toBe('https://img.example/cover.jpg');
  expect(parsed.authorName).toBe('测试作者');
  expect(parsed.shareUrl).toContain('iesdouyin.com/share/video/1234567890123456789');
  expect(parsed.stats).toEqual({
    diggCount: 55737,
    commentCount: 1100,
    shareCount: 11847,
    collectCount: 43636,
  });
});

test('parseFavoritesResponse keeps video favorites and skips non-video items', () => {
  const slides = makeItem({
    ItemInfo: {
      BaseInfo: {
        Id: 777,
        Desc: '图文收藏',
        ItemTitle: '图文',
      },
      ShareInfo: { Url: 'https://www.iesdouyin.com/share/note/777/' },
    },
  });
  const response = {
    ok: true,
    data: {
      err_no: 0,
      data: { Items: [makeItem(), slides] },
    },
  };

  const list = parseFavoritesResponse(response);

  expect(list).toHaveLength(1);
  expect(list[0].videoId).toBe('1234567890123456789');
});

test('buildMetaFromFavorite matches the meta artifact shape used by the worker', () => {
  const favorite = parseFavoriteItem(makeItem());
  const meta = buildMetaFromFavorite(favorite);

  expect(meta.ok).toBe(true);
  expect(meta.status).toBe(200);
  expect(meta.finalUrl).toBe('https://www.douyin.com/video/1234567890123456789');
  expect(meta.transcriptUrl).toContain('iesdouyin.com/share/video/1234567890123456789');
  expect(meta.title).toBe('测试视频标题');
  expect(meta.image).toBe('https://img.example/cover.jpg');
});

test('parseFavoritesResponse maps AUTH_REQUIRED to DOUYIN_AUTH_REQUIRED', () => {
  let error = null;
  try {
    parseFavoritesResponse({ ok: false, error: { code: 'AUTH_REQUIRED', message: 'login required' } });
  } catch (e) {
    error = e;
  }

  expect(error).toBeTruthy();
  expect(error.code).toBe('DOUYIN_AUTH_REQUIRED');
});

test('toCanonicalDouyinUrl rejects non-numeric ids', () => {
  expect(toCanonicalDouyinUrl('')).toBeNull();
  expect(toCanonicalDouyinUrl('abc')).toBeNull();
  expect(toCanonicalDouyinUrl(123)).toBe('https://www.douyin.com/video/123');
});
