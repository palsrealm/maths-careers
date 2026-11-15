import type { Capstone, LifeMission, ShopItem, StoryConfig } from '../../engine/types';

const d = (dollars: number) => dollars * 100;

export const shopItems: ShopItem[] = [
  // Treats: $10–$150, tap to buy.
  { id: 'tshirt', name: 'Graphic T-shirt', emoji: '👕', kind: 'treat', category: 'clothes', basePriceCents: d(15), interestTags: ['fashion'] },
  { id: 'hoodie', name: 'Hoodie', emoji: '🧥', kind: 'treat', category: 'clothes', basePriceCents: d(35), interestTags: ['fashion', 'sports'] },
  { id: 'sneakers', name: 'Sneakers', emoji: '👟', kind: 'treat', category: 'clothes', basePriceCents: d(60), interestTags: ['sports', 'fashion'] },
  { id: 'sunglasses', name: 'Sunglasses', emoji: '🕶️', kind: 'treat', category: 'clothes', basePriceCents: d(20), interestTags: ['fashion', 'beach'] },
  { id: 'cap', name: 'Team cap', emoji: '🧢', kind: 'treat', category: 'clothes', basePriceCents: d(25), interestTags: ['sports'] },
  { id: 'poster', name: 'Poster', emoji: '🖼️', kind: 'treat', category: 'decor', basePriceCents: d(12), interestTags: ['music', 'gaming'] },
  { id: 'plant', name: 'House plant', emoji: '🪴', kind: 'treat', category: 'decor', basePriceCents: d(15), interestTags: ['animals'] },
  { id: 'lamp', name: 'Lamp', emoji: '💡', kind: 'treat', category: 'furniture', basePriceCents: d(25), interestTags: ['building'] },
  { id: 'rug', name: 'Rug', emoji: '🟫', kind: 'treat', category: 'furniture', basePriceCents: d(45), interestTags: [] },
  { id: 'beanbag', name: 'Beanbag chair', emoji: '🛋️', kind: 'treat', category: 'furniture', basePriceCents: d(80), interestTags: ['gaming'] },
  { id: 'goldfish', name: 'Goldfish and bowl', emoji: '🐠', kind: 'treat', category: 'pet', basePriceCents: d(20), interestTags: ['animals', 'fish'] },
  { id: 'books', name: 'Book set', emoji: '📚', kind: 'treat', category: 'fun', basePriceCents: d(18), interestTags: [] },
  { id: 'videogame', name: 'Video game', emoji: '🎮', kind: 'treat', category: 'fun', basePriceCents: d(60), interestTags: ['gaming'] },
  { id: 'cookbook', name: 'Cookbook', emoji: '📖', kind: 'treat', category: 'fun', basePriceCents: d(22), interestTags: ['cooking'] },
  { id: 'headphones', name: 'Headphones', emoji: '🎧', kind: 'treat', category: 'fun', basePriceCents: d(90), interestTags: ['music', 'gaming'] },
  { id: 'skateboard', name: 'Skateboard', emoji: '🛹', kind: 'treat', category: 'fun', basePriceCents: d(120), interestTags: ['sports'] },
  { id: 'lego', name: 'Building set', emoji: '🧱', kind: 'treat', category: 'fun', basePriceCents: d(70), interestTags: ['building'] },

  // Wishlist: $150–$600, tap to buy once affordable; new models every 1–2 weeks.
  { id: 'phone', name: 'Phone', emoji: '📱', kind: 'wishlist', category: 'gadget', basePriceCents: d(450), interestTags: ['gaming', 'music'], launch: { everyDays: 10, firstAt: '2026-11-20', priceStepPct: 6, modelNames: ['Pro', 'Max', 'Ultra', 'Air'] } },
  { id: 'console', name: 'Games console', emoji: '🕹️', kind: 'wishlist', category: 'gadget', basePriceCents: d(500), interestTags: ['gaming'], launch: { everyDays: 12, firstAt: '2026-11-22', priceStepPct: 5, modelNames: ['Slim', 'Plus', 'Turbo'] } },
  { id: 'bike', name: 'Bike', emoji: '🚲', kind: 'wishlist', category: 'gadget', basePriceCents: d(300), interestTags: ['sports'], launch: { everyDays: 14, firstAt: '2026-11-25', priceStepPct: 5, modelNames: ['Trail', 'Speed', 'Carbon'] } },
  { id: 'dress', name: 'Party dress', emoji: '👗', kind: 'wishlist', category: 'clothes', basePriceCents: d(160), interestTags: ['fashion'], launch: { everyDays: 7, firstAt: '2026-11-18', priceStepPct: 4, modelNames: ['Winter', 'Spring', 'Summer', 'Fall'] } },
  { id: 'rabbit', name: 'Pet rabbit', emoji: '🐰', kind: 'wishlist', category: 'pet', basePriceCents: d(200), interestTags: ['animals', 'rabbit'], launch: { everyDays: 14, firstAt: '2026-11-21', priceStepPct: 5, modelNames: ['with a bigger hutch', 'with a play pen', 'with a garden run'] } },
  { id: 'puppy', name: 'Puppy', emoji: '🐶', kind: 'wishlist', category: 'pet', basePriceCents: d(400), interestTags: ['animals', 'dog'] },
  { id: 'kitten', name: 'Kitten', emoji: '🐱', kind: 'wishlist', category: 'pet', basePriceCents: d(250), interestTags: ['animals', 'cat'] },
  { id: 'tv', name: 'Big TV', emoji: '📺', kind: 'wishlist', category: 'gadget', basePriceCents: d(550), interestTags: ['gaming', 'sports'], launch: { everyDays: 14, firstAt: '2026-11-24', priceStepPct: 5, modelNames: ['4K', 'OLED', 'Mega'] } },
  { id: 'guitar', name: 'Guitar', emoji: '🎸', kind: 'wishlist', category: 'gadget', basePriceCents: d(250), interestTags: ['music'] },
  { id: 'mixer', name: 'Stand mixer', emoji: '🥣', kind: 'wishlist', category: 'gadget', basePriceCents: d(350), interestTags: ['cooking'] },

  // Life goals: bought by completing a maths mission. Priced by time at 1 shift a day ($80).
  { id: 'apt-studio', name: 'Basement studio', emoji: '🏚️', kind: 'lifeGoal', category: 'apartment', basePriceCents: d(560), interestTags: [] },
  { id: 'apt-condo', name: '1-bedroom condo', emoji: '🏢', kind: 'lifeGoal', category: 'apartment', basePriceCents: d(1100), interestTags: [], launch: { everyDays: 90, firstAt: '2027-01-15', priceStepPct: 8 } },
  { id: 'apt-loft', name: 'Downtown loft', emoji: '🌆', kind: 'lifeGoal', category: 'apartment', basePriceCents: d(2800), interestTags: [], launch: { everyDays: 90, firstAt: '2027-01-15', priceStepPct: 8 } },
  { id: 'car-coupe', name: 'Battered coupe', emoji: '🚗', kind: 'lifeGoal', category: 'car', basePriceCents: d(1100), interestTags: ['cars'] },
  { id: 'car-hatch', name: 'Family hatchback', emoji: '🚙', kind: 'lifeGoal', category: 'car', basePriceCents: d(1700), interestTags: ['cars'], launch: { everyDays: 90, firstAt: '2027-02-01', priceStepPct: 8 } },
  { id: 'car-sports', name: 'Sports car', emoji: '🏎️', kind: 'lifeGoal', category: 'car', basePriceCents: d(3000), interestTags: ['cars'], launch: { everyDays: 90, firstAt: '2027-02-01', priceStepPct: 8 } },
  { id: 'party', name: 'Party', emoji: '🎉', kind: 'lifeGoal', category: 'event', basePriceCents: d(240), interestTags: ['music'] },
  { id: 'vacation', name: 'Vacation', emoji: '🏖️', kind: 'lifeGoal', category: 'event', basePriceCents: d(1700), interestTags: ['beach', 'snow', 'city'] },
  { id: 'apt-upgrade', name: 'Apartment upgrade', emoji: '🛠️', kind: 'lifeGoal', category: 'event', basePriceCents: d(2200), interestTags: ['building'] },
];

export const lifeMissions: LifeMission[] = [
  {
    id: 'budget',
    name: 'Monthly budget (finances 101)',
    emoji: '🧾',
    intro: 'Plan a month of money: income in, expenses out, what is left.',
    tiers: [],
    unlocks: 'savings tracker',
    requiredSkills: ['g4.money'],
    steps: [
      { skillId: 'g4.money', difficulty: 1, intro: 'Add up this month’s pay.' },
      { skillId: 'g4.money', difficulty: 2, intro: 'Take away the bus pass.' },
      { skillId: 'g4.money', difficulty: 3, intro: 'Add up groceries for three weeks.' },
    ],
  },
  {
    id: 'rent',
    name: 'Rent an apartment',
    emoji: '🔑',
    intro: 'Find a place to live. Compare listings against your budget, then work out the move-in cost.',
    tiers: ['apt-studio', 'apt-condo', 'apt-loft'],
    requiredSkills: ['g4.money', 'g4.add4', 'g4.compare'],
    steps: [
      { skillId: 'g4.compare', difficulty: 2, intro: 'Three listings: pick the cheapest rent.' },
      { skillId: 'g4.add4', difficulty: 1, intro: 'Add the first month and the deposit.' },
      { skillId: 'g4.money', difficulty: 3, intro: 'Add the moving van, keys and a lamp.' },
      { skillId: 'g4.compare', difficulty: 3, intro: 'Order the listings by size.' },
    ],
  },
  {
    id: 'party',
    name: 'Plan a party',
    emoji: '🎉',
    intro: 'Throw a party for your friends. Work out food for each guest and the change from your budget.',
    tiers: ['party'],
    requiredSkills: ['g4.mul2x1', 'g4.change'],
    steps: [
      { skillId: 'g4.mul2x1', difficulty: 1, intro: 'Slices of pizza for every guest.' },
      { skillId: 'g4.mul2x1', difficulty: 2, intro: 'Juice boxes for every guest.' },
      { skillId: 'g4.change', difficulty: 2, intro: 'Pay for the cake in cash.' },
    ],
  },
  {
    id: 'car',
    name: 'Buy a car',
    emoji: '🚗',
    intro: 'Compare three cars on price and weekly gas. Can you afford it?',
    tiers: ['car-coupe', 'car-hatch', 'car-sports'],
    requiredSkills: ['g4.money', 'g4.mul2x1', 'g4.compare'],
    steps: [
      { skillId: 'g4.compare', difficulty: 1, intro: 'Which car costs less?' },
      { skillId: 'g4.mul2x1', difficulty: 2, intro: 'Gas for a few weeks.' },
      { skillId: 'g4.money', difficulty: 2, intro: 'Price minus your trade-in.' },
      { skillId: 'g4.money', difficulty: 3, intro: 'Add insurance, plates and a car wash.' },
    ],
  },
  {
    id: 'vacation',
    name: 'Plan a vacation',
    emoji: '✈️',
    intro: 'Flights plus nights at a hotel plus food, and how long the trip takes.',
    tiers: ['vacation'],
    requiredSkills: ['g4.mul2x1', 'g4.add4', 'g4.time'],
    steps: [
      { skillId: 'g4.mul2x1', difficulty: 2, intro: 'Nights × hotel rate.' },
      { skillId: 'g4.add4', difficulty: 2, intro: 'Flights plus hotel.' },
      { skillId: 'g4.time', difficulty: 3, intro: 'How long is the flight?' },
    ],
  },
  {
    id: 'upgrade',
    name: 'Upgrade your apartment',
    emoji: '🛠️',
    intro: 'Measure the rooms and compare floor plans.',
    tiers: ['apt-upgrade'],
    requiredSkills: ['g4.area', 'g4.compare'],
    steps: [
      { skillId: 'g4.area', difficulty: 2, intro: 'Area of the new bedroom.' },
      { skillId: 'g4.area', difficulty: 3, intro: 'Area of the kitchen.' },
      { skillId: 'g4.compare', difficulty: 2, intro: 'Which floor plan is biggest?' },
    ],
  },
];

export const capstones: Capstone[] = [
  { id: 'teacher-g4', name: 'Grade 4 Maths Teacher', emoji: '🍎', blurb: 'Master every grade 4 skill, then mark other students’ work. Coming after the trial.' },
];

export const story: StoryConfig = {
  setting: 'Toronto',
  guideName: 'Priya',
  guideEmoji: '🧑🏽‍💼',
  backOfficeFrame: 'Back office task:',
  panels: [
    { emoji: '🎓', title: 'You did it!', text: 'You just finished college. Time to find your first real job.' },
    { emoji: '🚆', title: 'Hello, Toronto', text: 'You step off the train at Union Station with one suitcase and a big dream.' },
    { emoji: '🏙️', title: 'A city of jobs', text: 'Bakeries, banks, shops, building sites, sports clubs. Every job here uses maths.' },
    { emoji: '💼', title: 'The career centre', text: 'First stop: the career centre. A guide will ask you some questions to find jobs that fit you.' },
    { emoji: '🏠', title: 'Build your life', text: 'Earn money on every shift. Rent an apartment, buy a car, plan a party. It is up to you.' },
  ],
  interestQuestions: [
    {
      id: 'favourites',
      question: 'What do you like? Pick as many as you want.',
      multi: true,
      options: [
        { id: 'animals', label: 'Animals', emoji: '🐾', tags: ['animals'] },
        { id: 'sports', label: 'Sports', emoji: '⚽', tags: ['sports'] },
        { id: 'cooking', label: 'Cooking', emoji: '🍳', tags: ['cooking'] },
        { id: 'cars', label: 'Cars', emoji: '🚗', tags: ['cars'] },
        { id: 'gaming', label: 'Gaming', emoji: '🎮', tags: ['gaming'] },
        { id: 'fashion', label: 'Fashion', emoji: '👗', tags: ['fashion'] },
        { id: 'music', label: 'Music', emoji: '🎵', tags: ['music'] },
        { id: 'building', label: 'Building', emoji: '🧱', tags: ['building'] },
      ],
    },
    {
      id: 'holiday',
      question: 'Dream holiday?',
      multi: false,
      options: [
        { id: 'beach', label: 'Beach', emoji: '🏖️', tags: ['beach'] },
        { id: 'snow', label: 'Snow', emoji: '🏂', tags: ['snow'] },
        { id: 'city', label: 'Big city', emoji: '🗽', tags: ['city'] },
      ],
    },
    {
      id: 'pet',
      question: 'Dream pet?',
      multi: false,
      options: [
        { id: 'dog', label: 'Dog', emoji: '🐶', tags: ['dog', 'animals'] },
        { id: 'cat', label: 'Cat', emoji: '🐱', tags: ['cat', 'animals'] },
        { id: 'rabbit', label: 'Rabbit', emoji: '🐰', tags: ['rabbit', 'animals'] },
        { id: 'fish', label: 'Fish', emoji: '🐠', tags: ['fish'] },
      ],
    },
    {
      id: 'saturday',
      question: 'A free Saturday. What do you do?',
      multi: false,
      options: [
        { id: 'bake', label: 'Bake cookies', emoji: '🍪', tags: ['cooking'] },
        { id: 'match', label: 'Play a match', emoji: '🏒', tags: ['sports'] },
        { id: 'build', label: 'Build something', emoji: '🔨', tags: ['building'] },
        { id: 'shop', label: 'Go shopping', emoji: '🛍️', tags: ['fashion'] },
      ],
    },
  ],
};
