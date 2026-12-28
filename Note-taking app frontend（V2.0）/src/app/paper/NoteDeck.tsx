import { useEffect, useState, useRef, type CSSProperties } from 'react';
import { Bookmark, Copy, Pin, X } from 'lucide-react';
import { icons, type Card as Note } from './cards';
function blurSearch() {
  if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
}
// 思库 · Keep the reading position in the parent so opening a detail never loses a pair.
type DeckProps = {
  notes: Note[];
  front: string;
  pinned: string;
  paused: boolean;
  focus: (id: string) => void;
  anchor: (id: string) => void;
  open: (x: Note) => void;
  star: (x: Note) => void;
};
type Drag = {
  id: number;
  x: number;
  y: number;
  last: number;
  time: number;
  v: number;
  width: number;
  active: boolean;
};
export function NoteDeck({ notes, front, pinned, focus, anchor, open, star, paused }: DeckProps) {
  const pin = notes.length > 1 ? notes.find((n) => n.id === pinned) : undefined;
  const items = notes.filter((n) => n !== pin),
    count = items.length;
  const index = Math.max(
    0,
    items.findIndex((n) => n.id === front)
  );
  const at = (offset: number) => items[(index + offset + count) % count];
  const [progress, move] = useState(0);
  const drag = useRef<Drag | null>(null),
    frame = useRef(0),
    suppressed = useRef(false);

  const current = at(0),
    turn = progress < 0 ? -1 : 1,
    travel = Math.abs(progress);
  const idle = () => !frame.current && !drag.current?.active;
  const finish = (step: number) => {
    if (frame.current || drag.current?.active || count < 2) return;
    const start = performance.now(),
      from = progress,
      target = at(step);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (step) focus(target.id);
      move(0);
      return;
    }
    // A held card follows the finger; after release it sweeps past the edge and rejoins the stack.
    const duration = step ? Math.max(230, 440 - 185 * Math.abs(from)) : 220;
    const draw = (time: number) => {
      const t = Math.min(1, Math.max(0, (time - start) / duration));
      if (t < 1) {
        const ease = step ? (from === 0 ? t * t * (3 - 2 * t) : 1 - (1 - t) ** 2) : 1 - (1 - t) ** 3;
        move(from + (step - from) * ease);
        frame.current = requestAnimationFrame(draw);
      } else {
        frame.current = 0;
        if (step) focus(target.id);
        move(0);
      }
    };
    frame.current = requestAnimationFrame(draw);
  };
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        paused ||
        e.defaultPrevented ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        e.repeat ||
        (e.target instanceof Element && e.target.closest('input,textarea,[contenteditable=true]'))
      )
        return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        if (idle()) finish(e.key === 'ArrowRight' ? 1 : -1);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  function start(e: React.PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0) return;
    suppressed.current = !!frame.current;
    if (count < 2 || frame.current) return;
    drag.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      last: e.clientX,
      time: e.timeStamp,
      v: 0,
      width: e.currentTarget.getBoundingClientRect().width,
      active: false,
    };
  }
  function track(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x,
      dy = e.clientY - d.y;
    if (!d.active) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 7) return;
      suppressed.current = true;
      if (Math.abs(dy) > Math.abs(dx)) {
        drag.current = null;
        return;
      }
      d.active = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    e.stopPropagation();
    e.preventDefault();
    if (e.timeStamp > d.time) {
      d.v = 0.35 * d.v + (0.65 * (e.clientX - d.last)) / (e.timeStamp - d.time);
      d.time = e.timeStamp;
      d.last = e.clientX;
    }
    move(Math.min(0.64, Math.max(-0.64, (-dx / d.width) * 0.78)));
  }
  function release(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.active) return;
    e.preventDefault();
    if (e.currentTarget.hasPointerCapture(e.pointerId))
      e.currentTarget.releasePointerCapture(e.pointerId);
    const dx = d.x - e.clientX;
    const flick =
      e.timeStamp - d.time < 86 && Math.abs(dx) > 15 && Math.abs(d.v) > 0.43 && dx * d.v < 0;
    const flip = e.type === 'pointerup' && (Math.abs(dx) > d.width * 0.18 || flick);
    finish(flip ? Math.sign(dx) : 0);
  }
  function compareThis() {
    blurSearch();
    if (pin) {
      anchor('');
      focus(pin.id);
    } else if (count > 1) {
      anchor(current.id);
      focus(at(1).id);
    }
  }
  const left = turn === -1,
    side = pin ? 4.2 : 5.25;
  function styleFor(role: 'old' | 'next' | 'far' | 'other'): CSSProperties {
    const t = travel;
    const reveal = Math.min(1, t / 0.76);
    const end = Math.max(0, (t - 0.62) / 0.38);
    const dir = left ? -1 : 1;
    const behind = (offset: number, n: number, order: number, opacity = 1) =>
      ({
        transform:
          'translate3d(' +
          offset * side * n +
          '%, ' +
          -n * 2.45 +
          '%,0) rotate(' +
          offset * (pin ? 4 : 6.15) * n +
          'deg) scale(' +
          (1 - 0.045 * n) +
          ')',
        zIndex: order,
        opacity,
        '--haze': n,
      } as CSSProperties);
    if (role === 'next') return behind(count === 2 ? 1 : dir, 1 - reveal, 4);
    if (role === 'other') return behind(-dir, 1, 2, Math.max(0, 1 - end * 1.8));
    if (role === 'far') return behind(dir, 1, 2, Math.min(1, 2 * reveal));
    if (t > 0.62) {
      const rest = (1 - end) ** 3;
      if (count === 2) return behind(1, 1, 3, Math.min(1, end * 2));
      return {
        ...behind(-dir, 1, 3, Math.min(1, end * 3)),
        transform:
          'translate3d(' +
          -dir * (side + 94 * rest) +
          '%, -2.45%,0) rotate(' +
          -dir * ((pin ? 4 : 6.15) + 9 * rest) +
          'deg) scale(.955)',
      };
    }
    return {
      transform:
        'translate3d(' + -progress * 160 + '%,' + -t * 5 + '%,0) rotate(' + -progress * 19 + 'deg)',
      zIndex: 5,
      opacity: Math.min(1, (0.62 - t) * 6),
      '--shine': 19 + progress * 112 + '%',
    } as CSSProperties;
  }
  const read = (n: Note) => {
    if (idle()) {
      blurSearch();
      open(n);
    }
  };
  function card(n: Note, role: Parameters<typeof styleFor>[0]) {
    const Icon = icons[n.kind],
      primary = role === 'old';
    const accent = n.id.split('').reduce((s, c) => s + c.charCodeAt(0), 0) % 4;
    return (
      <article
        className={'folio ' + (n.art ? 'pictured ' : 'plainNote ') + ('tint' + accent)}
        style={styleFor(role)}
        key={n.id}
        aria-hidden={!primary}
      >
        <div className="artwork" aria-hidden="true">
          {n.art ? (
            <img
              src={n.art}
              draggable={false}
              alt=""
              onError={(e) => {
                e.currentTarget.hidden = true;
              }}
            />
          ) : (
            <>
              <span className="noteEmblem">
                <Icon size={32} />
              </span>
            </>
          )}
        </div>
        <div className="foil" />
        <div className="storyGlass">
          <div className="folioDate">
            {n.when}
            {n.pending && (
              <>
                <i />
                待整理
              </>
            )}
          </div>
          <h2>{n.title}</h2>
          <div className="folioText">{n.body}</div>
          <div className="folioBase">
            {n.tag ? <span className="folioTag"># {n.tag}</span> : <span>{n.kind + '笔记'}</span>}
          </div>
        </div>
        <div className="glassType">
          <Icon size={16} strokeWidth={2.1} />
          {n.kind === '语音' ? '语音手记' : n.kind + '笔记'}
        </div>
        {primary && (
          <>
            <button className="readNote" aria-label={'查看笔记 ' + n.title} onClick={() => read(n)} />
            <button
              className="glassSave"
              aria-label={(n.star ? '取消收藏 ' : '收藏 ') + n.title}
              aria-pressed={!!n.star}
              onClick={() => {
                if (idle()) {
                  blurSearch();
                  star(n);
                }
              }}
            >
              <Bookmark fill={n.star ? 'currentColor' : 'none'} size={20} />
            </button>
            {!pin && count > 1 && (
              <button className="pair" onClick={compareThis} aria-label="固定这张笔记并对比">
                <Copy size={16} />
                对比
              </button>
            )}
          </>
        )}
        <div className="rim" />
      </article>
    );
  }
  const neighbors = count > 2 ? [card(at(-turn), 'other')] : [];
  if (travel > 0 && count > 3) neighbors.push(card(at(2 * turn), 'far'));
  if (count > 1) neighbors.push(card(at(turn), 'next'));
  return (
    <section
      className={'deckSpace' + (pin ? ' comparing' : '')}
      aria-label={pin ? '笔记对比' : '笔记叠卡'}
    >
      {pin && (
        <section className="pinnedNote">
          <div className="compareRow">
            <span>
              <Pin size={14} fill="currentColor" />
              已固定 · {pin.when}
            </span>
            <button onClick={compareThis} aria-label="退出对比">
              退出对比
              <X size={15} />
            </button>
          </div>
          <button
            className="pinText"
            onClick={() => read(pin)}
            aria-label={'查看固定笔记 ' + pin.title}
          >
            <b>{pin.title}</b>
            <span>{pin.body}</span>
          </button>
        </section>
      )}
      <div
        className="grip"
        onPointerDown={start}
        onPointerMove={track}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={(e) => {
          // Touch initially captures the tapped child. Its handoff to the deck is not a cancellation.
          if (e.target === e.currentTarget) release(e);
        }}
        onClickCapture={(e) => {
          if ((e.detail && suppressed.current) || !idle()) {
            e.preventDefault();
            e.stopPropagation();
            suppressed.current = false;
          }
        }}
        onClick={(e) => {
          if (e.target instanceof Element && !e.target.closest('button') && count > 1) {
            const r = e.currentTarget.getBoundingClientRect(),
              offset = (e.clientX - r.left) / r.width;
            if (offset < 0.12 || offset > 0.88) finish(offset < 0.12 ? -1 : 1);
          }
        }}
      >
        <div className="cardRail">
          {neighbors}
          {card(current, 'old')}
        </div>
      </div>
      <span className="assist" aria-live="polite" aria-atomic="true">
        {current.title}，第 {index + 1} 篇，共 {count} 篇
      </span>
    </section>
  );
}
