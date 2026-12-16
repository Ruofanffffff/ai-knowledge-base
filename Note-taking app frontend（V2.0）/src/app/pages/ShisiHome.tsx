import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  CalendarDays,
  ChevronRight,
  Ellipsis,
  FileText,
  Link2,
  Mail,
  PenLine,
  ScanLine,
  Sparkles,
  Users,
  UserRound,
} from 'lucide-react';
import { BottomNav } from '../components/BottomNav';
import { ScanRecognition } from '../components/ScanRecognition';
import { ShisiLogoMark } from '../components/ShisiLogo';
import { CompanionSheet } from '../components/CompanionSheet';
import { supportsConversation } from '../services/voiceAudio';
import { VoiceTurn } from '../components/VoiceTurn';
import { LightRing } from '../components/LightRing';
import { useTheme } from '../components/context/ThemeContext';
import { toast } from '../components/ui/Toast';
import { useCompanion } from '../services/useCompanion';
import { api } from '../services/api';
import { stories, titleOf } from '../../../../shared/companion.mjs';
import '../../styles/companion.css';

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
  const [scanOpen, setScanOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkText, setLinkText] = useState('');
  const [ingesting, setIngesting] = useState(false);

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

  const [voice, setVoice] = useState(false);
  const [conversation, setConversation] = useState(supportsConversation);
  useEffect(() => {
    const synth = window.speechSynthesis;
    const refresh = () => setConversation(supportsConversation());
    synth?.addEventListener?.('voiceschanged', refresh);
    refresh();
    return () => synth?.removeEventListener?.('voiceschanged', refresh);
  }, []);
  const [more, setMore] = useState(false);
  const { isDark } = useTheme();
  const model = useCompanion(true);
  const inbox = model.notes.filter((n) => n.status === 'inbox');
  const pending = stories.find((s) => s.id === model.p.unread);

  return (
    <>
      <main className="sc sc-home">
        <div className="sc-wrap">
          <header>
            <strong>
              <ShisiLogoMark size={38} />
              拾思
            </strong>
            <button onClick={() => navigate('/review/today')}>
              <CalendarDays size={17} />
              今日回顾
            </button>
            <button aria-label="拾思来信" onClick={() => navigate('/letters')}>
              <Mail size={21} />
            </button>
            <button aria-label="更多" onClick={() => setMore(true)}>
              <Ellipsis />
            </button>
          </header>
          {pending && (
            <button className="sc-link" onClick={() => navigate('/letters')}>
              <Mail size={16} />
              {pending.title}
            </button>
          )}
          <section className="sc-hero">
            <h1>此刻，想说点什么？</h1>
            <p>{conversation ? '轻触开始，拾思会朗读回答并继续听' : '轻触语音球，说完后核对文字'}</p>
          </section>
          <button className="sc-orb" aria-label="和拾思说话" onClick={() => setVoice(true)}>
            <LightRing night={isDark} still={voice || more || linkOpen || scanOpen} />
            <span>
              {[10, 23, 36, 20, 29, 16, 8].map((height, i) => (
                <i key={i} style={{ height }} />
              ))}
            </span>
          </button>
          <div className="sc-quick">
            <button onClick={() => navigate('/siku/create')}>
              <PenLine />
              写下来
            </button>
            <button onClick={() => setLinkOpen(true)}>
              <Link2 />
              存链接
            </button>
          </div>
          <div className="sc-between sc-inbox">
            <h2>
              待整理 <small>{inbox.length}</small>
            </h2>
            <button onClick={() => navigate('/inbox')}>
              查看全部
              <ChevronRight size={15} />
            </button>
          </div>
          <section className="sc-cards" aria-label="待整理笔记">
            {inbox.slice(0, 10).map((n) => (
              <button key={n.id} onClick={() => navigate('/siku/' + n.id)}>
                <span>
                  <FileText size={15} />
                  {new Date(n.createdAt).toLocaleString('zh-CN', {
                    month: 'numeric',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
                <b>{titleOf(n) || n.title || '图片笔记'}</b>
              </button>
            ))}
            {!inbox.length && (
              <button className="sc-empty" onClick={() => navigate('/sichain')}>
                <Sparkles size={19} />
                还没有待整理的笔记，去看看思链
                <ChevronRight size={16} />
              </button>
            )}
          </section>
        </div>
      </main>
      <BottomNav />
      {voice && <VoiceTurn model={model} close={() => setVoice(false)} />}
      <ScanRecognition open={scanOpen} onClose={() => setScanOpen(false)} />
      {more && (
        <CompanionSheet title="更多" close={() => setMore(false)}>
          <button className="sc-row" onClick={() => navigate('/portrait')}>
            <UserRound />
            个人档案
          </button>
          <button
            className="sc-row"
            onClick={() => {
              setMore(false);
              setScanOpen(true);
            }}
          >
            <ScanLine />
            扫描识别
          </button>
          <button className="sc-row" onClick={() => navigate('/sicircle')}>
            <Users />
            思圈
          </button>
          <button className="sc-row" onClick={() => navigate('/assistant')}>
            <Sparkles />
            Hi Brain · 知识生长
          </button>
        </CompanionSheet>
      )}
      {linkOpen && (
        <CompanionSheet title="存链接" close={() => !ingesting && setLinkOpen(false)}>
          <p>支持抖音、小红书、公众号链接，解析后进入待整理。</p>
          <textarea
            aria-label="链接"
            rows={4}
            value={linkText}
            onChange={(e) => setLinkText(e.target.value)}
            placeholder="粘贴完整网址"
          />
          <button disabled={!linkText.trim() || ingesting} className="sc-primary" onClick={handleIngest}>
            {ingesting ? '解析中…' : '开始解析'}
          </button>
        </CompanionSheet>
      )}
    </>
  );
}
