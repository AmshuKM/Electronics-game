// What's in the living room, in the order it's best to mend things.
import type { Gadget } from '../game/game';
import { lamp } from './lamp';
import { lights } from './lights';

export type ThingId = 'lamp' | 'lights' | 'torch' | 'train';
export const THINGS: { id: ThingId; name: string; gadget?: Gadget }[] = [
  { id: 'lamp', name: lamp.name, gadget: lamp },
  { id: 'lights', name: lights.name, gadget: lights },
  { id: 'torch', name: 'torch' }, // these two can't be opened yet
  { id: 'train', name: 'toy train' },
];
