import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { mathsG4 } from '../src/packs/maths-g4';
import { EMOJI_KEYS } from '../src/ui/emoji-keys';
import { emojiKey } from '../src/ui/components/Emoji';

const RE = /\p{Extended_Pictographic}(?:️|[\u{1F3FB}-\u{1F3FF}])*(?:‍\p{Extended_Pictographic}(?:️|[\u{1F3FB}-\u{1F3FF}])*)*/gu;
const TEXT_SYMBOLS = new Set(['✔', '✗', '▶', '⬇', '⬆']); // plain marks, kept as text on purpose

describe('Fluent emoji art', () => {
  it('every emoji in the pack and UI has a bundled image', () => {
    const sources = [JSON.stringify(mathsG4)];
    for (const f of fs.readdirSync('src/ui', { recursive: true }) as string[]) {
      if (f.endsWith('.tsx') || f.endsWith('.ts')) sources.push(fs.readFileSync(path.join('src/ui', f), 'utf8'));
    }
    const missing = new Set<string>();
    for (const s of sources) for (const m of s.matchAll(RE)) if (!TEXT_SYMBOLS.has(m[0]) && !EMOJI_KEYS.has(emojiKey(m[0]))) missing.add(m[0]);
    expect([...missing]).toEqual([]);
  });

  it('every key has a file', () => {
    for (const k of EMOJI_KEYS) expect(fs.existsSync(`public/emoji/${k}.webp`)).toBe(true);
  });
});
