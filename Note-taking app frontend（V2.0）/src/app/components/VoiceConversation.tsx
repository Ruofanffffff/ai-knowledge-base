import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Keyboard, Mic, Pause, PhoneOff, Volume2 } from 'lucide-react';
import { useNotes } from './context/NoteContext';
import { useTheme } from './context/ThemeContext';
import { LightRing } from './LightRing';
import { CompanionSheet } from './CompanionSheet';
import type { Companion } from '../services/useCompanion';
import { agentAvailable, askAgent } from '../services/voiceAgent';
import { hearLine, IncompleteSpeech, speakLine } from '../services/voiceAudio';
import { respond, type SpokenReply } from '../services/voiceDialogue';

type Props = { model: Companion; manual: () => void; close: () => void };
const labels = {
  starting: '正在准备麦克风',
  listening: '正在听',
  thinking: '正在处理',
  speaking: '拾思在说',
  paused: '已暂停',
};
export function VoiceConversation({ model, manual, close }: Props) {
  const { isDark } = useTheme();
  const { addNote } = useNotes();
  const navigate = useNavigate();
  const [phase, setPhase] = useState<keyof typeof labels>('starting');
  const [heard, setHeard] = useState('');
  const [reply, setReply] = useState<SpokenReply>();
  const [notice, setNotice] = useState('');
  const [available, setAvailable] = useState(false);
  const [epoch, restart] = useState(0);
  const controller = useRef<AbortController>();
  const current = useRef({ model, addNote, close, manual, navigate });
  current.current = { model, addNote, close, manual, navigate };
  function pause(reason: string) {
    controller.current?.abort();
    setPhase('paused');
    setReply(undefined);
    setHeard('');
    setNotice(reason);
  }
  function resume() {
    setNotice('');
    setReply(undefined);
    setHeard('');
    restart((n) => n + 1);
  }
  function leave(next: () => void) {
    controller.current?.abort();
    next();
  }
  useEffect(() => {
    const control = new AbortController(),
      { signal } = control;
    controller.current = control;
    let agent = false;
    setAvailable(false);
    if (model.account)
      void agentAvailable(signal)
        .then((enabled) => {
          if (!signal.aborted) {
            agent = enabled;
            setAvailable(enabled);
          }
        })
        .catch(() => {});
    const hidden = () => {
      if (document.hidden) pause('对话已暂停。回来后可以重新开始。');
    };
    const suspend = () => pause('对话已暂停。');
    const accountChange = (e: StorageEvent) => {
      if (!e.key || e.key === 'user_info' || e.key === 'access_token') leave(current.current.close);
    };
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('pagehide', suspend);
    window.addEventListener('storage', accountChange);
    async function talk() {
      // StrictMode may immediately unmount the first effect.
      await Promise.resolve();
      if (document.hidden) return hidden();
      let last: SpokenReply | undefined;
      while (!signal.aborted) {
        setPhase('starting');
        let input: string;
        try {
          input = await hearLine(signal, setHeard, () => setPhase('listening'));
        } catch (error) {
          const hint = error instanceof IncompleteSpeech ? error.hint : undefined;
          if (!signal.aborted) pause(hint || '没有听清完整的一句。可以重新开始，或改用文字。');
          return;
        }
        if (signal.aborted) return;
        setPhase('thinking');
        setHeard(input);
        const active = current.current;
        let next: SpokenReply;
        try {
          next = await respond(input, last, {
            model: active.model,
            agent,
            signal,
            ask: askAgent,
            save: async (content, captureId) => {
              const row = await active.addNote({
                content,
                captureId,
                type: 'text',
                tags: [],
                status: 'inbox',
              });
              return Boolean(row?.id);
            },
            star: async (target, value) => {
              const m = active.model;
              if (!m.ready || m.p.rev !== target.rev) return false;
              return m.send({
                type: 'star',
                value,
                id: target.id,
                title: target.title,
                version: target.version,
              });
            },
          });
        } catch {
          next = { text: '这次没能完成，请核对结果以后再试。' };
        }
        if (signal.aborted) return;
        if (next.exit === 'manual') return leave(active.manual);
        if (next.exit === 'end') return leave(active.close);
        if (next.path) {
          leave(active.close);
          active.navigate(next.path);
          return;
        }
        setReply(next);
        setPhase('speaking');
        try {
          await speakLine(next.say || next.text, signal);
        } catch {
          if (!signal.aborted) {
            control.abort();
            setPhase('paused');
            setNotice('朗读中断，对话已暂停。请查看文字，待确认操作已取消。');
          }
          return;
        }
        last = next;
      }
    }
    void talk();
    return () => {
      control.abort();
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('pagehide', suspend);
      window.removeEventListener('storage', accountChange);
    };
  }, [epoch, model.account]);
  const paused = phase === 'paused';
  const pending = paused ? undefined : reply?.pending;
  const hint =
    pending?.kind === 'search' ? (
      '直接说关键词，或说“取消”'
    ) : pending?.kind === 'dictate' ? (
      '说完后我会读给你确认'
    ) : pending?.kind === 'cloud' ? (
      <>
        <span>只发问题</span> · <span>允许查资料</span> · <span>取消</span>
        {pending.profile && (
          <>
            <br />
            <span>允许用偏好</span> · <span>允许资料和偏好</span>
          </>
        )}
      </>
    ) : pending?.kind === 'follow' ? (
      '直接追问，或说“新话题”'
    ) : pending?.kind === 'note' ? (
      '说“确认保存”或“取消”'
    ) : pending?.kind === 'star' ? (
      '说“确认收藏”或“取消”'
    ) : pending?.kind === 'page' ? (
      '说“确认打开”或“取消”'
    ) : available ? (
      '试试说“问云端，怎么开始写作？”'
    ) : (
      '试试说“记一下，今天的新发现……”'
    );
  return (
    <CompanionSheet title="语音对话" close={() => leave(close)}>
      <section className="sc-talk" data-phase={phase} data-command={pending?.kind}>
        <div className="sc-talk-orb">
          <LightRing night={isDark} live={phase === 'listening' || phase === 'speaking'} paused={paused} />
          <div aria-hidden="true">{phase === 'speaking' ? <Volume2 /> : paused ? <Pause /> : <Mic />}</div>
        </div>
        <strong role="status">{labels[phase]}</strong>
        <div className="sc-talk-lines" key={reply?.text}>
          {pending?.kind === 'cloud' && pending.context.previous.length > 0 && (
            <details>
              <summary>本次带上的上文 · {pending.context.previous.length} 句</summary>
              {pending.context.previous.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </details>
          )}
          {heard && <p>{heard}</p>}
          <blockquote aria-live="polite">{reply?.text || notice || '想聊点什么？'}</blockquote>
          {notice && reply && <p>{notice}</p>}
          {!!reply?.sources?.length && (
            <details>
              <summary>本次查阅的资料 · {reply.sources.length} 条</summary>
              {reply.sources.map((s) => (
                <p key={s.ref}>
                  [{s.ref}] {s.label}
                </p>
              ))}
            </details>
          )}
        </div>
        {!paused && <p className="sc-talk-hint">{hint}</p>}
        {pending?.kind === 'cloud' && (
          <p className="sc-talk-caption">
            仅本次授权。查资料会发送笔记、文档、附件等检索结果。
            {pending.profile && '偏好包含兴趣和回答习惯。'}
          </p>
        )}
        <div className="sc-actions">
          <button onClick={() => leave(manual)}>
            <Keyboard size={17} />
            文字
          </button>
          <button onClick={() => (paused ? resume() : pause('对话已暂停。继续时会开启新话题。'))}>
            {paused ? (
              <>
                <Mic size={16} />
                继续
              </>
            ) : (
              <>
                <Pause size={16} />
                暂停
              </>
            )}
          </button>
          <button className="sc-end" onClick={() => leave(close)}>
            <PhoneOff size={16} />
            结束
          </button>
        </div>
        <p className="sc-talk-caption">
          {paused
            ? '可以继续对话或改用文字'
            : phase === 'starting'
            ? '请等到显示“正在听”再说话'
            : phase === 'speaking'
            ? '播报结束后自动听下一句'
            : '说“结束对话”即可退出，也可以说“改用文字”'}
        </p>
      </section>
    </CompanionSheet>
  );
}
