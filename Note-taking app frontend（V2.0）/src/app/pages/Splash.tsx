import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { SHISI_S_PATH } from '../components/ShisiLogo';

const STAGES = [
  { at: 0, text: '正在载入你的笔记' },
  { at: 28, text: '正在同步最近内容' },
  { at: 62, text: '正在整理今日笔记' },
  { at: 94, text: '即将进入拾思' },
];

const SPLASH_CSS = `
  .shisi-splash {
    position: fixed; inset: 0; overflow: hidden; z-index: 1;
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "PingFang SC", "Helvetica Neue", Arial, sans-serif;
    --sp-ink: #1C1C1E; --sp-ink2: #6E6E73;
    background:
      radial-gradient(440px 330px at 76% 12%, rgba(143,143,245,.17), transparent 64%),
      radial-gradient(360px 300px at 12% 88%, rgba(255,196,148,.15), transparent 66%),
      linear-gradient(160deg, #FCFCFF 0%, #F3F0FF 48%, #EDF6FF 100%);
  }
  .shisi-splash::after {
    content: ""; position: absolute; inset: 0; z-index: 1; pointer-events: none; opacity: .22;
    background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 140 140' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.16'/%3E%3C/svg%3E");
    mix-blend-mode: soft-light;
  }
  .shisi-splash .sp-ambient { position: absolute; z-index: 0; border-radius: 50%; filter: blur(34px); pointer-events: none; }
  .shisi-splash .sp-ambient.a {
    width: 310px; height: 310px; left: -80px; top: 40px;
    background: radial-gradient(circle, rgba(120,120,245,.21), transparent 68%);
    animation: spDriftA 9.5s ease-in-out infinite alternate;
  }
  .shisi-splash .sp-ambient.b {
    width: 280px; height: 280px; right: -90px; bottom: 70px;
    background: radial-gradient(circle, rgba(255,186,132,.18), transparent 68%);
    animation: spDriftB 11.5s ease-in-out infinite alternate;
  }
  .shisi-splash .sp-ambient.c {
    width: 260px; height: 260px; right: 30px; top: 40px;
    background: radial-gradient(circle, rgba(126,200,255,.16), transparent 68%);
    animation: spDriftC 13s ease-in-out infinite alternate;
  }
  @keyframes spDriftA { from { transform: translate3d(0,0,0) scale(1); } to { transform: translate3d(26px,30px,0) scale(1.1); } }
  @keyframes spDriftB { from { transform: translate3d(0,0,0) scale(1); } to { transform: translate3d(-22px,-26px,0) scale(1.08); } }
  @keyframes spDriftC { from { transform: translate3d(0,0,0) scale(1); opacity: .75; } to { transform: translate3d(-18px,22px,0) scale(1.12); opacity: 1; } }

  .shisi-splash .sp-bubble {
    position: absolute; z-index: 1; border-radius: 50%; pointer-events: none;
    background: radial-gradient(circle at 34% 28%, rgba(255,255,255,.95), rgba(190,204,255,.22) 56%, rgba(255,255,255,0) 74%);
    border: .5px solid rgba(255,255,255,.8);
    box-shadow: 0 5px 14px rgba(91,91,214,.08);
    animation: spBubbleFloat 7s ease-in-out infinite alternate;
  }
  .shisi-splash .sp-b1 { width: 16px; height: 16px; left: 44px; top: 190px; animation-duration: 6.8s; }
  .shisi-splash .sp-b2 { width: 9px; height: 9px; right: 50px; top: 238px; animation-duration: 7.8s; animation-delay: -2s; }
  .shisi-splash .sp-b3 { width: 12px; height: 12px; left: 64px; bottom: 178px; animation-duration: 8.4s; animation-delay: -4s; }
  .shisi-splash .sp-b4 { width: 7px; height: 7px; right: 72px; bottom: 226px; animation-duration: 6.2s; animation-delay: -1s; }
  .shisi-splash .sp-b5 { width: 5px; height: 5px; left: 92px; top: 310px; animation-duration: 5.8s; animation-delay: -3s; opacity: .7; }
  @keyframes spBubbleFloat {
    0% { transform: translate3d(0,8px,0) scale(.94); opacity: .45; }
    100% { transform: translate3d(6px,-14px,0) scale(1.06); opacity: .92; }
  }

  .shisi-splash .sp-center {
    position: absolute; inset: 0; z-index: 2;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    padding-bottom: 56px; perspective: 900px;
  }
  .shisi-splash .sp-icon { position: relative; line-height: 0; }
  .shisi-splash .sp-icon::before {
    content: ""; position: absolute; inset: -18%; border-radius: 50%;
    background: radial-gradient(circle, rgba(125,125,245,.2), rgba(150,205,255,.1) 45%, transparent 70%);
    opacity: 0; filter: blur(10px); pointer-events: none;
  }
  .shisi-splash .sp-logo-stage {
    position: relative; width: 126px; height: 126px; display: grid; place-items: center;
    animation: spStageFloat 4.8s ease-in-out 1.5s infinite;
  }
  @keyframes spStageFloat {
    0%, 100% { transform: translateY(0); }
    50% { transform: translateY(-5px); }
  }

  .shisi-splash .sp-word {
    display: flex; gap: .14em; justify-content: center;
    margin-top: 20px; font-size: 31px; font-weight: 680; color: var(--sp-ink); line-height: 1.1;
  }
  .shisi-splash .sp-word span { display: inline-block; opacity: 0; }
  .shisi-splash .sp-tag { margin-top: 8px; font-size: 12.5px; letter-spacing: .045em; color: var(--sp-ink2); font-weight: 500; opacity: 0; }

  .shisi-splash .sp-bottom {
    position: absolute; left: 0; right: 0; bottom: 0; z-index: 2; padding: 0 30px 132px;
    display: flex; flex-direction: column; align-items: center;
  }
  .shisi-splash .sp-progress { width: 132px; opacity: 0; }
  .shisi-splash .sp-bar-track {
    height: 3px; border-radius: 999px; overflow: hidden;
    background: rgba(28,28,30,.09);
  }
  .shisi-splash .sp-bar-fill {
    height: 100%; width: 0%; border-radius: 999px;
    background: #5B5BD6;
  }
  .shisi-splash .sp-caption {
    margin-top: 12px; display: flex; align-items: baseline; justify-content: center; gap: 6px;
    font-size: 11px; line-height: 1; letter-spacing: .04em; color: #7B7B90; font-weight: 500;
    opacity: 0; white-space: nowrap;
  }
  .shisi-splash .sp-cap-text { display: inline-block; transition: opacity .16s ease, transform .18s ease; }
  .shisi-splash .sp-cap-text.is-swapping { opacity: 0; transform: translateY(3px); }
  .shisi-splash .sp-cap-pct { font-variant-numeric: tabular-nums; color: #A2A2B5; min-width: 25px; text-align: left; }

  .shisi-splash .sp-app-icon {
    position: relative; flex-shrink: 0; display: grid; place-items: center;
    border-radius: 27%; overflow: hidden; isolation: isolate; line-height: 0;
    background: linear-gradient(152deg, #FDFCFF 0%, #F1EEFF 54%, #E9F4FF 100%);
    box-shadow: inset 0 1px 0 rgba(255,255,255,.96), inset 0 0 0 1px rgba(91,91,214,.09), 0 12px 28px -14px rgba(91,91,214,.34);
  }
  .shisi-splash .sp-app-icon::before {
    content: ""; position: absolute; inset: 0; z-index: 1;
    background:
      radial-gradient(82% 62% at 20% 0%, rgba(255,255,255,.9), transparent 62%),
      radial-gradient(70% 55% at 88% 98%, rgba(160,205,255,.22), transparent 66%);
  }
  .shisi-splash .sp-app-icon .sheen {
    position: absolute; top: -35%; left: -90%; width: 56%; height: 170%; z-index: 4;
    background: linear-gradient(100deg, transparent 0%, rgba(255,255,255,.64) 48%, transparent 100%);
    transform: rotate(18deg); opacity: 0; pointer-events: none;
  }
  .shisi-splash .sp-app-icon svg { width: 100%; height: 100%; display: block; position: relative; z-index: 2; overflow: visible; }

  .shisi-splash .g-s, .shisi-splash .g-dot { transform-box: fill-box; transform-origin: center; }
  .shisi-splash .g-s { stroke-dasharray: 1; stroke-dashoffset: 1; opacity: 0; }
  .shisi-splash .g-dot { opacity: 0; }
  .shisi-splash .g-comet { filter: drop-shadow(0 0 4px rgba(232,162,61,.85)); }
  .shisi-splash .sp-icon { opacity: 0; }

  .shisi-splash.is-playing .sp-icon { animation: spLogoIn .95s cubic-bezier(.16,1.02,.3,1) .04s both; }
  .shisi-splash.is-playing .sp-icon::before { animation: spHaloIn 1.4s ease .3s both; }
  .shisi-splash.is-playing .g-s { animation: spSDraw 1.02s cubic-bezier(.35,.75,.25,1) .18s both; }
  .shisi-splash.is-playing .g-dot { animation: spDotPop .64s cubic-bezier(.2,1.5,.4,1) .82s both; }
  .shisi-splash.is-playing .sp-app-icon .sheen { animation: spSheenSweep 1.15s ease .72s both; }
  .shisi-splash.is-playing .sp-word span:nth-child(1) { animation: spCharIn .9s cubic-bezier(.16,1,.3,1) .58s both; }
  .shisi-splash.is-playing .sp-word span:nth-child(2) { animation: spCharIn .9s cubic-bezier(.16,1,.3,1) .67s both; }
  .shisi-splash.is-playing .sp-tag { animation: spSoftUp .85s cubic-bezier(.16,1,.3,1) .86s both; }
  .shisi-splash.is-playing .sp-progress { animation: spBarIn .7s cubic-bezier(.16,1,.3,1) .78s both; }
  .shisi-splash.is-playing .sp-bar-fill { animation: spBarFill 2.05s cubic-bezier(.35,.15,.25,1) .85s both; }
  .shisi-splash.is-playing .sp-caption { animation: spSoftUp .85s cubic-bezier(.16,1,.3,1) .86s both; }

  @keyframes spLogoIn {
    0% { opacity: 0; transform: translateY(20px) scale(.78) rotateX(16deg) rotateZ(-4deg); filter: blur(8px); }
    58% { opacity: 1; transform: translateY(-3px) scale(1.025) rotateX(-2deg) rotateZ(.5deg); filter: blur(0); }
    100% { opacity: 1; transform: translateY(0) scale(1) rotateX(0) rotateZ(0); filter: blur(0); }
  }
  @keyframes spHaloIn { 0% { opacity: 0; transform: scale(.7); } 60% { opacity: .7; } 100% { opacity: .55; transform: scale(1); } }
  @keyframes spSDraw { 0% { stroke-dashoffset: 1; opacity: 0; } 12% { opacity: 1; } 100% { stroke-dashoffset: 0; opacity: 1; } }
  @keyframes spDotPop { 0% { opacity: 0; transform: scale(0) translateY(-7px); } 70% { opacity: 1; transform: scale(1.2); } 100% { opacity: 1; transform: scale(1) translateY(0); } }
  @keyframes spCharIn {
    0% { opacity: 0; transform: translateY(16px) scale(.94); filter: blur(5px); }
    100% { opacity: 1; transform: translateY(0) scale(1); filter: blur(0); }
  }
  @keyframes spSoftUp { 0% { opacity: 0; transform: translateY(9px); } 100% { opacity: 1; transform: translateY(0); } }
  @keyframes spBarIn {
    0% { opacity: 0; transform: translateY(8px); }
    100% { opacity: 1; transform: translateY(0); }
  }
  @keyframes spBarFill {
    0% { width: 0%; }
    100% { width: 100%; }
  }
  @keyframes spSheenSweep {
    0% { left: -90%; opacity: 0; }
    25% { opacity: .9; }
    100% { left: 150%; opacity: 0; }
  }
`;

export function Splash() {
  const navigate = useNavigate();
  const [playing, setPlaying] = useState(false);
  const capTextRef = useRef<HTMLSpanElement>(null);
  const capPctRef = useRef<HTMLSpanElement>(null);
  const cometMotionRef = useRef<SVGAnimateElement>(null);
  const cometMoveRef = useRef<SVGAnimateMotionElement>(null);

  useEffect(() => {
    let rafId = 0;
    let capSwapTimer = 0;
    let capStage = 0;
    let capStart = 0;

    const runCaption = (now: number) => {
      const progress = Math.max(0, Math.min(1, (now - capStart - 850) / 2050));
      const pct = progress * 100;
      if (capPctRef.current) capPctRef.current.textContent = Math.round(pct) + '%';
      let idx = 0;
      for (let i = 0; i < STAGES.length; i++) if (pct >= STAGES[i].at) idx = i;
      if (idx !== capStage) {
        capStage = idx;
        const el = capTextRef.current;
        if (el) {
          el.classList.add('is-swapping');
          window.clearTimeout(capSwapTimer);
          capSwapTimer = window.setTimeout(() => {
            el.textContent = STAGES[capStage].text;
            el.classList.remove('is-swapping');
          }, 150);
        }
      }
      if (progress < 1) rafId = requestAnimationFrame(runCaption);
    };

    const startTimer = window.setTimeout(() => {
      setPlaying(true);
      capStart = performance.now();
      rafId = requestAnimationFrame(runCaption);
      window.setTimeout(() => {
        cometMotionRef.current?.beginElement?.();
        cometMoveRef.current?.beginElement?.();
      }, 180);
    }, 100);

    const navTimer = window.setTimeout(() => {
      navigate('/home');
    }, 3200);

    return () => {
      window.clearTimeout(startTimer);
      window.clearTimeout(navTimer);
      window.clearTimeout(capSwapTimer);
      cancelAnimationFrame(rafId);
    };
  }, [navigate]);

  return (
    <div className={`shisi-splash${playing ? ' is-playing' : ''}`}>
      <style>{SPLASH_CSS}</style>

      <div className="sp-ambient a" />
      <div className="sp-ambient b" />
      <div className="sp-ambient c" />
      <i className="sp-bubble sp-b1" />
      <i className="sp-bubble sp-b2" />
      <i className="sp-bubble sp-b3" />
      <i className="sp-bubble sp-b4" />
      <i className="sp-bubble sp-b5" />

      <div className="sp-center">
        <div className="sp-icon">
          <div className="sp-logo-stage">
            <div className="sp-app-icon" style={{ width: 104, height: 104 }}>
              <span className="sheen" />
              <svg viewBox="0 0 120 120" aria-hidden="true">
                <defs>
                  <linearGradient id="sGradSplash" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#5B5BD6" />
                    <stop offset=".55" stopColor="#7577F2" />
                    <stop offset="1" stopColor="#63B3FF" />
                  </linearGradient>
                </defs>
                <path
                  className="g-s"
                  pathLength={1}
                  fill="none"
                  stroke="url(#sGradSplash)"
                  strokeWidth="7.8"
                  strokeLinecap="round"
                  d={SHISI_S_PATH}
                />
                <circle className="g-comet" r="4.2" fill="#E8A23D" opacity="0">
                  <animate
                    ref={cometMotionRef}
                    attributeName="opacity"
                    values="0;1;1;0"
                    keyTimes="0;0.08;0.84;1"
                    dur="1.02s"
                    begin="indefinite"
                    fill="freeze"
                  />
                  <animateMotion
                    ref={cometMoveRef}
                    dur="1.02s"
                    begin="indefinite"
                    fill="freeze"
                    path={SHISI_S_PATH}
                    rotate="0"
                  />
                </circle>
                <circle className="g-dot" cx="87" cy="27" r="4.8" fill="#E8A23D" />
              </svg>
            </div>
          </div>
        </div>
        <div className="sp-word" aria-label="拾思">
          <span>拾</span>
          <span>思</span>
        </div>
        <div className="sp-tag">先记下来，晚点再整理</div>
      </div>

      <div className="sp-bottom">
        <div className="sp-progress" role="progressbar" aria-label="加载中" aria-valuemin={0} aria-valuemax={100}>
          <div className="sp-bar-track">
            <div className="sp-bar-fill" />
          </div>
        </div>
        <div className="sp-caption" aria-live="polite">
          <span className="sp-cap-text" ref={capTextRef}>{STAGES[0].text}</span>
          <span className="sp-cap-pct" ref={capPctRef}>0%</span>
        </div>
      </div>
    </div>
  );
}
