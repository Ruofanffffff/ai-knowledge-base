'use strict';

// Schema and handler live in the same registration. No URL, SQL or identity comes from the model.
const pages = Object.freeze({
  思库: '/siku',
  待整理: '/inbox',
  思链: '/sichain',
  知识生长: '/assistant',
  今日回顾: '/review/today',
  个人档案: '/portrait',
  拾思来信: '/letters',
  思想画像: '/memory',
  我的: '/profile',
});
const text = (maxLength, description) => ({ type: 'string', minLength: 1, maxLength, description });
const keyword = { keyword: text(48, '一个具体关键词，不要包含通配符') };
const recent = { orderBy: { updatedAt: 'desc' }, take: 3 };
const live = { status: { in: ['inbox', 'archived'] } };

function define(name, label, scope, description, properties, run, kind = 'read') {
  const parameters = {
    type: 'object',
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  };
  return {
    name,
    label,
    scope,
    kind,
    run,
    tool: { type: 'function', function: { name, description, parameters } },
  };
}

function validArgs(entry, args) {
  if (!args || typeof args !== 'object' || Array.isArray(args)) return false;
  const { properties, required } = entry.tool.function.parameters;
  return (
    Object.keys(args).length === required.length &&
    required.every((k) => {
      const v = args[k],
        s = properties[k];
      return (
        Object.hasOwn(args, k) &&
        typeof v === 'string' &&
        v.trim().length > 0 &&
        v.length <= s.maxLength &&
        (!s.enum || s.enum.includes(v)) &&
        !(k === 'keyword' && /[%_\\]/.test(v))
      );
    })
  );
}

async function accountSettings(ctx) {
  if (!ctx.prefs) {
    const row = await ctx.db.setting.findUnique({
      where: { key: 'companion.v1:' + ctx.userId },
      select: { userId: true, value: true },
    });
    if (row && row.userId !== ctx.userId) throw new Error('Invalid account');
    ctx.prefs = row ? JSON.parse(row.value) : ctx.core.initial();
  }
  return ctx.prefs;
}

// Return bounded plain text to the model. Local source IDs stay on the server/client path.
function excerpt(ctx, value, needle = '') {
  const content = ctx.core.plain(value);
  const start = needle ? Math.max(0, content.indexOf(needle) - 36) : 0;
  return content.slice(start, start + 160);
}
function evidence(ctx, type, title, content, noteId) {
  const ref = 'S' + (ctx.sources.length + 1);
  const label = ctx.core.plain(title).slice(0, 42) || type;
  ctx.sources.push({ ref, type, label, ...(noteId ? { noteId } : {}) });
  return { ref, title: label, excerpt: content };
}
async function notes(ctx, where, needle) {
  const rows = await ctx.db.note.findMany({
    where: { ...live, ...where, userId: ctx.userId },
    select: { id: true, content: true },
    ...recent,
  });
  return rows.map((n) => evidence(ctx, '笔记', ctx.core.titleOf(n), excerpt(ctx, n.content, needle), n.id));
}
async function documents(ctx, { keyword: q }) {
  const [primary, legacy] = await Promise.all([
    ctx.db.document.findMany({
      where: { userId: ctx.userId, OR: [{ title: { contains: q } }, { content: { contains: q } }] },
      select: { title: true, content: true },
      ...recent,
    }),
    new Promise((resolve, reject) =>
      ctx.userDb.all(
        'SELECT title,content FROM documents WHERE user_id = ? AND (instr(title,?)>0 OR instr(content,?)>0) ORDER BY updated_at DESC LIMIT 3',
        [ctx.userId, q, q],
        (err, rows) => (err ? reject(err) : resolve(rows))
      )
    ),
  ]);
  const seen = new Set();
  const hits = [];
  for (const doc of [...primary, ...legacy]) {
    const summary = excerpt(ctx, doc.content, q);
    const key = doc.title + '\n' + summary;
    if (seen.has(key)) continue;
    seen.add(key);
    hits.push(evidence(ctx, '文档', doc.title, summary));
    if (hits.length === 3) break;
  }
  return hits;
}
async function wiki(ctx, q, links) {
  const filter = { userId: ctx.userId, status: 'active' };
  const rows = await ctx.db.wikiPage.findMany({
    where: { ...filter, OR: [{ title: { contains: q } }, { summary: { contains: q } }] },
    select: { title: true, summary: true, related: true },
    ...recent,
  });
  if (!links) return rows.map((row) => evidence(ctx, '知识页', row.title, excerpt(ctx, row.summary, q)));
  const result = [];
  for (const row of rows) {
    let slugs;
    try {
      slugs = JSON.parse(row.related);
    } catch {
      slugs = [];
    }
    if (!Array.isArray(slugs)) slugs = [];
    const targets = await ctx.db.wikiPage.findMany({
      where: { ...filter, slug: { in: slugs.filter((v) => typeof v === 'string').slice(0, 32) } },
      select: { title: true },
      take: 5,
      orderBy: { title: 'asc' },
    });
    result.push(evidence(ctx, '思链', row.title, excerpt(ctx, targets.map((x) => x.title).join('、'))));
  }
  return result;
}
async function portrait(ctx) {
  const prefs = await accountSettings(ctx);
  if (!prefs.chat) return { available: false };
  const originals = prefs.learn
    ? await ctx.db.note.findMany({
        where: {
          userId: ctx.userId,
          ...live,
          createdAt: { gt: new Date(ctx.now - 90 * 86400000) },
          OR: [{ sourceType: 'manual' }, { sourceType: null }],
        },
        select: { id: true, createdAt: true, status: true, content: true },
      })
    : [];
  const { view } = ctx.core.snapshot(originals, prefs, ctx.now);
  // Omit evidence, muted topics, temporary mood and any raw notes.
  return { interests: view.interests, answerStyle: view.style };
}
const entries = [
  define(
    'note_search',
    '搜索笔记',
    'library',
    '在本人思库搜索关键词，返回最多三条带来源的摘录。',
    keyword,
    (c, { keyword: q }) => notes(c, { content: { contains: q } }, q)
  ),
  define('inbox_recent', '查看待整理', 'library', '读取最近更新的三条待整理笔记。', {}, (c) =>
    notes(c, { status: 'inbox' })
  ),
  define('starred_recent', '查看收藏', 'library', '读取本人当前收藏中最近更新的三条笔记。', {}, async (c) =>
    notes(c, { id: { in: (await accountSettings(c)).stars } })
  ),
  define(
    'review_today',
    '统计今日记录',
    'library',
    '按用户本地日期统计今日新增和其中待整理数量，不生成回顾。',
    {},
    async (c) => {
      const ms = c.offset * 60000;
      const start = Math.floor((c.now - ms) / 86400000) * 86400000 + ms;
      const where = {
        userId: c.userId,
        ...live,
        createdAt: { gte: new Date(start), lt: new Date(start + 86400000) },
      };
      const [created, inbox] = await Promise.all([
        c.db.note.count({ where }),
        c.db.note.count({ where: { ...where, status: 'inbox' } }),
      ]);
      return { created, inbox };
    }
  ),
  define(
    'document_search',
    '检索文档',
    'library',
    '检索本人已保存的文档标题和正文摘录。',
    keyword,
    documents
  ),
  define(
    'attachment_search',
    '检索附件文字',
    'library',
    '只检索本人笔记下已经识别的附件文本，不上传或解析文件。',
    keyword,
    async (c, { keyword: q }) => {
      const rows = await c.db.attachmentAnalysis.findMany({
        where: {
          attachment: { note: { userId: c.userId, ...live } },
          OR: [{ textContent: { contains: q } }, { description: { contains: q } }],
        },
        select: {
          textContent: true,
          description: true,
          attachment: { select: { noteId: true, type: true } },
        },
        take: 3,
        orderBy: { createdAt: 'desc' },
      });
      return rows.map((r) =>
        evidence(
          c,
          '附件',
          r.attachment.type,
          excerpt(c, [r.description, r.textContent].join(' '), q),
          r.attachment.noteId
        )
      );
    }
  ),
  define(
    'video_status',
    '查询链接进度',
    'library',
    '查看最近三条链接解析状态，不获取地址、重试或触发下载。',
    {},
    async (c) => {
      const rows = await c.db.shortVideoSource.findMany({
        where: { userId: c.userId },
        select: { status: true, createdAt: true },
        ...recent,
      });
      return rows.map((r) => ({
        state: ['queued', 'running', 'succeeded', 'failed', 'canceled'].includes(r.status)
          ? r.status
          : 'unknown',
        day: r.createdAt.toISOString().slice(0, 10),
      }));
    }
  ),
  define(
    'growth_search',
    '查找知识主题',
    'library',
    '搜索本人知识生长中的活跃主题、阶段和主题摘要。',
    keyword,
    async (c, { keyword: q }) => {
      const rows = await c.db.knowledgeBody.findMany({
        where: {
          userId: c.userId,
          lifecycleStatus: 'active',
          OR: [{ themeName: { contains: q } }, { themeDescription: { contains: q } }],
        },
        select: { themeName: true, themeDescription: true, growthPhase: true },
        ...recent,
      });
      return rows.map((r) =>
        evidence(c, '知识主题', r.themeName, excerpt(c, r.growthPhase + ' · ' + r.themeDescription))
      );
    }
  ),
  define('wiki_search', '检索知识页', 'library', '查找本人可用的 Wiki 知识页和摘要。', keyword, (c, a) =>
    wiki(c, a.keyword, false)
  ),
  define(
    'graph_neighbors',
    '查询思链关联',
    'library',
    '查找本人知识页已有的直接关联，不构建新图谱。',
    keyword,
    (c, a) => wiki(c, a.keyword, true)
  ),
  define(
    'profile_get',
    '查看偏好',
    'profile',
    '读取已允许用于回答的兴趣和表达偏好，不返回原文。',
    {},
    portrait
  ),
  define(
    'letter_list',
    '查看拾思来信',
    'library',
    '浏览当前可见的编辑精选标题与阅读建议，不标为已读。',
    {},
    async (c) => {
      const prefs = await accountSettings(c);
      return c.core.stories
        .filter((s) => !prefs.hidden.includes(s.id))
        .map((s) => evidence(c, '精选', s.title, s.idea));
    }
  ),
  define(
    'clarify',
    '询问补充信息',
    'basic',
    '意图不明确、多个操作冲突或缺少能力时，只向用户提一个问题。',
    { question: text(160, '要确认的问题') },
    (_c, a) => ({ kind: 'clarify', text: a.question }),
    'terminal'
  ),
  define(
    'open_page',
    '建议打开页面',
    'basic',
    '只在用户明确要求跳转时展示页面入口，等待点击。',
    { page: { ...text(12, '目标页'), enum: Object.keys(pages) } },
    (_c, a) => ({ kind: 'page', page: a.page, path: pages[a.page] }),
    'terminal'
  ),
  define(
    'prepare_note',
    '准备记录',
    'basic',
    '仅当用户明确要求记录时预览用户本句原话。不能自动保存。',
    {},
    (c) => ({ kind: 'capture', text: c.input }),
    'preview'
  ),
  define(
    'prepare_star',
    '准备收藏',
    'basic',
    '仅当用户明确指定完整笔记标题时预览收藏。不能自动写入。',
    { title: text(20, '原句中出现的完整笔记标题') },
    (c, a) =>
      c.input.includes(a.title)
        ? { kind: 'bookmark', title: a.title }
        : { kind: 'clarify', text: '请说出要收藏的完整笔记标题。' },
    'preview'
  ),
];

function catalog({ wikiEnabled, library, profile }) {
  return entries.filter(
    (e) =>
      (wikiEnabled || !['wiki_search', 'graph_neighbors'].includes(e.name)) &&
      (e.scope === 'basic' ||
        (e.scope === 'library' && library === true) ||
        (e.scope === 'profile' && profile === true))
  );
}

module.exports = { catalog, validArgs };
