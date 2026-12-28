import { TopicIcon, topicPaint } from './TopicIcon';
import { shared, type Topic } from './topics';
const sites = [
  [50, 43],
  [24, 16],
  [75, 15],
  [84, 56],
  [51, 79],
  [15, 55],
];
// Each line ends a little outside the drawing, including the transparent parts.
const linkMask = (count: number) =>
  sites
    .slice(0, count)
    .map(([x, y], i) => {
      const size = i ? 'var(--motif)' : 'var(--focus-motif)';
      return (
        'radial-gradient(circle at ' +
        x +
        '% ' +
        y +
        '%,transparent calc(' +
        size +
        ' * .42),black calc(' +
        size +
        ' * .53))'
      );
    })
    .join(',');
// Arc control points in the 100 × 100 viewBox. The outside edges leave
// extra space below the upper slots, even on the shortest layout.
const outerCurves: Record<number, string> = {
  12: 'Q49 9',
  13: 'Q64 23',
  14: 'C55 28 15 51',
  15: 'Q0 26',
  23: 'Q99 25',
  24: 'C44 27 87 51',
  25: 'Q35 24',
  34: 'Q67 69',
  35: 'Q50 79',
  45: 'Q32 68',
};
function arc(from: number, to: number) {
  const [x, y] = sites[from],
    [u, v] = sites[to];
  const start = 'M' + x + ' ' + y + ' ';
  const bend = [0, 6, -7, 3, 27, -4][to];
  const via = from
    ? outerCurves[10 * from + to]
    : 'Q' + ((x + u) / 2 + bend) + ' ' + ((y + v) / 2 + [0, -5, -5, -6, -2, -5][to]);
  return start + via + ' ' + u + ' ' + v;
}
export function Graph({
  order,
  pick,
  open,
}: {
  order: Topic[];
  pick: (topic: Topic) => void;
  open: () => void;
}) {
  const focus = order[0];
  const mask = linkMask(order.length);
  const edges = order
    .flatMap((a, from) =>
      order.flatMap((b, to) => {
        if (from >= to) return [];
        const count = shared(a, b).length;
        return count ? [{ from, to, count }] : [];
      })
    )
    .reverse();
  return (
    <div
      className="cosmos"
      role="group"
      aria-label="知识图谱，连线表示共同来源"
      style={topicPaint(focus.icon)}
    >
      <svg
        className="paths"
        style={{ maskImage: mask, WebkitMaskImage: mask }}
        aria-hidden="true"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
      >
        <g key={JSON.stringify(order.map((t) => t.slug))} className="routes">
          {edges.map(({ from, to, count }) => {
            const d = arc(from, to);
            return (
              <g key={from + '-' + to} className={from === 0 ? 'directLink' : 'indirectLink'}>
                <path
                  d={d}
                  className="filament"
                  vectorEffect="non-scaling-stroke"
                  strokeWidth={from ? 1.1 : count > 1 ? 2 : 1.55}
                />
                {!from && (
                  <path
                    d={d}
                    className="flowLine"
                    pathLength="100"
                    strokeWidth="1.34"
                    strokeLinecap="round"
                  />
                )}
              </g>
            );
          })}
        </g>
      </svg>
      {order.map((t, i) => {
        const [x, y] = sites[i];
        return (
          <button
            key={t.slug}
            aria-label={(i ? '选中 ' : '打开知识页 ') + t.title}
            aria-pressed={!i}
            className={'node ' + (!i ? 'chosen' : shared(t, focus).length ? 'near' : 'far')}
            style={{ left: x + '%', top: y + '%', ...topicPaint(t.icon) }}
            onClick={() => (i ? pick(t) : open())}
          >
            <TopicIcon id={t.icon} />
            <b>{t.title}</b>
          </button>
        );
      })}
    </div>
  );
}
