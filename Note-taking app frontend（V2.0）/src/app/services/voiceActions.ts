import { noteVersion, titleOf, valid } from '../../../../shared/companion.mjs';
import type { Companion } from './useCompanion';

export type Preview = { id: string; title: string; version: string; rev: number };

export function captureId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(
    ''
  );
}

export function bookmarkTarget(m: Companion, title: string) {
  if (!m.ready) return { label: '暂时无法核对', text: '请刷新档案后重试。' };
  const found = m.notes.filter((n) => valid(n) && titleOf(n) === title);
  if (found.length !== 1)
    return {
      label: '需要核对笔记',
      text: found.length ? '有多条同名笔记，暂不收藏。' : '找不到这个完整标题，请核对思库里显示的标题。',
    };
  const n = found[0];
  if (m.p.stars.includes(n.id)) return { label: '已在收藏中', text: '已经收藏过这条笔记了。' };
  if ((m.account && !n.updatedAt) || (n.updatedAt && !Number.isFinite(Date.parse(n.updatedAt))))
    return { label: '请重新核对', text: '缺少笔记版本，请刷新后再试。' };
  return { target: { id: n.id, title, version: noteVersion(n), rev: m.p.rev } };
}
