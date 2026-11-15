// Test-only stub pack: 3 spelling skills and 1 career. Proves the engine runs with no maths code.
import type { Skill, TopicPack } from '../../engine/types';
import { checkExact } from '../../engine/answers';

const WORDS: Record<string, string[]> = {
  'spell.cvc': ['cat', 'dog', 'sun', 'pig', 'hat', 'bed'],
  'spell.blends': ['frog', 'stop', 'clap', 'drum', 'swim', 'plum'],
  'spell.silente': ['cake', 'bike', 'rope', 'cute', 'kite', 'home'],
};

function misspell(word: string, i: number): string {
  const vowels = 'aeiou';
  const chars = word.split('');
  const idx = chars.findIndex((c) => vowels.includes(c));
  chars[idx] = vowels[(vowels.indexOf(chars[idx]) + 1 + i) % 5];
  return chars.join('');
}

function spellingSkill(id: string, name: string, prerequisites: string[]): Skill {
  return {
    id,
    name,
    grade: 4,
    strand: 'spelling',
    prerequisites,
    difficultyLevels: 2,
    inputModes: ['choice', 'numpad'],
    generate(difficulty, rng) {
      const word = rng.pick(WORDS[id]);
      if (difficulty === 1) {
        return { prompt: { text: `How many letters are in "${word}"?` }, answer: { kind: 'int', value: word.length }, inputMode: 'numpad', padMode: 'whole', vars: { word } };
      }
      const options = rng.shuffle([word, misspell(word, 0), misspell(word, 1)]);
      return { prompt: { text: 'Which word is spelled correctly?' }, answer: { kind: 'choice', index: options.indexOf(word) }, inputMode: 'choice', choices: options, vars: { word } };
    },
    check: checkExact,
    explain: (item) => ({ steps: [`The word is "${item.vars.word}".`] }),
  };
}

export const stubPack: TopicPack = {
  id: 'stub-spelling',
  name: 'Stub spelling pack',
  version: '0.0.1',
  roundOneStrands: ['spelling'],
  skills: [
    spellingSkill('spell.cvc', 'Short words', []),
    spellingSkill('spell.blends', 'Blends', ['spell.cvc']),
    spellingSkill('spell.silente', 'Silent e', ['spell.blends']),
  ],
  careers: [
    {
      id: 'sign-painter',
      name: 'Sign Painter',
      emoji: '🖌️',
      grade: 4,
      blurb: 'Paints shop signs.',
      interestTags: ['art'],
      unlockReasons: { 'spell.cvc': 'Signs need short words spelled right' },
      ranks: [
        { name: 'Junior Sign Painter', requiredSkills: ['spell.cvc'], payPerShiftCents: 8000, flavour: 'paints letters' },
        { name: 'Mid Sign Painter', requiredSkills: ['spell.blends'], payPerShiftCents: 12000, flavour: 'paints words' },
        { name: 'Senior Sign Painter', requiredSkills: ['spell.silente'], payPerShiftCents: 18000, flavour: 'designs signs' },
        { name: 'Master Sign Painter', requiredSkills: [], payPerShiftCents: 25000, flavour: 'runs the studio' },
      ],
      taskTemplates: {},
      missions: [],
    },
  ],
  lifeMissions: [],
  shopItems: [{ id: 'brush', name: 'Brush', emoji: '🖌️', kind: 'treat', category: 'tools', basePriceCents: 1000, interestTags: [] }],
  capstones: [],
  story: {
    setting: 'Test town',
    panels: [{ emoji: '🏙️', title: 'Hello', text: 'A test story.' }],
    guideName: 'Guide',
    guideEmoji: '🧑‍💼',
    interestQuestions: [],
    backOfficeFrame: 'Back office task:',
  },
};
