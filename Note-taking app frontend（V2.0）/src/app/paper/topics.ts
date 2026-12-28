import type { Note } from '../components/context/NoteContext';
import { plain } from '../../../../shared/companion.mjs';

export type Source = { key: string; title: string; path?: string; noteId?: string; manual?: boolean };
export type Topic = {
  slug: string;
  tag: string;
  title: string;
  kind: string;
  icon: number;
  summary: string;
  markdown: string;
  tags: string[];
  related: string[];
  sources: Map<string, Source>;
  lessons: Note[];
  guest: boolean;
};
export type RawPage = {
  id?: string;
  slug: string;
  title?: string;
  type?: string;
  summary?: string;
  markdown?: string;
  sources?: unknown;
  related?: unknown;
  tags?: unknown;
};
const motifs = [
  /睡|卧室|入梦|失眠|熬夜|月亮/,
  /桌|环境|提示|纸笔|灯/,
  /写作|专注|段落|文档/,
  /读|书|句子/,
  /数字边界|手机|屏幕|消息|通知/,
  /河|散步|走路|渡口|森林/,
];
const kinds = new Map(
  Object.entries({
    concept: '概念',
    entity: '实体',
    source: '资料',
    comparison: '对比',
    insight: '洞察',
    meta: '索引',
  })
);
export function motif(name: string) {
  const i = motifs.findIndex((r) => r.test(name));
  return i >= 0 ? i : Array.from(name).reduce((n, c) => (n * 31 + c.charCodeAt(0)) % motifs.length, 0);
}
function array(value: unknown): unknown[] {
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return [];
    }
  }
  return Array.isArray(value) ? value : [];
}
function field(s: unknown) {
  return typeof s === 'string' ? s.trim() : '';
}
function strings(value: unknown) {
  return [...new Set(array(value).map(field).filter(Boolean))];
}
export function safeId(value: string) {
  return !!value && value !== '.' && value !== '..' && !/[\\/\x00-\x1f]/.test(value);
}
export const wikiPath = (slug: string) => '/wiki/' + encodeURIComponent(slug);
export const lessonTag = '思链经验';
// The notes service only stores Unicode letters, numbers and underscores (50 characters).
// Keep readable slugs where possible. Use the page UUID if a slug cannot fit.
export function associationTag(row: RawPage) {
  const tag =
    '思链_' + row.slug.replace(/[^\p{L}\p{N}]/gu, (c) => '_' + c.codePointAt(0)!.toString(16) + '_');
  if (tag.length <= 50) return tag;
  const id = field(row.id).replace(/-/g, '');
  return /^[\da-f]{32}$/i.test(id) ? '思链页_' + id : '';
}
export function guestSlug(tag: string) {
  return 'tag-' + Array.from(tag, (c) => c.codePointAt(0)!.toString(16)).join('-');
}

type Ref = { id: string; type: string; sourceId: string; title: string };
function reference(r: unknown): Ref {
  const data = r && typeof r === 'object' ? (r as Record<string, unknown>) : {};
  return {
    id: field(r) || field(data.id),
    type: field(data.sourceType),
    sourceId: field(data.sourceId),
    title: field(data.title),
  };
}
function resolve(r: Ref, notes: Map<string, Note>): Source | undefined {
  const { id, type, sourceId, title } = r;
  // A WikiSource id and a business id belong to different namespaces.
  if (sourceId && ['note', 'note_edit', 'note_create'].includes(type)) {
    const note = notes.get(sourceId);
    return {
      key: 'note:' + sourceId,
      noteId: sourceId,
      title: note?.title || title || '笔记来源',
      path: safeId(sourceId) ? '/siku/' + encodeURIComponent(sourceId) : undefined,
    };
  }
  if (sourceId && type === 'document')
    return {
      key: 'document:' + sourceId,
      title: title || '文档来源',
      path: safeId(sourceId) ? '/documents/' + encodeURIComponent(sourceId) : undefined,
    };
  if (id) return { key: 'wiki:' + id, title: title || '原始资料' };
}

export function buildTopics(raw: RawPage[], notes: Note[], guest = false): Topic[] {
  const noteMap = new Map(notes.map((n) => [n.id, n]));
  const pages = new Map<string, Topic>();
  const lookup = new Map<string, Topic>();
  const refs = new Map<string, Ref>();
  // Old pages can contain just source ids. Resolve them from enriched pages in this response.
  for (const page of raw)
    for (const item of array(page?.sources)) {
      const r = reference(item);
      if (r.id && r.sourceId && r.type) refs.set(r.id, r);
    }
  function add(row: RawPage) {
    const slug = field(row?.slug);
    if (!safeId(slug) || pages.has(slug)) return;
    const title = field(row.title) || slug;
    const sources = new Map<string, Source>();
    for (const item of array(row.sources)) {
      const ref = reference(item);
      const s = resolve(ref.sourceId ? ref : refs.get(ref.id) ?? ref, noteMap);
      if (s) sources.set(s.key, s);
    }
    const markdown = field(row.markdown);
    const tag = guest ? title : associationTag(row);
    pages.set(slug, {
      slug,
      title,
      tag,
      guest,
      icon: motif(title),
      kind: guest ? '本机标签' : kinds.get(field(row.type)) || '主题',
      summary: field(row.summary),
      markdown,
      sources,
      lessons: [],
      related: strings(row.related).filter((s) => s !== slug && safeId(s)),
      tags: strings(row.tags),
    });
    if (tag) lookup.set(tag, pages.get(slug)!);
  }
  if (!guest) raw.forEach(add);
  for (const n of notes) {
    for (const tag of new Set(n.tags || [])) {
      if (!tag || tag === lessonTag) continue;
      if (guest && !lookup.has(tag)) add({ slug: guestSlug(tag), title: tag });
      const t = lookup.get(tag);
      if (!t) continue;
      if (n.tags?.includes(lessonTag)) {
        t.lessons.push(n);
        continue;
      }
      const s = resolve(
        { id: '', type: 'note', sourceId: n.id, title: n.title || plain(n.content).slice(0, 20) },
        noteMap
      );
      if (s && !t.sources.has(s.key)) t.sources.set(s.key, { ...s, manual: true });
    }
  }
  return [...pages.values()];
}
export function shared(a: Topic, b: Topic) {
  return Array.from(a.sources.values()).filter((s) => b.sources.has(s.key));
}
export function connections(topics: Topic[]) {
  const bySource = new Map<string, string[]>();
  const links = new Map<string, Set<string>>();
  for (const t of topics) {
    const near = new Set<string>();
    links.set(t.slug, near);
    for (const key of t.sources.keys()) {
      const seen = bySource.get(key) ?? [];
      for (const slug of seen) {
        near.add(slug);
        links.get(slug)!.add(t.slug);
      }
      seen.push(t.slug);
      bySource.set(key, seen);
    }
  }
  return links;
}
export function group(topics: Topic[], center: Topic, near: Set<string>, previous: string[]) {
  const candidates = topics.filter((t) => t !== center);
  const ranked = [
    ...candidates.filter((t) => near.has(t.slug)),
    ...candidates.filter((t) => !near.has(t.slug)),
  ];
  const visible = [center, ...ranked.slice(0, 5)];
  // Keep existing slots where possible so the selected motif visibly moves to the center.
  const order = previous.slice(0, visible.length);
  const old = order.indexOf(center.slug);
  if (old > 0) [order[0], order[old]] = [order[old], order[0]];
  order[0] = center.slug;
  const missing = visible.filter((t) => !order.includes(t.slug));
  return Array.from(
    { length: visible.length },
    (_, i) => visible.find((t) => t.slug === order[i]) ?? missing.shift()!
  );
}
