import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Brain, Inbox, Link2, ScanLine, Sparkles, Sprout, Sun, Users } from 'lucide-react';
import { BottomNav } from '../components/BottomNav';
import { ScanRecognition } from '../components/ScanRecognition';
import { useNotes } from '../components/context/NoteContext';
import { toast } from '../components/ui/Toast';
import { SpeechService } from '../services/speechService';
import { api } from '../services/api';

function formatDate(d: Date): string {
  const week = '日一二三四五六';
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 · 周${week[d.getDay()]}`;
}

function extractFirstUrl(value: string): string {
  const match = String(value || '').match(/https?:\/\/[^\s]+/i);
  if (!match) return '';
  let u = match[0];
  while (u && /[`"'“”‘’()<>[\]{}，。！？、；：,.;:]+$/.test(u)) u = u.slice(0, -1);
  while (u && /^[`"'“”‘’()<>[\]{}，。！？、；：,.;:]+/.test(u)) u = u.slice(1);
  return u;
}

export function ShisiHome() {
  const navigate = useNavigate();
  const { notes, addNote } = useNotes();

  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [scanOpen, setScanOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkText, setLinkText] = useState('');
  const [ingesting, setIngesting] = useState(false);

  const stopRef = useRef<(() => Promise<void>) | null>(null);
  const finalRef = useRef('');
  const busyRef = useRef(false);
  const savedRef = useRef(false);

  const inboxCount = notes.filter((n) => n.status === 'inbox').length;

  // 结束聆听后，把识别到的内容保存到待整理
  useEffect(() => {
    if (listening) return;
    const text = finalRef.current.trim();
    if (!text || savedRef.current) return;
    savedRef.current = true;
    finalRef.current = '';
    addNote({ content: text, tags: [], type: 'text', status: 'inbox' })
      .then(() => toast.success('已记入待整理'))
      .catch(() => toast.error('保存失败'));
  }, [listening, addNote]);

  useEffect(() => {
    return () => {
      if (stopRef.current) stopRef.current().catch(() => {});
    };
  }, []);

  const handleOrb = useCallback(async () => {
    if (listening) {
      try {
        await stopRef.current?.();
      } catch {}
      stopRef.current = null;
      setListening(false);
      return;
    }
    if (busyRef.current) return;
    busyRef.current = true;
    savedRef.current = false;
    finalRef.current = '';
    setTranscript('');
    setListening(true);
    try {
      const res = await SpeechService.startListening(
        { language: 'zh-CN', maxDurationMs: 60000 },
        {
          onPartial: (text) => setTranscript(text),
          onFinal: (text) => {
            setTranscript(text);
            finalRef.current = text;
          },
          onError: () => {
            setListening(false);
            toast.error('语音启动失败');
          },
          onListeningChange: (on) => {
            if (!on) setListening(false);
          },
        }
      );
      stopRef.current = res.stop;
    } catch {
      setListening(false);
      toast.error('语音启动失败');
    } finally {
      busyRef.current = false;
    }
  }, [listening]);

  const handleIngest = async () => {
    const url = extractFirstUrl(linkText);
    if (!url) {
      toast.error('没找到链接，请粘贴完整网址');
      return;
    }
    setIngesting(true);
    const t = toast.loading('正在解析链接…');
    try {
      const extraText = linkText.split(url).join('').trim();
      await api.post('/short-videos/ingest', { url, text: extraText, ingestLevel: 'L3' });
      toast.dismiss(t);
      toast.success('已开始解析，稍后出现在待整理');
      setLinkText('');
      setLinkOpen(false);
    } catch (e: any) {
      toast.dismiss(t);
      toast.error(e?.response?.data?.error || e?.message || '解析失败');
    } finally {
      setIngesting(false);
    }
  };

  const hintText = listening
    ? transcript.trim() || '正在聆听…再点一下结束'
    : '轻触语音球，开始今天的对话';

  return (
    <div className={`shisi-home${listening ? ' listening' : ''}`}>
      <div className="content">
        <div className="brand-lockup">
          <span className="brand-mark">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 2l1.6 6.9L20.5 12l-6.9 1.6L12 20.5l-1.6-6.9L3.5 12l6.9-1.6z" />
            </svg>
          </span>
          拾思
        </div>

        <div className="ask">
          <div className="date">{formatDate(new Date())}</div>
          <h1>今天过得怎么样呀？</h1>
          <p>有什么新的感悟和心得，和我聊聊吗？</p>
        </div>

        <div className="orb-stage">
          <svg className="spark" style={{ left: '26%', top: '26%' }} width="10" height="10" viewBox="0 0 24 24" fill="#5B5BD6" aria-hidden="true">
            <path d="M12 2l1.6 6.9L20.5 12l-6.9 1.6L12 20.5l-1.6-6.9L3.5 12l6.9-1.6z" opacity=".35" />
          </svg>
          <svg className="spark" style={{ right: '24%', top: '62%', animationDelay: '-2.4s' }} width="9" height="9" viewBox="0 0 24 24" fill="#5B5BD6" aria-hidden="true">
            <path d="M12 2l1.6 6.9L20.5 12l-6.9 1.6L12 20.5l-1.6-6.9L3.5 12l6.9-1.6z" opacity=".3" />
          </svg>
          <svg className="spark" style={{ left: '30%', top: '82%', animationDelay: '-4.1s' }} width="8" height="8" viewBox="0 0 24 24" fill="#5B5BD6" aria-hidden="true">
            <path d="M12 2l1.6 6.9L20.5 12l-6.9 1.6L12 20.5l-1.6-6.9L3.5 12l6.9-1.6z" opacity=".25" />
          </svg>

          <button
            type="button"
            className="float-chip c1 sm"
            onClick={() => setLinkOpen(true)}
          >
            <span className="ic">
              <Link2 size={12} />
            </span>
            抖音链接
          </button>
          <button type="button" className="float-chip c2" onClick={() => navigate('/sicircle')}>
            <span className="ic">
              <Users size={14} />
            </span>
            思圈
          </button>
          <button type="button" className="float-chip c3 sm" onClick={() => setScanOpen(true)}>
            <span className="ic">
              <ScanLine size={12} />
            </span>
            扫描识别
          </button>
          <button type="button" className="float-chip c4" onClick={() => navigate('/inbox')}>
            <span className="ic amber">
              <Inbox size={14} />
            </span>
            待整理
            {inboxCount > 0 && <span className="cnt">{inboxCount > 99 ? '99+' : inboxCount}</span>}
          </button>
          <button type="button" className="float-chip c5 sm" onClick={() => navigate('/assistant')}>
            <span className="ic">
              <Sprout size={12} />
            </span>
            知识生长
          </button>
          <button type="button" className="float-chip c6 hb" onClick={() => navigate('/assistant')}>
            <span className="ic">
              <Sparkles size={14} />
            </span>
            Hi Brain
          </button>
          <button type="button" className="float-chip c7 sm" onClick={() => navigate('/memory')}>
            <span className="ic">
              <Brain size={12} />
            </span>
            思想记忆
          </button>
          <button type="button" className="float-chip c8" onClick={() => navigate('/review/today')}>
            <span className="ic">
              <Sun size={14} />
            </span>
            今日回顾
          </button>

          <div
            className="orb-wrap"
            id="aiOrb"
            role="button"
            tabIndex={0}
            aria-label="轻触开始语音对话"
            onClick={handleOrb}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleOrb();
              }
            }}
          >
            <span className="orb-halo" />
            <span className="orb-sweep" />
            <span className="orb-ring" />
            <span className="orb-ring r2" />

            <svg className="orb-hud" viewBox="0 0 240 240" aria-hidden="true">
              <g className="hud-a" fill="none">
                <circle cx="120" cy="120" r="112" stroke="rgba(125,211,252,.55)" strokeWidth=".9" strokeDasharray="2 5" />
                <circle cx="120" cy="120" r="118" stroke="rgba(125,211,252,.85)" strokeWidth="7" strokeDasharray="1.5 29.4" />
                <circle cx="120" cy="120" r="108" stroke="rgba(103,232,249,.42)" strokeWidth=".8" strokeDasharray="1 3.2" />
                <circle cx="120" cy="120" r="101" stroke="rgba(167,139,250,.45)" strokeWidth=".7" strokeDasharray="14 9" />
              </g>
              <g className="hud-b" fill="none">
                <path d="M120 8a112 112 0 0 1 79 33" stroke="rgba(103,232,249,.9)" strokeWidth="1.7" strokeLinecap="round" />
                <path d="M41 199a112 112 0 0 1-19-47" stroke="rgba(196,181,253,.7)" strokeWidth="1.2" strokeLinecap="round" />
                <circle cx="120" cy="8" r="2" fill="#7DD3FC" />
                <circle cx="199" cy="41" r="1.5" fill="#A5F3FC" opacity=".9" />
                <circle cx="22" cy="152" r="1.3" fill="#C4B5FD" opacity=".8" />
              </g>
            </svg>

            <svg className="orb-saturn" viewBox="0 0 258 258" aria-hidden="true">
              <defs>
                <linearGradient id="saturnGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0" stopColor="#7DD3FC" stopOpacity=".2" />
                  <stop offset=".3" stopColor="#7DD3FC" stopOpacity=".95" />
                  <stop offset=".5" stopColor="#F5FEFF" stopOpacity="1" />
                  <stop offset=".7" stopColor="#A5F3FC" stopOpacity=".95" />
                  <stop offset="1" stopColor="#C4B5FD" stopOpacity=".2" />
                </linearGradient>
              </defs>
              <ellipse cx="129" cy="129" rx="124" ry="38" fill="none" stroke="url(#saturnGrad)" strokeWidth="1.6" opacity=".55" transform="rotate(-16 129 129)" />
              <ellipse cx="129" cy="129" rx="116" ry="34" fill="none" stroke="url(#saturnGrad)" strokeWidth=".7" opacity=".4" strokeDasharray="1 6" transform="rotate(-16 129 129)" />
              <ellipse cx="129" cy="129" rx="106" ry="30" fill="none" stroke="url(#saturnGrad)" strokeWidth=".8" opacity=".35" transform="rotate(-16 129 129)" />
            </svg>

            <span className="orb">
              <span className="orb-aura" />
              <span className="orb-rays" />
              <span className="orb-rays r2" />
              <span className="orb-lattice la">
                <svg viewBox="0 0 100 100" aria-hidden="true">
                  <circle cx="50" cy="50" r="47" fill="none" stroke="rgba(196,181,253,1)" strokeWidth=".8" strokeDasharray="12 7" />
                </svg>
              </span>
              <span className="orb-lattice lb">
                <svg viewBox="0 0 100 100" aria-hidden="true">
                  <circle cx="50" cy="50" r="38" fill="none" stroke="rgba(125,211,252,1)" strokeWidth=".75" strokeDasharray="2 5" />
                </svg>
              </span>
              <span className="orb-lattice lc">
                <svg viewBox="0 0 100 100" aria-hidden="true">
                  <circle cx="50" cy="50" r="29" fill="none" stroke="rgba(196,181,253,1)" strokeWidth=".8" strokeDasharray="22 13" />
                </svg>
              </span>
              <span className="orb-lattice ld">
                <svg viewBox="0 0 100 100" aria-hidden="true">
                  <circle cx="50" cy="50" r="56" fill="none" stroke="rgba(125,211,252,.55)" strokeWidth=".5" strokeDasharray="4 10" />
                </svg>
              </span>
              <svg className="orb-dots" viewBox="0 0 100 100" aria-hidden="true">
                <g fill="#E0F2FE">
                  <circle cx="94" cy="50" r="1.1"><animate attributeName="opacity" values=".15;1;.15" dur="2.6s" begin="-.3s" repeatCount="indefinite" /></circle>
                  <circle cx="81" cy="81" r=".85"><animate attributeName="opacity" values=".15;1;.15" dur="3.2s" begin="-1.5s" repeatCount="indefinite" /></circle>
                  <circle cx="50" cy="94" r="1.25"><animate attributeName="opacity" values=".15;1;.15" dur="2.2s" begin="-.9s" repeatCount="indefinite" /></circle>
                  <circle cx="19" cy="81" r=".8"><animate attributeName="opacity" values=".15;1;.15" dur="3.6s" begin="-2.2s" repeatCount="indefinite" /></circle>
                  <circle cx="6" cy="50" r="1.1"><animate attributeName="opacity" values=".15;1;.15" dur="2.9s" begin="-1.1s" repeatCount="indefinite" /></circle>
                  <circle cx="19" cy="19" r=".85"><animate attributeName="opacity" values=".15;1;.15" dur="2.4s" begin="-1.9s" repeatCount="indefinite" /></circle>
                  <circle cx="50" cy="6" r="1.2"><animate attributeName="opacity" values=".15;1;.15" dur="3.4s" begin="-.5s" repeatCount="indefinite" /></circle>
                  <circle cx="81" cy="19" r=".8"><animate attributeName="opacity" values=".15;1;.15" dur="2.8s" begin="-2.5s" repeatCount="indefinite" /></circle>
                  <circle cx="69" cy="61" r=".7" fill="#C4B5FD"><animate attributeName="opacity" values=".1;.9;.1" dur="3.8s" begin="-1.3s" repeatCount="indefinite" /></circle>
                  <circle cx="39" cy="69" r=".65" fill="#A5F3FC"><animate attributeName="opacity" values=".1;.9;.1" dur="2.7s" begin="-2s" repeatCount="indefinite" /></circle>
                  <circle cx="31" cy="39" r=".7" fill="#DDD6FE"><animate attributeName="opacity" values=".1;.9;.1" dur="3.1s" begin="-.7s" repeatCount="indefinite" /></circle>
                  <circle cx="61" cy="31" r=".65" fill="#E0F2FE"><animate attributeName="opacity" values=".1;.9;.1" dur="3.5s" begin="-2.8s" repeatCount="indefinite" /></circle>
                </g>
              </svg>
              <svg className="orb-dots d2" viewBox="0 0 100 100" aria-hidden="true">
                <g fill="#A5F3FC">
                  <circle cx="88" cy="66" r=".6"><animate attributeName="opacity" values=".05;.8;.05" dur="4.2s" begin="-.6s" repeatCount="indefinite" /></circle>
                  <circle cx="66" cy="88" r=".7" fill="#C4B5FD"><animate attributeName="opacity" values=".05;.85;.05" dur="3.4s" begin="-2.1s" repeatCount="indefinite" /></circle>
                  <circle cx="34" cy="88" r=".55"><animate attributeName="opacity" values=".05;.75;.05" dur="4.6s" begin="-1.2s" repeatCount="indefinite" /></circle>
                  <circle cx="12" cy="66" r=".65" fill="#DDD6FE"><animate attributeName="opacity" values=".05;.85;.05" dur="3.8s" begin="-3s" repeatCount="indefinite" /></circle>
                  <circle cx="2" cy="50" r=".6"><animate attributeName="opacity" values=".05;.8;.05" dur="4.4s" begin="-1.8s" repeatCount="indefinite" /></circle>
                  <circle cx="12" cy="34" r=".5" fill="#C4B5FD"><animate attributeName="opacity" values=".05;.75;.05" dur="3.2s" begin="-.4s" repeatCount="indefinite" /></circle>
                  <circle cx="34" cy="12" r=".65"><animate attributeName="opacity" values=".05;.9;.05" dur="4s" begin="-2.6s" repeatCount="indefinite" /></circle>
                  <circle cx="66" cy="12" r=".55" fill="#DDD6FE"><animate attributeName="opacity" values=".05;.8;.05" dur="3.6s" begin="-1s" repeatCount="indefinite" /></circle>
                  <circle cx="88" cy="34" r=".7"><animate attributeName="opacity" values=".05;.85;.05" dur="4.8s" begin="-3.4s" repeatCount="indefinite" /></circle>
                </g>
              </svg>
              <span className="orb-wave">
                <i /><i /><i /><i /><i /><i /><i />
              </span>
            </span>

            <svg className="orb-saturn front" viewBox="0 0 258 258" aria-hidden="true">
              <ellipse cx="129" cy="129" rx="124" ry="38" fill="none" stroke="url(#saturnGrad)" strokeWidth="2.6" transform="rotate(-16 129 129)" />
              <ellipse cx="129" cy="129" rx="116" ry="34" fill="none" stroke="url(#saturnGrad)" strokeWidth="1" opacity=".5" strokeDasharray="18 10" transform="rotate(-16 129 129)" />
              <ellipse cx="129" cy="129" rx="106" ry="30" fill="none" stroke="url(#saturnGrad)" strokeWidth="1.1" opacity=".7" transform="rotate(-16 129 129)" />
            </svg>

            <span className="orb-orbit"><i /></span>
            <span className="orb-orbit o2"><i /></span>
            <span className="orb-orbit o3"><i /></span>
          </div>

          <div className="orb-hint">
            <span className="hint-dot" />
            <span className="hint-text">{hintText}</span>
          </div>
        </div>
      </div>

      <BottomNav />

      <ScanRecognition open={scanOpen} onClose={() => setScanOpen(false)} />

      {linkOpen && (
        <div className="link-mask" onClick={() => !ingesting && setLinkOpen(false)}>
          <div className="link-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-title">粘贴链接</div>
            <p className="sheet-desc">支持抖音、小红书、公众号链接，解析后进入待整理。</p>
            <textarea
              autoFocus
              rows={4}
              value={linkText}
              onChange={(e) => setLinkText(e.target.value)}
              placeholder="https://v.douyin.com/…"
            />
            <div className="sheet-actions">
              <button type="button" className="sheet-btn ghost" disabled={ingesting} onClick={() => setLinkOpen(false)}>
                取消
              </button>
              <button
                type="button"
                className="sheet-btn primary"
                disabled={!linkText.trim() || ingesting}
                onClick={handleIngest}
              >
                {ingesting ? '解析中…' : '开始解析'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
