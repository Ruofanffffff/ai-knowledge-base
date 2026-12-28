import { useRef, useState } from 'react';
import { Check, PenLine, Plus, X } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useNotes, type Note } from '../components/context/NoteContext';
import { toast } from '../components/ui/Toast';
import { plain } from '../../../../shared/companion.mjs';
import { lessonTag, type Topic } from './topics';
import { SearchField } from './Paper';

export function TopicActions({ topic }: { topic: Topic }) {
  const navigate = useNavigate();
  const { notes, addNote, updateNote } = useNotes();
  const dialog = useRef<HTMLDialogElement>(null);
  const [writing, write] = useState(false);
  const [draft, edit] = useState('');
  const [q, search] = useState('');
  const [busy, lock] = useState(false);
  const [error, fail] = useState('');
  const tag = topic.tag;
  const label = writing ? '写下经验' : '关联笔记';
  const candidates = writing
    ? []
    : notes.filter(
        (n) =>
          !!n.localOnly === topic.guest &&
          !n.tags?.includes(lessonTag) &&
          [n.title, plain(n.content), ...(n.tags ?? [])].some((s) =>
            s?.toLowerCase().includes(q.trim().toLowerCase())
          )
      );
  function show(compose: boolean) {
    write(compose);
    search('');
    fail('');
    dialog.current?.showModal();
  }
  async function save() {
    if (!draft.trim() || busy) return;
    lock(true);
    fail('');
    try {
      const content = draft
        .trim()
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\n/g, '<br>');
      const saved = await addNote({
        content,
        tags: [lessonTag, tag],
        status: 'archived',
        type: 'text',
      });
      if (!saved) throw Error();
      edit('');
      dialog.current?.close();
      toast.success('经验已保存到思库');
    } catch {
      fail('保存失败，内容已保留，请重试');
    } finally {
      lock(false);
    }
  }
  async function toggle(note: Note) {
    if (busy) return;
    const tags = note.tags ?? [];
    const remove = tags.includes(tag);
    lock(true);
    fail('');
    try {
      await updateNote(note.id, { tags: remove ? tags.filter((t) => t !== tag) : [...tags, tag] });
    } catch {
      fail('关联未更新，请重试');
    } finally {
      lock(false);
    }
  }
  return (
    <>
      {!tag && <p className="hint">当前知识页缺少可用标识，无法添加关联。</p>}
      <div className="sectionTitle">
        <h2>
          我的经验 <small>{topic.lessons.length || ''}</small>
        </h2>
        <button disabled={!tag} onClick={() => show(true)}>
          <PenLine size={16} />
          写下经验
        </button>
      </div>
      {topic.lessons.map((n) => (
        <button
          className="citation"
          key={n.id}
          onClick={() => navigate('/siku/' + encodeURIComponent(n.id))}
        >
          {plain(n.content)}
        </button>
      ))}
      {!topic.lessons.length && <p className="hint">写下试过的方法，下次回看时也能在思库找到。</p>}
      <div className="sectionTitle">
        <h2>
          来源 <small>{topic.sources.size}</small>
        </h2>
        <button disabled={!tag} onClick={() => show(false)}>
          <Plus size={17} />
          关联笔记
        </button>
      </div>
      <dialog
        className="paperSheet"
        aria-label={label}
        ref={dialog}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <div>
          <div className="sectionTitle">
            <h2>{label}</h2>
            <button aria-label="关闭" disabled={busy} onClick={() => dialog.current?.close()}>
              <X size={20} />
            </button>
          </div>
          {writing ? (
            <>
              <p className="hint">保存后也会在思库新增一条带「{topic.title}」关联标签的笔记。</p>
              <textarea
                aria-label="经验正文"
                placeholder="下次，我会怎么做？"
                value={draft}
                disabled={busy}
                onChange={(e) => edit(e.target.value)}
                rows={4}
              />
              <button className="primary" disabled={!draft.trim() || busy} onClick={save}>
                {busy ? '正在保存…' : '保存到知识页'}
              </button>
            </>
          ) : (
            <>
              <p className="hint">
                点击笔记即可添加或移除「{topic.title}」的关联标签。已有引用会保留。
              </p>
              <SearchField value={q} change={search} label="查找思库笔记" />
              <div className="options">
                {candidates.map((n) => {
                  const source = topic.sources.get('note:' + n.id);
                  const linked = !!source || !!n.tags?.includes(tag);
                  return (
                    <button
                      key={n.id}
                      disabled={busy || (!!source && !source.manual)}
                      aria-pressed={linked}
                      onClick={() => toggle(n)}
                    >
                      <span>{n.title || plain(n.content).slice(0, 32) || '无标题笔记'}</span>
                      {linked ? <Check size={18} /> : <Plus size={18} />}
                    </button>
                  );
                })}
                {!candidates.length && <p className="hint">暂无可关联的笔记</p>}
              </div>
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
      </dialog>
    </>
  );
}
