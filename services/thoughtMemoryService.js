'use strict';

const THOUGHT_KINDS = ['theme', 'dilemma', 'value', 'emotion'];
const KIND_LABELS = {
  theme: '主题',
  dilemma: '当前困境',
  value: '价值观',
  emotion: '情绪模式',
};
const MAX_PROMPT_ITEMS = 4;
const MAX_EVIDENCE = 6;
const DEFAULT_CONFIDENCE = 0.6;

let prismaClient = null;
function getPrisma() {
  if (!prismaClient) {
    const { PrismaClient } = require('@prisma/client');
    prismaClient = new PrismaClient();
  }
  return prismaClient;
}

function clampConfidence(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return DEFAULT_CONFIDENCE;
  return Math.min(1, Math.max(0, n));
}

function normalizeSourceNoteIds(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of value) {
    const id = String(raw == null ? '' : raw).trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= MAX_EVIDENCE) break;
  }
  return out;
}

function normalizeThoughtItem(raw, validNoteIds = null) {
  if (!raw || typeof raw !== 'object') return null;

  const kind = String(raw.kind || '').trim().toLowerCase();
  if (!THOUGHT_KINDS.includes(kind)) return null;

  const title = String(raw.title || '').trim();
  if (!title) return null;

  let sourceNoteIds = normalizeSourceNoteIds(raw.sourceNoteIds);
  if (validNoteIds) sourceNoteIds = sourceNoteIds.filter((id) => validNoteIds.has(id));

  return {
    kind,
    label: KIND_LABELS[kind],
    title: title.slice(0, 60),
    summary: String(raw.summary || '').trim().slice(0, 600),
    confidence: clampConfidence(raw.confidence),
    sourceNoteIds,
  };
}

function parseRebuildResponse(payload, validNoteIds = null) {
  const items = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.items)
      ? payload.items
      : [];

  const seen = new Set();
  const out = [];
  for (const raw of items) {
    const item = normalizeThoughtItem(raw, validNoteIds);
    if (!item) continue;
    const key = `${item.kind}|${item.title}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= 12) break;
  }
  return out;
}

function formatThoughtMemoriesForPrompt(items) {
  const list = Array.isArray(items) ? items.filter(Boolean) : [];
  if (!list.length) return '';

  const lines = list.slice(0, MAX_PROMPT_ITEMS).map((item) => {
    const label = item.label || KIND_LABELS[item.kind] || '理解';
    const summary = String(item.summary || '').trim();
    const evidenceCount = Array.isArray(item.sourceNoteIds) ? item.sourceNoteIds.length : 0;
    const evidence = evidenceCount > 0 ? `（依据 ${evidenceCount} 条笔记）` : '';
    return `- [${label}] ${item.title}${summary ? `：${summary}` : ''}${evidence}`;
  });

  return [
    '【思想画像】（这是用户可随时修改或删除的自我理解，不是诊断结论。）',
    ...lines,
  ].join('\n');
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

function buildRebuildPrompt(notes) {
  const list = Array.isArray(notes) ? notes : [];
  const blocks = list.slice(0, 80).map((note) => {
    const text = stripHtml(note.content).slice(0, 400);
    const date = note.createdAt instanceof Date
      ? note.createdAt.toISOString().slice(0, 10)
      : String(note.createdAt || '').slice(0, 10);
    return `- id=${note.id} | ${date}\n  ${text}`;
  });

  return [
    '你是拾思的“思想画像”整理助手。请只根据下面的用户笔记，归纳出用户当前的思想与情感模式。',
    '',
    '输出严格的 JSON：{"items":[{"kind":"theme|dilemma|value|emotion","title":"不超过20字","summary":"一两句话，客观描述，不评判","confidence":0到1,"sourceNoteIds":["笔记id"]}]}',
    '',
    '要求：',
    '1. kind 只能是 theme（反复出现的主题）、dilemma（当前困境）、value（价值观）、emotion（情绪模式）之一。',
    '2. 每条结论必须有至少一个 sourceNoteIds，且只能使用下面出现过的 id。',
    '3. 最多 8 条，按重要性排序；证据不足就不要写。',
    '4. 不要做心理诊断，不要使用“抑郁”“焦虑症”“人格障碍”等临床标签，不要给治疗建议。',
    '5. 用第二人称“你”描述观察，但保持克制，避免武断。',
    '',
    '用户笔记：',
    ...(blocks.length ? blocks : ['（暂无笔记）']),
  ].join('\n');
}

function decryptRow(row) {
  const memoryService = require('./memoryService');
  const metadata = (() => {
    try {
      const parsed = JSON.parse(row.metadata || '{}');
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  })();

  let content = {};
  try {
    const text = memoryService.decrypt(row.content);
    content = JSON.parse(text);
  } catch {
    content = {};
  }

  const kind = String(metadata.kind || String(row.type || '').replace(/^thought:/, '')).toLowerCase();
  return {
    id: row.id,
    kind,
    label: KIND_LABELS[kind] || '理解',
    title: String(content.title || '').trim(),
    summary: String(content.summary || '').trim(),
    confidence: clampConfidence(metadata.confidence ?? content.confidence),
    sourceNoteIds: normalizeSourceNoteIds(metadata.sourceNoteIds || content.sourceNoteIds),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function listThoughtMemories(userId) {
  const rows = await getPrisma().memory.findMany({
    where: { userId, type: { startsWith: 'thought:' } },
    orderBy: { updatedAt: 'desc' },
    take: 40,
  });
  return rows
    .map(decryptRow)
    .filter((item) => item && item.title);
}

async function persistThoughtMemory(userId, item) {
  const memoryService = require('./memoryService');
  // 思想画像不参与向量检索（已在 searchMemories 中排除），因此无需生成 embedding；
  // 这样即使向量服务暂时不可用，画像整理也不会失败。
  return getPrisma().memory.create({
    data: {
      userId,
      type: `thought:${item.kind}`,
      content: memoryService.encrypt(JSON.stringify({ title: item.title, summary: item.summary })),
      embedding: '[]',
      importanceScore: 0.5,
      lastAccessedAt: new Date(),
      metadata: JSON.stringify({
        kind: item.kind,
        confidence: item.confidence,
        sourceNoteIds: item.sourceNoteIds,
        source: 'thought_profile',
      }),
    },
  });
}

async function createThoughtMemory(userId, input) {
  const item = normalizeThoughtItem(input);
  if (!item) throw new Error('无效的思想画像条目');
  const created = await persistThoughtMemory(userId, item);
  return decryptRow(created);
}

async function updateThoughtMemory(userId, id, patch) {
  const memoryService = require('./memoryService');
  const row = await getPrisma().memory.findFirst({
    where: { id, userId, type: { startsWith: 'thought:' } },
  });
  if (!row) throw new Error('条目不存在');

  const current = decryptRow(row);
  const next = normalizeThoughtItem({
    ...current,
    ...patch,
    kind: patch?.kind ?? current.kind,
    title: patch?.title ?? current.title,
    summary: patch?.summary ?? current.summary,
    sourceNoteIds: patch?.sourceNoteIds ?? current.sourceNoteIds,
  });
  if (!next) throw new Error('无效的思想画像条目');

  await getPrisma().memory.update({
    where: { id },
    data: {
      type: `thought:${next.kind}`,
      content: memoryService.encrypt(JSON.stringify({ title: next.title, summary: next.summary })),
      metadata: JSON.stringify({
        kind: next.kind,
        confidence: next.confidence,
        sourceNoteIds: next.sourceNoteIds,
        source: 'thought_profile',
      }),
    },
  });
  return { ...next, id: current.id };
}

async function deleteThoughtMemory(userId, id) {
  await getPrisma().memory.deleteMany({
    where: { id, userId, type: { startsWith: 'thought:' } },
  });
}

async function rebuildThoughtMemories(userId) {
  const notes = await getPrisma().note.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 200,
    select: { id: true, content: true, createdAt: true },
  });

  const usable = notes.filter((note) => stripHtml(note.content).length >= 8);
  if (!usable.length) return { items: [], rebuilt: 0 };

  const llmClient = require('./llmClient');
  const raw = await llmClient.callJSON(buildRebuildPrompt(usable), {
    temperature: 0.4,
    maxTokens: 1800,
    timeout: 90000,
  });

  const validIds = new Set(usable.map((note) => note.id));
  const items = parseRebuildResponse(raw, validIds).filter((item) => item.sourceNoteIds.length > 0);

  const createdIds = [];
  for (const item of items) {
    const created = await persistThoughtMemory(userId, item);
    if (created?.id) createdIds.push(created.id);
  }

  await getPrisma().memory.deleteMany({
    where: {
      userId,
      type: { startsWith: 'thought:' },
      ...(createdIds.length ? { id: { notIn: createdIds } } : {}),
    },
  });

  return { items, rebuilt: items.length };
}

async function getThoughtMemoriesForPrompt(userId) {
  const items = await listThoughtMemories(userId);
  return formatThoughtMemoriesForPrompt(items);
}

module.exports = {
  THOUGHT_KINDS,
  KIND_LABELS,
  normalizeThoughtItem,
  parseRebuildResponse,
  formatThoughtMemoriesForPrompt,
  buildRebuildPrompt,
  listThoughtMemories,
  createThoughtMemory,
  updateThoughtMemory,
  deleteThoughtMemory,
  rebuildThoughtMemories,
  getThoughtMemoriesForPrompt,
};
