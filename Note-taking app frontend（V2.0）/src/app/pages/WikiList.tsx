import { useLayoutEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import {
  ArrowUpRight,
  BookOpenText,
  ChevronRight,
  Ellipsis,
  Feather,
  HeartPulse,
  Link2,
  LocateFixed,
  RefreshCcw,
  Sparkles,
  Waypoints,
} from 'lucide-react';
import { BottomNav } from '../components/BottomNav';
import { toast } from '../components/ui/Toast';
import { wikiService } from '../services/wikiService';
import { Graph } from '../paper/Graph';
import { Paper, SearchField, usePosition } from '../paper/Paper';
import { TopicIcon, topicPaint } from '../paper/TopicIcon';
import { group, shared, wikiPath, type Topic } from '../paper/topics';
import { useTopics } from '../paper/useTopics';

export function WikiList() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { pages, links, account, loading, failed, reload } = useTopics();
  const pos = usePosition('chain', {
    wiki: false,
    slug: params.get('focus') ?? '',
    last: '',
    q: '',
    order: [] as string[],
    scroll: 0,
  });
  const [wiki, mode] = useState(pos().wiki);
  const [slug, choose] = useState(pos().slug);
  const [last, remember] = useState(pos().last);
  const [q, seek] = useState(pos().q);
  const menu = useRef<HTMLDialogElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const [checking, check] = useState(false);
  const focus = pages.find((t) => t.slug === slug) ?? pages[0];
  const previous = pages.find((t) => t.slug === last);
  const source = focus && previous && previous !== focus ? shared(focus, previous)[0] : null;
  const order = focus ? group(pages, focus, links.get(focus.slug)!, pos().order) : [];
  const key = q.trim().toLowerCase();
  const hits = wiki
    ? pages.filter(
        (t) =>
          !key || [t.title, t.summary, ...t.tags, t.markdown].some((s) => s.toLowerCase().includes(key))
      )
    : [];
  useLayoutEffect(() => {
    pos({ wiki, slug, last, q, ...(order.length ? { order: order.map((t) => t.slug) } : {}) });
  });
  useLayoutEffect(() => {
    if (!loading && paper.current) paper.current.scrollTop = wiki ? pos().scroll : 0;
  }, [wiki, loading]);
  function pick(t: Topic) {
    remember(focus.slug);
    choose(t.slug);
  }
  function open(t: Topic) {
    if (wiki) pos({ scroll: paper.current?.scrollTop ?? 0 });
    navigate(wikiPath(t.slug));
  }
  async function health() {
    check(true);
    try {
      await wikiService.health();
      toast.success('Wiki 服务正常');
    } catch {
      toast.error('Wiki 服务暂不可用');
    } finally {
      check(false);
    }
  }
  function count(t: Topic) {
    return t.sources.size + ' 条来源 · ' + links.get(t.slug)!.size + ' 个关联';
  }
  return (
    <>
      <Paper screen="chain">
        <header className="bar">
          <h1>思链</h1>
          <span className="chainMeta">
            {!loading &&
              !failed &&
              (account ? pages.length + ' 个知识页' : pages.length + ' 个本机标签')}
          </span>
          <button aria-label="思链更多操作" onClick={() => menu.current?.showModal()}>
            <Ellipsis size={23} />
          </button>
        </header>
        <div className="paper" ref={paper}>
          <div className="withNav">
            <div className={'pad chain ' + (wiki ? '' : 'graphPage')}>
              <div className="mode" role="group" aria-label="切换思链视图">
                <button aria-pressed={!wiki} onClick={() => mode(false)}>
                  <Waypoints size={20} />
                  知识图谱
                </button>
                <button aria-pressed={wiki} onClick={() => mode(true)}>
                  <BookOpenText size={20} />
                  个人 Wiki
                </button>
              </div>
              {loading ? (
                <div className="empty" role="status">
                  正在整理知识页…
                </div>
              ) : failed ? (
                <div className="empty" role="alert">
                  未能加载知识页<button onClick={reload}>重新加载</button>
                </div>
              ) : !focus ? (
                <div className="empty">
                  <BookOpenText size={35} />
                  <h2>还没有知识页</h2>
                  <p>
                    {account
                      ? '笔记或文档生成知识页后，会在这里显示。'
                      : '给本机笔记添加标签，每个标签都能成为一个知识页。'}
                  </p>
                  <button onClick={() => navigate('/siku')}>
                    打开思库 <ChevronRight size={16} />
                  </button>
                </div>
              ) : !wiki ? (
                <div className="graphView">
                  <div className="atlas">
                    <Graph order={order} pick={pick} open={() => open(focus)} />
                    <div className="mapKey">
                      <span>
                        <Link2 size={14} />
                        {links.get(focus.slug)?.size ? '共同来源' : '暂无共同来源'}
                      </span>
                      {focus !== pages[0] && (
                        <button
                          aria-label="回到首个知识页"
                          onClick={() => {
                            choose(pages[0].slug);
                            remember('');
                          }}
                        >
                          <LocateFixed size={18} />
                        </button>
                      )}
                    </div>
                  </div>
                  <section
                    className="focusCard"
                    key={focus.slug}
                    style={topicPaint(focus.icon)}
                    aria-label={'当前知识页 ' + focus.title}
                  >
                    <button
                      className="openFocus"
                      aria-label={'查看知识页 ' + focus.title}
                      onClick={() => open(focus)}
                    >
                      <strong>{focus.title}</strong>
                      <span>{count(focus)}</span>
                      <i>
                        <ArrowUpRight size={19} />
                      </i>
                    </button>
                    {previous && source ? (
                      <button
                        className="bridge"
                        onClick={() => (source.path ? navigate(source.path) : open(focus))}
                      >
                        <span>
                          <small>与「{previous.title}」共用的来源</small>
                          <b>{source.title}</b>
                        </span>
                        <ChevronRight size={16} />
                      </button>
                    ) : (
                      <p>
                        {focus.summary ||
                          focus.markdown.replace(/[#*_>]/g, '').slice(0, 180) ||
                          Array.from(focus.sources.values())
                            .slice(0, 3)
                            .map((s) => s.title)
                            .join('、') ||
                          '暂无摘要'}
                      </p>
                    )}
                    <div className="focusBottom">
                      <span>
                        <BookOpenText size={14} />
                        {focus.kind}
                      </span>
                      <button onClick={() => open(focus)}>
                        打开知识页
                        <ChevronRight size={16} />
                      </button>
                    </div>
                  </section>
                </div>
              ) : (
                <div className="wikiView">
                  <SearchField
                    label="搜索知识页、正文或标签"
                    value={q}
                    change={(v) => {
                      pos({ scroll: 0 });
                      seek(v);
                    }}
                  />
                  <div className="sectionTitle">
                    <h2>
                      {key ? '搜索结果' : '全部知识页'} <small>{hits.length}</small>
                    </h2>
                  </div>
                  <div className="wikiGrid">
                    {hits.map((t) => (
                      <button
                        key={t.slug}
                        className="wikiLine"
                        style={topicPaint(t.icon)}
                        onClick={() => open(t)}
                      >
                        <span className="wikiTop">
                          <TopicIcon id={t.icon} />
                          <span>{t.kind}</span>
                        </span>
                        <b>
                          <span>{t.title}</span>
                          {t.lessons.length > 0 && <Feather aria-label="有经验" size={14} />}
                        </b>
                        <small>{count(t)}</small>
                      </button>
                    ))}
                  </div>
                  {!hits.length && (
                    <button className="empty" onClick={() => seek('')}>
                      没有匹配，查看全部知识页
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
        <dialog
          className="paperSheet"
          aria-label="思链操作"
          ref={menu}
          onClick={(e) => {
            if (e.target === e.currentTarget) menu.current?.close();
          }}
        >
          <div>
            <button
              onClick={() => {
                menu.current?.close();
                reload();
              }}
            >
              <RefreshCcw size={19} />
              刷新知识页
            </button>
            <button onClick={() => navigate('/sichain')}>
              <Waypoints size={19} />
              文档图谱
            </button>
            <button onClick={() => navigate('/assistant')}>
              <Sparkles size={19} />
              智能助手
            </button>
            {account && (
              <button
                disabled={checking}
                onClick={() => {
                  menu.current?.close();
                  void health();
                }}
              >
                <HeartPulse size={19} />
                检查 Wiki 服务
              </button>
            )}
            <button onClick={() => menu.current?.close()}>取消</button>
          </div>
        </dialog>
      </Paper>
      <BottomNav />
    </>
  );
}
