import { lessonTag } from './topics';
import { FileText, Mic, Image, Link2 } from 'lucide-react';
import type { Note } from '../components/context/NoteContext';
import { plain } from '../../../../shared/companion.mjs';
import river from './river.jpg';
import room from './room.jpg';

export const icons = { 语音: Mic, 文字: FileText, 图片: Image, 链接: Link2 };
function kind(n: Note): keyof typeof icons {
  if (n.captureId || /^voice-[a-f0-9]{64}$/.test(n.id) || n.tags?.includes('语音')) return '语音';
  if (n.sourceType === 'short_video' || /https?:\/\/|<a\s[^>]*href=/i.test(n.content)) return '链接';
  if (n.type === 'image' || n.imageUrl || /<img\s/i.test(n.content)) return '图片';
  return '文字';
}
export function toCard(n: Note, stars: Set<string>) {
  const text = plain(n.content);
  const label = n.title?.trim() || text.slice(0, 20) || '无标题笔记';
  // When the service used the beginning of the body as the title, split on a phrase.
  const phrase = text.match(/^(.{3,12}?)[，。；！？：,;\s]/u)?.[1];
  const title = label === text.slice(0, 20) && phrase ? phrase : label;
  const rest = text.startsWith(title)
    ? text.slice(title.length).replace(/^[，。；、：,.:\s]+/, '')
    : text;
  const when = new Date(n.createdAt);
  // Covers are decorative. Only load note images from local data or the same origin.
  const url = n.imageUrl || n.content.match(/<img\b[^>]*\bsrc=["']([^"']+)/i)?.[1];
  const localImage =
    url &&
    (/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(url) ||
      /^\/(?![\\/])/.test(url) ||
      url.startsWith(location.origin + '/'));
  const art = localImage
    ? url
    : n.id.charCodeAt(n.id.length - 1) % 3 === 0
    ? undefined
    : n.id.charCodeAt(0) % 2
    ? river
    : room;
  return {
    id: n.id,
    note: n,
    title,
    body: rest.slice(0, 440),
    kind: kind(n),
    tag: n.tags?.[0],
    art,
    star: stars.has(n.id),
    pending: n.status === 'inbox',
    when: Number.isFinite(when.getTime())
      ? when.toLocaleDateString('zh-CN', { year: 'numeric', month: 'short', day: 'numeric' })
      : '日期未知',
  };
}
export type Card = ReturnType<typeof toCard>;
export const filters = [
  '全部',
  '收藏',
  '待整理',
  '语音',
  '文字',
  '链接',
  '经验',
  '已整理',
  '图片',
  '有标签',
] as const;
export type Filter = (typeof filters)[number];
export function matches(c: Card, filter: Filter) {
  switch (filter) {
    case '全部':
      return true;
    case '收藏':
      return c.star;
    case '待整理':
      return c.pending;
    case '已整理':
      return c.note.status === 'archived';
    case '经验':
      return !!c.note.tags?.includes(lessonTag);
    case '有标签':
      return !!c.tag;
    default:
      return c.kind === filter;
  }
}
