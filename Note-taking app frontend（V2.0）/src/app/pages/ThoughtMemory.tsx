import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, Plus, RefreshCw, Sparkles, Trash2, X, FileText, ShieldCheck } from 'lucide-react';
import { ParticleBackground } from '../components/ParticleBackground';
import { SafetyResources } from '../components/SafetyResources';
import { toast } from '../components/ui/Toast';
import {
  listThoughtMemories,
  rebuildThoughtMemories,
  createThoughtMemory,
  updateThoughtMemory,
  deleteThoughtMemory,
  type ThoughtKind,
  type ThoughtMemoryItem,
} from '../services/thoughtMemoryService';

const KIND_META: Record<ThoughtKind, { label: string; color: string; hint: string }> = {
  theme: { label: '反复出现的主题', color: '#6366F1', hint: '你一再回到的事情' },
  dilemma: { label: '当前困境', color: '#F59E0B', hint: '正在拉扯你的选择' },
  value: { label: '价值观', color: '#10B981', hint: '你不愿妥协的部分' },
  emotion: { label: '情绪模式', color: '#EC4899', hint: '情绪反复出现的规律' },
};

const KIND_ORDER: ThoughtKind[] = ['theme', 'dilemma', 'value', 'emotion'];

type EditorState = {
  id?: string;
  kind: ThoughtKind;
  title: string;
  summary: string;
};

export function ThoughtMemory() {
  const navigate = useNavigate();
  const [items, setItems] = useState<ThoughtMemoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [rebuilding, setRebuilding] = useState(false);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [saving, setSaving] = useState(false);

  const grouped = useMemo(() => {
    return KIND_ORDER.map((kind) => ({
      kind,
      items: items.filter((item) => item.kind === kind),
    })).filter((group) => group.items.length > 0);
  }, [items]);

  const load = async () => {
    try {
      const list = await listThoughtMemories();
      setItems(list);
    } catch {
      toast('读取思想画像失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleRebuild = async () => {
    if (rebuilding) return;
    setRebuilding(true);
    try {
      const result = await rebuildThoughtMemories();
      await load();
      toast(result.rebuilt ? `已整理出 ${result.rebuilt} 条理解` : '暂时没有足够的笔记可整理');
    } catch (error: any) {
      toast(error?.response?.data?.error || '整理失败，请稍后再试');
    } finally {
      setRebuilding(false);
    }
  };

  const openCreate = () => setEditor({ kind: 'theme', title: '', summary: '' });

  const openEdit = (item: ThoughtMemoryItem) =>
    setEditor({ id: item.id, kind: item.kind, title: item.title, summary: item.summary });

  const handleSave = async () => {
    if (!editor || saving) return;
    const title = editor.title.trim();
    if (!title) {
      toast('写一句标题再保存');
      return;
    }
    setSaving(true);
    try {
      if (editor.id) {
        const next = await updateThoughtMemory(editor.id, {
          kind: editor.kind,
          title,
          summary: editor.summary.trim(),
        });
        setItems((prev) => prev.map((item) => (item.id === next.id ? next : item)));
      } else {
        const next = await createThoughtMemory({
          kind: editor.kind,
          title,
          summary: editor.summary.trim(),
        });
        setItems((prev) => [next, ...prev]);
      }
      setEditor(null);
      toast('已保存');
    } catch (error: any) {
      toast(error?.response?.data?.error || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: ThoughtMemoryItem) => {
    if (!window.confirm(`删除“${item.title}”？这条理解不会再出现在 AI 的参考里。`)) return;
    try {
      await deleteThoughtMemory(item.id);
      setItems((prev) => prev.filter((row) => row.id !== item.id));
      setEditor(null);
      toast('已删除');
    } catch {
      toast('删除失败');
    }
  };

  return (
    <div className="h-screen flex flex-col overflow-hidden relative" style={{ background: 'var(--hi-page-bg)' }}>
      <ParticleBackground count={50} />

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
            <h1 className="truncate" style={{ color: 'var(--hi-text-primary)', fontSize: '18px', fontWeight: 900 }}>
              思想画像
            </h1>
            <p className="truncate" style={{ color: 'var(--hi-text-secondary)', fontSize: '11px' }}>
              AI 对你的理解 · 你可以随时修改或删除
            </p>
          </div>
          <motion.button
            whileTap={{ scale: 0.9 }}
            onClick={handleRebuild}
            disabled={rebuilding}
            className="w-10 h-10 rounded-2xl flex items-center justify-center"
            style={{ background: 'rgba(139,92,246,0.10)', border: '1px solid rgba(139,92,246,0.18)', opacity: rebuilding ? 0.6 : 1 }}
          >
            <RefreshCw size={17} style={{ color: '#8B5CF6' }} className={rebuilding ? 'animate-spin' : ''} />
          </motion.button>
        </div>
      </div>

      <div className="relative z-10 flex-1 overflow-y-auto px-4 py-4 pb-28">
        <div
          className="p-4 rounded-3xl mb-4"
          style={{ background: 'rgba(99,102,241,0.06)', border: '1px solid rgba(99,102,241,0.14)' }}
        >
          <div className="flex items-start gap-2">
            <ShieldCheck size={16} style={{ color: '#6366F1', marginTop: 2, flexShrink: 0 }} />
            <div>
              <p style={{ color: 'var(--hi-text-primary)', fontSize: '12.5px', fontWeight: 800 }}>
                这不是标签，是一面可被你修改的镜子
              </p>
              <p style={{ color: 'var(--hi-text-secondary)', fontSize: '11.5px', marginTop: 4, lineHeight: 1.6 }}>
                每条理解都来自你的笔记，可以点开核对依据。觉得不对，就删掉或改写。它不会用来给你下诊断。
              </p>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <RefreshCw size={20} className="animate-spin" style={{ color: 'var(--hi-text-tertiary)' }} />
          </div>
        ) : grouped.length === 0 ? (
          <div
            className="p-6 rounded-3xl text-center"
            style={{ background: 'var(--hi-card-bg)', border: '1px solid var(--hi-card-border)', boxShadow: 'var(--hi-card-shadow)' }}
          >
            <Sparkles size={26} style={{ color: '#8B5CF6', margin: '0 auto 10px' }} />
            <p style={{ color: 'var(--hi-text-primary)', fontSize: '14px', fontWeight: 900 }}>还没有思想画像</p>
            <p style={{ color: 'var(--hi-text-secondary)', fontSize: '12px', marginTop: 6, lineHeight: 1.6 }}>
              当你的笔记积累到一定数量，AI 会尝试理解你反复提到的主题、困境和价值。
            </p>
            <button
              onClick={handleRebuild}
              disabled={rebuilding}
              className="mt-4 px-5 py-2.5 rounded-2xl"
              style={{ background: 'linear-gradient(135deg, #6366F1, #8B5CF6)', color: 'white', fontSize: '12.5px', fontWeight: 900, opacity: rebuilding ? 0.7 : 1 }}
            >
              {rebuilding ? '正在整理…' : '从笔记中整理'}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {grouped.map((group) => {
              const meta = KIND_META[group.kind];
              return (
                <div key={group.kind}>
                  <div className="flex items-center gap-2 mb-2 px-1">
                    <span className="w-1.5 h-1.5 rounded-full" style={{ background: meta.color }} />
                    <p style={{ color: 'var(--hi-text-primary)', fontSize: '12.5px', fontWeight: 900 }}>{meta.label}</p>
                    <p style={{ color: 'var(--hi-text-tertiary)', fontSize: '10.5px' }}>{meta.hint}</p>
                  </div>
                  <div className="space-y-2.5">
                    {group.items.map((item) => (
                      <motion.button
                        key={item.id}
                        whileTap={{ scale: 0.985 }}
                        onClick={() => openEdit(item)}
                        className="w-full text-left p-4 rounded-3xl"
                        style={{
                          background: 'var(--hi-card-bg)',
                          border: '1px solid var(--hi-card-border)',
                          boxShadow: 'var(--hi-card-shadow)',
                          borderLeft: `3px solid ${meta.color}`,
                        }}
                      >
                        <p style={{ color: 'var(--hi-text-primary)', fontSize: '13.5px', fontWeight: 900 }}>{item.title}</p>
                        {item.summary && (
                          <p style={{ color: 'var(--hi-text-secondary)', fontSize: '12px', marginTop: 5, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                            {item.summary}
                          </p>
                        )}
                        {item.sourceNoteIds.length > 0 && (
                          <p className="mt-2 flex items-center gap-1" style={{ color: meta.color, fontSize: '10.5px', fontWeight: 700 }}>
                            <FileText size={11} />
                            依据 {item.sourceNoteIds.length} 条笔记
                          </p>
                        )}
                      </motion.button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <button
          onClick={openCreate}
          className="mt-5 w-full py-3 rounded-2xl flex items-center justify-center gap-2"
          style={{ background: 'rgba(99,102,241,0.08)', border: '1px dashed rgba(99,102,241,0.28)', color: '#6366F1', fontSize: '12.5px', fontWeight: 900 }}
        >
          <Plus size={15} />
          自己加一条理解
        </button>

        <div className="mt-4">
          <SafetyResources />
        </div>
      </div>

      <AnimatePresence>
        {editor && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center"
            style={{ background: 'rgba(15,23,42,0.45)' }}
            onClick={() => setEditor(null)}
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 320 }}
              className="w-full max-w-lg rounded-t-[28px] p-5 pb-8"
              style={{ background: 'var(--hi-sheet-bg)', maxHeight: '88vh', overflowY: 'auto' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-4">
                <p style={{ color: 'var(--hi-text-primary)', fontSize: '16px', fontWeight: 900 }}>
                  {editor.id ? '修改这条理解' : '新增一条理解'}
                </p>
                <button
                  onClick={() => setEditor(null)}
                  className="w-8 h-8 rounded-full flex items-center justify-center"
                  style={{ background: 'var(--hi-chip-bg)' }}
                >
                  <X size={16} style={{ color: 'var(--hi-text-secondary)' }} />
                </button>
              </div>

              <p style={{ color: 'var(--hi-text-secondary)', fontSize: '11px', fontWeight: 700, marginBottom: 8 }}>它属于</p>
              <div className="flex flex-wrap gap-2 mb-4">
                {KIND_ORDER.map((kind) => {
                  const meta = KIND_META[kind];
                  const active = editor.kind === kind;
                  return (
                    <button
                      key={kind}
                      onClick={() => setEditor({ ...editor, kind })}
                      className="px-3 py-1.5 rounded-full"
                      style={{
                        background: active ? `${meta.color}1A` : 'var(--hi-chip-bg)',
                        border: `1px solid ${active ? `${meta.color}55` : 'transparent'}`,
                        color: active ? meta.color : 'var(--hi-text-secondary)',
                        fontSize: '11.5px',
                        fontWeight: 800,
                      }}
                    >
                      {meta.label}
                    </button>
                  );
                })}
              </div>

              <p style={{ color: 'var(--hi-text-secondary)', fontSize: '11px', fontWeight: 700, marginBottom: 6 }}>一句话标题</p>
              <input
                value={editor.title}
                onChange={(e) => setEditor({ ...editor, title: e.target.value })}
                placeholder="例如：在稳定和热爱之间反复权衡"
                maxLength={60}
                className="w-full px-4 py-3 rounded-2xl outline-none mb-4"
                style={{ background: 'var(--hi-input-bg)', color: 'var(--hi-text-primary)', fontSize: '13px', border: '1px solid var(--hi-card-border)' }}
              />

              <p style={{ color: 'var(--hi-text-secondary)', fontSize: '11px', fontWeight: 700, marginBottom: 6 }}>想补充的细节（可选）</p>
              <textarea
                value={editor.summary}
                onChange={(e) => setEditor({ ...editor, summary: e.target.value })}
                placeholder="你观察到自己在什么情境下会这样？"
                rows={4}
                maxLength={600}
                className="w-full px-4 py-3 rounded-2xl outline-none resize-none mb-5"
                style={{ background: 'var(--hi-input-bg)', color: 'var(--hi-text-primary)', fontSize: '13px', lineHeight: 1.6, border: '1px solid var(--hi-card-border)' }}
              />

              {editor.id && (() => {
                const current = items.find((row) => row.id === editor.id);
                if (!current || current.sourceNoteIds.length === 0) return null;
                return (
                  <div className="mb-5">
                    <p style={{ color: 'var(--hi-text-secondary)', fontSize: '11px', fontWeight: 700, marginBottom: 8 }}>
                      这条理解来自这些笔记
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {current.sourceNoteIds.map((noteId, index) => (
                        <button
                          key={noteId}
                          onClick={() => navigate(`/siku/${noteId}`)}
                          className="px-3 py-1.5 rounded-full flex items-center gap-1"
                          style={{ background: 'rgba(99,102,241,0.08)', color: '#6366F1', fontSize: '11px', fontWeight: 700 }}
                        >
                          <FileText size={11} />
                          依据 {index + 1}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()}

              <div className="flex gap-2">
                {editor.id && (
                  <button
                    onClick={() => {
                      const item = items.find((row) => row.id === editor.id);
                      if (item) handleDelete(item);
                    }}
                    className="w-12 rounded-2xl flex items-center justify-center"
                    style={{ background: 'rgba(239,68,68,0.10)', border: '1px solid rgba(239,68,68,0.18)' }}
                  >
                    <Trash2 size={17} style={{ color: '#EF4444' }} />
                  </button>
                )}
                <button
                  onClick={handleSave}
                  disabled={saving}
                  className="flex-1 py-3 rounded-2xl"
                  style={{ background: 'linear-gradient(135deg, #6366F1, #8B5CF6)', color: 'white', fontSize: '13.5px', fontWeight: 900, opacity: saving ? 0.7 : 1 }}
                >
                  {saving ? '保存中…' : '保存'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
