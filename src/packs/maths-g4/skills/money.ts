import { defineSkill, intStep, money, dollars, type MathSkill } from '../helpers';

export const moneySkill = defineSkill({
  id: 'g4.money',
  name: 'Add and subtract money amounts',
  grade: 4,
  strand: 'Money',
  prerequisites: ['f.coins', 'f.addsub3'],
  difficultyLevels: 3,
  inputModes: ['numpad'],
  generate(d, rng) {
    // Price-tag and card amounts: any cents are fine.
    const a = rng.int(100, d === 1 ? 2000 : 5000);
    const b = rng.int(100, d === 1 ? 2000 : 4000);
    if (d === 2) {
      const hi = Math.max(a, b);
      const lo = Math.min(a, b) === hi ? hi - 55 : Math.min(a, b);
      return { prompt: { text: `${money(hi)} − ${money(lo)} = ?` }, answer: { kind: 'money', cents: hi - lo }, inputMode: 'numpad', padMode: 'money', vars: { a: hi, b: lo, op: '-' } };
    }
    if (d === 3) {
      const c = rng.int(100, 3000);
      return { prompt: { text: `${money(a)} + ${money(b)} + ${money(c)} = ?` }, answer: { kind: 'money', cents: a + b + c }, inputMode: 'numpad', padMode: 'money', vars: { a, b, c, op: '+3' } };
    }
    return { prompt: { text: `${money(a)} + ${money(b)} = ?` }, answer: { kind: 'money', cents: a + b }, inputMode: 'numpad', padMode: 'money', vars: { a, b, op: '+' } };
  },
  explain(item) {
    const v = item.vars as Record<string, number | string>;
    const ans = (item.answer as { cents: number }).cents;
    return { steps: ['Line up the decimal points. Work with the cents first, then the dollars.', 'If the cents add to 100 or more, carry $1 to the dollars.', `The answer is ${money(ans)}.`].concat(v.op === '-' ? [`Check: ${money(ans)} + ${money(Number(v.b))} = ${money(Number(v.a))}.`] : []) };
  },
  validate: (item) => ((item.answer as { cents: number }).cents > 0 ? null : 'non-positive amount'),
});

const NOTES = [500, 1000, 2000, 5000, 10000];

export const change = defineSkill({
  id: 'g4.change',
  name: 'Make change from a payment',
  grade: 4,
  strand: 'Money',
  prerequisites: ['g4.money'],
  difficultyLevels: 3,
  inputModes: ['numpad'],
  generate(d, rng) {
    // Cash in Canada: everything is a multiple of 5 cents.
    let price: number;
    let paid: number;
    if (d === 1) {
      paid = rng.pick([1000, 2000]);
      price = intStep(rng, 100, paid - 100, 100);
    } else if (d === 2) {
      paid = rng.pick([1000, 2000]);
      price = intStep(rng, 105, paid - 5, 5);
    } else {
      paid = rng.pick([5000, 10000]);
      price = intStep(rng, 1005, paid - 5, 5);
    }
    return {
      prompt: { text: `Something costs ${money(price)}. The customer pays with a ${dollars(paid)} bill in cash. How much change?` },
      answer: { kind: 'money', cents: paid - price },
      inputMode: 'numpad',
      padMode: 'money',
      vars: { price, paid },
      cash: true,
    };
  },
  explain(item) {
    const { price, paid } = item.vars as Record<string, number>;
    const up = Math.ceil(price / 100) * 100;
    const steps = [`Count up from ${money(price)} to ${dollars(paid)}.`];
    if (up !== price) steps.push(`${money(price)} + ${money(up - price)} = ${money(up)}.`);
    steps.push(`${money(up)} + ${money(paid - up)} = ${dollars(paid)}.`, `Change: ${money(paid - price)}.`);
    return { steps };
  },
  validate: (item) => {
    const { price, paid } = item.vars as Record<string, number>;
    if (price % 5 !== 0 || paid % 5 !== 0) return 'cash amount not a multiple of 5 cents';
    if (!NOTES.includes(paid) || price >= paid) return 'bad payment';
    return null;
  },
});

export const moneySkills: MathSkill[] = [moneySkill, change];
