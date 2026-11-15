import type { TopicPack } from '../../engine/types';
import { numberSkills } from './skills/number';
import { fractionSkills } from './skills/fractions';
import { moneySkills } from './skills/money';
import { measurementSkills } from './skills/measurement';
import { dataSkills } from './skills/data';
import { foundationSkills } from './skills/foundation';
import { careers } from './careers';
import { capstones, lifeMissions, shopItems, story } from './content';
import type { MathSkill } from './helpers';

export const mathSkills: MathSkill[] = [...foundationSkills, ...numberSkills, ...moneySkills, ...fractionSkills, ...measurementSkills, ...dataSkills];

export const mathsG4: TopicPack = {
  id: 'maths-g4',
  name: 'Grade 4 maths (Toronto)',
  version: '0.1.0',
  skills: mathSkills,
  careers,
  lifeMissions,
  shopItems,
  capstones,
  story,
  roundOneStrands: ['Number', 'Money'],
};
