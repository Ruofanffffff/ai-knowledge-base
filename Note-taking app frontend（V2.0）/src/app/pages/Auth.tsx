import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { api } from '../services/api';
import { useNotes } from '../components/context/NoteContext';
import { ShisiLogoMark } from '../components/ShisiLogo';
import { motion, AnimatePresence, useAnimate } from 'motion/react';
import {
  Eye, EyeOff, Lock, Mail, User, ArrowRight,
  Phone, ShieldCheck, CheckCircle2, Sparkles, X, ChevronLeft,
} from 'lucide-react';

const GLOBAL_CSS = `
  .shisi-auth {
    position: fixed; inset: 0; overflow: hidden; background: var(--hi-page-bg);
    color: var(--ink); display: flex; flex-direction: column;
    -webkit-tap-highlight-color: transparent;
  }
  .shisi-auth * { box-sizing: border-box; }
  .shisi-auth button { font-family: inherit; }
  .shisi-auth-scroll {
    flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column;
    width: 100%; max-width: 460px; margin-inline: auto;
    padding-bottom: calc(env(safe-area-inset-bottom) + 20px);
  }
  .shisi-auth-scroll > * { flex-shrink: 0; }
  .shisi-auth-top {
    padding: calc(env(safe-area-inset-top) + 8px) 20px 0;
    display: flex; align-items: center;
  }
  .shisi-icon-btn {
    width: 36px; height: 36px; border-radius: 50%; border: .5px solid var(--hair);
    background: var(--surface); display: flex; align-items: center; justify-content: center;
    color: var(--ink-2); padding: 0;
  }
  .shisi-icon-btn:active { transform: scale(.94); }
  .shisi-auth-hero { padding: 26px 20px 0; text-align: center; }
  .shisi-mark {
    position: relative; overflow: hidden; width: 64px; height: 64px; border-radius: 27%; margin: 0 auto;
    background: linear-gradient(152deg, #FDFCFF 0%, #F1EEFF 54%, #E9F4FF 100%);
    box-shadow: inset 0 1px 0 rgba(255,255,255,.96), inset 0 0 0 1px rgba(91,91,214,.09), 0 12px 28px -14px rgba(91,91,214,.34);
    display: flex; align-items: center; justify-content: center;
  }
  .shisi-mark::before {
    content: ""; position: absolute; inset: 0;
    background:
      radial-gradient(82% 62% at 20% 0%, rgba(255,255,255,.9), transparent 62%),
      radial-gradient(70% 55% at 88% 98%, rgba(160,205,255,.22), transparent 66%);
  }
  .shisi-mark svg { position: relative; z-index: 1; width: 100%; height: 100%; display: block; overflow: visible; }
  .shisi-auth-hero h1 {
    font-size: 28px; font-weight: 700; letter-spacing: -0.02em; line-height: 1.3;
    margin: 16px 0 0; color: var(--ink);
  }
  .shisi-auth-hero p { font-size: 13px; color: var(--ink-2); margin: 6px 0 0; line-height: 1.5; }
  .shisi-auth-body { padding: 22px 20px 0; display: flex; flex-direction: column; gap: 14px; }
  .shisi-card {
    background: var(--surface); border-radius: 22px; border: .5px solid var(--hair);
    box-shadow: 0 1px 0 rgba(0,0,0,.02), 0 10px 30px rgba(28,28,30,.05);
  }
  .shisi-card.flush { border-radius: 18px; overflow: hidden; }
  .shisi-field-group { overflow: hidden; }
  .shisi-field {
    display: flex; align-items: center; gap: 10px; min-height: 52px; padding: 0 16px;
    background: var(--surface); transition: background .18s ease;
  }
  .shisi-field:focus-within { background: var(--surface-2); }
  .shisi-field + .shisi-field { border-top: .5px solid var(--hair); }
  .shisi-field > svg { color: var(--ink-3); flex-shrink: 0; }
  .shisi-field input {
    border: 0; outline: 0; background: transparent; flex: 1; font: inherit;
    font-size: 15px; color: var(--ink); min-width: 0; line-height: 1.4; padding: 14px 0;
  }
  .shisi-field input::placeholder { color: var(--ink-3); }
  .shisi-field-action {
    flex-shrink: 0; white-space: nowrap; border: 0; background: transparent; padding: 4px 0;
    font-size: 13.5px; font-weight: 500; color: var(--accent);
    display: flex; align-items: center; gap: 4px;
  }
  .shisi-field-action:disabled { color: var(--ink-3); }
  .shisi-field-err {
    color: #D64545; font-size: 12px; line-height: 1.4; margin: -6px 2px 0;
  }
  .shisi-eyebtn {
    flex-shrink: 0; border: 0; background: transparent; padding: 4px;
    display: flex; color: var(--ink-3);
  }
  .shisi-auth[data-page="login"] {
    background: radial-gradient(ellipse 250px 170px at 50% 14%, var(--accent-soft), transparent),
                var(--hi-page-bg);
  }
  .shisi-auth button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .shisi-auth[data-page="login"] .shisi-auth-hero {
    position: relative; padding-top: clamp(10px, 4vh - 18px, 32px);
  }
  .shisi-orbit {
    position: relative; width: 100%; pointer-events: none;
  }
  .shisi-orbit > svg {
    position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%);
    width: min(268px, 88%); color: var(--accent); overflow: visible;
  }
  .shisi-orbit .shisi-mark { width: 72px; height: 72px; }
  .shisi-auth[data-page="login"] h1 {
    letter-spacing: .12em; text-indent: .12em; font-size: 29px; margin-top: 14px;
  }
  .shisi-auth[data-page="login"] .shisi-auth-hero p { letter-spacing: .06em; font-size: 14px; }
  .shisi-auth[data-page="login"] .shisi-auth-body { padding: clamp(20px, 4vh, 42px) 24px 0; }
  .shisi-method {
    display: flex; padding: 4px; border-radius: 16px; background: var(--hair);
    background: color-mix(in srgb, var(--ink) 6%, transparent);
  }
  .shisi-method button {
    flex: 1; height: 40px; border: 0; border-radius: 12px; color: var(--ink-2);
    background: transparent; font-size: 14px; font-weight: 500;
  }
  .shisi-method button[aria-pressed="true"] {
    color: var(--accent); background: var(--surface); font-weight: 600;
    box-shadow: 0 2px 6px var(--hair);
  }
  .shisi-login { display: flex; flex-direction: column; gap: 16px; }
  .shisi-login .shisi-field-group { box-shadow: 0 4px 14px -6px var(--hair); }
  .shisi-login .shisi-field-group:focus-within {
    border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft);
  }
  .shisi-login .shisi-field { min-height: 56px; }
  .shisi-login .shisi-field:focus-within > svg { color: var(--accent); }
  .shisi-login .shisi-field input { font-size: 16px; }
  .shisi-login .shisi-field input::placeholder { font-size: 15px; color: var(--ink-2); }
  .shisi-login .shisi-field-action { min-height: 44px; }
  .shisi-login .shisi-eyebtn { padding: 12px; margin-right: -10px; }
  .shisi-login .shisi-btn.primary { margin-top: 4px; height: 52px; letter-spacing: .12em; }
  .shisi-login .shisi-register-line, .shisi-login .shisi-divider-or { color: var(--ink-2); }
  .shisi-login .shisi-register-line button { padding: 8px 4px; margin-block: -6px; }
  .shisi-login .shisi-divider-or { margin-top: clamp(2px, 9vh - 60px, 36px); }
  .shisi-login .shisi-btn.brand { box-shadow: none; }
  .shisi-login .shisi-guest { min-height: 42px; margin-top: -6px; }
  .shisi-auth[data-page="login"] .shisi-legal { color: var(--ink-2); line-height: 1.8; }
  .shisi-auth[data-page="login"] .lk { color: var(--ink); }
  @media (max-height: 800px) {
    .shisi-auth[data-page="login"] .shisi-auth-body { padding-top: 18px; }
    .shisi-login { gap: 12px; }
    .shisi-orbit .shisi-mark { width: 64px; height: 64px; }
    .shisi-login .shisi-divider-or { margin-top: 0; }
    .shisi-auth[data-page="login"] .shisi-legal { padding-top: 8px; }
  }
  .shisi-btn {
    appearance: none; border: 0; font: inherit; display: flex; align-items: center;
    justify-content: center; gap: 7px; border-radius: 16px; height: 50px; padding: 0 20px;
    width: 100%; font-size: 16px; font-weight: 600;
    transition: transform .15s ease, opacity .15s;
  }
  .shisi-btn:active { transform: scale(.985); }
  .shisi-btn:disabled { opacity: .65; }
  .shisi-btn.primary {
    background: var(--accent); color: #fff;
    box-shadow: 0 8px 22px rgba(91,91,214,.26);
  }
  [data-theme="dark"] .shisi-auth .shisi-btn.primary { color: #141228; }
  .shisi-btn.brand {
    background: var(--surface); color: var(--ink); border: .5px solid var(--hair);
    box-shadow: 0 1px 0 rgba(0,0,0,.02), 0 8px 20px rgba(28,28,30,.05);
    font-size: 14px; font-weight: 500; height: 48px; border-radius: 14px;
  }
  .shisi-register-line { text-align: center; font-size: 13px; color: var(--ink-3); margin-top: -2px; }
  .shisi-register-line button {
    border: 0; background: transparent; padding: 0; font-size: inherit;
    color: var(--accent); font-weight: 600;
  }
  .shisi-divider-or {
    display: flex; align-items: center; gap: 12px; color: var(--ink-3);
    font-size: 11.5px; margin: 6px 0 0;
  }
  .shisi-divider-or::before, .shisi-divider-or::after {
    content: ""; flex: 1; height: .5px; background: var(--hair);
  }
  .shisi-social { display: flex; gap: 10px; }
  .shisi-guest {
    border: 0; background: transparent; width: 100%; padding: 6px 0;
    text-align: center; font-size: 13.5px; color: var(--ink-2); font-weight: 500;
  }
  .shisi-legal {
    margin-top: auto; padding: 18px 26px 0; text-align: center;
    font-size: 11px; line-height: 1.6; color: var(--ink-3);
  }
  .shisi-legal .lk { color: var(--ink-2); }
  .shisi-step-head {
    display: flex; flex-direction: column; align-items: center; text-align: center;
    gap: 5px; margin-bottom: 6px;
  }
  .shisi-step-icon {
    width: 48px; height: 48px; border-radius: 15px; background: var(--accent-soft);
    color: var(--accent); display: flex; align-items: center; justify-content: center;
    margin-bottom: 4px;
  }
  .shisi-step-head h2 {
    margin: 0; font-size: 19px; font-weight: 700; color: var(--ink);
    letter-spacing: -0.01em; line-height: 1.35;
  }
  .shisi-step-head p { margin: 0; font-size: 12.5px; color: var(--ink-2); line-height: 1.5; }
  .shisi-step-head p b { color: var(--accent); font-weight: 600; }
  .shisi-form-stack { display: flex; flex-direction: column; gap: 10px; }
  .shisi-reg-flow { display: flex; flex-direction: column; }
  .shisi-reg-hint { text-align: center; font-size: 13px; color: var(--ink-2); margin: 0; }
  .shisi-reg-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .shisi-method-card {
    appearance: none; border: .5px solid var(--hair); background: var(--surface);
    border-radius: 18px; padding: 16px 10px; display: flex; flex-direction: column;
    align-items: center; gap: 5px;
    box-shadow: 0 1px 0 rgba(0,0,0,.02), 0 8px 22px rgba(28,28,30,.04);
    transition: transform .15s ease;
  }
  .shisi-method-card:active { transform: scale(.97); }
  .shisi-method-tile {
    width: 38px; height: 38px; border-radius: 11px;
    display: flex; align-items: center; justify-content: center; margin-bottom: 3px;
  }
  .shisi-method-label { font-size: 13.5px; font-weight: 600; color: var(--ink); }
  .shisi-method-sub { font-size: 11px; color: var(--ink-3); }
  .shisi-reg-tip { text-align: center; font-size: 11px; color: var(--ink-3); margin: 2px 0 0; }
  .shisi-otp-input { outline: none; caret-color: transparent; text-align: center; }
  .shisi-otp-row { display: flex; justify-content: center; gap: 8px; }
  .shisi-modal-mask {
    position: fixed; inset: 0; z-index: 50; background: rgba(0,0,0,.55);
    backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
  }
  .shisi-modal-wrap {
    position: fixed; inset: 0; z-index: 51; display: flex; align-items: center;
    justify-content: center; padding: 0 32px; pointer-events: none;
  }
  .shisi-modal {
    pointer-events: auto; width: 100%; max-width: 320px; position: relative;
    display: flex; flex-direction: column; align-items: center; border-radius: 24px;
    background: var(--surface); color: var(--ink);
    box-shadow: 0 28px 70px rgba(0,0,0,.32), 0 0 0 .5px var(--hair);
    padding: 28px 24px 24px;
  }
  .shisi-modal-close {
    position: absolute; top: 16px; right: 16px; width: 28px; height: 28px;
    border-radius: 50%; border: 0; background: var(--accent-soft); color: var(--ink-2);
    display: flex; align-items: center; justify-content: center; padding: 0;
  }
  .shisi-modal-title { font-size: 17px; font-weight: 700; margin: 0 0 4px; color: var(--ink); }
  .shisi-modal-sub { font-size: 13px; color: var(--ink-2); margin: 0 0 20px; text-align: center; }
  .shisi-modal-status { margin-top: 16px; font-size: 12px; color: var(--ink-3); text-align: center; }
  .shisi-modal-cancel {
    margin-top: 16px; padding: 8px 32px; border-radius: 999px; border: 0;
    background: var(--accent-soft); color: var(--ink-2); font-size: 13px;
  }
`;

const SLIDE = {
  enter: (dir: number) => ({ x: dir > 0 ? 56 : -56, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit:  (dir: number) => ({ x: dir > 0 ? -56 : 56, opacity: 0 }),
};

function Spinner() {
  return (
    <motion.div
      animate={{ rotate: 360 }}
      transition={{ duration: 0.85, repeat: Infinity, ease: 'linear' }}
      style={{
        width: 20, height: 20, borderRadius: '50%',
        border: '2.5px solid currentColor', borderTopColor: 'transparent',
        opacity: 0.9,
      }}
    />
  );
}

/* ─────────────────────────────────────────────────────
   Confetti canvas (success burst)
───────────────────────────────────────────────────── */
function ConfettiCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current; if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    canvas.width = canvas.offsetWidth; canvas.height = canvas.offsetHeight;
    const COLS = ['#5B5BD6', '#818CF8', '#34D399', '#F59E0B', '#F472B6', '#60A5FA'];
    interface C { x:number;y:number;vx:number;vy:number;col:string;w:number;h:number;rot:number;rv:number;life:number; }
    const cx = canvas.width/2, cy = canvas.height*0.38;
    const particles: C[] = Array.from({ length: 120 }, () => {
      const ang = Math.random()*Math.PI*2, spd = Math.random()*9+3;
      return {
        x: cx, y: cy,
        vx: Math.cos(ang)*spd, vy: Math.sin(ang)*spd - 5,
        col: COLS[Math.floor(Math.random()*COLS.length)],
        w: Math.random()*10+4, h: Math.random()*5+3,
        rot: Math.random()*Math.PI*2, rv: (Math.random()-0.5)*0.22,
        life: 1,
      };
    });
    let raf: number;
    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = 0;
      for (const p of particles) {
        p.vy += 0.25; p.x += p.vx; p.y += p.vy; p.rot += p.rv; p.life -= 0.011;
        if (p.life <= 0) continue; alive++;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.globalAlpha = Math.min(p.life, 1); ctx.fillStyle = p.col;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.w/2, p.h/2, 0, 0, Math.PI*2);
        ctx.fill(); ctx.restore();
      }
      if (alive > 0) raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', borderRadius: 24 }} />;
}

/* ─────────────────────────────────────────────────────
   SVG-based fake QR code
───────────────────────────────────────────────────── */
function MockQR() {
  const N = 21, C = 5.6;
  const mods = Array.from({ length: N }, (_, r) =>
    Array.from({ length: N }, (_, c) => {
      const inTL = r < 7 && c < 7, inTR = r < 7 && c > N-8, inBL = r > N-8 && c < 7;
      if (inTL || inTR || inBL) {
        const lr = inBL ? r-(N-7) : r, lc = inTR ? c-(N-7) : c;
        return lr===0||lr===6||lc===0||lc===6||(lr>=2&&lr<=4&&lc>=2&&lc<=4);
      }
      if (r===6||c===6) return (r+c)%2===0;
      return (r*7+c*13+r*c*3)%5 !== 0;
    })
  );
  const sz = N * C;
  return (
    <svg width={sz} height={sz} style={{ display: 'block' }}>
      <rect width={sz} height={sz} fill="white" rx="6" />
      {mods.flatMap((row, r) =>
        row.map((on, c) => on ? (
          <rect key={`${r}-${c}`} x={c*C+0.4} y={r*C+0.4} width={C-0.8} height={C-0.8} rx={C*0.2} fill="#111" />
        ) : null)
      )}
    </svg>
  );
}

function MockQRAlipay() {
  const N = 21, C = 5.6;
  const mods = Array.from({ length: N }, (_, r) =>
    Array.from({ length: N }, (_, c) => {
      const inTL = r < 7 && c < 7, inTR = r < 7 && c > N-8, inBL = r > N-8 && c < 7;
      if (inTL || inTR || inBL) {
        const lr = inBL ? r-(N-7) : r, lc = inTR ? c-(N-7) : c;
        return lr===0||lr===6||lc===0||lc===6||(lr>=2&&lr<=4&&lc>=2&&lc<=4);
      }
      if (r===6||c===6) return (r+c)%2===0;
      return (r*11+c*7+r*c*5)%5 !== 0;
    })
  );
  const sz = N * C, cx = sz/2, lh = 14;
  return (
    <svg width={sz} height={sz} style={{ display: 'block' }}>
      <rect width={sz} height={sz} fill="white" rx="6" />
      {mods.flatMap((row, r) =>
        row.map((on, c) => {
          if (!on) return null;
          const px = c*C+0.4, py = r*C+0.4;
          if (px > cx-lh-2 && px < cx+lh-2 && py > cx-lh-2 && py < cx+lh-2) return null;
          return <rect key={`${r}-${c}`} x={px} y={py} width={C-0.8} height={C-0.8} rx={C*0.2} fill="#1677FF" />;
        })
      )}
      <rect x={cx-lh} y={cx-lh} width={lh*2} height={lh*2} rx="5" fill="#1677FF" />
      <text x={cx} y={cx+9} textAnchor="middle" fontSize="16" fontWeight="900" fill="white" fontFamily="-apple-system,PingFang SC,sans-serif">支</text>
    </svg>
  );
}

/* ─────────────────────────────────────────────────────
   Brand marks
───────────────────────────────────────────────────── */
function WeChatBrand({ size = 21 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
      <rect width="24" height="24" rx="5.5" fill="#07C160" />
      <g fill="#fff">
        <path d="M10 4.2c-3.6 0-6.5 2.3-6.5 5.2 0 1.6.9 3.1 2.4 4.1l-.7 2.2 2.5-1.2c.7.2 1.5.3 2.3.3.2 0 .4 0 .6-.1a5.9 5.9 0 0 1-.1-1c0-2.8 2.7-5 6-5h.3C16.2 6.1 13.4 4.2 10 4.2z" />
        <path d="M16.8 9.6c-2.9 0-5.2 1.9-5.2 4.2 0 1.3.8 2.5 2 3.3l-.6 1.8 2.1-1c.5.1 1.1.2 1.7.2 2.9 0 5.2-1.9 5.2-4.3s-2.3-4.2-5.2-4.2z" />
      </g>
      <g fill="#07C160">
        <circle cx="7.7" cy="8.9" r=".9" />
        <circle cx="12.1" cy="8.9" r=".9" />
        <circle cx="14.9" cy="13.2" r=".8" />
        <circle cx="18.6" cy="13.2" r=".8" />
      </g>
    </svg>
  );
}

function AlipayBrand({ size = 21 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ flexShrink: 0 }}>
      <rect width="24" height="24" rx="5.5" fill="#1677FF" />
      <text x="12" y="17.2" textAnchor="middle" fontSize="14.5" fontWeight="700" fill="#fff"
        fontFamily="-apple-system, 'PingFang SC', sans-serif">支</text>
    </svg>
  );
}

/* ─────────────────────────────────────────────────────
   Field / buttons
───────────────────────────────────────────────────── */
interface FieldProps {
  icon: React.ElementType; type?: string; placeholder: string;
  value: string; onChange: (v: string) => void; rightSlot?: React.ReactNode;
  autoComplete?: string;
  inputMode?: React.InputHTMLAttributes<HTMLInputElement>['inputMode'];
}
function Field({ icon: Icon, type, placeholder, value, onChange, rightSlot, inputMode, autoComplete }: FieldProps) {
  return (
    <div className="shisi-field">
      <Icon size={18} strokeWidth={1.7} />
      <input
        type={type ?? 'text'}
        inputMode={inputMode}
        placeholder={placeholder}
        aria-label={placeholder}
        autoComplete={autoComplete}
        value={value}
        onChange={e => onChange(e.target.value)}
      />
      {rightSlot}
    </div>
  );
}

function FieldError({ error }: { error?: string }) {
  if (!error) return null;
  return <p role="alert" className="shisi-field-err">{error}</p>;
}

function EyeBtn({ show, toggle }: { show: boolean; toggle: () => void }) {
  return (
    <button type="button" className="shisi-eyebtn" onClick={toggle} aria-label={show ? '隐藏密码' : '显示密码'}>
      {show ? <EyeOff size={16} /> : <Eye size={16} />}
    </button>
  );
}

function StepHead({ icon: Icon, title, sub }: {
  icon?: React.ElementType; title: string; sub?: React.ReactNode;
}) {
  return (
    <div className="shisi-step-head">
      {Icon && <div className="shisi-step-icon"><Icon size={22} strokeWidth={1.8} /></div>}
      <h2>{title}</h2>
      {sub && <p>{sub}</p>}
    </div>
  );
}

/* ─────────────────────────────────────────────────────
   Step progress dots
───────────────────────────────────────────────────── */
function StepDots({ total, current }: { total: number; current: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: 18 }}>
      {Array.from({ length: total }, (_, i) => (
        <motion.div
          key={i}
          animate={{ width: i === current ? 20 : 7, background: i <= current ? 'var(--accent)' : 'var(--hair)' }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          style={{ height: 7, borderRadius: 4 }} />
      ))}
    </div>
  );
}

/* ─────────────────────────────────────────────────────
   OTP 6-box input
───────────────────────────────────────────────────── */
function OtpBoxes({ value, onChange, error, shake: shakeIt }: {
  value: string[]; onChange: (v: string[]) => void; error?: string; shake?: boolean;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  const handleChange = (i: number, raw: string) => {
    const digit = raw.replace(/\D/g,'').slice(-1);
    const next = [...value]; next[i] = digit; onChange(next);
    if (digit && i < 5) refs.current[i+1]?.focus();
  };
  const handleKey = (i: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace') {
      if (!value[i] && i > 0) { const n = [...value]; n[i-1]=''; onChange(n); refs.current[i-1]?.focus(); }
      else { const n = [...value]; n[i]=''; onChange(n); }
    }
    if (e.key === 'ArrowLeft' && i > 0) refs.current[i-1]?.focus();
    if (e.key === 'ArrowRight' && i < 5) refs.current[i+1]?.focus();
  };
  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const digits = e.clipboardData.getData('text').replace(/\D/g,'').slice(0,6).split('');
    const next = Array(6).fill(''); digits.forEach((d,i) => { next[i] = d; });
    onChange(next); if (digits.length < 6) refs.current[digits.length]?.focus();
    else refs.current[5]?.focus();
  };

  return (
    <div>
      <motion.div className="shisi-otp-row" animate={shakeIt ? { x: [0,-10,10,-10,7,-5,3,0] } : { x: 0 }}
        transition={{ duration: 0.5 }}>
        {value.map((d, i) => (
          <motion.div key={i} animate={d ? { scale: [1,1.18,0.97,1] } : { scale: 1 }}
            transition={{ duration: 0.26, ease: 'backOut' }}>
            <input
              ref={el => { refs.current[i] = el; }}
              value={d} inputMode="numeric" maxLength={2}
              onChange={e => handleChange(i, e.target.value)}
              onKeyDown={e => handleKey(i, e)}
              onPaste={handlePaste}
              onFocus={e => { e.target.select(); }}
              className="shisi-otp-input"
              style={{
                width: 44, height: 52, borderRadius: 12, fontSize: '22px', fontWeight: 700,
                background: d ? 'var(--accent-soft)' : 'var(--surface)',
                border: `1.5px solid ${d ? 'var(--accent)' : error ? 'rgba(214,69,69,0.5)' : 'var(--hair)'}`,
                color: 'var(--ink)',
                transition: 'all 0.2s ease',
              }}
            />
          </motion.div>
        ))}
      </motion.div>
      <AnimatePresence>
        {error && (
          <motion.p key="otp-err" initial={{ opacity: 0, y: -4, height: 0 }} animate={{ opacity: 1, y: 0, height: 'auto' }}
            exit={{ opacity: 0, y: -4, height: 0 }} transition={{ duration: 0.18 }}
            style={{ color: '#D64545', fontSize: '12px', textAlign: 'center', marginTop: 12 }}>
            {error}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ─────────────────────────────────────────────────────
   Password strength bar
───────────────────────────────────────────────────── */
function pwdStrength(p: string): number {
  if (!p) return 0;
  let s = 0;
  if (p.length >= 6) s++;
  if (/[A-Z]/.test(p)) s++;
  if (/[0-9]/.test(p)) s++;
  if (/[^A-Za-z0-9]/.test(p)) s++;
  return s;
}
const STRENGTH_COLOR = ['','#EF4444','#F97316','#EAB308','#22C55E'];
const STRENGTH_LABEL = ['','弱','一般','良好','强'];

function StrengthBar({ pwd }: { pwd: string }) {
  const s = pwdStrength(pwd);
  if (!pwd) return null;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: -2, padding: '0 4px' }}>
      <div style={{ display: 'flex', gap: 4, flex: 1 }}>
        {[1,2,3,4].map(i => (
          <motion.div key={i} animate={{ background: i <= s ? STRENGTH_COLOR[s] : 'var(--hair)', scaleX: i <= s ? 1 : 0.5 }}
            transition={{ duration: 0.3 }} style={{ flex: 1, height: 3, borderRadius: 2, transformOrigin: 'left' }} />
        ))}
      </div>
      <motion.span key={s} initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }}
        style={{ fontSize: '11px', color: STRENGTH_COLOR[s] || 'var(--ink-3)', minWidth: 20, textAlign: 'right' }}>
        {STRENGTH_LABEL[s]}
      </motion.span>
    </div>
  );
}

/* ─────────────────────────────────────────────────────
   Register success screen
───────────────────────────────────────────────────── */
function SuccessScreen({ onDone }: { onDone: () => void }) {
  const [countdown, setCountdown] = useState(3);
  useEffect(() => {
    const t = setInterval(() => setCountdown(c => { if (c <= 1) { clearInterval(t); return 0; } return c-1; }), 1000);
    const nav = setTimeout(onDone, 3000);
    return () => { clearInterval(t); clearTimeout(nav); };
  }, [onDone]);
  return (
    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '8px 8px 24px' }}>
      <ConfettiCanvas />

      <div style={{ position: 'relative', marginBottom: 20 }}>
        <motion.div animate={{ scale: [1, 1.5, 1], opacity: [0.4, 0, 0] }}
          transition={{ duration: 2, repeat: Infinity, ease: 'easeOut' }}
          style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: 'var(--accent-soft)' }} />
        <motion.div initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 220, damping: 16, delay: 0.1 }}
          style={{
            width: 78, height: 78, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
            position: 'relative', background: 'var(--accent)', boxShadow: '0 12px 34px rgba(91,91,214,0.42)',
          }}>
          <svg width="38" height="38" viewBox="0 0 50 50" fill="none">
            <motion.path d="M 12 26 L 22 36 L 40 15" stroke="white" strokeWidth="4"
              strokeLinecap="round" strokeLinejoin="round"
              initial={{ pathLength: 0 }} animate={{ pathLength: 1 }}
              transition={{ duration: 0.6, ease: 'easeOut', delay: 0.35 }} />
          </svg>
        </motion.div>
      </div>

      <motion.p initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.45, duration: 0.5, ease: [0.16,1,0.3,1] }}
        style={{ color: 'var(--ink)', fontSize: '21px', fontWeight: 700, letterSpacing: '-0.02em', margin: '0 0 6px' }}>
        注册成功
      </motion.p>
      <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.6, duration: 0.5 }}
        style={{ color: 'var(--ink-2)', fontSize: '13px', margin: '0 0 22px', textAlign: 'center' }}>
        欢迎加入拾思，开始记录你的想法
      </motion.p>

      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7 }}
        style={{ display: 'flex', gap: 5, marginBottom: 22 }}>
        {[0,1,2,3,4].map(i => (
          <motion.div key={i} initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }}
            transition={{ delay: 0.75 + i*0.08, type: 'spring', stiffness: 300, damping: 14 }}>
            <Sparkles size={15} style={{ color: 'var(--amber)' }} />
          </motion.div>
        ))}
      </motion.div>

      <div style={{ width: '100%', background: 'var(--hair)', borderRadius: 4, height: 4, overflow: 'hidden' }}>
        <motion.div initial={{ width: '100%' }} animate={{ width: '0%' }}
          transition={{ duration: 3, ease: 'linear' }}
          style={{ height: '100%', background: 'var(--accent)', borderRadius: 4 }} />
      </div>
      <p style={{ marginTop: 8, color: 'var(--ink-3)', fontSize: '12px' }}>{countdown}s 后进入拾思</p>
    </div>
  );
}

/* ─────────────────────────────────────────────────────
   Types
───────────────────────────────────────────────────── */
type Tab     = 'login' | 'register';
type Method  = 'phone' | 'email';
type WxStep  = 'qr' | 'scanned' | 'done';
type ApStep  = 'idle' | 'scanned' | 'done';
type RegMode = 'select' | 'phone' | 'email';

/* ─────────────────────────────────────────────────────
   Main Auth
───────────────────────────────────────────────────── */
export function Auth() {
  const navigate = useNavigate();
  const { refreshNotes } = useNotes();

  /* ── Login state ──────────────────────────────── */
  const [tab,        setTab]       = useState<Tab>('login');
  const [method,     setMethod]    = useState<Method>('phone');
  const [showPwd,    setShowPwd]   = useState(false);
  const [loading,    setLoading]   = useState(false);
  const [success,    setSuccess]   = useState(false);
  const [countdown,  setCountdown] = useState(0);
  const [errors,     setErrors]    = useState<Record<string, string>>({});
  const [form, setForm] = useState({ phone: '', email: '', password: '', confirm: '', nickname: '', code: '' });

  /* ── Register state ───────────────────────────── */
  const [regMode,    setRegMode]   = useState<RegMode>('select');
  const [direction,  setDirection] = useState(1);
  const [phoneStep,  setPhoneStep] = useState(0);  // 0=phone, 1=otp, 2=profile, 3=done
  const [emailStep,  setEmailStep] = useState(0);  // 0=email, 1=password, 2=nickname, 3=done
  const [otp,        setOtp]       = useState<string[]>(Array(6).fill(''));
  const [otpError,   setOtpError]  = useState('');
  const [otpShake,   setOtpShake]  = useState(false);
  const [regCd,      setRegCd]     = useState(0);
  const [regPhone,   setRegPhone]  = useState('');
  const [regPhoneErr,setRegPhoneErr] = useState('');
  const [regEmail,   setRegEmail]  = useState('');
  const [regEmailErr,setRegEmailErr] = useState('');
  const [regPwd,     setRegPwd]    = useState('');
  const [regPwdErr,  setRegPwdErr] = useState('');
  const [regPwd2,    setRegPwd2]   = useState('');
  const [regPwd2Err, setRegPwd2Err]= useState('');
  const [regNick,    setRegNick]   = useState('');
  const [regNickErr, setRegNickErr]= useState('');
  const [showRegPwd, setShowRegPwd]= useState(false);
  const [showRegPwd2,setShowRegPwd2] = useState(false);
  const [regLoading, setRegLoading]= useState(false);

  /* ── Modal state ──────────────────────────────── */
  const [wechatOpen, setWechatOpen]= useState(false);
  const [wxStep,     setWxStep]    = useState<WxStep>('qr');
  const [alipayOpen, setAlipayOpen]= useState(false);
  const [apStep,     setApStep]    = useState<ApStep>('idle');
  const [modalIsReg, setModalIsReg]= useState(false);

  /* ── Refs ─────────────────────────────────────── */
  const [formScope, animateForm]  = useAnimate();
  const cdTimer   = useRef<ReturnType<typeof setInterval> | null>(null);
  const regCdRef  = useRef<ReturnType<typeof setInterval> | null>(null);
  const wxTimers  = useRef<ReturnType<typeof setTimeout>[]>([]);
  const apTimers  = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => () => {
    if (cdTimer.current) clearInterval(cdTimer.current);
    if (regCdRef.current) clearInterval(regCdRef.current);
    wxTimers.current.forEach(clearTimeout);
    apTimers.current.forEach(clearTimeout);
  }, []);

  useEffect(() => {
    try {
      const token = localStorage.getItem('access_token');
      const authed = localStorage.getItem('hi_brain_authed');
      if (token || authed === '1') navigate('/home', { replace: true });
    } catch { }
  }, [navigate]);

  /* ── Login helpers ────────────────────────────── */
  const setF = (k: keyof typeof form) => (v: string) => {
    if (k === 'phone') v = v.replace(/\D/g,'').slice(0,11);
    if (k === 'code')  v = v.replace(/\D/g,'').slice(0,6);
    setForm(f => ({ ...f, [k]: v }));
    if (errors[k]) setErrors(e => ({ ...e, [k]: '' }));
  };
  const shake = () => { if (formScope.current) animateForm(formScope.current, { x: [0,-9,9,-9,6,-4,2,0] }, { duration: 0.45 }); };

  const sendCode = () => {
    if (form.phone.length !== 11) { setErrors(e => ({ ...e, phone: '请输入正确的11位手机号' })); shake(); return; }
    if (countdown > 0) return;
    setCountdown(60);
    cdTimer.current = setInterval(() => {
      setCountdown(c => { if (c <= 1) { clearInterval(cdTimer.current!); return 0; } return c-1; });
    }, 1000);
  };

  const validate = () => {
    const e: Record<string, string> = {};
    if (method === 'phone') {
      if (form.phone.length !== 11)           e.phone = '请输入正确的11位手机号';
      if (!form.code || form.code.length < 4) e.code  = '请输入验证码';
    } else {
      if (!form.email.trim()) { e.email = '请输入邮箱或账号'; }
      if (!form.password || form.password.length < 6)      e.password = '密码至少6位';
    }
    setErrors(e); return Object.keys(e).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) { shake(); return; }
    setLoading(true);
    try {
      const payload = method === 'phone'
        ? { phone: form.phone, code: form.code }
        : form.email.includes('@')
          ? { email: form.email, password: form.password }
          : { username: form.email, password: form.password };

      const { data } = await api.post('/auth/login', payload);

      if (data.success) {
        setLoading(false); setSuccess(true);
        localStorage.setItem('access_token', data.data.accessToken);
        localStorage.setItem('refresh_token', data.data.refreshToken);
        localStorage.setItem('user_info', JSON.stringify(data.data.user));
        localStorage.setItem('hi_brain_authed', '1');

        await new Promise(r => setTimeout(r, 900));
        await refreshNotes();
        navigate('/home');
      } else {
        setLoading(false);
        setErrors(prev => ({ ...prev, [method === 'phone' ? 'code' : 'password']: data.message || '登录失败' }));
        shake();
      }
    } catch (err: any) {
      setLoading(false);
      const msg = err.response?.data?.message || '登录失败，请稍后重试';
      setErrors(prev => ({ ...prev, [method === 'phone' ? 'code' : 'password']: msg }));
      shake();
    }
  };

  /* ── SMS button ───────────────────────────────── */
  const SmsBtn = () => {
    const r = 6.5, circ = 2 * Math.PI * r;
    return (
      <button type="button" className="shisi-field-action" onClick={sendCode} disabled={countdown > 0}>
        {countdown > 0 ? (
          <>
            <svg width="16" height="16" viewBox="0 0 16 16" style={{ transform: 'rotate(-90deg)', flexShrink: 0 }}>
              <circle cx="8" cy="8" r={r} fill="none" stroke="var(--hair)" strokeWidth="2" />
              <circle cx="8" cy="8" r={r} fill="none" stroke="var(--accent)" strokeWidth="2"
                strokeDasharray={circ} strokeDashoffset={circ*(countdown/60)} style={{ transition: 'stroke-dashoffset 1s linear' }} />
            </svg>
            {countdown}s
          </>
        ) : '获取验证码'}
      </button>
    );
  };

  /* ── WeChat / Alipay ──────────────────────────── */
  const openWeChat = (isReg = false) => {
    wxTimers.current.forEach(clearTimeout); wxTimers.current = [];
    setModalIsReg(isReg); setWxStep('qr'); setWechatOpen(true);
    wxTimers.current.push(setTimeout(() => setWxStep('scanned'), 3200));
    wxTimers.current.push(setTimeout(() => {
        setWxStep('done');
        wxTimers.current.push(setTimeout(async () => {
          setWechatOpen(false);
          localStorage.setItem('hi_brain_authed','1');
          await refreshNotes();
          navigate('/home');
        }, 800));
      }, 5200));
  };
  const closeWeChat = () => { setWechatOpen(false); wxTimers.current.forEach(clearTimeout); wxTimers.current = []; };

  const startAlipayQR = () => {
    apTimers.current.forEach(clearTimeout); apTimers.current = [];
    setApStep('idle');
    apTimers.current.push(setTimeout(() => setApStep('scanned'), 3600));
    apTimers.current.push(setTimeout(() => {
        setApStep('done');
        apTimers.current.push(setTimeout(async () => {
          setAlipayOpen(false);
          localStorage.setItem('hi_brain_authed','1');
          await refreshNotes();
          navigate('/home');
        }, 800));
      }, 5500));
  };
  const openAlipay = (isReg = false) => { setModalIsReg(isReg); setAlipayOpen(true); startAlipayQR(); };
  const closeAlipay = () => { setAlipayOpen(false); apTimers.current.forEach(clearTimeout); apTimers.current = []; };

  /* ── Register helpers ─────────────────────────── */
  const goForward = (setter: React.Dispatch<React.SetStateAction<number>>) => { setDirection(1); setter(s => s+1); };
  const goBack    = (setter: React.Dispatch<React.SetStateAction<number>>) => { setDirection(-1); setter(s => s-1); };

  const startRegCd = () => {
    if (regCd > 0) return;
    setRegCd(60);
    regCdRef.current = setInterval(() => {
      setRegCd(c => { if (c <= 1) { clearInterval(regCdRef.current!); return 0; } return c-1; });
    }, 1000);
  };

  // Phone step 0 → 1
  const handlePhoneSend = async () => {
    if (regPhone.replace(/\D/g,'').length !== 11) { setRegPhoneErr('请输入正确的11位手机号'); return; }
    setRegPhoneErr('');
    try {
      const { data } = await api.post('/auth/send-code', { phone: regPhone.replace(/\D/g,'') });
      if (data.success) {
        startRegCd();
        goForward(setPhoneStep);
      } else {
        console.warn('验证码发送失败（可能无短信服务），启用前端模拟模式:', data.message);
        startRegCd();
        goForward(setPhoneStep);
      }
    } catch (err: any) {
      console.warn('验证码发送请求失败，启用前端模拟模式:', err);
      startRegCd();
      goForward(setPhoneStep);
    }
  };

  // Phone step 1 → 2
  const handleOtpVerify = async () => {
    if (otp.some(d => !d)) { setOtpError('请输入完整的6位验证码'); setOtpShake(true); setTimeout(() => setOtpShake(false), 600); return; }

    const code = otp.join('');
    if (code !== '123456') {
      setOtpError('验证码错误（测试环境请输入 123456）');
      setOtpShake(true); setTimeout(() => setOtpShake(false), 600);
      return;
    }

    setOtpError('');
    setRegLoading(true);
    await new Promise(r => setTimeout(r, 900));
    setRegLoading(false);
    goForward(setPhoneStep);
  };

  // Phone step 2 → 3 (profile → done)
  const handlePhoneProfile = async () => {
    let ok = true;
    if (!regNick.trim()) { setRegNickErr('请输入昵称'); ok = false; }
    if (regPwd.length < 6) { setRegPwdErr('密码至少6位'); ok = false; }
    if (regPwd !== regPwd2) { setRegPwd2Err('两次密码不一致'); ok = false; }
    if (!ok) return;
    setRegNickErr(''); setRegPwdErr(''); setRegPwd2Err('');
    setRegLoading(true);

    try {
      const { data } = await api.post('/auth/register', {
        phone: regPhone.replace(/\D/g,''),
        password: regPwd,
        username: regNick,
        code: '123456'
      });

      if (data.success) {
        if (data.data?.accessToken) {
          localStorage.setItem('access_token', data.data.accessToken);
          localStorage.setItem('refresh_token', data.data.refreshToken);
          localStorage.setItem('user_info', JSON.stringify(data.data.user));
        }
        setRegLoading(false);
        await refreshNotes();
        goForward(setPhoneStep);
      } else {
        setRegLoading(false);
        setRegPwdErr(data.message || '注册失败');
      }
    } catch (err: any) {
      setRegLoading(false);
      setRegPwdErr(err.response?.data?.message || '注册失败');
    }
  };

  // Email step 0 → 1
  const handleEmailNext = () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(regEmail)) { setRegEmailErr('邮箱格式不正确'); return; }
    setRegEmailErr(''); goForward(setEmailStep);
  };

  // Email step 1 → 2
  const handlePassNext = () => {
    let ok = true;
    if (regPwd.length < 6) { setRegPwdErr('密码至少6位'); ok = false; }
    if (regPwd !== regPwd2) { setRegPwd2Err('两次密码不一致'); ok = false; }
    if (!ok) return;
    setRegPwdErr(''); setRegPwd2Err(''); goForward(setEmailStep);
  };

  // Email step 2 → 3
  const handleEmailProfile = async () => {
    if (!regNick.trim()) { setRegNickErr('请输入昵称'); return; }
    setRegNickErr('');
    setRegLoading(true);

    try {
      const { data } = await api.post('/auth/register', {
        email: regEmail,
        password: regPwd,
        username: regNick
      });

      if (data.success) {
        if (data.data?.accessToken) {
          localStorage.setItem('access_token', data.data.accessToken);
          localStorage.setItem('refresh_token', data.data.refreshToken);
          localStorage.setItem('user_info', JSON.stringify(data.data.user));
        }
        setRegLoading(false);
        await refreshNotes();
        goForward(setEmailStep);
      } else {
        setRegLoading(false);
        setRegNickErr(data.message || '注册失败');
      }
    } catch (err: any) {
      setRegLoading(false);
      setRegNickErr(err.response?.data?.message || '注册失败');
    }
  };

  const resetReg = () => {
    setRegMode('select'); setPhoneStep(0); setEmailStep(0);
    setOtp(Array(6).fill('')); setOtpError(''); setRegCd(0);
    setRegPhone(''); setRegEmail(''); setRegPwd(''); setRegPwd2(''); setRegNick('');
    setRegPhoneErr(''); setRegEmailErr(''); setRegPwdErr(''); setRegPwd2Err(''); setRegNickErr('');
    setRegLoading(false);
    if (regCdRef.current) clearInterval(regCdRef.current);
  };

  const switchTab = (t: Tab) => {
    setTab(t); setErrors({}); setSuccess(false);
    if (t === 'register') resetReg();
  };

  /* ── Registration method selection screen ─────── */
  const REG_METHODS = [
    { key: 'phone', icon: Phone, label: '手机号注册', sub: '短信验证快速注册', color: 'var(--accent)', bg: 'var(--accent-soft)' },
    { key: 'email', icon: Mail,  label: '邮箱注册',   sub: '邮件验证安全稳定', color: '#3B82F6', bg: 'rgba(59,130,246,0.12)' },
    { key: 'wechat', icon: null, label: '微信一键注册', sub: '授权即完成注册', color: '#07C160', bg: 'rgba(7,193,96,0.12)' },
    { key: 'alipay', icon: null, label: '支付宝注册',  sub: '实名认证更安全',  color: '#1677FF', bg: 'rgba(22,119,255,0.12)' },
  ];

  const RegMethodSelect = () => (
    <div className="shisi-form-stack">
      <p className="shisi-reg-hint">选择注册方式</p>
      <div className="shisi-reg-grid">
        {REG_METHODS.map((m, i) => (
          <motion.button key={m.key} type="button"
            initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05, duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            whileTap={{ scale: 0.97 }}
            onClick={() => {
              if (m.key === 'wechat') { openWeChat(true); }
              else if (m.key === 'alipay') { openAlipay(true); }
              else { setDirection(1); setRegMode(m.key as RegMode); }
            }}
            className="shisi-method-card"
          >
            <span className="shisi-method-tile" style={{ background: m.bg, color: m.color }}>
              {m.key === 'wechat' ? <WeChatBrand size={26} />
                : m.key === 'alipay' ? <AlipayBrand size={26} />
                : m.icon ? <m.icon size={20} /> : null}
            </span>
            <span className="shisi-method-label">{m.label}</span>
            <span className="shisi-method-sub">{m.sub}</span>
          </motion.button>
        ))}
      </div>
      <p className="shisi-reg-tip">注册即代表同意《用户协议》及《隐私政策》</p>
    </div>
  );

  /* ── Phone registration flow ──────────────────── */
  const PHONE_STEP_COUNT = 3;
  const PhoneStep0 = () => (
    <div className="shisi-form-stack">
      <StepHead icon={Phone} title="输入手机号" sub="我们将向你发送 6 位验证码" />
      <div className="shisi-card flush shisi-field-group">
        <Field icon={Phone} placeholder="请输入11位手机号" value={regPhone} inputMode="numeric"
          onChange={v => { setRegPhone(v.replace(/\D/g,'').slice(0,11)); setRegPhoneErr(''); }} />
      </div>
      <FieldError error={regPhoneErr} />
      <button type="button" className="shisi-btn primary" onClick={handlePhoneSend}>
        获取验证码 <ArrowRight size={16} strokeWidth={2.5} />
      </button>
    </div>
  );

  const PhoneStep1 = () => (
    <div className="shisi-form-stack">
      <StepHead icon={ShieldCheck} title="输入验证码"
        sub={<>已发送至 <b>{regPhone.slice(0,3)}****{regPhone.slice(-4)}</b></>} />
      <OtpBoxes value={otp} onChange={setOtp} error={otpError} shake={otpShake} />
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <button type="button" onClick={() => { if (regCd === 0) startRegCd(); }} disabled={regCd > 0}
          style={{
            border: 0, background: 'transparent', fontSize: 12.5, fontWeight: 500,
            color: regCd > 0 ? 'var(--ink-3)' : 'var(--accent)', padding: '4px 0',
          }}>
          {regCd > 0 ? `${regCd}s 后可重发` : '重新发送验证码'}
        </button>
      </div>
      <button type="button" className="shisi-btn primary" onClick={handleOtpVerify} disabled={regLoading}
        style={{ opacity: otp.every(d => d) || regLoading ? 1 : 0.5 }}>
        {regLoading ? <Spinner /> : '下一步'}
      </button>
    </div>
  );

  const PhoneStep2 = () => (
    <div className="shisi-form-stack">
      <StepHead icon={User} title="完善个人资料" sub="设置昵称与密码，开启探索之旅" />
      <div className="shisi-card flush shisi-field-group">
        <Field icon={User} placeholder="起个好听的昵称" value={regNick}
          onChange={v => { setRegNick(v.slice(0,16)); setRegNickErr(''); }}
          rightSlot={<span style={{ color: 'var(--ink-3)', fontSize: 11, flexShrink: 0 }}>{regNick.length}/16</span>} />
      </div>
      <FieldError error={regNickErr} />
      <div className="shisi-card flush shisi-field-group">
        <Field icon={Lock} type={showRegPwd ? 'text' : 'password'} placeholder="设置登录密码（至少6位）"
          value={regPwd} onChange={v => { setRegPwd(v); setRegPwdErr(''); }}
          rightSlot={<EyeBtn show={showRegPwd} toggle={() => setShowRegPwd(v => !v)} />} />
      </div>
      <StrengthBar pwd={regPwd} />
      <FieldError error={regPwdErr} />
      <div className="shisi-card flush shisi-field-group">
        <Field icon={Lock} type={showRegPwd2 ? 'text' : 'password'} placeholder="确认密码"
          value={regPwd2} onChange={v => { setRegPwd2(v); setRegPwd2Err(''); }}
          rightSlot={<EyeBtn show={showRegPwd2} toggle={() => setShowRegPwd2(v => !v)} />} />
      </div>
      <FieldError error={regPwd2Err} />
      <button type="button" className="shisi-btn primary" onClick={handlePhoneProfile} disabled={regLoading}>
        {regLoading ? <Spinner /> : <>完成注册 <Sparkles size={16} /></>}
      </button>
    </div>
  );

  /* ── Email registration flow ──────────────────── */
  const EMAIL_STEP_COUNT = 3;

  const EmailStep0 = () => (
    <div className="shisi-form-stack">
      <StepHead icon={Mail} title="输入邮箱地址" sub="请使用有效的邮箱地址" />
      <div className="shisi-card flush shisi-field-group">
        <Field icon={Mail} placeholder="请输入邮箱地址" value={regEmail} inputMode="email"
          onChange={v => { setRegEmail(v); setRegEmailErr(''); }} />
      </div>
      <FieldError error={regEmailErr} />
      <button type="button" className="shisi-btn primary" onClick={handleEmailNext}>
        下一步 <ArrowRight size={16} strokeWidth={2.5} />
      </button>
    </div>
  );

  const EmailStep1 = () => (
    <div className="shisi-form-stack">
      <StepHead icon={Lock} title="设置登录密码" sub="请设置一个安全的密码" />
      <div className="shisi-card flush shisi-field-group">
        <Field icon={Lock} type={showRegPwd ? 'text' : 'password'} placeholder="登录密码（至少6位）"
          value={regPwd} onChange={v => { setRegPwd(v); setRegPwdErr(''); }}
          rightSlot={<EyeBtn show={showRegPwd} toggle={() => setShowRegPwd(v => !v)} />} />
      </div>
      <StrengthBar pwd={regPwd} />
      <FieldError error={regPwdErr} />
      <div className="shisi-card flush shisi-field-group">
        <Field icon={Lock} type={showRegPwd2 ? 'text' : 'password'} placeholder="确认密码"
          value={regPwd2} onChange={v => { setRegPwd2(v); setRegPwd2Err(''); }}
          rightSlot={<EyeBtn show={showRegPwd2} toggle={() => setShowRegPwd2(v => !v)} />} />
      </div>
      <FieldError error={regPwd2Err} />
      <button type="button" className="shisi-btn primary" onClick={handlePassNext}>
        下一步 <ArrowRight size={16} strokeWidth={2.5} />
      </button>
    </div>
  );

  const EmailStep2 = () => (
    <div className="shisi-form-stack">
      <StepHead icon={User} title="设置昵称" sub="告诉我们如何称呼你" />
      <div className="shisi-card flush shisi-field-group">
        <Field icon={User} placeholder="起个好听的昵称" value={regNick}
          onChange={v => { setRegNick(v.slice(0,16)); setRegNickErr(''); }}
          rightSlot={<span style={{ color: 'var(--ink-3)', fontSize: 11, flexShrink: 0 }}>{regNick.length}/16</span>} />
      </div>
      <FieldError error={regNickErr} />
      <button type="button" className="shisi-btn primary" onClick={handleEmailProfile} disabled={regLoading}>
        {regLoading ? <Spinner /> : <>完成注册 <Sparkles size={16} /></>}
      </button>
    </div>
  );

  /* ── Render registration content ──────────────── */
  const renderRegContent = () => {
    if (regMode === 'select') return <RegMethodSelect />;

    const isPhone = regMode === 'phone';
    const step    = isPhone ? phoneStep : emailStep;
    const total   = isPhone ? PHONE_STEP_COUNT : EMAIL_STEP_COUNT;
    const isDone  = step >= total;

    return (
      <div className="shisi-reg-flow">
        {!isDone && <StepDots total={total} current={step} />}
        <div style={{ position: 'relative', overflow: 'hidden' }}>
          <AnimatePresence custom={direction} mode="wait">
            <motion.div key={`${regMode}-${step}`} custom={direction} variants={SLIDE}
              initial="enter" animate="center" exit="exit"
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}>
              {isDone ? (
                <SuccessScreen onDone={async () => { localStorage.setItem('hi_brain_authed','1'); await refreshNotes(); navigate('/home'); }} />
              ) : isPhone ? (
                step === 0 ? PhoneStep0() : step === 1 ? PhoneStep1() : PhoneStep2()
              ) : (
                step === 0 ? EmailStep0() : step === 1 ? EmailStep1() : EmailStep2()
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    );
  };

  const regDone = tab === 'register' && ((regMode === 'phone' && phoneStep === 3) || (regMode === 'email' && emailStep === 3));

  const handleBack = () => {
    if (tab === 'register') {
      if (regDone || regMode === 'select') { switchTab('login'); return; }
      if (regMode === 'phone') {
        if (phoneStep === 0) { setDirection(-1); setRegMode('select'); return; }
        goBack(setPhoneStep); return;
      }
      if (emailStep === 0) { setDirection(-1); setRegMode('select'); return; }
      goBack(setEmailStep); return;
    }
    navigate('/home');
  };

  const loginError = method === 'phone'
    ? (errors.phone || errors.code)
    : (errors.email || errors.password);

  /* ─────────────────────────────────────────────────
     RENDER
  ──────────────────────────────────────────────────*/
  return (
    <div className="shisi-auth" data-page={tab}>
      <style>{GLOBAL_CSS}</style>

      <div className="shisi-auth-scroll">
        {!regDone && (
          <div className="shisi-auth-top">
            <button type="button" className="shisi-icon-btn" onClick={handleBack} aria-label="返回">
              <ChevronLeft size={18} strokeWidth={2} />
            </button>
          </div>
        )}

        {!regDone && (tab === 'login' || regMode === 'select') && (
          <div className="shisi-auth-hero">
            <div className={tab === 'login' ? 'shisi-orbit' : undefined}>
              {tab === 'login' && (
                <svg viewBox="0 0 268 96" fill="none" aria-hidden="true">
                  <g transform="rotate(-10 134 48)">
                    <ellipse cx="134" cy="48" rx="114" ry="30" stroke="currentColor" opacity=".19" />
                    <circle cx="39" cy="31.5" r="3" fill="currentColor" opacity=".58" />
                    <circle cx="234" cy="62.5" r="3" fill="var(--amber)" />
                  </g>
                  <circle cx="66" cy="14" r="1.8" fill="var(--amber)" />
                  <circle cx="192" cy="81" r="2" fill="currentColor" opacity=".48" />
                </svg>
              )}
              <div className="shisi-mark">
                <ShisiLogoMark size={64} gradientId="sGradAuth" />
              </div>
            </div>
            <h1>拾思</h1>
            <p>{tab === 'register' ? '创建你的账号' : '先记下来，晚点再整理'}</p>
          </div>
        )}

        <div className="shisi-auth-body">
          <AnimatePresence mode="wait">
            {tab === 'login' ? (
              <motion.div key="login" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }}
                className="shisi-login">
                <div className="shisi-method" role="group" aria-label="登录方式">
                  {(['phone', 'email'] as const).map(value => (
                    <button key={value} type="button" aria-pressed={method === value}
                      disabled={loading || success}
                      onClick={() => {
                        if (method === value) return;
                        setMethod(value);
                        setShowPwd(false);
                        setErrors({});
                      }}>
                      {value === 'phone' ? '验证码登录' : '密码登录'}
                    </button>
                  ))}
                </div>
                <div ref={formScope} className="shisi-card flush shisi-field-group">
                  <AnimatePresence mode="wait" initial={false}>
                    {method === 'phone' ? (
                      <motion.div key="phone" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
                        <Field icon={Phone} placeholder="手机号（11位）" autoComplete="tel" value={form.phone}
                          onChange={setF('phone')} inputMode="numeric" />
                        <Field icon={ShieldCheck} placeholder="验证码" autoComplete="one-time-code" value={form.code}
                          onChange={setF('code')} inputMode="numeric" rightSlot={<SmsBtn />} />
                      </motion.div>
                    ) : (
                      <motion.div key="email" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
                        <Field icon={User} placeholder="账号或邮箱地址" autoComplete="username" value={form.email}
                          onChange={setF('email')} />
                        <Field icon={Lock} type={showPwd ? 'text' : 'password'} placeholder="密码" autoComplete="current-password"
                          value={form.password} onChange={setF('password')}
                          rightSlot={<EyeBtn show={showPwd} toggle={() => setShowPwd(v => !v)} />} />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {loginError && <FieldError error={loginError} />}

                <button type="button" className="shisi-btn primary" onClick={handleSubmit} disabled={loading || success}>
                  {loading ? <Spinner /> : success ? <CheckCircle2 size={22} /> : '登录'}
                </button>

                <div className="shisi-register-line">
                  还没有账号？<button type="button" onClick={() => switchTab('register')}>立即注册</button>
                </div>

                <div className="shisi-divider-or">其他方式</div>

                <div className="shisi-social">
                  <button type="button" className="shisi-btn brand" onClick={() => openWeChat(false)}>
                    <WeChatBrand size={21} /> 微信
                  </button>
                  <button type="button" className="shisi-btn brand" onClick={() => openAlipay(false)}>
                    <AlipayBrand size={21} /> 支付宝
                  </button>
                </div>

                <button type="button" className="shisi-guest" onClick={() => navigate('/home')}>游客模式探索</button>
              </motion.div>
            ) : (
              <motion.div key="register" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }}
                style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {renderRegContent()}
                {regMode === 'select' && (
                  <div className="shisi-register-line">
                    已有账号？<button type="button" onClick={() => switchTab('login')}>立即登录</button>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {!regDone && (
          <div className="shisi-legal">
            登录即表示同意 <span className="lk">《用户协议》</span> 与 <span className="lk">《隐私政策》</span><br />
            内容默认仅保存在本机，登录后自动同步
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════
          WeChat modal
      ══════════════════════════════════════════════ */}
      <AnimatePresence>
        {wechatOpen && (
          <>
            <motion.div className="shisi-modal-mask" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              exit={{ opacity: 0 }} transition={{ duration: 0.22 }} onClick={closeWeChat} />
            <div className="shisi-modal-wrap">
              <motion.div className="shisi-modal"
                initial={{ opacity: 0, scale: 0.88, y: 24 }} animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9, y: 16 }}
                transition={{ type: 'spring', stiffness: 320, damping: 26 }}
                onClick={e => e.stopPropagation()}>
                <button type="button" className="shisi-modal-close" onClick={closeWeChat} aria-label="关闭">
                  <X size={14} />
                </button>
                <div style={{ width: 48, height: 48, borderRadius: 14, display: 'flex', alignItems: 'center',
                  justifyContent: 'center', marginBottom: 12, background: 'rgba(7,193,96,0.12)' }}>
                  <WeChatBrand size={28} />
                </div>
                <p className="shisi-modal-title">微信扫码{modalIsReg ? '注册' : '登录'}</p>
                <p className="shisi-modal-sub">打开微信，扫一扫下方二维码</p>
                <div style={{ position: 'relative', borderRadius: 12, overflow: 'hidden' }}>
                  <div style={{ padding: 10, background: 'white', borderRadius: 12, border: '1px solid rgba(0,0,0,0.07)', boxShadow: '0 2px 16px rgba(0,0,0,0.08)' }}>
                    <MockQR />
                  </div>
                  {wxStep === 'qr' && (
                    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none', borderRadius: 12 }}>
                      <motion.div animate={{ y: ['-4%', '104%'] }} transition={{ duration: 1.8, repeat: Infinity, ease: 'linear' }}
                        style={{ position: 'absolute', left: 8, right: 8, height: 2, background: 'linear-gradient(90deg,transparent,rgba(7,193,96,0.8),transparent)', boxShadow: '0 0 8px rgba(7,193,96,0.6)' }} />
                    </div>
                  )}
                  <AnimatePresence>
                    {wxStep !== 'qr' && (
                      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                        style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
                          alignItems: 'center', justifyContent: 'center', background: 'rgba(255,255,255,0.95)', borderRadius: 12 }}>
                        {wxStep === 'scanned' ? (
                          <>
                            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 360, damping: 18 }}
                              style={{ width: 50, height: 50, borderRadius: '50%', background: 'rgba(7,193,96,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 8 }}>
                              <CheckCircle2 size={30} style={{ color: '#07C160' }} />
                            </motion.div>
                            <p style={{ color: '#07C160', fontSize: '14px', fontWeight: 700, margin: 0 }}>已扫码</p>
                            <p style={{ color: 'rgba(0,0,0,0.45)', fontSize: '12px', marginTop: 3 }}>请在手机上确认{modalIsReg ? '注册' : '登录'}</p>
                            <div style={{ display: 'flex', gap: 4, marginTop: 12 }}>
                              {[0,1,2].map(i => (
                                <motion.div key={i} style={{ width: 5, height: 5, borderRadius: '50%', background: '#07C160' }}
                                  animate={{ opacity: [0.3,1,0.3], scale: [0.8,1.2,0.8] }} transition={{ duration: 1, delay: i*0.22, repeat: Infinity }} />
                              ))}
                            </div>
                          </>
                        ) : (
                          <motion.div initial={{ scale: 0 }} animate={{ scale: [0,1.25,1] }} transition={{ duration: 0.45, ease: 'easeOut' }}>
                            <CheckCircle2 size={48} style={{ color: '#07C160' }} />
                          </motion.div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
                <p className="shisi-modal-status">
                  {wxStep === 'qr' ? '二维码有效期 3 分钟' : wxStep === 'scanned' ? '等待手机端确认中…' : `${modalIsReg ? '注册' : '登录'}成功，跳转中…`}
                </p>
                {wxStep === 'qr' && (
                  <button type="button" className="shisi-modal-cancel" onClick={closeWeChat}>取消</button>
                )}
              </motion.div>
            </div>
          </>
        )}
      </AnimatePresence>

      {/* ══════════════════════════════════════════════
          Alipay modal
      ══════════════════════════════════════════════ */}
      <AnimatePresence>
        {alipayOpen && (
          <>
            <motion.div className="shisi-modal-mask" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              exit={{ opacity: 0 }} transition={{ duration: 0.22 }} onClick={closeAlipay} />
            <div className="shisi-modal-wrap">
              <motion.div className="shisi-modal"
                initial={{ opacity: 0, scale: 0.88, y: 24 }} animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9, y: 16 }}
                transition={{ type: 'spring', stiffness: 320, damping: 26 }}
                onClick={e => e.stopPropagation()}>
                <button type="button" className="shisi-modal-close" onClick={closeAlipay} aria-label="关闭">
                  <X size={14} />
                </button>
                <div style={{ width: 48, height: 48, borderRadius: 14, display: 'flex', alignItems: 'center',
                  justifyContent: 'center', marginBottom: 12, background: 'rgba(22,119,255,0.12)' }}>
                  <AlipayBrand size={28} />
                </div>
                <p className="shisi-modal-title">支付宝扫码{modalIsReg ? '注册' : '登录'}</p>
                <p className="shisi-modal-sub">打开支付宝，扫一扫下方二维码</p>
                <div style={{ position: 'relative', borderRadius: 12, overflow: 'hidden' }}>
                  <div style={{ padding: 10, background: 'white', borderRadius: 12, border: '1px solid rgba(0,0,0,0.07)', boxShadow: '0 2px 16px rgba(0,0,0,0.08)' }}>
                    <MockQRAlipay />
                  </div>
                  {apStep === 'idle' && (
                    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none', borderRadius: 12 }}>
                      <motion.div animate={{ y: ['-4%', '104%'] }} transition={{ duration: 1.8, repeat: Infinity, ease: 'linear' }}
                        style={{ position: 'absolute', left: 8, right: 8, height: 2, background: 'linear-gradient(90deg,transparent,rgba(22,119,255,0.85),transparent)', boxShadow: '0 0 10px rgba(22,119,255,0.7)' }} />
                    </div>
                  )}
                  <AnimatePresence>
                    {apStep !== 'idle' && (
                      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                        style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
                          alignItems: 'center', justifyContent: 'center', background: 'rgba(255,255,255,0.95)', borderRadius: 12 }}>
                        {apStep === 'scanned' ? (
                          <>
                            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 360, damping: 18 }}
                              style={{ width: 50, height: 50, borderRadius: '50%', background: 'rgba(22,119,255,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 8 }}>
                              <CheckCircle2 size={30} style={{ color: '#1677FF' }} />
                            </motion.div>
                            <p style={{ color: '#1677FF', fontSize: '14px', fontWeight: 700, margin: 0 }}>已扫码</p>
                            <p style={{ color: 'rgba(0,0,0,0.45)', fontSize: '12px', marginTop: 3 }}>请在支付宝 App 中确认{modalIsReg ? '注册' : '登录'}</p>
                            <div style={{ display: 'flex', gap: 4, marginTop: 12 }}>
                              {[0,1,2].map(i => (
                                <motion.div key={i} style={{ width: 5, height: 5, borderRadius: '50%', background: '#1677FF' }}
                                  animate={{ opacity: [0.3,1,0.3], scale: [0.8,1.2,0.8] }} transition={{ duration: 1, delay: i*0.22, repeat: Infinity }} />
                              ))}
                            </div>
                          </>
                        ) : (
                          <motion.div initial={{ scale: 0 }} animate={{ scale: [0,1.25,1] }} transition={{ duration: 0.45, ease: 'easeOut' }}>
                            <CheckCircle2 size={48} style={{ color: '#1677FF' }} />
                          </motion.div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
                <p className="shisi-modal-status">
                  {apStep === 'idle' ? '二维码有效期 5 分钟' : apStep === 'scanned' ? '等待 App 确认中…' : `${modalIsReg ? '注册' : '登录'}成功，跳转中…`}
                </p>
                {apStep === 'idle' && (
                  <button type="button" className="shisi-modal-cancel" onClick={closeAlipay}>取消</button>
                )}
              </motion.div>
            </div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
