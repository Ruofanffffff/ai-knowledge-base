import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router';
import { motion } from 'motion/react';
import { getUnreadCount } from '../services/messageStore';
import { isWikiEnabled } from '../utils/featureFlags';

const ACTIVE_COLOR = 'var(--dt-nav-active-color)';
const INACTIVE_COLOR = 'var(--dt-nav-inactive-color)';
const ACTIVE_BG = 'var(--dt-nav-active-bg)';
const ACCENT_FILL = 'rgba(91,91,214,0.14)';

function HiBrainIcon({ active }: { active: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
      <path
        d="M11 2C8.5 2 6.5 3.5 5.5 5.5C4 5.7 2.5 6.9 2.5 8.5C2.5 9.5 3 10.3 3.8 10.8C3.5 11.3 3.3 11.8 3.3 12.5C3.3 14.5 4.9 16 6.8 16H7V17.5C7 18.3 7.7 19 8.5 19H13.5C14.3 19 15 18.3 15 17.5V16H15.2C17.1 16 18.7 14.5 18.7 12.5C18.7 11.8 18.5 11.3 18.2 10.8C19 10.3 19.5 9.5 19.5 8.5C19.5 6.9 18 5.7 16.5 5.5C15.5 3.5 13.5 2 11 2Z"
        fill={active ? ACTIVE_COLOR : 'none'}
        stroke={active ? ACTIVE_COLOR : INACTIVE_COLOR}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="8.5" cy="10" r="1" fill={active ? 'white' : INACTIVE_COLOR} />
      <circle cx="11" cy="9" r="1" fill={active ? 'white' : INACTIVE_COLOR} />
      <circle cx="13.5" cy="10" r="1" fill={active ? 'white' : INACTIVE_COLOR} />
    </svg>
  );
}

function SiKuIcon({ active }: { active: boolean }) {
  const c = active ? ACTIVE_COLOR : INACTIVE_COLOR;
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
      <rect x="3" y="4" width="5" height="14" rx="1.5" fill={active ? ACCENT_FILL : 'none'} stroke={c} strokeWidth="1.5" />
      <rect x="9" y="4" width="5" height="14" rx="1.5" fill={active ? ACCENT_FILL : 'none'} stroke={c} strokeWidth="1.5" />
      <rect x="15" y="4" width="4" height="14" rx="1.5" fill={active ? ACCENT_FILL : 'none'} stroke={c} strokeWidth="1.5" />
    </svg>
  );
}

function SiChainIcon({ active }: { active: boolean }) {
  const c = active ? ACTIVE_COLOR : INACTIVE_COLOR;
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
      <path
        d="M5 4.5C5 3.7 5.7 3 6.5 3H16.5C17.3 3 18 3.7 18 4.5V18.2C18 18.6 17.6 19 17.2 19H6.8C6 19 5.4 18.5 5.1 17.8C5 17.6 5 17.3 5 17V4.5Z"
        fill={active ? ACCENT_FILL : 'none'}
        stroke={c}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M8 7H15" stroke={c} strokeWidth="1.4" strokeLinecap="round" />
      <path d="M8 10H15" stroke={c} strokeWidth="1.4" strokeLinecap="round" />
      <path d="M8 13H12.5" stroke={c} strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

function SiCircleIcon({ active }: { active: boolean }) {
  const c = active ? ACTIVE_COLOR : INACTIVE_COLOR;
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
      <circle cx="11" cy="8" r="3" fill={active ? ACCENT_FILL : 'none'} stroke={c} strokeWidth="1.5" />
      <circle cx="5" cy="14" r="2.5" fill={active ? ACCENT_FILL : 'none'} stroke={c} strokeWidth="1.5" />
      <circle cx="17" cy="14" r="2.5" fill={active ? ACCENT_FILL : 'none'} stroke={c} strokeWidth="1.5" />
      <path d="M8 17.5C8.5 16 9.7 15 11 15C12.3 15 13.5 16 14 17.5" stroke={c} strokeWidth="1.5" strokeLinecap="round" />
      <path d="M2.5 19C3 17.5 3.8 16.5 5 16.5" stroke={c} strokeWidth="1.3" strokeLinecap="round" />
      <path d="M19.5 19C19 17.5 18.2 16.5 17 16.5" stroke={c} strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

function ProfileIcon({ active }: { active: boolean }) {
  const c = active ? ACTIVE_COLOR : INACTIVE_COLOR;
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
      <circle cx="11" cy="8" r="3.5" fill={active ? ACCENT_FILL : 'none'} stroke={c} strokeWidth="1.5" />
      <path d="M4 19C4 15.7 7.1 13 11 13C14.9 13 18 15.7 18 19" stroke={c} strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

const NAV_ITEMS = [
  { path: '/home', label: '拾思', Icon: HiBrainIcon },
  { path: '/siku', label: '思库', Icon: SiKuIcon },
  { path: '/wiki', label: '思链', Icon: SiChainIcon },
  { path: '/profile', label: '我的', Icon: ProfileIcon },
];

export function BottomNav() {
  const navigate = useNavigate();
  const location = useLocation();
  const [unread, setUnread] = useState(0);
  const [showSiCircle, setShowSiCircle] = useState(false);

  useEffect(() => {
    const update = () => setUnread(getUnreadCount());
    update();
    window.addEventListener('hibrain_dm_update', update);
    return () => window.removeEventListener('hibrain_dm_update', update);
  }, []);

  useEffect(() => {
    const read = () => {
      try {
        const v = localStorage.getItem('shisi_nav_show_sicircle');
        setShowSiCircle(v === '1');
      } catch {
        setShowSiCircle(false);
      }
    };
    read();
    const onCustom = () => read();
    window.addEventListener('shisi_nav_update', onCustom as any);
    window.addEventListener('storage', onCustom as any);
    return () => {
      window.removeEventListener('shisi_nav_update', onCustom as any);
      window.removeEventListener('storage', onCustom as any);
    };
  }, []);

  const isActive = (path: string) => {
    if (path === '/siku') return location.pathname.startsWith('/siku');
    if (path === '/wiki') return location.pathname.startsWith('/wiki') || location.pathname === '/sichain';
    return location.pathname === path;
  };

  const wikiEnabled = isWikiEnabled();
  const insertAt = (() => {
    const after = wikiEnabled ? '/wiki' : '/siku';
    const idx = NAV_ITEMS.findIndex(i => i.path === after);
    return idx >= 0 ? idx + 1 : 2;
  })();

  const items = showSiCircle
    ? [...NAV_ITEMS.slice(0, insertAt), { path: '/sicircle', label: '思圈', Icon: SiCircleIcon }, ...NAV_ITEMS.slice(insertAt)]
    : NAV_ITEMS;

  const renderItem = ({ path, label, Icon }: { path: string; label: string; Icon: any }) => {
    const active = isActive(path);
    const isProfile = path === '/profile';

    return (
      <div key={path} className="flex flex-1 items-center justify-center">
        <button
          onClick={() => navigate(path === '/wiki' && !wikiEnabled ? '/sichain' : path)}
          className="relative flex flex-col items-center justify-center gap-0.5"
          style={{
            flex: 1,
            height: '100%',
            border: 'none',
            background: 'transparent',
            paddingTop: 7,
            paddingBottom: 7,
            borderRadius: 999,
            WebkitTapHighlightColor: 'transparent',
          }}
        >
          {active && (
            <motion.div
              layoutId="dt-nav-active"
              className="absolute"
              style={{
                top: 0,
                bottom: 0,
                left: 0,
                right: 0,
                background: ACTIVE_BG,
                borderRadius: 999,
              }}
              transition={{ type: 'spring', damping: 30, stiffness: 420 }}
            />
          )}
          <div className="relative z-10">
            <Icon active={active} />
            {isProfile && unread > 0 && (
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 650, damping: 18 }}
                className="absolute -top-1 -right-2 min-w-5 h-5 rounded-full flex items-center justify-center px-1"
                style={{ background: '#F59E0B', border: '2px solid var(--dt-nav-badge-border)' }}
              >
                <span style={{ color: 'white', fontSize: '10px', fontWeight: 800, lineHeight: 1 }}>
                  {unread > 99 ? '99+' : unread}
                </span>
              </motion.div>
            )}
          </div>
          <span
            className="relative z-10"
            style={{
              fontSize: 10,
              fontWeight: active ? 600 : 500,
              color: active ? ACTIVE_COLOR : INACTIVE_COLOR,
            }}
          >
            {label}
          </span>
        </button>
      </div>
    );
  };

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50" style={{ pointerEvents: 'none' }}>
      <div
        aria-hidden
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: 110,
          zIndex: 0,
          pointerEvents: 'none',
          WebkitBackdropFilter: 'blur(20px) saturate(170%)',
          backdropFilter: 'blur(20px) saturate(170%)',
          WebkitMaskImage: 'linear-gradient(to top, #000 0%, #000 44%, transparent 100%)',
          maskImage: 'linear-gradient(to top, #000 0%, #000 44%, transparent 100%)',
          background: 'linear-gradient(to top, var(--dt-nav-fade) 0%, transparent 100%)',
        }}
      />
      <div
        style={{
          position: 'relative',
          zIndex: 1,
          padding: '0 14px',
          paddingBottom: 'max(env(safe-area-inset-bottom), 10px)',
          pointerEvents: 'none',
        }}
      >
        <div className="mx-auto" style={{ maxWidth: 560 }}>
          <div
            style={{
              height: 62,
              borderRadius: 999,
              background: 'var(--dt-nav-bg)',
              border: '0.5px solid var(--dt-nav-border)',
              boxShadow: 'var(--dt-nav-shadow)',
              backdropFilter: 'blur(26px) saturate(180%)',
              WebkitBackdropFilter: 'blur(26px) saturate(180%)',
              pointerEvents: 'auto',
            }}
          >
            <div className="flex items-center h-full px-1.5">{items.map(renderItem)}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
