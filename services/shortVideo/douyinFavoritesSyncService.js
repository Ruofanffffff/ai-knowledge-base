'use strict';

const { normalizeUrl } = require('./shortVideoUrlService');

class DouyinFavoritesSyncError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'DouyinFavoritesSyncError';
    this.code = code;
  }
}

function resolveDailyLimit(value) {
  const n = Number(value);
  if (Number.isFinite(n)) return n;
  const env = Number(process.env.SHORT_VIDEO_DAILY_LIMIT || 30);
  return Number.isFinite(env) ? env : 30;
}

function startOfDay(now) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  return start;
}

async function syncFavorites(input = {}, deps = {}) {
  const { userId, ownerId } = input;
  if (!userId) throw new DouyinFavoritesSyncError('UNAUTHORIZED', 'Unauthorized');
  if (!ownerId) {
    throw new DouyinFavoritesSyncError(
      'DOUYIN_FAVORITES_OWNER_NOT_CONFIGURED',
      '服务器未配置抖音收藏同步账号'
    );
  }
  if (String(userId) !== String(ownerId)) {
    throw new DouyinFavoritesSyncError('DOUYIN_ACCOUNT_FORBIDDEN', '只有账号主人可以同步抖音收藏');
  }

  const cli = deps.cli || require('./douyinCliService');
  const dal = deps.dal || require('./shortVideoDAL');
  const now = deps.now instanceof Date ? deps.now : new Date();

  if (typeof cli.isEnabled === 'function' && !cli.isEnabled()) {
    throw new DouyinFavoritesSyncError('DOUYIN_CLI_DISABLED', '抖音收藏同步已关闭');
  }

  const requested = Number(input.count) || 10;
  const count = Math.min(20, Math.max(1, Math.trunc(requested)));
  const favorites = await cli.listFavorites({ count });

  const dailyLimit = resolveDailyLimit(input.dailyLimit);
  const used = Number(await dal.countSourcesSince(userId, startOfDay(now))) || 0;
  const created = [];
  const skipped = [];
  const failed = [];
  const seen = new Set();
  let limited = false;

  for (const favorite of favorites) {
    let normalizedUrl;
    try {
      normalizedUrl = normalizeUrl(favorite.canonicalUrl).normalizedUrl;
    } catch (error) {
      failed.push({ url: favorite.canonicalUrl, error: String(error?.message || error) });
      continue;
    }

    if (seen.has(normalizedUrl)) {
      skipped.push({ url: normalizedUrl, reason: 'duplicate' });
      continue;
    }
    seen.add(normalizedUrl);

    const existing = await dal.findLatestByUrl(userId, normalizedUrl);
    if (existing) {
      skipped.push({ url: normalizedUrl, reason: 'existing' });
      continue;
    }

    if (dailyLimit > 0 && used + created.length >= dailyLimit) {
      limited = true;
      break;
    }

    let source = null;
    try {
      source = await dal.createSource({
        userId,
        platform: 'douyin',
        originalUrl: favorite.shareUrl || normalizedUrl,
        normalizedUrl,
        inputText: favorite.title ? `抖音收藏：${favorite.title}` : null,
        ingestLevel: 'L3',
        status: 'preparing',
        progress: { stage: 'preparing' },
      });

      const buildMeta = typeof cli.buildMetaFromFavorite === 'function'
        ? cli.buildMetaFromFavorite
        : require('./douyinCliService').buildMetaFromFavorite;
      const meta = buildMeta(favorite);

      await dal.createArtifact({
        sourceId: source.id,
        kind: 'meta',
        payload: JSON.stringify(meta),
        metadata: {
          status: meta.status,
          finalUrl: meta.finalUrl,
          origin: 'douyin_cli_favorites',
        },
      });

      await dal.updateSource(source.id, {
        status: 'queued',
        progress: { stage: 'queued' },
      });

      created.push({
        sourceId: source.id,
        title: favorite.title,
        url: normalizedUrl,
      });
    } catch (error) {
      if (source?.id) {
        await dal
          .updateSource(source.id, {
            status: 'failed',
            progress: { stage: 'failed' },
            error: String(error?.message || error),
          })
          .catch(() => {});
      }
      failed.push({ url: normalizedUrl, error: String(error?.message || error) });
    }
  }

  return {
    fetched: favorites.length,
    created,
    skipped,
    failed,
    limited,
  };
}

module.exports = {
  DouyinFavoritesSyncError,
  syncFavorites,
};
