import type { Visual as V } from '../../engine/types';

const C = { ink: 'var(--ink)', line: 'var(--line)', a: 'var(--primary)', b: 'var(--accent)', muted: 'var(--muted)', soft: 'var(--primary-soft)' };

export function Visual({ v }: { v: V }) {
  switch (v.kind) {
    case 'bars':
      return <Bars v={v} />;
    case 'fractionStrip': {
      const w = 320;
      const part = w / v.den;
      return (
        <svg viewBox={`0 0 ${w + 4} 54`} width={w + 4} role="img" aria-label={`A strip cut into ${v.den} equal parts, ${v.num} shaded`}>
          {Array.from({ length: v.den }, (_, i) => (
            <rect key={i} x={2 + i * part} y={2} width={part} height={50} fill={i < v.num ? C.a : 'var(--surface)'} stroke={C.ink} strokeWidth={2} />
          ))}
        </svg>
      );
    }
    case 'rect': {
      const scale = Math.min(260 / v.w, 140 / v.h);
      const W = v.w * scale;
      const H = v.h * scale;
      return (
        <svg viewBox={`0 0 ${W + 90} ${H + 50}`} width={Math.min(360, W + 90)} role="img" aria-label={`Rectangle ${v.w} by ${v.h} ${v.unit}`}>
          <rect x={50} y={10} width={W} height={H} fill={C.soft} stroke={C.ink} strokeWidth={2} />
          <text x={50 + W / 2} y={H + 36} textAnchor="middle" fill={C.ink} fontSize={16} fontWeight={700}>{v.w} {v.unit}</text>
          <text x={42} y={10 + H / 2} textAnchor="end" dominantBaseline="middle" fill={C.ink} fontSize={16} fontWeight={700}>{v.h} {v.unit}</text>
        </svg>
      );
    }
    case 'composite': {
      const maxX = Math.max(...v.rects.map((r) => r.x + r.w));
      const maxY = Math.max(...v.rects.map((r) => r.y + r.h));
      const s = Math.min(280 / maxX, 170 / maxY);
      return (
        <svg viewBox={`0 0 ${maxX * s + 20} ${maxY * s + 20}`} width={Math.min(320, maxX * s + 20)} role="img" aria-label="Floor plan">
          {v.rects.map((r, i) => (
            <g key={i}>
              <rect x={10 + r.x * s} y={10 + r.y * s} width={r.w * s} height={r.h * s} fill={i === 0 ? C.soft : v.labels[i]?.startsWith('cut') ? 'var(--bad-soft)' : 'var(--accent-soft)'} stroke={C.ink} strokeWidth={2} strokeDasharray={v.labels[i]?.startsWith('cut') ? '6 4' : undefined} />
              <text x={10 + (r.x + r.w / 2) * s} y={10 + (r.y + r.h / 2) * s} textAnchor="middle" dominantBaseline="middle" fontSize={14} fontWeight={700} fill={C.ink}>{v.labels[i]}</text>
            </g>
          ))}
        </svg>
      );
    }
    case 'angle': {
      const r = 110;
      const rad = (v.degrees * Math.PI) / 180;
      const x2 = 20 + r * Math.cos(rad);
      const y2 = 140 - r * Math.sin(rad);
      const minX = Math.min(0, x2 - 10);
      return (
        <svg viewBox={`${minX} 10 ${150 - minX} 150`} width={220} role="img" aria-label="An angle">
          <line x1={20} y1={140} x2={20 + r} y2={140} stroke={C.ink} strokeWidth={4} strokeLinecap="round" />
          <line x1={20} y1={140} x2={x2} y2={y2} stroke={C.ink} strokeWidth={4} strokeLinecap="round" />
          <path d={`M ${20 + 30} 140 A 30 30 0 0 0 ${20 + 30 * Math.cos(rad)} ${140 - 30 * Math.sin(rad)}`} fill="none" stroke={C.a} strokeWidth={3} />
        </svg>
      );
    }
    case 'clock': {
      const h = ((v.hours % 12) + v.minutes / 60) * 30;
      const m = v.minutes * 6;
      const hand = (deg: number, len: number) => ({ x2: 70 + len * Math.sin((deg * Math.PI) / 180), y2: 70 - len * Math.cos((deg * Math.PI) / 180) });
      return (
        <svg viewBox="0 0 140 140" width={150} role="img" aria-label="Clock">
          <circle cx={70} cy={70} r={64} fill="var(--surface)" stroke={C.ink} strokeWidth={3} />
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i * 30 * Math.PI) / 180;
            return <text key={i} x={70 + 50 * Math.sin(a)} y={70 - 50 * Math.cos(a)} textAnchor="middle" dominantBaseline="middle" fontSize={12} fontWeight={700} fill={C.ink}>{i === 0 ? 12 : i}</text>;
          })}
          {Array.from({ length: 60 }, (_, i) => {
            const a = (i * 6 * Math.PI) / 180;
            const r1 = i % 5 === 0 ? 58 : 61;
            return <line key={i} x1={70 + r1 * Math.sin(a)} y1={70 - r1 * Math.cos(a)} x2={70 + 64 * Math.sin(a)} y2={70 - 64 * Math.cos(a)} stroke={C.muted} strokeWidth={1} />;
          })}
          <line x1={70} y1={70} {...hand(h, 32)} stroke={C.ink} strokeWidth={5} strokeLinecap="round" />
          <line x1={70} y1={70} {...hand(m, 48)} stroke={C.a} strokeWidth={3} strokeLinecap="round" />
          <circle cx={70} cy={70} r={4} fill={C.ink} />
        </svg>
      );
    }
    case 'table':
      return (
        <table className="data" style={{ maxWidth: 420 }}>
          <thead><tr>{v.header.map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{v.rows.map((r, i) => <tr key={i}><td>{r.join(', ')}</td></tr>)}</tbody>
        </table>
      );
  }
}

function Bars({ v }: { v: Extract<V, { kind: 'bars' }> }) {
  const max = Math.max(...v.series.flatMap((s) => s.values));
  const step = niceStep(max);
  const top = Math.ceil(max / step) * step;
  const H = 180;
  const groupW = 70;
  const W = 50 + v.labels.length * groupW;
  const colors = [C.a, C.b];
  const bw = (groupW - 20) / v.series.length;
  return (
    <svg viewBox={`0 0 ${W + 10} ${H + 70}`} width={Math.min(440, W + 10)} role="img" aria-label={v.title}>
      <text x={(W + 10) / 2} y={14} textAnchor="middle" fontSize={14} fontWeight={800} fill={C.ink}>{v.title}</text>
      {Array.from({ length: top / step + 1 }, (_, i) => {
        const y = 24 + H - (i * step * H) / top;
        return (
          <g key={i}>
            <line x1={44} x2={W} y1={y} y2={y} stroke={C.line} strokeWidth={1} />
            <text x={38} y={y} textAnchor="end" dominantBaseline="middle" fontSize={12} fill={C.ink}>{i * step}</text>
          </g>
        );
      })}
      {v.labels.map((l, i) => (
        <g key={l}>
          {v.series.map((s, k) => {
            const h = (s.values[i] * H) / top;
            return <rect key={k} x={54 + i * groupW + k * bw} y={24 + H - h} width={bw - 4} height={h} fill={colors[k]} rx={3} />;
          })}
          <text x={54 + i * groupW + (groupW - 20) / 2} y={H + 42} textAnchor="middle" fontSize={12} fill={C.ink}>{l}</text>
        </g>
      ))}
      {v.series.length > 1 &&
        v.series.map((s, k) => (
          <g key={s.name}>
            <rect x={54 + k * 130} y={H + 54} width={12} height={12} fill={colors[k]} rx={2} />
            <text x={70 + k * 130} y={H + 64} fontSize={12} fill={C.ink}>{s.name}</text>
          </g>
        ))}
    </svg>
  );
}

function niceStep(max: number): number {
  if (max <= 10) return 1;
  if (max <= 20) return 2;
  if (max <= 50) return 5;
  return 10;
}
