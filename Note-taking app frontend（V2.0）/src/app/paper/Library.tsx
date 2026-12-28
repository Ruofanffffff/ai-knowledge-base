import { useMemo, useState, useLayoutEffect, useRef } from 'react';
import { useNavigate } from 'react-router';
import {
  Bookmark,
  GalleryHorizontalEnd,
  List,
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { type Note, useNotes } from '../components/context/NoteContext';
import { useCompanion } from '../services/useCompanion';
import { toast } from '../components/ui/Toast';
import { valid, titleOf, noteVersion } from '../../../../shared/companion.mjs';
import { NoteDeck } from './NoteDeck';
import { Paper, SearchField, usePosition } from './Paper';
import { icons, filters, matches, toCard, type Card, type Filter } from './cards';

type Props = {
  notes: Note[];
  gallery: (view: 'notes' | 'documents') => void;
  stats: () => void;
  paused: boolean;
};
export function Library({ notes, gallery, stats, paused }: Props) {
  const navigate = useNavigate();
  const { loading, error, refreshNotes } = useNotes();
  const m = useCompanion();
  const position = usePosition('library', {
    front: '',
    pinned: '',
    list: false,
    q: '',
    filter: '全部' as Filter,
    scroll: 0,
  });
  const [list, setList] = useState(position().list);
  const [front, focus] = useState(position().front);
  const [pinned, anchor] = useState(position().pinned);
  const [q, search] = useState(position().q);
  const [searching, toggle] = useState(!!q);
  const [filter, select] = useState(position().filter);
  const pane = useRef<HTMLDivElement>(null);
  const all = useMemo(() => {
    const stars = new Set(m.p.stars);
    return notes.map((n) => toCard(n, stars));
  }, [notes, m.p.stars]);
  const cards = useMemo(() => {
    const key = q.trim().toLowerCase();
    return all.filter(
      (c) =>
        matches(c, filter) &&
        (!key ||
          [c.title, c.note.content, ...(c.note.tags ?? [])].some((t) => t.toLowerCase().includes(key)))
    );
  }, [q, all, filter]);
  const waiting = (loading && !cards.length) || (filter === '收藏' && !m.ready && !m.error);
  const pin = cards.length > 1 && cards.some((n) => n.id === pinned) ? pinned : '';
  const free = cards.filter((n) => n.id !== pin);
  const index = Math.max(
    0,
    free.findIndex((c) => c.id === front)
  );
  const current = free[index];
  useLayoutEffect(() => {
    if (!waiting && pane.current) pane.current.scrollTop = position().scroll;
  }, [waiting, list]);
  useLayoutEffect(() => {
    position({ list, front, pinned, q, filter });
  }, [list, front, pinned, q, filter]);
  function reset() {
    anchor('');
    focus('');
    position({ scroll: 0 });
    if (pane.current) pane.current.scrollTop = 0;
  }
  function find(value: string) {
    search(value);
    reset();
  }
  function open(c: Card) {
    position({ front: c.id, scroll: pane.current?.scrollTop ?? 0 });
    navigate('/siku/' + encodeURIComponent(c.id));
  }
  async function star(c: Card) {
    const n = c.note;
    if (!m.ready || m.busy) {
      toast.error(m.error || '收藏正在同步，请稍后再试');
      if (m.error) m.retry();
      return;
    }
    if (!valid(n) || !m.notes.some((note) => note.id === n.id))
      return toast.error('这条笔记暂不支持收藏');
    if (m.notes.filter((other) => valid(other) && titleOf(other) === titleOf(n)).length !== 1)
      return toast.error('有多篇笔记开头相同，请先编辑以便区分');
    try {
      if (
        !(await m.send({
          type: 'star',
          id: c.id,
          value: !c.star,
          title: titleOf(n),
          version: noteVersion(n),
        }))
      )
        throw Error();
      toast.success(c.star ? '已取消收藏' : '已收藏');
    } catch {
      toast.error('收藏未更新，请刷新后再试');
    }
  }
  return (
    <Paper screen="lib">
      <header className="bar">
        <h1>思库</h1>
        <div className="libTools">
          <button
            aria-label={searching ? '收起搜索' : '搜索笔记'}
            aria-pressed={searching}
            onClick={() => {
              if (searching && q) find('');
              toggle(!searching);
            }}
          >
            {searching ? <X size={20} /> : <Search size={20} />}
          </button>
          <button
            aria-label={list ? '切换到叠卡' : '切换到列表'}
            onClick={() => {
              position({ scroll: 0 });
              setList(!list);
            }}
          >
            {list ? <GalleryHorizontalEnd size={20} /> : <List size={21} />}
          </button>
          <button aria-label="新建笔记" onClick={() => navigate('/siku/create')}>
            <Plus size={23} />
          </button>
        </div>
      </header>
      <div className="paper" ref={pane}>
        <div className={'libraryPane ' + (list ? 'listView' : 'deckView')}>
          {searching && (
            <SearchField value={q} change={find} label="搜索标题、正文或标签" autoFocus={!q} />
          )}
          <div className="tagRail" aria-label="筛选笔记" role="group">
            {filters.map((t) => (
              <button
                key={t}
                aria-pressed={filter === t}
                onClick={(e) => {
                  select(t);
                  reset();
                  e.currentTarget.scrollIntoView({ inline: 'nearest', block: 'nearest' });
                }}
              >
                {t === '收藏' && <Bookmark size={14} />}
                {t}
              </button>
            ))}
          </div>
          {list && (
            <div className="listTools">
              <span>{cards.length} 篇</span>
              <button onClick={stats}>统计</button>
              <button onClick={() => gallery('notes')}>画廊</button>
              <button onClick={() => gallery('documents')}>文档</button>
            </div>
          )}
          {waiting ? (
            <p className="empty">正在加载笔记…</p>
          ) : filter === '收藏' && m.error ? (
            <button className="empty" onClick={m.retry}>
              暂时无法读取收藏，点击重试
            </button>
          ) : !current ? (
            <div className="empty">
              {error ? (
                <button onClick={refreshNotes}>加载失败，点击重试</button>
              ) : q || filter !== '全部' ? (
                <button
                  onClick={() => {
                    select('全部');
                    find('');
                  }}
                >
                  没有符合条件的笔记，查看全部
                </button>
              ) : (
                <button onClick={() => navigate('/siku/create')}>
                  还没有笔记，写下第一篇 <Plus size={17} />
                </button>
              )}
            </div>
          ) : list ? (
            <section className="rows" aria-label="笔记列表">
              {cards.map((c) => {
                const Icon = icons[c.kind];
                return (
                  <div key={c.id} className="noteRow">
                    <button onClick={() => open(c)}>
                      <Icon size={19} />
                      <span>
                        <b>{c.title}</b>
                        {c.body && <span>{c.body}</span>}
                        <small>
                          {c.when}
                          {c.pending ? ' · 待整理' : ''}
                          {c.tag ? ' · #' + c.tag : ''}
                        </small>
                      </span>
                    </button>
                    <button
                      aria-label={(c.star ? '取消收藏 ' : '收藏 ') + c.title}
                      aria-pressed={c.star}
                      onClick={() => star(c)}
                    >
                      <Bookmark size={19} fill={c.star ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                );
              })}
            </section>
          ) : (
            <>
              <NoteDeck
                key={filter + ':' + q}
                notes={cards}
                front={current.id}
                pinned={pin}
                focus={focus}
                anchor={anchor}
                open={open}
                star={star}
                paused={paused}
              />
              <div className="pager">
                {free.length > 1 && (
                  <button
                    aria-label="上一篇"
                    onClick={() => focus(free[(index + free.length - 1) % free.length].id)}
                  >
                    <ChevronLeft size={18} />
                  </button>
                )}
                <span>
                  {index + 1} / {free.length}
                </span>
                {free.length > 1 && (
                  <button aria-label="下一篇" onClick={() => focus(free[(index + 1) % free.length].id)}>
                    <ChevronRight size={18} />
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </Paper>
  );
}
