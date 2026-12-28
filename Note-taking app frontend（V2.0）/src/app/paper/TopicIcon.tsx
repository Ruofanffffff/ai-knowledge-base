import type { CSSProperties } from 'react';
import paper from './chain-paper.png';
import './paper.css';
const paints = [
  { art: [39, 39, 448], color: '#55558d', light: '#b5b7e4' },
  { art: [531, 43, 438], color: '#426c7f', light: '#9bcbd9' },
  { art: [1047, 39, 455], color: '#a45641', light: '#edb299' },
  { art: [1, 481, 533], color: '#92475c', light: '#e5acba' },
  { art: [548, 534, 443], color: '#376b6b', light: '#95cbc4' },
  { art: [1029, 514, 490], color: '#5a704a', light: '#bbcd94' },
];
export const topicPaint = (i: number) =>
  ({ '--tone': paints[i].color, '--light': paints[i].light } as CSSProperties);
// One transparent 1536 × 1024 print, with a measured square view for each motif.
// Keep small items and page headings on the same original artwork.
export function TopicIcon({ id }: { id: number }) {
  const [x, y, side] = paints[id].art;
  return (
    <span aria-hidden="true" className={'topicIcon topicIcon-' + id} style={topicPaint(id)}>
      <img
        alt=""
        draggable={false}
        src={paper}
        style={{
          width: (1536 / side) * 100 + '%',
          left: (-x / side) * 100 + '%',
          top: (-y / side) * 100 + '%',
        }}
      />
    </span>
  );
}
