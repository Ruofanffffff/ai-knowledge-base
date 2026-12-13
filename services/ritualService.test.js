const {
  getDayKey,
  getWeekKey,
  buildTodayQuestionPrompt,
  normalizeTodayQuestion,
  buildWeeklyLetterPrompt,
  normalizeWeeklyLetter,
  buildEveningEchoPrompt,
  normalizeEveningState,
} = require('./ritualService');

test('getDayKey and getWeekKey are stable and ISO-like', () => {
  const date = new Date('2026-12-13T10:00:00+08:00');
  expect(getDayKey(date)).toBe('2026-12-13');
  expect(getWeekKey(date)).toMatch(/^2026-W\d{2}$/);
  expect(getWeekKey(new Date('2026-12-13T23:00:00+08:00'))).toBe(getWeekKey(date));
});

test('buildTodayQuestionPrompt asks one gentle question and cites notes', () => {
  const prompt = buildTodayQuestionPrompt(
    [
      { id: 'n1', content: '最近总觉得自己在原地打转', createdAt: '2026-12-01' },
      { id: 'n2', content: '<p>我到底想要什么样的生活？</p>', createdAt: '2026-12-05' },
    ],
    ['上次你问过：什么让你感到踏实？']
  );

  expect(prompt).toContain('n1');
  expect(prompt).toContain('原地打转');
  expect(prompt).toContain('我到底想要什么样的生活？');
  expect(prompt).toContain('只问一个问题');
  expect(prompt).toContain('不要说教');
  expect(prompt).toContain('上次你问过');
  expect(prompt).toContain('sourceNoteIds');
});

test('normalizeTodayQuestion accepts json and filters unknown evidence', () => {
  const q = normalizeTodayQuestion(
    { question: '  如果不用向任何人证明，你今天想做什么？  ', sourceNoteIds: ['n1', 'missing', 'n1'] },
    new Set(['n1'])
  );
  expect(q.question).toBe('如果不用向任何人证明，你今天想做什么？');
  expect(q.sourceNoteIds).toEqual(['n1']);

  const fallback = normalizeTodayQuestion({ question: '今天有什么让你停顿了一下？' }, new Set());
  expect(fallback.sourceNoteIds).toEqual([]);
  expect(normalizeTodayQuestion(null, new Set())).toBeNull();
});

test('buildWeeklyLetterPrompt covers the week notes without streaks or guilt', () => {
  const prompt = buildWeeklyLetterPrompt([
    { id: 'a', content: '这周完成了两件小事', createdAt: '2026-12-08' },
    { id: 'b', content: '有时候还是会拖延', createdAt: '2026-12-11' },
  ]);

  expect(prompt).toContain('思想来信');
  expect(prompt).toContain('这周完成了两件小事');
  expect(prompt).toContain('不要提打卡');
  expect(prompt).toContain('不要制造愧疚');
});

test('normalizeWeeklyLetter returns letter text with note count', () => {
  const letter = normalizeWeeklyLetter({ letter: '  这一周你...  ', title: '给这一周的你' }, 4);
  expect(letter.title).toBe('给这一周的你');
  expect(letter.letter).toBe('这一周你...');
  expect(letter.noteCount).toBe(4);
  expect(normalizeWeeklyLetter({ letter: '' }, 4)).toBeNull();
});

test('normalizeEveningState accepts known states only', () => {
  expect(normalizeEveningState('平静')).toBe('平静');
  expect(normalizeEveningState('焦虑')).toBe('焦虑');
  expect(normalizeEveningState('unknown')).toBe('平静');
  expect(normalizeEveningState(undefined)).toBe('平静');
});

test('buildEveningEchoPrompt echoes without advice or diagnosis', () => {
  const prompt = buildEveningEchoPrompt('今天有点累，但还是写完了一段', '疲惫');
  expect(prompt).toContain('今天有点累，但还是写完了一段');
  expect(prompt).toContain('疲惫');
  expect(prompt).toContain('不要给建议');
  expect(prompt).toContain('不要诊断');
  expect(prompt).toContain('2-3 句');
});
