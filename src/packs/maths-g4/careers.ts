import type { Career, Item, TaskContext, TaskTemplate } from '../../engine/types';
import { defaultEconomyConfig } from '../../engine/economy';
import { dollars, fmt, fmtTime, money } from './helpers';

const PAY = defaultEconomyConfig.payTable;
const v = (item: Item, k: string) => item.vars[k];
const n = (item: Item, k: string) => Number(item.vars[k]);
const tpl = (render: (item: Item, ctx: TaskContext) => string | null, rank?: number): TaskTemplate => ({ render, rank });

function goods(ctx: TaskContext): string[] {
  const i = ctx.interests;
  if (i.includes('gaming')) return ['video game', 'controller', 'gaming headset'];
  if (i.includes('fashion')) return ['scarf', 'pair of jeans', 'hat'];
  if (i.includes('sports')) return ['soccer ball', 'hockey stick', 'pair of cleats'];
  if (i.includes('animals')) return ['bag of dog food', 'cat toy', 'bird cage'];
  if (i.includes('music')) return ['ukulele', 'set of drumsticks', 'music book'];
  return ['backpack', 'lunch box', 'notebook'];
}

const shopkeeper: Career = {
  id: 'shopkeeper',
  name: 'Shopkeeper',
  emoji: '🏪',
  grade: 4,
  blurb: 'Run a corner store on Queen Street.',
  interestTags: ['fashion', 'gaming', 'music'],
  unlockReasons: {
    'g4.money': 'Shopkeepers add up prices — needs adding money',
    'g4.change': 'Shopkeepers give change',
    'g4.dec': 'Price tags use decimals',
  },
  ranks: [
    { name: 'Junior Shopkeeper', requiredSkills: ['g4.money'], payPerShiftCents: PAY[0], flavour: 'stocks shelves and rings up sales' },
    { name: 'Mid Shopkeeper', requiredSkills: ['g4.change', 'g4.dec'], payPerShiftCents: PAY[1], flavour: 'runs the till' },
    { name: 'Senior Shopkeeper', requiredSkills: ['g4.add4', 'g4.sub4', 'g4.round'], payPerShiftCents: PAY[2], flavour: 'orders stock and counts inventory' },
    { name: 'Master Shopkeeper', requiredSkills: ['g4.fracdec', 'g4.fracofset'], payPerShiftCents: PAY[3], flavour: 'manages the whole store' },
  ],
  taskTemplates: {
    'g4.money': [
      tpl((i, c) => {
        const [a, b, d] = c.rng.shuffle(goods(c));
        if (v(i, 'op') === '+') return `A customer buys a ${a} for ${money(n(i, 'a'))} and a ${b} for ${money(n(i, 'b'))}. What is the total?`;
        if (v(i, 'op') === '+3') return `Ring up a ${a} (${money(n(i, 'a'))}), a ${b} (${money(n(i, 'b'))}) and a ${d} (${money(n(i, 'c'))}). What is the total?`;
        return `A customer has a gift card worth ${money(n(i, 'a'))} and spends ${money(n(i, 'b'))}. How much is left on the card?`;
      }),
    ],
    'g4.change': [tpl((i, c) => `A customer buys a ${c.rng.pick(goods(c))} for ${money(n(i, 'price'))} and pays with a ${dollars(n(i, 'paid'))} bill. How much change do you give?`)],
    'g4.add4': [tpl((i) => `The store had ${fmt(n(i, 'a'))} items in stock. A delivery brings ${fmt(n(i, 'b'))} more. How many items now?`)],
    'g4.sub4': [tpl((i) => `The store had ${fmt(n(i, 'a'))} items. ${fmt(n(i, 'b'))} were sold this month. How many are left?`)],
    'g4.round': [tpl((i) => `The till counted ${fmt(n(i, 'n'))} sales this year. Round that to the nearest ${fmt(n(i, 'to'))} for the report.`)],
    'g4.fracofset': [tpl((i) => `${n(i, 'total')} T-shirts arrived. ${n(i, 'num')}/${n(i, 'den')} of them are blue. How many are blue?`)],
  },
  missions: [
    {
      id: 'holiday-sale',
      name: 'Holiday sale rush',
      emoji: '🎁',
      intro: 'The store is packed for the holiday sale. Keep the till moving!',
      payMultiplier: 4,
      steps: [
        { skillId: 'g4.money', difficulty: 3, intro: 'A family brings three gifts to the till.' },
        { skillId: 'g4.change', difficulty: 3, intro: 'They pay in cash.' },
        { skillId: 'g4.add4', difficulty: 2, intro: 'A big delivery arrives for the rush.' },
        { skillId: 'g4.sub4', difficulty: 2, intro: 'By closing time, lots of stock has gone.' },
        { skillId: 'g4.round', difficulty: 2, intro: 'Round the day’s sales for the owner.' },
      ],
    },
  ],
};

const baker: Career = {
  id: 'baker',
  name: 'Baker',
  emoji: '🧁',
  grade: 4,
  blurb: 'Bake bread and cakes in a Kensington Market bakery.',
  interestTags: ['cooking', 'animals'],
  unlockReasons: { 'g4.time': 'Bakers time the oven — needs elapsed time' },
  ranks: [
    { name: 'Junior Baker', requiredSkills: ['g4.time'], payPerShiftCents: PAY[0], flavour: 'cleans, weighs flour and takes orders' },
    { name: 'Mid Baker', requiredSkills: ['g4.units', 'g4.fracequiv'], payPerShiftCents: PAY[1], flavour: 'mixes doughs and follows recipes' },
    { name: 'Senior Baker', requiredSkills: ['g4.fraccompare', 'g4.fracaddsame', 'g4.mul2x1'], payPerShiftCents: PAY[2], flavour: 'bakes and sells' },
    { name: 'Master Baker', requiredSkills: ['g4.div2x1'], payPerShiftCents: PAY[3], flavour: 'creates new recipes and runs the kitchen' },
  ],
  taskTemplates: {
    'g4.time': [tpl((i) => `A batch of bread goes in the oven at ${fmtTime(n(i, 'start'))} and comes out at ${fmtTime(n(i, 'end'))}. How many ${v(i, 'unit')} did it bake?`)],
    'g4.mul2x1': [tpl((i) => `Each tray holds ${n(i, 'a')} cookies. How many cookies are on ${n(i, 'b')} trays?`)],
    'g4.div2x1': [tpl((i) => `${n(i, 'n')} muffins are packed into boxes of ${n(i, 'b')}. How many full boxes, and how many muffins are left over?`)],
    'g4.fracofset': [tpl((i) => `${n(i, 'total')} cupcakes are on the tray. ${n(i, 'num')}/${n(i, 'den')} of them get sprinkles. How many get sprinkles?`)],
    'g4.fracaddsame': [
      tpl((i) =>
        v(i, 'op') === '+'
          ? `You use ${n(i, 'a')}/${n(i, 'den')} of a bag of sugar in the morning and ${n(i, 'b')}/${n(i, 'den')} in the afternoon. How much of the bag did you use?`
          : `You had ${n(i, 'a')}/${n(i, 'den')} of a bag of flour and used ${n(i, 'b')}/${n(i, 'den')}. How much is left?`,
      ),
    ],
    'g4.units': [tpl((i) => (i.prompt.text.includes('kg') || i.prompt.text.includes(' g') ? `The recipe card says: ${i.prompt.text}` : null))],
  },
  missions: [
    {
      id: 'wedding-cake',
      name: 'Wedding cake',
      emoji: '🎂',
      intro: 'A couple ordered a three-tier wedding cake. Every step has to be right!',
      payMultiplier: 5,
      steps: [
        { skillId: 'g4.units', difficulty: 3, intro: 'Weigh the flour for the bottom tier.' },
        { skillId: 'g4.fracaddsame', difficulty: 2, intro: 'Mix the icing.' },
        { skillId: 'g4.mul2x1', difficulty: 2, intro: 'Count the sugar flowers.' },
        { skillId: 'g4.time', difficulty: 3, intro: 'Time the bake.' },
        { skillId: 'g4.fraccompare', difficulty: 2, intro: 'Choose the bigger slice for the bride.' },
      ],
    },
  ],
};

const banker: Career = {
  id: 'banker',
  name: 'Banker',
  emoji: '🏦',
  grade: 4,
  blurb: 'Help customers save money on Bay Street.',
  interestTags: ['building', 'cars'],
  unlockReasons: { 'g4.pv': 'Bankers handle big numbers — needs place value to 10,000' },
  ranks: [
    { name: 'Junior Banker', requiredSkills: ['g4.pv'], payPerShiftCents: PAY[0], flavour: 'counts deposits and files forms' },
    { name: 'Mid Banker', requiredSkills: ['g4.compare', 'g4.round'], payPerShiftCents: PAY[1], flavour: 'helps customers at the counter' },
    { name: 'Senior Banker', requiredSkills: ['g4.mulfacts', 'g4.divfacts'], payPerShiftCents: PAY[2], flavour: 'plans savings for customers' },
    { name: 'Master Banker', requiredSkills: ['g4.div2x1', 'g4.patterns'], payPerShiftCents: PAY[3], flavour: 'runs the branch' },
  ],
  taskTemplates: {
    'g4.round': [tpl((i) => `A customer's balance is $${fmt(n(i, 'n'))}. Round it to the nearest ${fmt(n(i, 'to'))} dollars for the quick report.`)],
    'g4.add4': [tpl((i) => `A customer has $${fmt(n(i, 'a'))} in savings and deposits $${fmt(n(i, 'b'))}. What is the new balance in dollars?`)],
    'g4.sub4': [tpl((i) => `A customer has $${fmt(n(i, 'a'))} and takes out $${fmt(n(i, 'b'))}. How many dollars are left?`)],
    'g4.mul2x1': [tpl((i) => `A customer saves $${n(i, 'a')} each week for ${n(i, 'b')} weeks. How many dollars is that?`)],
    'g4.div2x1': [tpl((i) => `$${n(i, 'n')} is shared equally into ${n(i, 'b')} savings jars. How many dollars go in each jar, and how many dollars are left over?`)],
    'g4.patterns': [tpl((i) => (v(i, 'seq') ? `A savings plan grows like this. ${i.prompt.text}` : null))],
  },
  missions: [
    {
      id: 'savings-plan',
      name: 'Savings plan for a family',
      emoji: '📈',
      intro: 'A family wants to save for a trip. Build their plan.',
      payMultiplier: 4,
      steps: [
        { skillId: 'g4.add4', difficulty: 2, intro: 'Add up their savings so far.' },
        { skillId: 'g4.mulfacts', difficulty: 3, intro: 'Work out the weekly savings.' },
        { skillId: 'g4.divfacts', difficulty: 3, intro: 'Split the savings between two accounts.' },
        { skillId: 'g4.patterns', difficulty: 2, intro: 'Show how the savings grow.' },
        { skillId: 'g4.round', difficulty: 3, intro: 'Round the goal for the poster.' },
      ],
    },
  ],
};

const architect: Career = {
  id: 'architect',
  name: 'Architect',
  emoji: '📐',
  grade: 4,
  blurb: 'Design homes and playgrounds across the city.',
  interestTags: ['building', 'cars'],
  unlockReasons: { 'g4.mulfacts': 'Architects calculate floor area — needs multiplication facts' },
  ranks: [
    { name: 'Junior Architect', requiredSkills: ['g4.mulfacts'], payPerShiftCents: PAY[0], flavour: 'measures rooms and copies plans' },
    { name: 'Mid Architect', requiredSkills: ['g4.units', 'g4.perim'], payPerShiftCents: PAY[1], flavour: 'draws plans' },
    { name: 'Senior Architect', requiredSkills: ['g4.area', 'g4.angles'], payPerShiftCents: PAY[2], flavour: 'designs whole homes' },
    { name: 'Master Architect', requiredSkills: ['g4.mul2x1', 'g4.areacomp'], payPerShiftCents: PAY[3], flavour: 'leads big building projects' },
  ],
  taskTemplates: {
    'g4.area': [tpl((i) => `A room is ${n(i, 'w')} ${v(i, 'unit')} by ${n(i, 'h')} ${v(i, 'unit')}. What is its floor area in square ${v(i, 'unit') === 'cm' ? 'centimetres' : 'metres'}?`)],
    'g4.perim': [tpl((i) => (v(i, 'w') !== undefined ? `A garden is ${n(i, 'w')} ${v(i, 'unit')} by ${n(i, 'h')} ${v(i, 'unit')}. How much fence goes all the way around, in ${v(i, 'unit')}?` : null))],
    'g4.mul2x1': [tpl((i) => `A building has ${n(i, 'a')} windows on each floor and ${n(i, 'b')} floors. How many windows?`)],
    'g4.units': [tpl((i) => `The plan says: ${i.prompt.text} Convert it for the builders.`)],
  },
  missions: [
    {
      id: 'playground',
      name: 'Design a playground',
      emoji: '🛝',
      intro: 'The city wants a new playground in a park. Design it!',
      payMultiplier: 4,
      steps: [
        { skillId: 'g4.perim', difficulty: 2, intro: 'Fence the playground.' },
        { skillId: 'g4.area', difficulty: 3, intro: 'Cover the sandbox.' },
        { skillId: 'g4.angles', difficulty: 2, intro: 'Check the slide’s angle.' },
        { skillId: 'g4.units', difficulty: 2, intro: 'Convert the swing chain length.' },
        { skillId: 'g4.areacomp', difficulty: 2, intro: 'Measure the L-shaped splash pad.' },
      ],
    },
  ],
};

const sports: Career = {
  id: 'sports-manager',
  name: 'Sports Team Manager',
  emoji: '🏒',
  grade: 4,
  blurb: 'Manage a youth hockey and soccer club.',
  interestTags: ['sports'],
  unlockReasons: { 'g4.data': 'Managers read team stats — needs bar graphs' },
  ranks: [
    { name: 'Junior Team Manager', requiredSkills: ['g4.data'], payPerShiftCents: PAY[0], flavour: 'keeps score and hands out water' },
    { name: 'Mid Team Manager', requiredSkills: ['g4.compare', 'g4.patterns'], payPerShiftCents: PAY[1], flavour: 'tracks player stats' },
    { name: 'Senior Team Manager', requiredSkills: ['g4.mul2x1', 'g4.time'], payPerShiftCents: PAY[2], flavour: 'plans practices and travel' },
    { name: 'Master Team Manager', requiredSkills: ['g4.data2'], payPerShiftCents: PAY[3], flavour: 'runs the whole club' },
  ],
  taskTemplates: {
    'g4.time': [tpl((i) => `Practice starts at ${fmtTime(n(i, 'start'))} and ends at ${fmtTime(n(i, 'end'))}. How many ${v(i, 'unit')} long is practice?`)],
    'g4.mul2x1': [tpl((i) => `Each player needs ${n(i, 'a')} water bottles for the season. How many bottles for ${n(i, 'b')} players?`)],
    'g4.data': [tpl((i) => `Team stats: ${i.prompt.text}`)],
    'g4.data2': [tpl((i) => `Season report: ${i.prompt.text}`)],
  },
  missions: [
    {
      id: 'tournament',
      name: 'Tournament day',
      emoji: '🏆',
      intro: 'Your team is hosting a tournament. Keep everything on schedule!',
      payMultiplier: 4,
      steps: [
        { skillId: 'g4.time', difficulty: 3, intro: 'Plan the game schedule.' },
        { skillId: 'g4.mul2x1', difficulty: 2, intro: 'Order snacks for all the teams.' },
        { skillId: 'g4.data', difficulty: 2, intro: 'Read the score chart.' },
        { skillId: 'g4.compare', difficulty: 2, intro: 'Rank the teams.' },
        { skillId: 'g4.patterns', difficulty: 2, intro: 'Work out the next game number.' },
      ],
    },
  ],
};

export const careers: Career[] = [shopkeeper, baker, banker, architect, sports];
