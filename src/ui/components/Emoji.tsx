import { Fragment, type ReactNode } from 'react';
import { EMOJI_KEYS } from '../emoji-keys';

const RE = /\p{Extended_Pictographic}(?:️|[\u{1F3FB}-\u{1F3FF}])*(?:‍\p{Extended_Pictographic}(?:️|[\u{1F3FB}-\u{1F3FF}])*)*/gu;

export function emojiKey(e: string): string {
  return [...e].filter((c) => c !== '️').map((c) => c.codePointAt(0)!.toString(16)).join('-');
}

export function emojiUrl(e: string): string | null {
  const k = emojiKey(e);
  return EMOJI_KEYS.has(k) ? `${import.meta.env.BASE_URL}emoji/${k}.webp` : null;
}

/** One emoji as a Fluent 3D image; falls back to the system glyph if not bundled. */
export function Emoji({ e, className }: { e?: string | null; className?: string }) {
  if (!e) return null;
  const src = emojiUrl(e);
  if (!src) return <span className={className}>{e}</span>;
  return <img className={`emj ${className ?? ''}`} src={src} alt={e} draggable={false} />;
}

/** Text with any emoji inside rendered as Fluent images. */
export function Fx({ children }: { children?: ReactNode }): ReactNode {
  if (typeof children !== 'string') return children ?? null;
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of children.matchAll(RE)) {
    if (m.index! > last) out.push(children.slice(last, m.index));
    out.push(<Emoji key={m.index} e={m[0]} />);
    last = m.index! + m[0].length;
  }
  if (last === 0) return children;
  if (last < children.length) out.push(children.slice(last));
  return <Fragment>{out}</Fragment>;
}
