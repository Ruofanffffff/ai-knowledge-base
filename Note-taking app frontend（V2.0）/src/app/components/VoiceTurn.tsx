import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router';
import { Mic, Square, Volume2 } from 'lucide-react';
import { CompanionSheet } from './CompanionSheet';
import { useNotes } from './context/NoteContext';
import { agentAvailable, askAgent, emptyConsent, type AgentResult } from '../services/voiceAgent';
import { hasSpeechSessions } from '../services/harmonySpeech';
import { SpeechService } from '../services/speechService';
import type { Companion } from '../services/useCompanion';
import { answer, route, type Response } from '../../../../shared/companion.mjs';

import { bookmarkTarget, captureId, type Preview } from '../services/voiceActions';
import { localVoice, subscribeVoices, supportsConversation } from '../services/voiceAudio';
import { VoiceConversation } from './VoiceConversation';
type Result =
  | { kind: 'message'; label: string; text: string }
  | { kind: 'answer'; response: Response }
  | { kind: 'preview' | 'starred'; target: Preview }
  | { kind: 'saved'; id: string; versions: string[] }
  | { kind: 'agent'; reply: AgentResult }
  | { kind: 'moment' };
const momentChoices = ['有点累', '想安静', '精力不错', '想探索'];

type VoiceProps = { model: Companion; close: () => void };

export function VoiceTurn(props: VoiceProps) {
  const supported = useSyncExternalStore(subscribeVoices, supportsConversation);
  // Late voices may enable a button, but must never replace an open draft or start a mic.
  const [mode, setMode] = useState<'talk' | 'dictate' | 'text'>(supported ? 'talk' : 'dictate');
  useEffect(() => {
    if (!supported && mode === 'talk') setMode('text');
  }, [supported, mode]);
  if (mode === 'talk' && supported) return <VoiceConversation {...props} manual={() => setMode('text')} />;
  return (
    <ManualVoiceTurn
      {...props}
      autoListen={mode === 'dictate'}
      talk={supported ? () => setMode('talk') : undefined}
    />
  );
}

function ManualVoiceTurn({
  model: m,
  close,
  autoListen,
  talk,
}: VoiceProps & {
  autoListen: boolean;
  talk?: () => void;
}) {
  const navigate = useNavigate();
  const { addNote } = useNotes();
  const [text, setText] = useState('');
  const [phase, setPhase] = useState<'idle' | 'starting' | 'listening' | 'stopping'>('idle');
  const active = phase !== 'idle';
  const legacy = SpeechService.getProvider() === 'harmony' && !hasSpeechSessions();
  const recording = useRef<AbortController>();
  const [notice, setNotice] = useState('');
  const [result, setResult] = useState<Result>();
  const [editing, edit] = useState<string>();
  const [pending, setPending] = useState(false);
  const [moment, setMoment] = useState({ value: '', allow: false, until: 0 });
  const [skip, setSkip] = useState(false);
  const [available, setAvailable] = useState(false);
  const [scope, authorize] = useState(emptyConsent);
  // Lives only in this open sheet. Never append model answers or source material.
  const [previousInputs, setPreviousInputs] = useState<string[]>([]);
  const following = previousInputs.length > 0;
  const request = useRef<AbortController>();
  const usingAgent = available && m.account && scope.consent;
  useEffect(() => {
    const controller = new AbortController();
    if (m.account)
      void agentAvailable(controller.signal)
        .then(setAvailable)
        .catch(() => setAvailable(false));
    return () => {
      controller.abort();
      request.current?.abort();
    };
  }, [m.account]);
  const capture = useRef('');
  const session = useRef(0);
  const stop = useRef<() => Promise<void>>();
  const lock = useRef(false);
  const speaking = useRef(false);

  function cancelSpeech() {
    if (speaking.current) window.speechSynthesis?.cancel();
    speaking.current = false;
  }
  function stopListening() {
    session.current++;
    recording.current?.abort();
    recording.current = undefined;
    void stop.current?.().catch(() => {});
    stop.current = undefined;
    setPhase('idle');
  }
  async function finishListening() {
    if (phase === 'starting' || !stop.current) return stopListening();
    const id = session.current;
    setPhase('stopping');
    try {
      await stop.current();
    } catch {
      if (session.current === id) setNotice('请检查麦克风状态。');
    } finally {
      if (session.current === id) stopListening();
    }
  }
  async function listen() {
    authorize(emptyConsent);
    cancelSpeech();
    stopListening();
    const id = session.current;
    const controller = new AbortController();
    recording.current = controller;
    setText('');
    setNotice('');
    setPhase('starting');
    const report = (s: string) => {
      if (id === session.current) setText(s);
    };
    const harmony = SpeechService.getProvider() === 'harmony';
    const failed = (message?: string) => {
      if (id !== session.current) return;
      stopListening();
      setNotice(harmony && message ? message + '也可以直接输入。' : '未能完成语音识别，可以直接输入。');
    };
    try {
      const handle = await SpeechService.startListening(
        { language: 'zh-CN', maxDurationMs: 60000, signal: controller.signal },
        {
          onPartial: report,
          onFinal: report,
          onError: failed,
          onListeningChange: (on) => {
            if (id === session.current) setPhase((p) => (p === 'stopping' ? p : on ? 'listening' : 'idle'));
          },
        }
      );
      if (id !== session.current) return void handle.stop().catch(() => {});
      if (!handle.started) failed();
      else stop.current = handle.stop;
    } catch {
      failed();
    }
  }
  useEffect(() => {
    let mounted = true;
    if (autoListen)
      queueMicrotask(() => {
        if (mounted && !document.hidden) void listen();
      });
    const suspend = () => {
      stopListening();
      cancelSpeech();
    };
    const hidden = () => {
      if (document.hidden) suspend();
    };
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('pagehide', suspend);
    return () => {
      mounted = false;
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('pagehide', suspend);
      suspend();
    };
  }, []);
  useEffect(() => {
    if (!moment.until) return;
    const timer = window.setTimeout(
      () => setMoment({ value: '', allow: false, until: 0 }),
      Math.max(0, moment.until - Date.now())
    );
    return () => window.clearTimeout(timer);
  }, [moment.until]);

  function replay(value: string) {
    const synth = window.speechSynthesis;
    const voice = localVoice();
    if (!voice) return setNotice('本机没有可用的中文语音，请查看文字。');
    cancelSpeech();
    const line = new SpeechSynthesisUtterance(value);
    line.voice = voice;
    line.lang = voice.lang;
    line.onend = () => {
      speaking.current = false;
    };
    line.onerror = () => {
      speaking.current = false;
      setNotice('回读中断，可以再试一次。');
    };
    speaking.current = true;
    synth.speak(line);
  }
  function next(continueTopic = false) {
    cancelSpeech();
    setPreviousInputs(continueTopic ? [...previousInputs, text.trim()].slice(-2) : []);
    setResult(undefined);
    setText('');
    setSkip(false);
    authorize(emptyConsent);
    edit(undefined);
    capture.current = '';
    void listen();
  }
  function message(label: string, text: string) {
    setResult({ kind: 'message', label, text });
  }
  function updateMoment(value: string) {
    setMoment({ value, allow: false, until: value ? Date.now() + 86400000 : 0 });
  }
  async function submit() {
    const input = text.trim();
    if (!input || lock.current || active || result) return;
    stopListening();
    setNotice('');
    const action = route(input);
    // Never route a short answer through the local note capture fallback.
    if (following && action.kind !== 'moment' && action.kind !== 'stop' && !usingAgent) return;
    // Keep cancellations and explicit ephemeral check-ins off the model path.
    if (usingAgent && action.kind !== 'moment' && action.kind !== 'stop') {
      const controller = new AbortController();
      request.current = controller;
      lock.current = true;
      setPending(true);
      try {
        const reply = await askAgent(
          input,
          { ...scope, profile: scope.profile && m.p.chat },
          controller.signal,
          following ? { previousInputs, consent: true } : undefined
        );
        if (controller.signal.aborted) return;
        if (reply.kind === 'bookmark') return preview(reply.title);
        setResult({ kind: 'agent', reply });
      } catch (error) {
        const busy = (error as { response?: { status?: number } })?.response?.status === 429;
        setNotice(
          controller.signal.aborted
            ? '已停止分析，没有写入。'
            : busy
            ? '上一轮还在结束，请稍后重新勾选再试。'
            : 'Agent 未完成，本次没有写入。请重新勾选后再试。'
        );
      } finally {
        request.current = undefined;
        setPending(false);
        lock.current = false;
        authorize(emptyConsent);
      }
      return;
    }
    setPreviousInputs([]);
    switch (action.kind) {
      case 'stop':
        return message('已取消', '没有保存，也没有执行操作。');
      case 'clarify':
        return message(
          '想怎么处理？',
          '我还不能确定你的意思。可以说“记一下今天的发现”，或用完整标题说“帮我收藏《笔记标题》”。这句话没有保存。'
        );
      case 'go':
        return navigate(action.path);
      case 'moment':
        updateMoment(input.includes('安静') ? '想安静' : momentChoices.find((x) => input.includes(x)) || '');
        return setResult({ kind: 'moment' });
      case 'ask': {
        const mood = moment.allow && moment.until > Date.now() ? moment.value : '';
        return setResult({ kind: 'answer', response: answer(input, m.notes, m, skip, mood) });
      }
      case 'star':
        return preview(action.title);
      case 'record':
        return saveOriginal(input);
    }
  }
  function preview(title: string) {
    const info = bookmarkTarget(m, title);
    if (!info.target) return message(info.label, info.text);
    setResult({ kind: 'preview', target: info.target });
  }

  async function saveOriginal(input: string) {
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    try {
      capture.current ||= captureId();
      const note = await addNote({
        type: 'text',
        content: input,
        status: 'inbox',
        tags: [],
        captureId: capture.current,
      });
      if (!note?.id) throw new Error();
      const pieces = input
        .replace(/^(请)?(帮我)?(记一下|记下|记录|写下|记住)[：:，,\s]*/, '')
        .split(/[。；！？\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const key = pieces.find((s) => /发现|原来|意识到|学会/.test(s)) || pieces[pieces.length - 1] || input;
      setResult({
        kind: 'saved',
        id: note.id,
        versions: [key.slice(0, 100) + (key.length > 100 ? '…' : '。')],
      });
    } catch {
      setNotice('保存未确认，请先核对待整理。原句可以安全重试。');
    } finally {
      lock.current = false;
      setPending(false);
    }
  }
  async function star(target: Preview, value: boolean) {
    if (
      m.p.rev !== target.rev ||
      !(await m.send({ type: 'star', value, id: target.id, title: target.title, version: target.version }))
    ) {
      return message('请重新核对', '收藏状态未确认，请查看个人档案后再试。');
    }
    if (value) setResult({ kind: 'starred', target: { ...target, rev: target.rev + 1 } });
    else message('已撤销收藏', '原始笔记保持不变。');
  }
  const canFollow =
    result?.kind === 'agent' && (result.reply.kind === 'answer' || result.reply.kind === 'clarify');
  const label = !result
    ? phase === 'starting'
      ? '正在准备麦克风'
      : phase === 'stopping'
      ? '正在结束录音'
      : phase === 'listening'
      ? '正在听'
      : following
      ? '接着问'
      : '和拾思说话'
    : result.kind === 'message'
    ? result.label
    : {
        agent:
          result.kind === 'agent' && result.reply.kind === 'capture'
            ? '确认保存原话'
            : result.kind === 'agent' && result.reply.kind === 'clarify'
            ? '再确认一下'
            : '拾思 Agent',
        answer: '拾思的回答',
        saved: '已记入待整理',
        preview: '确认收藏',
        starred: '已收藏',
        moment: '此刻的状态',
      }[result.kind];
  const cancelAction =
    result?.kind === 'preview' ||
    (result?.kind === 'agent' && ['capture', 'page'].includes(result.reply.kind));
  const summary = result?.kind === 'saved' ? result.versions[result.versions.length - 1] : '';

  return (
    <CompanionSheet
      title={label}
      close={() => {
        if (request.current) {
          request.current.abort();
          close();
        } else if (!pending && !m.busy) close();
      }}
    >
      {!result && (
        <>
          {following ? (
            <section className="sc-follow" aria-label="本次追问的上文">
              <div className="sc-between">
                <strong>带上你刚说的{previousInputs.length === 1 ? '一句' : '两句'}</strong>
                <button className="sc-link" disabled={pending} onClick={() => next()}>
                  换新话题
                </button>
              </div>
              <div className="sc-quotes" tabIndex={0}>
                {previousInputs.map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
              </div>
              <small>不带上次回答和资料。追问只查询，不保存。</small>
            </section>
          ) : (
            <p>
              {phase === 'starting'
                ? legacy
                  ? '允许麦克风权限后请直接说话，或在下方输入。'
                  : '正在等待麦克风就绪，也可以直接输入。'
                : active
                ? '说完后停止录音，核对文字再提交。'
                : '检查文字再提交。提问不会保存为笔记。'}
            </p>
          )}
          <textarea
            aria-label="本次转写"
            rows={following ? 2 : 4}
            placeholder={following ? '补充一点信息，或继续提问…' : '说句话，或在这里输入…'}
            maxLength={4000}
            value={text}
            disabled={pending}
            onChange={(e) => {
              stopListening();
              setText(e.target.value);
              setNotice('');
            }}
          />
          {available && m.account && (
            <fieldset className="sc-scope" disabled={pending}>
              <label>
                <input
                  type="checkbox"
                  checked={scope.consent}
                  onChange={(e) => authorize({ ...emptyConsent, consent: e.target.checked })}
                />
                {following ? '同意把上文和本句发给通义千问' : '这次请云端 Agent 分析'}
              </label>
              {usingAgent && (
                <>
                  <p>
                    {following
                      ? '如需重新查询，请勾选允许发送给模型的资料。'
                      : '本句转写会发给通义千问。仅勾选下方选项时，才会同时发送相应的检索结果。保存和收藏需再次确认。'}
                  </p>
                  <label>
                    <input
                      type="checkbox"
                      checked={scope.library}
                      onChange={(e) => authorize({ ...scope, library: e.target.checked })}
                    />
                    允许检索我的资料和活动摘要
                  </label>
                  <small>包括笔记、文档、附件文字、思链、知识主题、链接进度和来信。</small>
                  {m.p.chat && (
                    <label>
                      <input
                        type="checkbox"
                        checked={scope.profile}
                        onChange={(e) => authorize({ ...scope, profile: e.target.checked })}
                      />
                      允许参考兴趣和回答习惯
                    </label>
                  )}
                </>
              )}
            </fieldset>
          )}
          {m.p.chat && !usingAgent && !following && (
            <label>
              <input type="checkbox" checked={skip} onChange={(e) => setSkip(e.target.checked)} />
              这一次不参考档案和近况
            </label>
          )}
          {talk && !active && !pending && !text && !following && (
            <button className="sc-link" onClick={talk}>
              开始连续对话
            </button>
          )}
          <div className="sc-actions">
            <button
              disabled={pending || phase === 'stopping'}
              onClick={
                active
                  ? finishListening
                  : () => {
                      capture.current = '';
                      void listen();
                    }
              }
            >
              {active ? (
                <>
                  <Square size={15} />
                  {phase === 'starting' ? '取消启动' : '停止录音'}
                </>
              ) : (
                <>
                  <Mic size={16} />
                  再说一次
                </>
              )}
            </button>
            <button
              className="sc-primary"
              disabled={pending || active || !text.trim() || (following && !usingAgent)}
              onClick={submit}
            >
              {pending
                ? usingAgent
                  ? '分析中…'
                  : '正在保存…'
                : following
                ? '发送追问'
                : usingAgent
                ? '发送本句'
                : '说完了'}
            </button>
          </div>
        </>
      )}
      {result?.kind === 'agent' && (
        <>
          {result.reply.kind === 'capture' ? (
            <>
              <blockquote>{text}</blockquote>
              <p>只保存你核对过的原话，不保存模型生成的内容。</p>
              <button className="sc-primary" disabled={pending} onClick={() => saveOriginal(text.trim())}>
                {pending ? '正在保存…' : '确认存入待整理'}
              </button>
            </>
          ) : result.reply.kind === 'page' ? (
            <button
              className="sc-primary"
              onClick={() => {
                if (result.reply.kind === 'page') navigate(result.reply.path);
              }}
            >
              打开{result.reply.page}
            </button>
          ) : (
            'text' in result.reply && (
              <>
                {following && (
                  <details className="sc-question-history">
                    <summary>本次带上的上文 · {previousInputs.length} 句</summary>
                    {previousInputs.map((line, i) => (
                      <p key={i}>{line}</p>
                    ))}
                  </details>
                )}
                <p>{text}</p>
                <blockquote>{result.reply.text}</blockquote>
              </>
            )
          )}
          <small>
            {result.reply.steps.length ? result.reply.steps.join(' → ') : '未调用资料工具'} · 本次未写入
          </small>
          {result.reply.sources.length > 0 && (
            <details>
              <summary>本次查阅的资料 · {result.reply.sources.length} 条</summary>
              {result.reply.sources.map((source) => {
                const label = '[' + source.ref + '] ' + source.type + ' · ' + source.label;
                return source.noteId && m.notes.some((n) => n.id === source.noteId) ? (
                  <button
                    key={source.ref}
                    className="sc-row"
                    onClick={() => navigate('/siku/' + source.noteId)}
                  >
                    {label}
                  </button>
                ) : (
                  <p key={source.ref}>{label}</p>
                );
              })}
            </details>
          )}
        </>
      )}
      {result?.kind === 'message' && <p>{result.text}</p>}
      {result?.kind === 'answer' && (
        <>
          <p>{text}</p>
          <blockquote>{result.response.text}</blockquote>
          <small>{result.response.why} · 本次未新增笔记</small>
          {result.response.ids.map((id) => (
            <button className="sc-row" key={id} onClick={() => navigate('/siku/' + id)}>
              查看原文 · {m.notes.find((n) => n.id === id)?.title}
            </button>
          ))}
          {m.p.chat && !skip && result.response.why !== '本机笔记检索' && (
            <button
              className="sc-link"
              onClick={() => {
                setSkip(true);
                setResult({ kind: 'answer', response: answer(text, m.notes, m, true) });
              }}
            >
              这次不用档案和近况
            </button>
          )}
        </>
      )}
      {result?.kind === 'saved' && (
        <>
          <p>保留了原话。以下要点可在本轮修订。</p>
          {editing === undefined ? (
            <>
              <blockquote>{summary}</blockquote>
              <div className="sc-actions">
                <button onClick={() => replay(summary)}>
                  <Volume2 size={16} />
                  回读要点
                </button>
                <button onClick={() => edit(summary)}>修订要点</button>
              </div>
            </>
          ) : (
            <>
              <textarea
                value={editing}
                aria-label="修订要点"
                onChange={(e) => edit(e.target.value)}
                maxLength={500}
              />
              <button
                className="sc-link"
                disabled={!editing.trim()}
                onClick={() => {
                  if (editing.trim() !== summary)
                    setResult({ ...result, versions: [...result.versions, editing.trim()] });
                  edit(undefined);
                }}
              >
                采用这版
              </button>
            </>
          )}
          {result.versions.length > 1 && (
            <details>
              <summary>本轮版本 · {result.versions.length}</summary>
              {result.versions.map((v, i) => (
                <button className="sc-row" key={i} onClick={() => edit(v)}>
                  {i + 1}. {v}
                </button>
              ))}
            </details>
          )}
          <button className="sc-link" onClick={() => navigate('/siku/' + result.id)}>
            查看原始笔记
          </button>
        </>
      )}
      {(result?.kind === 'preview' || result?.kind === 'starred') && (
        <>
          <blockquote>《{result.target.title}》</blockquote>
          <p>只更改个人档案里的收藏标记，原文保持不变。</p>
          <button
            className="sc-primary"
            disabled={m.busy}
            onClick={() => star(result.target, result.kind === 'preview')}
          >
            {result.kind === 'preview' ? '确认收藏' : '撤销收藏'}
          </button>
        </>
      )}
      {(moment.value || result?.kind === 'moment') && (
        <details open={result?.kind === 'moment'}>
          <summary>{moment.value ? '本轮近况 · ' + moment.value : '已清除近况'}</summary>
          <p>关闭对话即清除，最长保留 24 小时。不会用于档案或选文。</p>
          <div className="sc-actions">
            {momentChoices.map((v) => (
              <button key={v} aria-pressed={moment.value === v} onClick={() => updateMoment(v)}>
                {v}
              </button>
            ))}
          </div>
          {moment.value && (
            <>
              <label>
                <input
                  type="checkbox"
                  checked={moment.allow}
                  disabled={!m.p.chat}
                  onChange={(e) => setMoment({ ...moment, allow: e.target.checked })}
                />
                允许本轮个性化回答参考
              </label>
              <button className="sc-link" onClick={() => updateMoment('')}>
                清除近况
              </button>
            </>
          )}
        </details>
      )}
      {pending && usingAgent && (
        <button className="sc-link" onClick={() => request.current?.abort()}>
          停止分析
        </button>
      )}
      {(notice || m.error) && <p role="status">{notice || m.error}</p>}
      {canFollow ? (
        <div className="sc-actions">
          <button disabled={pending} onClick={() => next()}>
            新话题
          </button>
          <button disabled={pending} className="sc-primary" onClick={() => next(true)}>
            {result?.kind === 'agent' && result.reply.kind === 'clarify' ? '补充回答' : '接着问'}
          </button>
        </div>
      ) : (
        result && (
          <div className="sc-actions">
            <button
              disabled={m.busy || pending}
              onClick={() => (cancelAction ? close() : navigate('/portrait'))}
            >
              {cancelAction ? '取消' : '查看档案'}
            </button>
            <button disabled={m.busy || pending} className="sc-primary" onClick={() => next()}>
              继续说
            </button>
          </div>
        )
      )}
    </CompanionSheet>
  );
}
