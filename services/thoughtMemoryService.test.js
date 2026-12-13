const {
  THOUGHT_KINDS,
  normalizeThoughtItem,
  parseRebuildResponse,
  formatThoughtMemoriesForPrompt,
  buildRebuildPrompt,
} = require('./thoughtMemoryService');

test('normalizeThoughtItem keeps supported kinds and trims text', () => {
  const item = normalizeThoughtItem({
    kind: 'theme',
    title: '  反复出现的主题  ',
    summary: '  你多次提到工作与自由的拉扯  ',
    confidence: 1.7,
    sourceNoteIds: ['n1', 'n1', 'n2'],
  });

  expect(item.kind).toBe('theme');
  expect(item.title).toBe('反复出现的主题');
  expect(item.summary).toBe('你多次提到工作与自由的拉扯');
  expect(item.confidence).toBe(1);
  expect(item.sourceNoteIds).toEqual(['n1', 'n2']);
});

test('normalizeThoughtItem rejects unsupported kinds and empty titles', () => {
  expect(normalizeThoughtItem({ kind: 'diagnosis', title: '抑郁' })).toBeNull();
  expect(normalizeThoughtItem({ kind: 'theme', title: '   ' })).toBeNull();
  expect(normalizeThoughtItem(null)).toBeNull();
});

test('parseRebuildResponse keeps only supported items with known evidence ids', () => {
  const validIds = new Set(['note-1', 'note-2']);
  const items = parseRebuildResponse(
    {
      items: [
        {
          kind: 'dilemma',
          title: '留下的代价',
          summary: '在稳定与热爱之间反复权衡',
          confidence: 0.8,
          sourceNoteIds: ['note-1', 'missing', 'note-2', 'note-1'],
        },
        { kind: 'value', title: '诚实', summary: '不愿敷衍自己', sourceNoteIds: [] },
        { kind: 'diagnosis', title: '焦虑症' },
      ],
    },
    validIds
  );

  expect(items).toHaveLength(2);
  expect(items[0].sourceNoteIds).toEqual(['note-1', 'note-2']);
  expect(items[1].kind).toBe('value');
});

test('parseRebuildResponse tolerates bare arrays and bad payloads', () => {
  expect(parseRebuildResponse([], new Set())).toEqual([]);
  expect(parseRebuildResponse(null, new Set())).toEqual([]);
  const items = parseRebuildResponse(
    [{ kind: 'emotion', title: '夜深时容易自我怀疑', summary: '多在深夜出现' }],
    new Set()
  );
  expect(items).toHaveLength(1);
  expect(items[0].confidence).toBe(0.6);
});

test('formatThoughtMemoriesForPrompt lists kind labels with evidence and caps output', () => {
  const text = formatThoughtMemoriesForPrompt([
    { kind: 'theme', title: '自由与稳定', summary: '反复权衡', sourceNoteIds: ['a', 'b'] },
    { kind: 'dilemma', title: '要不要离开', summary: '担心后悔', sourceNoteIds: [] },
    { kind: 'value', title: '诚实', summary: '不愿敷衍', sourceNoteIds: [] },
    { kind: 'emotion', title: '夜里自疑', summary: '深夜低落', sourceNoteIds: [] },
    { kind: 'theme', title: '第五条', summary: '不会被展示', sourceNoteIds: [] },
  ]);

  expect(text).toContain('【思想画像】');
  expect(text).toContain('[主题] 自由与稳定：反复权衡（依据 2 条笔记）');
  expect(text).toContain('[当前困境] 要不要离开：担心后悔');
  expect(text.includes('第五条')).toBe(false);
  expect(formatThoughtMemoriesForPrompt([])).toBe('');
});

test('buildRebuildPrompt embeds note snippets and forbids diagnosis', () => {
  const prompt = buildRebuildPrompt([
    { id: 'note-1', content: '最近一直在想，要不要放弃稳定的工作', createdAt: '2026-12-01' },
    { id: 'note-2', content: '<p>自由更重要吗？</p>', createdAt: '2026-12-02' },
  ]);

  expect(prompt).toContain('note-1');
  expect(prompt).toContain('要不要放弃稳定的工作');
  expect(prompt).toContain('note-2');
  expect(prompt).toContain('自由更重要吗？');
  expect(prompt).toContain('不要做心理诊断');
  expect(prompt).toContain('sourceNoteIds');
});

test('THOUGHT_KINDS exposes the four profile dimensions', () => {
  expect(THOUGHT_KINDS).toEqual(['theme', 'dilemma', 'value', 'emotion']);
});
