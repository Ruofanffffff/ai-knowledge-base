'use strict';

const EVENING_STATES = ['平静', '疲惫', '焦虑', '开心', '低落', '复杂'];
const DAY_MS = 24 * 60 * 60 * 1000;

const FALLBACK_QUESTIONS = [
  '今天有什么事情，让你停顿了一下？',
  '如果不用向任何人证明，你今天最想做什么？',
  '最近哪一刻，你觉得离自己很近？',
  '有没有一件小事，你其实一直放在心上？',
  '如果今天可以重来一个片段，你会选哪一段？',
  '你现在最想被谁理解？为什么？',
  '今天有没有一个念头，被你匆匆略过了？',
];

let prismaClient = null;
function getPrisma() {
  if (!prismaClient) {
    const { PrismaClient } = require('@prisma/client');
    prismaClient = new PrismaClient();
  }
  return prismaClient;
}

// 产品主要面向中国用户，按 UTC+8 切分日夜，避免凌晨拿到前一天的缓存
function toProductTime(date = new Date()) {
  return new Date(new Date(date).getTime() + 8 * 3600 * 1000);
}

function getDayKey(date = new Date()) {
  return toProductTime(date).toISOString().slice(0, 10);
}

function getWeekKey(date = new Date()) {
  const shifted = toProductTime(date);
  const d = new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d - yearStart) / DAY_MS + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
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

function formatNoteBlocks(notes, limit = 60, excerpt = 300) {
  return (Array.isArray(notes) ? notes : []).slice(0, limit).map((note) => {
    const date = note.createdAt instanceof Date
      ? note.createdAt.toISOString().slice(0, 10)
      : String(note.createdAt || '').slice(0, 10);
    const text = stripHtml(note.content).slice(0, excerpt);
    return `- id=${note.id} | ${date}\n  ${text}`;
  });
}

function buildTodayQuestionPrompt(notes, recentQuestions = []) {
  const blocks = formatNoteBlocks(notes, 40, 260);
  const recent = (Array.isArray(recentQuestions) ? recentQuestions : [])
    .filter(Boolean)
    .slice(-7)
    .map((q) => `- ${q}`);

  return [
    '你是拾思的“今日一问”助手。请从用户过去的笔记里，找到一个值得今天继续想一想的线索，只问一个问题。',
    '',
    '输出严格 JSON：{"question":"问题","sourceNoteIds":["笔记id"]}',
    '',
    '要求：',
    '1. 只问一个问题，用中文，20-45 字，温和、开放，不要反问式说教。',
    '2. 不要说教，不要给建议，不要做心理诊断，不使用临床标签。',
    '3. 问题要能落在用户自己的经历上，至少引用一个 sourceNoteIds，且只能使用下面出现过的 id。',
    '4. 不要重复最近问过的问题。',
    '',
    '最近问过的问题：',
    ...(recent.length ? recent : ['（无）']),
    '',
    '用户过去的笔记：',
    ...(blocks.length ? blocks : ['（暂无笔记）']),
  ].join('\n');
}

function normalizeTodayQuestion(payload, validNoteIds = null) {
  if (!payload || typeof payload !== 'object') return null;
  const question = String(payload.question || '').trim().slice(0, 80);
  if (!question) return null;

  const seen = new Set();
  const sourceNoteIds = [];
  for (const raw of Array.isArray(payload.sourceNoteIds) ? payload.sourceNoteIds : []) {
    const id = String(raw == null ? '' : raw).trim();
    if (!id || seen.has(id)) continue;
    if (validNoteIds && !validNoteIds.has(id)) continue;
    seen.add(id);
    sourceNoteIds.push(id);
    if (sourceNoteIds.length >= 3) break;
  }

  return { question, sourceNoteIds };
}

function buildWeeklyLetterPrompt(notes) {
  const blocks = formatNoteBlocks(notes, 60, 400);

  return [
    '你是拾思，正在给用户写一封“本周思想来信”。',
    '请只根据这一周的笔记，写一封 200-400 字的中文信，像朋友一样诚实地回应他/她这一周在想什么。',
    '',
    '输出严格 JSON：{"title":"信的小标题","letter":"正文"}',
    '',
    '要求：',
    '1. 不要提打卡、坚持天数、连续记录或任何量化考核。',
    '2. 不要制造愧疚，不要用“你应该”“你怎么又”这类语气。',
    '3. 可以指出反复出现的主题和矛盾，但不要下结论，不要做心理诊断。',
    '4. 结尾留一个轻的、开放的问题，不要喊口号。',
    '',
    '这一周的笔记：',
    ...(blocks.length ? blocks : ['（这一周还没有笔记）']),
  ].join('\n');
}

function normalizeWeeklyLetter(payload, noteCount = 0) {
  if (!payload || typeof payload !== 'object') return null;
  const letter = String(payload.letter || '').trim().slice(0, 3000);
  if (!letter) return null;
  const title = String(payload.title || '').trim().slice(0, 40) || '给这一周的你';
  return { title, letter, noteCount: Number(noteCount) || 0 };
}

function normalizeEveningState(value) {
  const state = String(value || '').trim();
  return EVENING_STATES.includes(state) ? state : '平静';
}

function buildEveningEchoPrompt(thought, state) {
  return [
    '你是拾思，一个温和的精神陪伴者。用户刚刚做了 30 秒晚间收尾。',
    '',
    `用户写下的一句话：${String(thought || '').trim()}`,
    `此刻的状态：${normalizeEveningState(state)}`,
    '',
    '请用 2-3 句中文回应：先接住他/她的感受，再轻轻复述你听到的重点。',
    '要求：不要给建议，不要诊断，不要追问太多，不要说“加油”。语气安静、克制、真诚。',
  ].join('\n');
}

function ritualMemoryContent(payload) {
  return JSON.stringify(payload);
}

async function saveRitualMemory(userId, type, content, metadata) {
  const memoryService = require('./memoryService');
  return getPrisma().memory.create({
    data: {
      userId,
      type,
      content: memoryService.encrypt(ritualMemoryContent(content)),
      embedding: '[]',
      importanceScore: 0.4,
      lastAccessedAt: new Date(),
      metadata: JSON.stringify(metadata || {}),
    },
  });
}

function parseRitualMemory(row) {
  try {
    const memoryService = require('./memoryService');
    const content = JSON.parse(memoryService.decrypt(row.content));
    const metadata = JSON.parse(row.metadata || '{}');
    return { content, metadata };
  } catch {
    return { content: {}, metadata: {} };
  }
}

async function getTodayQuestion(userId) {
  const day = getDayKey();
  const rows = await getPrisma().memory.findMany({
    where: { userId, type: 'ritual:morning_question' },
    orderBy: { createdAt: 'desc' },
    take: 3,
  });

  const cached = rows.find((row) => parseRitualMemory(row).metadata.day === day);
  if (cached) {
    const parsed = parseRitualMemory(cached);
    return {
      day,
      question: String(parsed.content.question || ''),
      sourceNoteIds: Array.isArray(parsed.content.sourceNoteIds) ? parsed.content.sourceNoteIds : [],
      cached: true,
    };
  }

  const recentQuestions = rows
    .map((row) => String(parseRitualMemory(row).content.question || ''))
    .filter(Boolean);
  const notes = await getPrisma().note.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 120,
    select: { id: true, content: true, createdAt: true },
  });
  const usable = notes.filter(
    (note) => getDayKey(note.createdAt) !== day && stripHtml(note.content).length >= 12
  );

  let normalized = null;
  if (usable.length > 0) {
    try {
      const llmClient = require('./llmClient');
      const raw = await llmClient.callJSON(
        buildTodayQuestionPrompt(usable.slice(0, 40), recentQuestions),
        { temperature: 0.6, maxTokens: 300, timeout: 30000 }
      );
      normalized = normalizeTodayQuestion(raw, new Set(usable.map((note) => note.id)));
    } catch (error) {
      console.error('Generate today question failed:', error.message);
    }
  }

  if (!normalized) {
    const index = Number(day.replace(/-/g, '')) % FALLBACK_QUESTIONS.length;
    normalized = { question: FALLBACK_QUESTIONS[index], sourceNoteIds: [] };
  }

  await saveRitualMemory(userId, 'ritual:morning_question', normalized, {
    day,
    recentQuestions: [...recentQuestions, normalized.question].filter(Boolean).slice(-7),
  });

  return { day, question: normalized.question, sourceNoteIds: normalized.sourceNoteIds, cached: false };
}

async function getWeeklyLetter(userId) {
  const week = getWeekKey();
  const cachedRows = await getPrisma().memory.findMany({
    where: { userId, type: 'ritual:weekly_letter' },
    orderBy: { createdAt: 'desc' },
    take: 3,
  });
  const cached = cachedRows.find((row) => parseRitualMemory(row).metadata.week === week);
  if (cached) {
    const parsed = parseRitualMemory(cached);
    return {
      week,
      title: String(parsed.content.title || '给这一周的你'),
      letter: String(parsed.content.letter || ''),
      noteCount: Number(parsed.metadata.noteCount) || 0,
      cached: true,
    };
  }

  const since = new Date(Date.now() - 7 * DAY_MS);
  const notes = await getPrisma().note.findMany({
    where: { userId, createdAt: { gte: since } },
    orderBy: { createdAt: 'desc' },
    take: 80,
    select: { id: true, content: true, createdAt: true },
  });
  const usable = notes.filter((note) => stripHtml(note.content).length >= 8);
  if (!usable.length) {
    return { week, title: '给这一周的你', letter: '', noteCount: 0, cached: false };
  }

  let normalized = null;
  try {
    const llmClient = require('./llmClient');
    const raw = await llmClient.callJSON(buildWeeklyLetterPrompt(usable), {
      temperature: 0.7,
      maxTokens: 1200,
      timeout: 60000,
    });
    normalized = normalizeWeeklyLetter(raw, usable.length);
  } catch (error) {
    console.error('Generate weekly letter failed:', error.message);
  }

  if (!normalized) {
    return { week, title: '给这一周的你', letter: '', noteCount: usable.length, cached: false };
  }

  await saveRitualMemory(userId, 'ritual:weekly_letter', normalized, {
    week,
    noteCount: usable.length,
  });

  return { week, ...normalized, cached: false };
}

async function completeEvening(userId, { thought, state } = {}) {
  const text = String(thought || '').trim().slice(0, 600);
  if (!text) throw new Error('写下一句话再收尾');

  const normalizedState = normalizeEveningState(state);
  const noteDAL = require('../notes/noteDAL');

  const note = await noteDAL.createNote({
    userId,
    content: `${text}\n\n今日状态：${normalizedState}`,
    tags: ['晚间收尾', `状态:${normalizedState}`],
    status: 'inbox',
    sourceType: 'manual',
  });

  let echo = '';
  try {
    const llmClient = require('./llmClient');
    const response = await llmClient.call(buildEveningEchoPrompt(text, normalizedState), {
      temperature: 0.7,
      maxTokens: 220,
      timeout: 30000,
    });
    echo = typeof response === 'string' ? response.trim() : '';
  } catch (error) {
    console.error('Generate evening echo failed:', error.message);
  }

  return { noteId: note.id, state: normalizedState, echo };
}

module.exports = {
  EVENING_STATES,
  getDayKey,
  getWeekKey,
  buildTodayQuestionPrompt,
  normalizeTodayQuestion,
  buildWeeklyLetterPrompt,
  normalizeWeeklyLetter,
  normalizeEveningState,
  buildEveningEchoPrompt,
  getTodayQuestion,
  getWeeklyLetter,
  completeEvening,
};
