import { useNavigate, useParams } from 'react-router';
import { ArrowLeft, ArrowUpRight, Copy, LocateFixed, RefreshCcw, Waypoints } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { BottomNav } from '../components/BottomNav';
import { toast } from '../components/ui/Toast';
import { Paper } from '../paper/Paper';
import { TopicActions } from '../paper/TopicActions';
import { TopicIcon, topicPaint } from '../paper/TopicIcon';
import { motif, wikiPath } from '../paper/topics';
import { useTopics } from '../paper/useTopics';

export function WikiDetail() {
  const navigate = useNavigate();
  const { id = '' } = useParams();
  const { pages, links, loading, failed, reload } = useTopics(id);
  const t = pages.find((t) => t.slug === id);
  const related = [...new Set([...(links.get(id) ?? []), ...(t?.related ?? [])])];
  const locate = () => navigate('/wiki?focus=' + encodeURIComponent(id));
  async function copy() {
    try {
      await navigator.clipboard.writeText(id);
      toast.copy();
    } catch {
      toast.error('复制失败');
    }
  }
  return (
    <>
      <Paper screen="topic">
        <header className="bar">
          <button
            aria-label="返回"
            onClick={() =>
              window.history.state?.idx ? navigate(-1) : navigate('/wiki', { replace: true })
            }
          >
            <ArrowLeft size={22} />
          </button>
          <button aria-label="复制知识页标识" onClick={copy}>
            <Copy size={18} />
          </button>
          <button aria-label="刷新知识页" onClick={reload} disabled={loading}>
            <RefreshCcw size={18} />
          </button>
          <button aria-label="在图谱中定位" className="topicLocate" onClick={locate}>
            <LocateFixed size={20} />
          </button>
        </header>
        <div className="paper" key={id}>
          {loading ? (
            <p className="empty" role="status">
              正在加载知识页…
            </p>
          ) : !t ? (
            <div className="empty">
              {failed ? '加载失败' : '未找到知识页'}
              <button onClick={reload}>重新加载</button>
            </div>
          ) : (
            <article className="topic" style={topicPaint(t.icon)}>
              <div className="pageIdentity">
                <TopicIcon id={t.icon} />
                <div>
                  <span>
                    个人 Wiki · {t.kind} · {t.sources.size} 条来源
                  </span>
                  <h1>{t.title}</h1>
                </div>
              </div>
              {(t.summary || t.markdown) && (
                <section className="synthesis">
                  {t.summary && <p>{t.summary}</p>}
                  {t.markdown && t.summary !== t.markdown && (
                    <div className="prose">
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        components={{
                          img: ({ alt }) => <span>{alt}</span>,
                          a: ({ href, children }) =>
                            href && /^https?:\/\//i.test(href) ? (
                              <a target="_blank" href={href} rel="noopener noreferrer">
                                {children}
                              </a>
                            ) : (
                              <span>{children}</span>
                            ),
                        }}
                      >
                        {t.markdown}
                      </ReactMarkdown>
                    </div>
                  )}
                </section>
              )}
              {!!related.length && (
                <>
                  <div className="sectionTitle">
                    <h2>相关知识页</h2>
                  </div>
                  <div className="relRow">
                    {related.map((slug) => {
                      const item = pages.find((p) => p.slug === slug);
                      return (
                        <button key={slug} onClick={() => navigate(wikiPath(slug))}>
                          <TopicIcon id={item?.icon ?? motif(slug)} />
                          {item?.title ?? slug}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
              <TopicActions key={id} topic={t} />
              {Array.from(t.sources.values()).map((s, i) => (
                <button
                  className="citation"
                  key={s.key}
                  disabled={!s.path}
                  onClick={() => s.path && navigate(s.path)}
                >
                  <span>
                    <small>{s.manual ? '手动关联' : '来源 ' + (i + 1)}</small>
                    <b>{s.title}</b>
                  </span>
                  {s.path && <ArrowUpRight size={18} />}
                </button>
              ))}
              {!t.sources.size && <p className="hint">暂无来源，可从思库关联笔记。</p>}
              <button className="locate" onClick={locate}>
                <Waypoints size={18} />
                在图谱中定位
              </button>
            </article>
          )}
        </div>
      </Paper>
      <BottomNav />
    </>
  );
}
