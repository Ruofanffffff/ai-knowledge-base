'use strict';

const FOLLOW_UP_HOURS = 24;
const MAX_STALE = 20;

let prismaClient = null;
function getPrisma() {
  if (!prismaClient) {
    const { PrismaClient } = require('@prisma/client');
    prismaClient = new PrismaClient();
  }
  return prismaClient;
}

function stripHtml(text) {
  return String(text || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function selectStaleNotes(notes, now = Date.now(), minAgeHours = FOLLOW_UP_HOURS) {
  const thresholdMs = minAgeHours * 3600 * 1000;
  const out = [];

  for (const note of Array.isArray(notes) ? notes : []) {
    if (!note || note.status !== 'inbox') continue;
    const created = new Date(note.createdAt).getTime();
    if (!Number.isFinite(created)) continue;
    const ageMs = now - created;
    if (ageMs < thresholdMs) continue;
    out.push({
      id: note.id,
      content: String(note.content || ''),
      excerpt: stripHtml(note.content).slice(0, 160),
      createdAt: note.createdAt,
      ageHours: Math.floor(ageMs / 3600000),
    });
  }

  return out.sort((a, b) => b.ageHours - a.ageHours).slice(0, MAX_STALE);
}

function buildMergePrompt(notes) {
  const blocks = (Array.isArray(notes) ? notes : []).map((note) => {
    const text = stripHtml(note.content).slice(0, 800);
    return `- id=${note.id}\n  ${text}`;
  });

  return [
    '你是拾思的“灵感缝合”助手。用户有几条同主题的闪念，请把它们合成一篇更完整的笔记。',
    '',
    '输出严格 JSON：{"title":"标题","content":"正文","tags":["标签1","标签2"]}',
    '',
    '要求：',
    '1. 用中文，保留用户自己的语气和关键表达，不要编造用户没写过的经历或事实。',
    '2. 正文 150-500 字，可以是几段短文，不要把原文简单拼接。',
    '3. 标题不超过 24 字；tags 最多 5 个，2-6 个字。',
    '4. 不要做心理诊断，不要给空洞的鸡汤结论。',
    '',
    '用户的闪念：',
    ...(blocks.length ? blocks : ['（没有内容）']),
  ].join('\n');
}

function deriveTitle(notes, content) {
  const first = Array.isArray(notes) && notes.length ? stripHtml(notes[0].content) : '';
  const base = String(first || content || '').trim();
  return base.slice(0, 24) || '灵感缝合';
}

function normalizeMergeResult(payload, notes) {
  if (!payload || typeof payload !== 'object') return null;
  const content = String(payload.content || '').trim().slice(0, 4000);
  if (!content) return null;

  const title = String(payload.title || '').trim().slice(0, 40) || deriveTitle(notes, content);
  const seen = new Set();
  const tags = [];
  for (const raw of Array.isArray(payload.tags) ? payload.tags : []) {
    const tag = String(raw == null ? '' : raw).trim().slice(0, 12);
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    tags.push(tag);
    if (tags.length >= 5) break;
  }

  return { title, content, tags };
}

function buildFollowUpPrompt(note) {
  const text = stripHtml(note?.content).slice(0, 500);
  const date = note?.createdAt instanceof Date
    ? note.createdAt.toISOString().slice(0, 10)
    : String(note?.createdAt || '').slice(0, 10);

  return [
    '你是拾思，一个安静的精神陪伴者。',
    `用户在 ${date} 留下了一条闪念，现在已经过去 24 小时以上。`,
    '',
    `这条闪念是：${text}`,
    '',
    '请用 2-3 句中文，温和地问一句“现在你怎么看”，帮用户回看这条想法。',
    '要求：不要说教，不要诊断，不要给建议，不要催促用户必须行动。',
  ].join('\n');
}

async function listStaleInspirations(userId) {
  const cutoff = new Date(Date.now() - FOLLOW_UP_HOURS * 3600 * 1000);
  const rows = await getPrisma().note.findMany({
    where: { userId, status: 'inbox', createdAt: { lte: cutoff } },
    orderBy: { createdAt: 'asc' },
    take: MAX_STALE,
    select: { id: true, content: true, status: true, createdAt: true },
  });
  return selectStaleNotes(rows, Date.now());
}

async function mergeInspirations(userId, noteIds) {
  const ids = Array.from(new Set((Array.isArray(noteIds) ? noteIds : []).map(String).filter(Boolean)));
  if (ids.length < 2) throw new Error('至少选择两条闪念');
  if (ids.length > 6) throw new Error('一次最多缝合 6 条闪念');

  const notes = await getPrisma().note.findMany({
    where: { userId, id: { in: ids } },
    select: { id: true, content: true, status: true, createdAt: true },
  });
  if (notes.length < 2) throw new Error('可用的闪念不足两条');

  const llmClient = require('./llmClient');
  const raw = await llmClient.callJSON(buildMergePrompt(notes), {
    temperature: 0.7,
    maxTokens: 1400,
    timeout: 60000,
  });
  const result = normalizeMergeResult(raw, notes);
  if (!result) throw new Error('缝合失败，请稍后再试');

  const noteDAL = require('./notes/noteDAL');
  const created = await noteDAL.createNote({
    userId,
    content: `# ${result.title}\n\n${result.content}`,
    tags: Array.from(new Set(['灵感缝合', ...result.tags])),
    status: 'inbox',
    sourceType: 'manual',
  });

  await Promise.all(
    notes.map((note) =>
      noteDAL.updateNote(note.id, { status: 'archived' }, userId).catch(() => {})
    )
  );

  return { note: created, mergedCount: notes.length, title: result.title };
}

async function followUpInspiration(userId, noteId, response) {
  const text = String(response || '').trim().slice(0, 800);
  if (!text) throw new Error('写一句现在的想法再保存');

  const original = await getPrisma().note.findFirst({
    where: { id: String(noteId || ''), userId },
    select: { id: true, content: true, createdAt: true },
  });
  if (!original) throw new Error('这条闪念不存在');

  const noteDAL = require('./notes/noteDAL');
  const excerpt = stripHtml(original.content).slice(0, 140);
  const created = await noteDAL.createNote({
    userId,
    content: `## 24 小时回看\n\n> ${excerpt}\n\n${text}`,
    tags: ['回看'],
    status: 'archived',
    sourceType: 'manual',
  });

  await noteDAL.updateNote(original.id, { status: 'archived' }, userId).catch(() => {});

  return { noteId: created.id, originalId: original.id };
}

module.exports = {
  FOLLOW_UP_HOURS,
  selectStaleNotes,
  buildMergePrompt,
  normalizeMergeResult,
  buildFollowUpPrompt,
  listStaleInspirations,
  mergeInspirations,
  followUpInspiration,
};
