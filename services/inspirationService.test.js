const {
  selectStaleNotes,
  buildMergePrompt,
  normalizeMergeResult,
  buildFollowUpPrompt,
  FOLLOW_UP_HOURS,
} = require('./inspirationService');

function note(id, hoursAgo, content = '一个闪念', status = 'inbox', now = Date.parse('2026-12-13T12:00:00Z')) {
  return {
    id,
    content,
    status,
    createdAt: new Date(now - hoursAgo * 3600 * 1000),
    updatedAt: new Date(now - hoursAgo * 3600 * 1000),
  };
}

test('FOLLOW_UP_HOURS is 24', () => {
  expect(FOLLOW_UP_HOURS).toBe(24);
});

test('selectStaleNotes keeps inbox notes older than the threshold', () => {
  const now = Date.parse('2026-12-13T12:00:00Z');
  const list = [
    note('fresh', 2, '刚写的', 'inbox', now),
    note('stale', 30, '放了一天', 'inbox', now),
    note('archived', 40, '已归档', 'archived', now),
    note('oldest', 72, '三天前', 'inbox', now),
  ];

  const stale = selectStaleNotes(list, now);
  expect(stale.map((n) => n.id)).toEqual(['oldest', 'stale']);
  expect(stale[0].ageHours).toBe(72);
});

test('selectStaleNotes tolerates bad dates and empty input', () => {
  expect(selectStaleNotes([], Date.now())).toEqual([]);
  expect(selectStaleNotes([{ id: 'x', status: 'inbox', createdAt: 'not-a-date' }], Date.now())).toEqual([]);
});

test('buildMergePrompt includes every note and asks for one coherent note', () => {
  const prompt = buildMergePrompt([
    { id: 'a', content: '想做一个只给朋友看的小工具' },
    { id: 'b', content: '或许可以从每周一封信开始' },
  ]);

  expect(prompt).toContain('a');
  expect(prompt).toContain('只给朋友看的小工具');
  expect(prompt).toContain('b');
  expect(prompt).toContain('每周一封信');
  expect(prompt).toContain('合成一篇');
  expect(prompt).toContain('不要编造');
  expect(prompt).toContain('tags');
});

test('normalizeMergeResult trims and falls back to first note title', () => {
  const result = normalizeMergeResult(
    {
      title: '  朋友版工具  ',
      content: '  从每周一封信开始，做一个只给朋友看的小工具。  ',
      tags: ['灵感', ' ', '工具', '灵感'],
    },
    [{ title: '随手记', content: '想做一个只给朋友看的小工具' }]
  );

  expect(result.title).toBe('朋友版工具');
  expect(result.content).toBe('从每周一封信开始，做一个只给朋友看的小工具。');
  expect(result.tags).toEqual(['灵感', '工具']);
});

test('normalizeMergeResult returns null for empty content', () => {
  expect(normalizeMergeResult({ title: '', content: '   ' }, [])).toBeNull();
  expect(normalizeMergeResult(null, [])).toBeNull();
});

test('buildFollowUpPrompt gently asks how the thought looks now', () => {
  const prompt = buildFollowUpPrompt({ content: '想辞职去写东西', createdAt: new Date('2026-12-10T00:00:00Z') });
  expect(prompt).toContain('想辞职去写东西');
  expect(prompt).toContain('24 小时');
  expect(prompt).toContain('现在你怎么看');
  expect(prompt).toContain('不要说教');
  expect(prompt).toContain('不要诊断');
});
