'use strict';

const { execFile } = require('child_process');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);

const DEFAULT_TIMEOUT_MS = 30000;
const MAX_BUFFER = 8 * 1024 * 1024;

class DouyinCliError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'DouyinCliError';
    this.code = code;
    this.details = details;
  }
}

function isEnabled() {
  return String(process.env.DOUYIN_CLI_ENABLED ?? '1').trim() !== '0';
}

function getCliPath() {
  return String(process.env.DOUYIN_CLI_BIN || 'douyin-open-cli').trim() || 'douyin-open-cli';
}

function toCanonicalDouyinUrl(videoId) {
  const id = String(videoId ?? '').trim();
  if (!id || !/^\d+$/.test(id)) return null;
  return `https://www.douyin.com/video/${id}`;
}

function readCount(...values) {
  for (const value of values) {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return 0;
}

function pickAuthorName(item, baseInfo) {
  const related = item?.RelatedUserInfo && typeof item.RelatedUserInfo === 'object'
    ? Object.values(item.RelatedUserInfo)
    : [];
  const authors = related
    .map((entry) => entry?.BaseInfo)
    .filter((entry) => entry && typeof entry === 'object');
  const matched = authors.find((entry) => entry.OpenId && entry.OpenId === baseInfo?.OpenUserId);
  return String((matched || authors[0])?.Nickname || '').trim();
}

function parseFavoriteItem(item) {
  if (!item || typeof item !== 'object') return null;

  const info = item.ItemInfo || {};
  const baseInfo = info.BaseInfo || item.BaseInfo || {};
  const shareUrl = String(info.ShareInfo?.Url || item.ShareInfo?.Url || '').trim();
  const shareMatch = shareUrl.match(/\/video\/(\d+)/);
  if (!shareMatch) return null;

  const videoId = shareMatch[1];
  const canonicalUrl = toCanonicalDouyinUrl(videoId);
  if (!canonicalUrl) return null;

  const description = String(baseInfo.Desc || baseInfo.Caption || '').trim();
  const title = String(baseInfo.ItemTitle || description || `抖音视频 ${videoId}`).trim();
  const coverUrl = String(info.VideoInfo?.Cover?.UrlList?.[0] || item.VideoInfo?.Cover?.UrlList?.[0] || '').trim();
  const stats = info.StatisticsInfo || item.StatisticsInfo || {};

  return {
    videoId,
    canonicalUrl,
    shareUrl: shareUrl || canonicalUrl,
    title,
    description,
    coverUrl,
    authorName: pickAuthorName(item, baseInfo),
    createTime: readCount(baseInfo.CreateTime),
    stats: {
      diggCount: readCount(stats.DiggCountI64, stats.DiggCount),
      commentCount: readCount(stats.CommentCountI64, stats.CommentCount),
      shareCount: readCount(stats.ShareCountI64, stats.ShareCount),
      collectCount: readCount(stats.CollectCountI64, stats.CollectCount),
    },
  };
}

function normalizeErrorCode(rawCode) {
  const code = String(rawCode || '').trim();
  if (!code) return 'DOUYIN_CLI_ERROR';
  if (code === 'AUTH_REQUIRED') return 'DOUYIN_AUTH_REQUIRED';
  if (code.startsWith('DOUYIN_')) return code;
  return `DOUYIN_CLI_${code}`;
}

function parseFavoritesResponse(envelope) {
  if (!envelope || typeof envelope !== 'object') {
    throw new DouyinCliError('DOUYIN_CLI_BAD_OUTPUT', '抖音 CLI 返回了无法识别的数据');
  }

  if (envelope.ok === false) {
    const error = envelope.error || {};
    const code = normalizeErrorCode(error.code || error.err_no);
    const message = String(error.message || error.err_msg || '抖音 CLI 请求失败');
    throw new DouyinCliError(code, message, { logId: error.log_id || null });
  }

  const business = envelope.data || {};
  if (business.err_no !== undefined && Number(business.err_no) !== 0) {
    throw new DouyinCliError(
      `DOUYIN_API_${business.err_no}`,
      String(business.err_msg || '抖音接口请求失败'),
      { logId: business.log_id || null }
    );
  }

  const items = Array.isArray(business.data?.Items) ? business.data.Items : [];
  return items.map(parseFavoriteItem).filter(Boolean);
}

function buildMetaFromFavorite(favorite) {
  return {
    ok: true,
    status: 200,
    finalUrl: favorite.canonicalUrl,
    transcriptUrl: favorite.shareUrl || favorite.canonicalUrl,
    title: favorite.title,
    description: favorite.description,
    image: favorite.coverUrl,
    author: favorite.authorName,
    videoId: favorite.videoId,
    statistics: favorite.stats,
    origin: 'douyin_cli_favorites',
  };
}

function mapExecError(error) {
  const stderr = String(error?.stderr || '');
  const message = String(error?.message || '抖音 CLI 执行失败');

  if (error?.code === 'ENOENT') {
    return new DouyinCliError('DOUYIN_CLI_NOT_FOUND', '服务器未安装 douyin-open-cli');
  }
  if (error?.killed || error?.signal || /timed?\s*out/i.test(message)) {
    return new DouyinCliError('DOUYIN_CLI_TIMEOUT', '抖音 CLI 请求超时，请稍后重试');
  }
  if (/AUTH_REQUIRED|not logged in|未登录|登录已过期/i.test(`${stderr}\n${message}`)) {
    return new DouyinCliError('DOUYIN_AUTH_REQUIRED', '抖音 CLI 未登录，请先在服务器完成扫码登录');
  }
  return new DouyinCliError('DOUYIN_CLI_FAILED', message);
}

function parseCliJson(stdout) {
  const text = String(stdout || '').trim();
  if (!text) throw new DouyinCliError('DOUYIN_CLI_BAD_OUTPUT', '抖音 CLI 没有返回数据');

  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(text.slice(start, end + 1));
      } catch {}
    }
  }
  throw new DouyinCliError('DOUYIN_CLI_BAD_OUTPUT', '抖音 CLI 返回了无法解析的数据');
}

async function runCli(args, options = {}) {
  const env = { ...process.env };
  const authDir = String(process.env.DOUYIN_CLI_AUTH_DIR || '').trim();
  if (authDir && !env.DOUYIN_OPEN_CLI_AUTH_DIR) env.DOUYIN_OPEN_CLI_AUTH_DIR = authDir;

  try {
    const { stdout } = await execFileAsync(getCliPath(), args, {
      timeout: Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : DEFAULT_TIMEOUT_MS,
      maxBuffer: MAX_BUFFER,
      env,
    });
    return stdout;
  } catch (error) {
    const stdout = String(error?.stdout || '').trim();
    if (stdout) {
      try {
        const parsed = parseCliJson(stdout);
        if (parsed?.ok === false) return stdout;
      } catch {}
    }
    throw mapExecError(error);
  }
}

async function listFavorites(options = {}) {
  if (!isEnabled()) {
    throw new DouyinCliError('DOUYIN_CLI_DISABLED', '抖音收藏同步已关闭');
  }

  const requested = Number(options.count) || 10;
  const count = Math.min(30, Math.max(1, Math.trunc(requested)));
  const stdout = await runCli(
    ['user', 'favorites', '--count', String(count)],
    { timeoutMs: options.timeoutMs }
  );
  return parseFavoritesResponse(parseCliJson(stdout));
}

module.exports = {
  DouyinCliError,
  isEnabled,
  getCliPath,
  toCanonicalDouyinUrl,
  parseFavoriteItem,
  parseFavoritesResponse,
  buildMetaFromFavorite,
  parseCliJson,
  runCli,
  listFavorites,
};
