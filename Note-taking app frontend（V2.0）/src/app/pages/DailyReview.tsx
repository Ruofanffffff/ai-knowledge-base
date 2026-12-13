import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { ArrowLeft, Check, Trash2, Sparkles, Moon, Mail, Wand2, Send } from 'lucide-react';
import { ParticleBackground } from '../components/ParticleBackground';
import { useNotes } from '../components/context/NoteContext';
import { toast } from '../components/ui/Toast';
import { api } from '../services/api';
import {
  getTodayQuestion,
  getWeeklyLetter,
  completeEvening,
  EVENING_STATES,
  type TodayQuestion,
  type WeeklyLetter,
  type EveningState,
} from '../services/ritualService';
import {
  listStaleInspirations,
  followUpInspiration,
  mergeInspirations,
  type StaleInspiration,
} from '../services/inspirationService';

type ShortVideoDigest = {
  id: string;
  date: string;
  content: {
    date: string;
    topics: Array<{
      label: string;
      oneLiner?: string;
      nextAction?: string;
      items: Array<{ sourceId: string; noteId?: string | null; title: string; summary?: string }>;
    }>;
  } | null;
};

function startOfDay(ts: number) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function stripHtmlToPlainText(raw: unknown): string {
  const content = typeof raw === 'string' ? raw : String(raw ?? '');
  return content
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function DailyReview() {
  const navigate = useNavigate();
  const { notes, addNote, updateNote, deleteNote, refreshNotes } = useNotes();
  const [busy, setBusy] = useState(false);
  const [digest, setDigest] = useState<ShortVideoDigest | null>(null);

  const [todayQuestion, setTodayQuestion] = useState<TodayQuestion | null>(null);
  const [questionLoading, setQuestionLoading] = useState(true);
  const [questionAnswer, setQuestionAnswer] = useState('');
  const [questionSaving, setQuestionSaving] = useState(false);

  const [eveningThought, setEveningThought] = useState('');
  const [eveningState, setEveningState] = useState<EveningState>('平静');
  const [eveningEcho, setEveningEcho] = useState('');
  const [eveningBusy, setEveningBusy] = useState(false);

  const [letter, setLetter] = useState<WeeklyLetter | null>(null);
  const [letterOpen, setLetterOpen] = useState(false);
  const [letterBusy, setLetterBusy] = useState(false);

  const [stale, setStale] = useState<StaleInspiration[]>([]);
  const [selectedStale, setSelectedStale] = useState<string[]>([]);
  const [followUpId, setFollowUpId] = useState<string | null>(null);
  const [followUpText, setFollowUpText] = useState('');
  const [followUpBusy, setFollowUpBusy] = useState(false);
  const [mergeBusy, setMergeBusy] = useState(false);

  const todayStart = useMemo(() => startOfDay(Date.now()), []);

  const todayInbox = useMemo(() => {
    return notes
      .filter((n) => n.createdAt >= todayStart && n.status === 'inbox')
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [notes, todayStart]);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await api.get('/short-videos/digest/today');
        const d = res?.data?.data ? (res.data.data as ShortVideoDigest) : null;
        if (!alive) return;
        setDigest(d);
      } catch {}
    };
    load();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const q = await getTodayQuestion();
        if (alive) setTodayQuestion(q);
      } catch {}
      if (alive) setQuestionLoading(false);
    })();
    (async () => {
      try {
        const items = await listStaleInspirations();
        if (alive) setStale(items);
      } catch {}
    })();
    return () => {
      alive = false;
    };
  }, []);

  const archiveAll = async () => {
    if (busy || todayInbox.length === 0) return;
    setBusy(true);
    const t = toast.loading('正在批量归档…');
    try {
      for (const n of todayInbox) {
        await updateNote(n.id, { status: 'archived' });
      }
      toast.dismiss(t);
      toast.success('已归档今日闪念');
    } catch (e: any) {
      toast.dismiss(t);
      toast.error(e?.message || '批量归档失败');
    } finally {
      setBusy(false);
    }
  };

  const removeAll = async () => {
    if (busy || todayInbox.length === 0) return;
    setBusy(true);
    const t = toast.loading('正在批量删除…');
    try {
      for (const n of todayInbox) {
        await deleteNote(n.id);
      }
      toast.dismiss(t);
      toast.delete('已删除今日闪念');
    } catch (e: any) {
      toast.dismiss(t);
      toast.error(e?.message || '批量删除失败');
    } finally {
      setBusy(false);
    }
  };

  const saveQuestionAnswer = async () => {
    const text = questionAnswer.trim();
    if (!text || questionSaving) return;
    setQuestionSaving(true);
    try {
      await addNote({ content: text, type: 'text', status: 'inbox', tags: ['今日一问'], sourceType: 'manual' });
      setQuestionAnswer('');
      toast.save('已放进收件箱');
    } catch (e: any) {
      toast.error(e?.message || '保存失败');
    } finally {
      setQuestionSaving(false);
    }
  };

  const submitEvening = async () => {
    const text = eveningThought.trim();
    if (!text || eveningBusy) return;
    setEveningBusy(true);
    try {
      const result = await completeEvening({ thought: text, state: eveningState });
      setEveningEcho(result.echo || '收好了。今天到这里也可以。');
      setEveningThought('');
      await refreshNotes();
    } catch (e: any) {
      toast.error(e?.response?.data?.error || e?.message || '收尾失败');
    } finally {
      setEveningBusy(false);
    }
  };

  const loadWeeklyLetter = async () => {
    if (letterOpen || letterBusy) {
      setLetterOpen((v) => !v);
      return;
    }
    setLetterBusy(true);
    try {
      const data = await getWeeklyLetter();
      setLetter(data);
      setLetterOpen(true);
    } catch {
      toast.error('思想来信暂时不可用');
    } finally {
      setLetterBusy(false);
    }
  };

  const toggleStale = (id: string) => {
    setSelectedStale((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const submitFollowUp = async (item: StaleInspiration) => {
    const text = followUpText.trim();
    if (!text || followUpBusy) return;
    setFollowUpBusy(true);
    try {
      await followUpInspiration(item.id, text);
      setStale((prev) => prev.filter((row) => row.id !== item.id));
      setSelectedStale((prev) => prev.filter((id) => id !== item.id));
      setFollowUpId(null);
      setFollowUpText('');
      await refreshNotes();
      toast.save('回看已保存');
    } catch (e: any) {
      toast.error(e?.response?.data?.error || e?.message || '保存回看失败');
    } finally {
      setFollowUpBusy(false);
    }
  };

  const mergeSelected = async () => {
    if (mergeBusy || selectedStale.length < 2) return;
    setMergeBusy(true);
    try {
      const result = await mergeInspirations(selectedStale);
      setStale((prev) => prev.filter((row) => !selectedStale.includes(row.id)));
      setSelectedStale([]);
      await refreshNotes();
      toast.success(`已缝成《${result.title}》`);
    } catch (e: any) {
      toast.error(e?.response?.data?.error || e?.message || '缝合失败');
    } finally {
      setMergeBusy(false);
    }
  };

  return (
    <div className="h-screen flex flex-col overflow-hidden relative" style={{ background: 'var(--hi-page-bg)' }}>
      <ParticleBackground count={60} />

      <div
        className="relative z-20 flex-shrink-0"
        style={{
          background: 'var(--hi-header-bg)',
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
          borderBottom: '1px solid var(--hi-header-border)',
          paddingTop: 'calc(env(safe-area-inset-top) + 8px)',
        }}
      >
        <div className="px-4 pb-3 pt-1 flex items-center gap-3">
          <motion.button
            whileTap={{ scale: 0.9 }}
            onClick={() => navigate(-1)}
            className="w-10 h-10 rounded-2xl flex items-center justify-center"
            style={{ background: 'rgba(99,102,241,0.10)', border: '1px solid rgba(99,102,241,0.18)' }}
          >
            <ArrowLeft size={18} style={{ color: '#6366F1' }} />
          </motion.button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate" style={{ color: 'var(--hi-text-primary)', fontSize: '18px', fontWeight: 900 }}>今日回顾</h1>
            <p className="truncate" style={{ color: 'var(--hi-text-secondary)', fontSize: '11px' }}>
              不用整理完，处理 3 条也算完成 · 待处理 {todayInbox.length} 条
            </p>
          </div>
        </div>
      </div>

      <div className="relative z-10 flex-1 overflow-y-auto px-4 py-4 pb-24">
        <div className="mb-4 p-4 rounded-3xl" style={{ background: 'linear-gradient(135deg, rgba(99,102,241,0.10), rgba(139,92,246,0.06))', border: '1px solid rgba(99,102,241,0.16)' }}>
          <div className="flex items-center gap-2">
            <Sparkles size={15} style={{ color: '#6366F1' }} />
            <p style={{ color: 'var(--hi-text-primary)', fontSize: '12.5px', fontWeight: 900 }}>今日一问</p>
          </div>
          {questionLoading ? (
            <p style={{ color: 'var(--hi-text-secondary)', fontSize: '12px', marginTop: 8 }}>正在从你的笔记里找一个线索…</p>
          ) : (
            <>
              <p style={{ color: 'var(--hi-text-primary)', fontSize: '14px', fontWeight: 800, marginTop: 8, lineHeight: 1.6 }}>
                {todayQuestion?.question || '今天有什么事情，让你停顿了一下？'}
              </p>
              <textarea
                value={questionAnswer}
                onChange={(e) => setQuestionAnswer(e.target.value)}
                placeholder="想说什么就写一句，不必完整"
                rows={2}
                className="w-full mt-3 px-3 py-2.5 rounded-2xl outline-none resize-none"
                style={{ background: 'rgba(255,255,255,0.7)', color: 'var(--hi-text-primary)', fontSize: '12.5px', lineHeight: 1.6, border: '1px solid rgba(99,102,241,0.14)' }}
              />
              <div className="mt-2 flex justify-end">
                <button
                  onClick={saveQuestionAnswer}
                  disabled={questionSaving || !questionAnswer.trim()}
                  className="px-4 py-2 rounded-xl flex items-center gap-1.5"
                  style={{ background: questionAnswer.trim() ? '#6366F1' : 'var(--hi-chip-bg)', color: questionAnswer.trim() ? 'white' : 'var(--hi-text-tertiary)', fontSize: '11.5px', fontWeight: 900 }}
                >
                  <Send size={13} />
                  {questionSaving ? '保存中' : '记下'}
                </button>
              </div>
            </>
          )}
        </div>

        <div className="mb-4 p-4 rounded-3xl" style={{ background: 'var(--hi-card-bg)', border: '1px solid var(--hi-card-border)', boxShadow: 'var(--hi-card-shadow)' }}>
          <div className="flex items-center gap-2">
            <Moon size={15} style={{ color: '#8B5CF6' }} />
            <p style={{ color: 'var(--hi-text-primary)', fontSize: '12.5px', fontWeight: 900 }}>30 秒晚间收尾</p>
            <p style={{ color: 'var(--hi-text-tertiary)', fontSize: '10.5px', marginLeft: 'auto' }}>不打卡，不攒连续天数</p>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {EVENING_STATES.map((s) => {
              const active = eveningState === s;
              return (
                <button
                  key={s}
                  onClick={() => setEveningState(s)}
                  className="px-3 py-1 rounded-full"
                  style={{ background: active ? 'rgba(139,92,246,0.14)' : 'var(--hi-chip-bg)', border: `1px solid ${active ? 'rgba(139,92,246,0.35)' : 'transparent'}`, color: active ? '#8B5CF6' : 'var(--hi-text-secondary)', fontSize: '11px', fontWeight: 800 }}
                >
                  {s}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex items-end gap-2">
            <textarea
              value={eveningThought}
              onChange={(e) => setEveningThought(e.target.value)}
              placeholder="今天留下一个念头就够了"
              rows={2}
              className="flex-1 px-3 py-2.5 rounded-2xl outline-none resize-none"
              style={{ background: 'var(--hi-input-bg)', color: 'var(--hi-text-primary)', fontSize: '12.5px', lineHeight: 1.6, border: '1px solid var(--hi-card-border)' }}
            />
            <button
              onClick={submitEvening}
              disabled={eveningBusy || !eveningThought.trim()}
              className="px-4 py-2.5 rounded-2xl"
              style={{ background: eveningThought.trim() ? 'linear-gradient(135deg, #8B5CF6, #6366F1)' : 'var(--hi-chip-bg)', color: eveningThought.trim() ? 'white' : 'var(--hi-text-tertiary)', fontSize: '12px', fontWeight: 900, opacity: eveningBusy ? 0.7 : 1 }}
            >
              {eveningBusy ? '收尾中' : '收尾'}
            </button>
          </div>
          {eveningEcho && (
            <p className="mt-3 p-3 rounded-2xl" style={{ background: 'rgba(139,92,246,0.06)', color: 'var(--hi-text-secondary)', fontSize: '12px', lineHeight: 1.65 }}>
              {eveningEcho}
            </p>
          )}
        </div>

        <div className="mb-4 p-4 rounded-3xl" style={{ background: 'var(--hi-card-bg)', border: '1px solid var(--hi-card-border)', boxShadow: 'var(--hi-card-shadow)' }}>
          <button className="w-full flex items-center gap-2" onClick={loadWeeklyLetter}>
            <Mail size={15} style={{ color: '#10B981' }} />
            <p style={{ color: 'var(--hi-text-primary)', fontSize: '12.5px', fontWeight: 900 }}>本周思想来信</p>
            <p style={{ color: 'var(--hi-text-tertiary)', fontSize: '10.5px', marginLeft: 'auto' }}>
              {letterBusy ? '正在写…' : letterOpen ? '收起' : '展开'}
            </p>
          </button>
          {letterOpen && (
            letter?.letter ? (
              <div className="mt-3">
                <p style={{ color: 'var(--hi-text-primary)', fontSize: '13px', fontWeight: 900 }}>{letter.title}</p>
                <p style={{ color: 'var(--hi-text-secondary)', fontSize: '12px', marginTop: 6, lineHeight: 1.75, whiteSpace: 'pre-wrap' }}>
                  {letter.letter}
                </p>
                <p style={{ color: 'var(--hi-text-tertiary)', fontSize: '10.5px', marginTop: 8 }}>来自这一周的 {letter.noteCount} 条笔记</p>
              </div>
            ) : (
              <p style={{ color: 'var(--hi-text-secondary)', fontSize: '12px', marginTop: 8, lineHeight: 1.6 }}>
                这一周还没有足够的笔记。等你想写的时候，再来看看。
              </p>
            )
          )}
        </div>

        {stale.length > 0 && (
          <div className="mb-4 p-4 rounded-3xl" style={{ background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.16)' }}>
            <div className="flex items-center gap-2">
              <Wand2 size={15} style={{ color: '#F59E0B' }} />
              <p style={{ color: 'var(--hi-text-primary)', fontSize: '12.5px', fontWeight: 900 }}>放了 24 小时的闪念</p>
              <p style={{ color: 'var(--hi-text-tertiary)', fontSize: '10.5px', marginLeft: 'auto' }}>{stale.length} 条</p>
            </div>
            <p style={{ color: 'var(--hi-text-secondary)', fontSize: '11.5px', marginTop: 5, lineHeight: 1.6 }}>
              不用急着处理。挑一条问问自己：现在你怎么看？
            </p>
            <div className="mt-3 space-y-2.5">
              {stale.slice(0, 4).map((item) => {
                const selected = selectedStale.includes(item.id);
                return (
                  <div key={item.id} className="p-3 rounded-2xl" style={{ background: 'rgba(255,255,255,0.6)', border: '1px solid rgba(245,158,11,0.12)' }}>
                    <div className="flex items-start gap-2">
                      <button
                        onClick={() => toggleStale(item.id)}
                        className="mt-0.5 w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0"
                        style={{ background: selected ? '#F59E0B' : 'rgba(0,0,0,0.04)', border: `1px solid ${selected ? '#F59E0B' : 'rgba(0,0,0,0.12)'}` }}
                      >
                        {selected && <Check size={12} style={{ color: 'white' }} />}
                      </button>
                      <div className="min-w-0 flex-1">
                        <p style={{ color: 'var(--hi-text-primary)', fontSize: '12px', lineHeight: 1.6 }}>
                          {item.excerpt || '无内容'}
                        </p>
                        <p style={{ color: 'var(--hi-text-tertiary)', fontSize: '10.5px', marginTop: 4 }}>
                          已放置 {Math.floor(item.ageHours / 24) > 0 ? `${Math.floor(item.ageHours / 24)} 天` : `${item.ageHours} 小时`}
                        </p>
                        {followUpId === item.id ? (
                          <div className="mt-2">
                            <textarea
                              value={followUpText}
                              onChange={(e) => setFollowUpText(e.target.value)}
                              placeholder="现在再看，你的想法有变化吗？"
                              rows={2}
                              className="w-full px-3 py-2 rounded-xl outline-none resize-none"
                              style={{ background: 'white', color: 'var(--hi-text-primary)', fontSize: '12px', lineHeight: 1.6, border: '1px solid rgba(245,158,11,0.2)' }}
                            />
                            <div className="mt-2 flex justify-end gap-2">
                              <button
                                onClick={() => { setFollowUpId(null); setFollowUpText(''); }}
                                className="px-3 py-1.5 rounded-lg"
                                style={{ background: 'var(--hi-chip-bg)', color: 'var(--hi-text-secondary)', fontSize: '11px', fontWeight: 700 }}
                              >
                                取消
                              </button>
                              <button
                                onClick={() => submitFollowUp(item)}
                                disabled={followUpBusy || !followUpText.trim()}
                                className="px-3 py-1.5 rounded-lg"
                                style={{ background: followUpText.trim() ? '#F59E0B' : 'var(--hi-chip-bg)', color: followUpText.trim() ? 'white' : 'var(--hi-text-tertiary)', fontSize: '11px', fontWeight: 800 }}
                              >
                                {followUpBusy ? '保存中' : '记下'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            onClick={() => { setFollowUpId(item.id); setFollowUpText(''); }}
                            className="mt-2 px-3 py-1.5 rounded-lg"
                            style={{ background: 'rgba(245,158,11,0.10)', color: '#B45309', fontSize: '11px', fontWeight: 800 }}
                          >
                            现在你怎么看？
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <button
              onClick={mergeSelected}
              disabled={mergeBusy || selectedStale.length < 2}
              className="mt-3 w-full py-2.5 rounded-2xl flex items-center justify-center gap-2"
              style={{ background: selectedStale.length >= 2 ? 'linear-gradient(135deg, #F59E0B, #FBBF24)' : 'var(--hi-chip-bg)', color: selectedStale.length >= 2 ? 'white' : 'var(--hi-text-tertiary)', fontSize: '12px', fontWeight: 900, opacity: mergeBusy ? 0.7 : 1 }}
            >
              <Wand2 size={14} />
              {mergeBusy ? '正在缝合…' : `把选中的 ${selectedStale.length || 0} 条缝成一篇`}
            </button>
          </div>
        )}

        {digest?.content?.topics?.length ? (
          <div className="mb-4 p-4 rounded-3xl" style={{ background: 'rgba(139,92,246,0.06)', border: '1px solid rgba(139,92,246,0.14)', boxShadow: 'var(--hi-card-shadow)' }}>
            <p style={{ color: 'var(--hi-text-primary)', fontSize: '14px', fontWeight: 900 }}>今日主题串联</p>
            <p style={{ color: 'var(--hi-text-secondary)', fontSize: '11.5px', marginTop: 6, lineHeight: 1.5 }}>
              把碎片连起来，才会变成你的知识。
            </p>
            <div className="mt-3 flex flex-col gap-3">
              {digest.content.topics.map((t, idx) => (
                <div key={`${t.label}-${idx}`} className="p-3 rounded-2xl" style={{ background: 'rgba(255,255,255,0.55)', border: '1px solid rgba(139,92,246,0.10)' }}>
                  <p style={{ color: 'var(--hi-text-primary)', fontSize: '12.5px', fontWeight: 900 }}>{t.label}</p>
                  {t.oneLiner && (
                    <p style={{ color: 'var(--hi-text-secondary)', fontSize: '11.5px', marginTop: 6, lineHeight: 1.55 }}>{t.oneLiner}</p>
                  )}
                  <div className="mt-2 flex flex-col gap-2">
                    {t.items.slice(0, 5).map((it) => (
                      <button
                        key={it.sourceId}
                        className="text-left p-2 rounded-xl"
                        style={{ background: 'rgba(99,102,241,0.06)', border: '1px solid rgba(99,102,241,0.10)' }}
                        onClick={() => it.noteId && navigate(`/siku/${it.noteId}`)}
                        disabled={!it.noteId}
                      >
                        <p className="truncate" style={{ color: 'var(--hi-text-primary)', fontSize: '11.5px', fontWeight: 900 }}>
                          {it.title}
                        </p>
                        {it.summary && (
                          <p className="truncate" style={{ color: 'var(--hi-text-secondary)', fontSize: '11px', marginTop: 2 }}>
                            {it.summary}
                          </p>
                        )}
                      </button>
                    ))}
                  </div>
                  {t.nextAction && (
                    <p style={{ color: '#10B981', fontSize: '11.5px', marginTop: 10, fontWeight: 800 }}>下一步：{t.nextAction}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : null}
        <div className="p-4 rounded-3xl" style={{ background: 'var(--hi-card-bg)', border: '1px solid var(--hi-card-border)', boxShadow: 'var(--hi-card-shadow)' }}>
          <p style={{ color: 'var(--hi-text-primary)', fontSize: '14px', fontWeight: 900 }}>先把闪念变成经验</p>
          <p style={{ color: 'var(--hi-text-secondary)', fontSize: '12px', marginTop: 6, lineHeight: 1.6 }}>
            你可以选择：归档（沉淀为笔记），或删除（释放心智负担）。需要更深的整理，回到思库再完善。
          </p>
          <div className="mt-4 flex gap-2">
            <motion.button
              whileTap={{ scale: 0.98 }}
              className="flex-1 py-2.5 rounded-2xl flex items-center justify-center gap-2"
              style={{ background: todayInbox.length ? 'linear-gradient(135deg, #10B981, #34D399)' : 'var(--hi-chip-bg)', color: todayInbox.length ? 'white' : 'var(--hi-text-secondary)', fontSize: '12.5px', fontWeight: 900 }}
              onClick={archiveAll}
              disabled={busy || todayInbox.length === 0}
            >
              <Check size={16} />
              一键归档
            </motion.button>
            <motion.button
              whileTap={{ scale: 0.98 }}
              className="w-12 py-2.5 rounded-2xl flex items-center justify-center"
              style={{ background: 'rgba(239,68,68,0.10)', border: '1px solid rgba(239,68,68,0.18)', color: '#EF4444' }}
              onClick={removeAll}
              disabled={busy || todayInbox.length === 0}
            >
              <Trash2 size={16} />
            </motion.button>
            <motion.button
              whileTap={{ scale: 0.98 }}
              className="px-4 py-2.5 rounded-2xl"
              style={{ background: 'rgba(99,102,241,0.10)', border: '1px solid rgba(99,102,241,0.18)', color: '#6366F1', fontSize: '12.5px', fontWeight: 900 }}
              onClick={() => navigate('/siku')}
            >
              去思库
            </motion.button>
          </div>
        </div>

        {todayInbox.length > 0 && (
          <div className="mt-4 space-y-3">
            {todayInbox.map((n) => {
              const text = stripHtmlToPlainText(n.content);
              return (
                <div key={n.id} className="p-4 rounded-3xl" style={{ background: 'var(--hi-card-bg)', border: '1px solid var(--hi-card-border)', boxShadow: 'var(--hi-card-shadow)' }}>
                  <p style={{ color: 'var(--hi-text-primary)', fontSize: '13.5px', fontWeight: 800, lineHeight: 1.65, whiteSpace: 'pre-wrap' }}>
                    {text || '无内容'}
                  </p>
                  <div className="mt-3 flex gap-2">
                    <motion.button
                      whileTap={{ scale: 0.98 }}
                      className="flex-1 py-2.5 rounded-2xl flex items-center justify-center gap-2"
                      style={{ background: 'rgba(16,185,129,0.10)', border: '1px solid rgba(16,185,129,0.18)', color: '#10B981', fontSize: '12.5px', fontWeight: 900 }}
                      onClick={() => updateNote(n.id, { status: 'archived' })}
                      disabled={busy}
                    >
                      <Check size={16} />
                      归档
                    </motion.button>
                    <motion.button
                      whileTap={{ scale: 0.98 }}
                      className="w-12 py-2.5 rounded-2xl flex items-center justify-center"
                      style={{ background: 'rgba(239,68,68,0.10)', border: '1px solid rgba(239,68,68,0.18)', color: '#EF4444' }}
                      onClick={() => deleteNote(n.id)}
                      disabled={busy}
                    >
                      <Trash2 size={16} />
                    </motion.button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
