import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Check, Plus, Waypoints, X } from 'lucide-react';
import { useNotes, type Note } from '../components/context/NoteContext';
import { useTheme } from '../components/context/ThemeContext';
import { wikiService } from '../services/wikiService';
import { buildTopics, lessonTag, safeId, wikiPath, motif, type RawPage } from './topics';
import { loadPages } from './useTopics';
import { TopicIcon } from './TopicIcon';
import { SearchField } from './Paper';

type Props = { note: Note; tags: string[]; change: (tags: string[]) => void };
export function NoteTopics({ note, tags, change }: Props) {
  const navigate = useNavigate();
  const { notes } = useNotes();
  const { isDark } = useTheme();
  const guest = !localStorage.getItem('access_token');
  const sheet = useRef<HTMLDialogElement>(null);
  const [derived, setDerived] = useState<RawPage[]>([]);
  const [pages, setPages] = useState<RawPage[]>([]);
  const [failed, fail] = useState(false);
  const [busy, load] = useState(false);
  const [requested, request] = useState(0);
  const [q, search] = useState('');
  const manual = note.tags?.some((t) => /^思链页?_/.test(t));
  useEffect(() => {
    if (guest || note.localOnly) return;
    let cancelled = false;
    wikiService
      .getPagesBySource(note.id)
      .then(({ data }) => {
        if (!cancelled && data?.success && Array.isArray(data.data))
          setDerived(data.data.filter((r: RawPage) => typeof r?.slug === 'string' && safeId(r.slug)));
      })
      .catch(() => {
        /* Manual associations are still available. */
      });
    return () => {
      cancelled = true;
    };
  }, [note.id, note.localOnly, guest]);
  useEffect(() => {
    if (guest || note.localOnly || (!manual && !requested)) return;
    let cancelled = false;
    load(true);
    fail(false);
    loadPages(() => cancelled)
      .then((rows) => {
        if (!cancelled) setPages(rows);
      })
      .catch(() => {
        if (!cancelled) fail(true);
      })
      .finally(() => {
        if (!cancelled) load(false);
      });
    return () => {
      cancelled = true;
    };
  }, [requested, manual, guest, note.localOnly]);
  const topics = useMemo(
    () => buildTopics(pages, guest ? notes.filter((n) => n.localOnly) : [], guest),
    [guest, notes, pages]
  );
  if (!!note.localOnly !== guest) return null;
  const refs = new Map(derived.map((t) => [t.slug, t.title || t.slug]));
  const auto = new Set(refs.keys());
  for (const t of topics) if (tags.includes(t.tag)) refs.set(t.slug, t.title);
  const canEdit = !tags.includes(lessonTag);
  if (!canEdit && !refs.size) return null;
  return (
    <div className={'paperUI noteTopics' + (isDark ? ' night' : '')}>
      <div className="sectionTitle">
        <h2>
          <Waypoints size={16} />
          关联知识页
        </h2>
        {canEdit && (
          <button
            type="button"
            onClick={() => {
              if (!pages.length) request((n) => n + 1);
              search('');
              sheet.current?.showModal();
            }}
          >
            管理关联
          </button>
        )}
      </div>
      <div className="refChips">
        {[...refs].map(([slug, title]) => (
          <button type="button" key={slug} onClick={() => navigate(wikiPath(slug))}>
            <TopicIcon id={motif(title)} />
            {title}
          </button>
        ))}
      </div>
      <dialog className="paperSheet" ref={sheet} aria-label="管理知识关联">
        <div>
          <div className="sectionTitle">
            <h2>管理知识关联</h2>
            <button type="button" aria-label="关闭" onClick={() => sheet.current?.close()}>
              <X size={19} />
            </button>
          </div>
          <p className="hint">选择知识页会调整笔记标签，保存笔记后生效。引用原文的知识页会保留。</p>
          <SearchField label="搜索知识页" value={q} change={search} />
          {busy ? (
            <p>正在加载…</p>
          ) : failed ? (
            <button type="button" onClick={() => request((n) => n + 1)}>
              加载失败，点击重试
            </button>
          ) : (
            <div className="options">
              {topics
                .filter((t) => t.title.toLowerCase().includes(q.trim().toLowerCase()))
                .map((t) => {
                  const active = tags.includes(t.tag);
                  const locked = auto.has(t.slug);
                  return (
                    <button
                      type="button"
                      key={t.slug}
                      disabled={locked || !t.tag}
                      aria-pressed={locked || active}
                      onClick={() =>
                        change(active ? tags.filter((tag) => tag !== t.tag) : [...tags, t.tag])
                      }
                    >
                      <TopicIcon id={t.icon} />
                      <span>{t.title}</span>
                      {active || locked ? <Check size={17} /> : <Plus size={17} />}
                    </button>
                  );
                })}
            </div>
          )}
        </div>
      </dialog>
    </div>
  );
}
