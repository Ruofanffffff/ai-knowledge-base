import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { ArrowLeft, ArrowUpRight, Bookmark, ChevronRight, Mail, Sparkles } from 'lucide-react';
import { api } from '../services/api';
import { useCompanion, type Companion } from '../services/useCompanion';
import { CompanionSheet } from '../components/CompanionSheet';
import { plain, rank, stories, styles, titleOf, topics } from '../../../../shared/companion.mjs';
import '../../styles/companion.css';

function Frame({ title, model: m, children }: { title: string; model: Companion; children: ReactNode }) {
  const navigate = useNavigate();
  return (
    <main className="sc sc-page">
      <div className="sc-wrap">
        <header>
          <button
            aria-label="返回"
            onClick={() => (window.history.state?.idx ? navigate(-1) : navigate('/home'))}
          >
            <ArrowLeft size={21} />
          </button>
          <h1>{title}</h1>
          <span />
        </header>
        {m.error && (
          <button className="sc-link" role="status" onClick={m.retry}>
            {m.error} 点此重试
          </button>
        )}
        {!m.ready && !m.error && <p>正在整理…</p>}
        {m.ready && <fieldset disabled={m.busy}>{children}</fieldset>}
      </div>
    </main>
  );
}
function Toggle({
  model: m,
  field,
  label,
}: {
  model: Companion;
  field: 'learn' | 'chat' | 'letters';
  label: string;
}) {
  return (
    <label className="sc-between">
      {label}
      <input
        type="checkbox"
        role="switch"
        checked={m.p[field]}
        onChange={(e) => m.send({ type: field, value: e.target.checked })}
      />
    </label>
  );
}
function Evidence({ ids, model: m }: { ids: string[]; model: Companion }) {
  const navigate = useNavigate();
  const [excerpt, show] = useState<string>();
  async function open(id: string) {
    // A source may predate the 200 notes in NoteContext. Never route it to an empty editor.
    if (!m.account) return;
    show('正在读取原文…');
    try {
      const response = await api.get('/notes/' + encodeURIComponent(id));
      show(plain(response.data.data.content) || '这条笔记没有文字内容。');
    } catch {
      show('无法读取这条笔记，请刷新档案后重试。');
    }
  }
  return (
    <>
      {ids.map((id) => {
        const note = m.notes.find((n) => n.id === id);
        return (
          <button
            key={id}
            className="sc-row"
            onClick={() => (note ? navigate('/siku/' + id) : void open(id))}
          >
            {note ? titleOf(note) : '查看原文'}
            <ChevronRight size={16} />
          </button>
        );
      })}
      {excerpt !== undefined && (
        <CompanionSheet title="笔记原文" close={() => show(undefined)}>
          <p>{excerpt}</p>
        </CompanionSheet>
      )}
    </>
  );
}

export function Portrait() {
  const m = useCompanion();
  const { p, view, send } = m;
  const [clear, confirm] = useState(false);
  const navigate = useNavigate();
  const first = view.interests[0];
  return (
    <Frame title="个人档案" model={m}>
      <section className="sc-summary">
        <small>
          <Sparkles size={16} />
          {p.learn ? '根据' + (m.account ? '本账号' : '本机') + '的笔记自动整理' : '自动整理已暂停'}
        </small>
        <h2>
          {first
            ? p.pinned.includes(first)
              ? '你希望优先参考' + first + '。'
              : '你在不同日子里都提到了' + first + '。'
            : '还在慢慢了解你。'}
        </h2>
        <p>
          {p.learn
            ? '最近 7 天的记录先作为线索。90 天内，同一主题的记录相隔至少 7 天，才会归入长期偏好。'
            : '已保留手动修正。再次开启后，会重新整理有效的原始笔记。'}
        </p>
      </section>
      <h2>兴趣与线索</h2>
      <section className="sc-box">
        {[...view.interests, ...topics.filter((topic) => !view.interests.includes(topic))].map((topic) => {
          const trace = view.traces.find((t) => t.topic === topic);
          const excluded = p.excluded.includes(topic);
          const status = excluded
            ? '已移出'
            : trace?.pinned
            ? '优先参考'
            : trace?.stable
            ? '长期偏好'
            : trace?.recent
            ? '近期线索'
            : '暂无依据';
          return (
            <details key={topic}>
              <summary>
                {topic}
                <small>
                  {status}
                  {!!trace?.ids.length && ' · ' + trace.ids.length + ' 条'}
                </small>
              </summary>
              {trace && <Evidence ids={trace.ids} model={m} />}
              <div className="sc-actions">
                {!excluded && !trace?.pinned && (
                  <button onClick={() => send({ type: 'pin', value: topic })}>优先参考</button>
                )}
                {!excluded && (
                  <button onClick={() => send({ type: 'exclude', value: topic })}>移出档案</button>
                )}
                {(excluded || trace?.pinned) && (
                  <button onClick={() => send({ type: 'restore', value: topic })}>恢复自动判断</button>
                )}
              </div>
            </details>
          );
        })}
      </section>
      <h2>回答习惯</h2>
      <section className="sc-box">
        <div className="sc-actions">
          {styles.map((value) => (
            <button
              key={value}
              aria-pressed={view.style === value}
              onClick={() => send({ type: 'style', value })}
            >
              {value}
            </button>
          ))}
        </div>
        {p.style ? (
          <button className="sc-link" onClick={() => send({ type: 'style', value: '' })}>
            已手动修正 · 恢复自动判断
          </button>
        ) : view.styleId ? (
          <Evidence ids={[view.styleId]} model={m} />
        ) : (
          <p>默认先说重点。有明确表达时，按记录自动更新。</p>
        )}
      </section>
      <h2>由你决定</h2>
      <section className="sc-box">
        <Toggle field="learn" model={m} label="自动整理档案" />
        <Toggle field="chat" model={m} label="个性化回答" />
        <button className="sc-row" onClick={() => navigate('/letters')}>
          <Mail size={18} />
          拾思来信
          <ChevronRight size={16} />
        </button>
        <details>
          <summary>
            收藏的笔记<small>{p.stars.length} 条</small>
          </summary>
          <Evidence ids={p.stars} model={m} />
        </details>
        <button className="sc-row" onClick={() => navigate('/memory')}>
          查看原有思想画像
          <ChevronRight size={16} />
        </button>
        <button className="sc-link" onClick={() => confirm(true)}>
          清空个人档案
        </button>
      </section>
      {clear && (
        <CompanionSheet title="清空个人档案？" close={() => confirm(false)}>
          <p>会移除偏好和修正，并关闭自动整理、个性化回答与主动来信。原始笔记、收藏和来信阅读记录会保留。</p>
          <div className="sc-actions">
            <button onClick={() => confirm(false)}>取消</button>
            <button
              className="sc-primary"
              disabled={m.busy}
              onClick={async () => {
                await send({ type: 'clear', value: true });
                confirm(false);
              }}
            >
              确认清空
            </button>
          </div>
        </CompanionSheet>
      )}
    </Frame>
  );
}

export function Letters() {
  const m = useCompanion();
  const { p, view, send } = m;
  const list = rank(p, view).sort(
    (a, b) => Number(b.story.id === p.unread) - Number(a.story.id === p.unread)
  );
  const [selected, select] = useState('');
  const story = stories.find((s) => s.id === selected);
  return (
    <Frame title="拾思来信" model={m}>
      <section className="sc-box">
        <Toggle field="letters" model={m} label="在首页提醒我读来信" />
        <p>仅在打开拾思时提醒。22:00 至次日 8:00 保持安静。只推荐有偏好依据且没读过的内容。</p>
        {p.letters && (
          <div className="sc-actions">
            {[1, 3].map((value) => (
              <button key={value} aria-pressed={p.gap === value} onClick={() => send({ type: 'gap', value })}>
                {value * 24} 小时内最多一封
              </button>
            ))}
          </div>
        )}
      </section>
      <h2>编辑精选</h2>
      {list.map(({ story: s, matches }) => (
        <section key={s.id} className="sc-box">
          <button
            className="sc-letter"
            onClick={() => {
              select(s.id);
              void send({ type: 'read', value: true, id: s.id });
            }}
          >
            <small>
              {p.unread === s.id ? '新来信 · ' : p.read.includes(s.id) ? '读过 · ' : ''}
              {matches.length ? '因为你关注' + matches.join('、') : s.kind}
            </small>
            <h2>{s.title}</h2>
            <p>{s.idea}</p>
          </button>
          <div className="sc-between">
            <button
              className="sc-link"
              onClick={() => send({ type: 'saved', id: s.id, value: !p.saved.includes(s.id) })}
            >
              <Bookmark size={15} />
              {p.saved.includes(s.id) ? '取消收藏' : '收藏来信'}
            </button>
            <button onClick={() => send({ type: 'hidden', id: s.id, value: true })}>不再显示</button>
          </div>
        </section>
      ))}
      {p.hidden.length > 0 && (
        <details>
          <summary>已隐藏 · {p.hidden.length}</summary>
          {stories
            .filter((s) => p.hidden.includes(s.id))
            .map((s) => (
              <button
                key={s.id}
                className="sc-row"
                onClick={() => send({ type: 'hidden', id: s.id, value: false })}
              >
                恢复《{s.title}》
              </button>
            ))}
        </details>
      )}
      {story && (
        <CompanionSheet title={story.title} close={() => select('')}>
          <small>
            {story.by} · {story.date}
          </small>
          <blockquote>{story.body}</blockquote>
          <p>{story.idea}</p>
          <a className="sc-link" href={story.url} target="_blank" rel="noreferrer">
            阅读原文
            <ArrowUpRight size={16} />
          </a>
        </CompanionSheet>
      )}
    </Frame>
  );
}
