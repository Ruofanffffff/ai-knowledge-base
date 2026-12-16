import { useEffect, useRef } from 'react';

// Each filament runs around a twisted torus. Its depth changes the radius,
// highlights, and apparent width. The envelope is simulated and never uses audio input.
export function LightRing({
  live = false,
  paused = false,
  still = false,
  night = false,
}: {
  live?: boolean;
  paused?: boolean;
  still?: boolean;
  night?: boolean;
}) {
  const surface = useRef<HTMLCanvasElement>(null);
  const time = useRef(0.45);
  useEffect(() => {
    const el = surface.current!,
      ctx = el.getContext('2d')!;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const tau = 2 * Math.PI,
      { sin, cos, pow } = Math;
    const pixel = Math.min(2, Math.max(1.5, window.devicePixelRatio));
    el.width = Math.round(394 * pixel);
    el.height = Math.round(326 * pixel);
    ctx.setTransform(pixel, 0, 0, pixel, 197 * pixel, 163 * pixel);

    let token = 0,
      previous = 0;
    let seed = 1325;
    const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const dust = Array.from({ length: 190 }, () => [
      rng() * tau,
      87 + 80 * rng(),
      rng() * 1.15 + 0.23,
      rng() * tau,
    ]);
    function light(x: number, y: number, r: number, c: string, a: number) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, c);
      g.addColorStop(1, c + '00');
      ctx.fillStyle = g;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, tau);
      ctx.fill();
    }
    const circle = (x: number, y: number, r: number, col: string, opacity: number) => {
      ctx.fillStyle = col;
      ctx.globalAlpha = opacity;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, tau);
      ctx.fill();
    };
    function draw(now: number) {
      const freeze = still || media.matches || paused;
      if (!freeze) token = requestAnimationFrame(draw);
      if (previous && now - previous < (live ? 19 : 26)) return;
      if (previous && !freeze) time.current += Math.min((now - previous) / 1000, 0.065) * (live ? 1.4 : 1);
      previous = now;
      const t = time.current;
      const e = live && !paused ? 0.48 + 0.23 * sin(t * 6) + 0.15 * cos(t * 11) + 0.14 * sin(t * 19) : 0;
      ctx.clearRect(-198, -164, 396, 328);
      ctx.save();
      const scale = 0.99 + 0.013 * sin(t * 1.9) + 0.065 * e;
      ctx.scale(scale, scale);
      light(-53, -8, 151, '#57eaff', night ? 0.45 : 0.29);
      light(63, 22, 148, '#a56bff', night ? 0.42 : 0.31);
      light(0, 0, 110, night ? '#202044' : '#fafbff', 0.99);
      // The satellites pass behind the far surface and in front of the near one.
      function orbit(front: boolean) {
        ctx.save();
        ctx.rotate(-0.355 + 0.065 * sin(0.55 * t));
        for (let j = 0; j < 2; j++) {
          let r = 180 - 8 * j,
            h = 39 + 11 * j + 7 * sin(t * 0.74);
          ctx.globalAlpha = front ? 0.78 : 0.42;
          ctx.strokeStyle = front ? (night ? '#93deff' : '#747eff') : '#a092ff';
          ctx.lineWidth = j ? 0.5 : 0.92;
          ctx.beginPath();
          ctx.ellipse(0, 0, r, h, 0, front ? 0 : Math.PI, front ? Math.PI : tau);
          ctx.stroke();
          const a = t * (0.63 + j * 0.22) + j * 2.8 + 0.38;
          if (sin(a) > 0 === front) {
            let x = r * cos(a),
              y = h * sin(a);
            for (let k = 18; k > 0; k--)
              circle(
                r * cos(a - 0.012 * k),
                h * sin(a - 0.012 * k),
                1.8 - k * 0.08,
                j ? '#6858ff' : '#50ccff',
                0.7 - k * 0.033
              );
            light(x, y, 13, '#80ddff', 1);
            circle(x, y, 4.3, '#6462f8', 1);
            circle(x - 1, y - 1, 2.6, '#fcffff', 1);
          }
        }
        ctx.restore();
      }
      orbit(false);
      for (const [a, r, z, k] of dust) {
        const angle = a + t * (0.07 + z * 0.035),
          rad = r + sin(t + k) * 6 + e * 10;
        circle(
          cos(angle) * rad,
          sin(angle) * rad * 0.92,
          z,
          night ? '#eafaff' : k > 3 ? '#536cff' : '#aa7eff',
          0.54 + 0.38 * cos(2 * t + k)
        );
      }
      ctx.rotate(-0.32 + 0.12 * sin(t * 0.9));
      const gradient = (turn: number, stops: string[]) => {
        const g = ctx.createLinearGradient(
          -128 * cos(turn),
          -128 * sin(turn),
          128 * cos(turn),
          128 * sin(turn)
        );
        stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
        return g;
      };
      const tilt = 0.42 * sin(t * 0.65);
      const pigments = [
        gradient(tilt - 0.27, ['#02afff', '#0878ff', '#4554ff', '#8551ff', '#ed54dd', '#ff9ca5']),
        gradient(tilt + 0.58, ['#40fffa', '#58b5ff', '#4752ff', '#7647ff', '#bf74fc', '#ff8fdc']),
        gradient(tilt - 1.18, ['#3f42fb', '#646bff', '#22cfff', '#9d7cff', '#ff82e3', '#ffca97']),
        gradient(tilt + 0.31, ['#17d8fb', '#03a2ff', '#5e51fd', '#6350ff', '#cf51fa', '#ff87b1']),
      ];
      const count = 196;
      const pts = Array.from({ length: count }, (_, i) => {
        const a = (i * tau) / count,
          phase = 3 * a - 0.83 * t;
        const bend = sin(phase) * 0.7 + cos(2 * a + t * 0.94) * 0.38;
        const r = 99 + 6 * bend + 3 * sin(5 * a + t) + e * 7 * cos(6 * a - 4 * t);
        const u = 1.5 * a + t * 0.76 + 0.4 * sin(phase);
        return {
          x: cos(a),
          y: sin(a),
          r,
          c: cos(u),
          s: sin(u),
          wave: sin(phase + t * 0.27),
          v: cos(4 * a + t * 0.83),
          flutter: e * 4 * sin(a * 13 + t * 5),
          z: sin(2 * a + t * 0.93),
        };
      });
      ctx.lineJoin = 'round';
      // Closed strands with rotating folds, phased layers reveal the inner ribbon.
      for (let layer = 0; layer < 3; layer++) {
        const m = layer === 0 ? 78 : layer === 1 ? 44 : 34;
        for (let j = 0; j < m; j++) {
          const u = j / (m - 1),
            h = u * 2 - 1,
            phase = layer * 1.7;
          const f = cos(phase),
            g = sin(phase);
          ctx.beginPath();
          for (let i = 0; i <= count; i++) {
            const p = pts[i % count];
            let w = p.c * f + p.s * g;
            const ribbon =
              layer === 0
                ? (p.wave * 0.46 + p.z * 0.23 + 1) * 20 * h
                : layer === 1
                ? (19 * h + 13) * w * w + 9 * p.v
                : (12 * h - 20) * w * w - 7 * p.wave;
            const r = p.r + ribbon + p.flutter + 6 * sin(h * 2 + t * 0.68 + layer) * p.z;
            const x = r * p.x * (1 + 0.048 * p.z) + h * 3 * p.y;
            const y = r * p.y * (0.964 + 0.036 * p.v) - 5 * p.z + h * 5 * p.x;
            if (i) ctx.lineTo(x, y);
            else ctx.moveTo(x, y);
          }
          ctx.closePath();
          const streak = pow(0.5 + 0.5 * cos(u * 21 + t + layer), 7);
          ctx.globalAlpha = (layer === 0 ? 0.63 : layer === 1 ? 0.48 : 0.44) - 0.1 * streak;
          ctx.lineWidth = layer === 0 ? 1.28 : 0.85;
          ctx.strokeStyle = pigments[layer];
          ctx.stroke();
          if (j % 4 === 0 || streak > 0.5 || j === m - 1) {
            ctx.strokeStyle = night ? '#cdfbff' : '#ffffff';
            ctx.globalAlpha = 0.25 + 0.55 * streak;
            ctx.lineWidth = streak > 0.6 ? 1 : 0.45;
            ctx.stroke();
          }
        }
      }
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) {
        const point = pts[Math.floor((((0.32 + i * 1.047 + t * 0.46) % tau) / tau) * count)];
        light(point.x * point.r, point.y * point.r, i % 2 ? 31 : 41, i % 2 ? '#68e6ff' : '#ffb1ed', 0.63);
      }
      ctx.globalCompositeOperation = 'source-over';
      for (let j = 0; j < 9; j++) {
        const a = t * 0.3 + j * 2.39996,
          rad = 134 + 9 * sin(t + j);
        const x = cos(a) * rad,
          y = sin(a) * rad * 0.96;
        const k = ctx.createRadialGradient(x - 1.6, y - 2, 0, x, y, 6);
        k.addColorStop(0, '#fff');
        k.addColorStop(0.32, j % 2 ? '#a5feff' : '#ffcfff');
        k.addColorStop(1, j % 2 ? '#2453ff' : '#7b41fa');
        ctx.fillStyle = k;
        ctx.globalAlpha = 0.94;
        ctx.beginPath();
        ctx.arc(x, y, 2.4 + 2.1 * (1 + sin(j * 5)) * 0.7, 0, tau);
        ctx.fill();
      }
      ctx.restore();
      ctx.save();
      ctx.scale(scale, scale);
      orbit(true);
      ctx.restore();
    }
    function resetMotion() {
      cancelAnimationFrame(token);
      previous = 0;
      draw(performance.now());
    }
    media.addEventListener('change', resetMotion);
    resetMotion();
    return () => {
      cancelAnimationFrame(token);
      media.removeEventListener('change', resetMotion);
    };
  }, [live, paused, still, night]);
  return <canvas width={788} height={652} ref={surface} aria-hidden="true" />;
}
