// The living room: its things and words, its scene, and its mats with no rails.
import { LIVING } from '../gadgets/house';
import { createMatView } from '../scene/matView';
import { createRoomView, type RoomScene } from '../scene/roomView';
import type { Room } from './rooms';

export const living: Room = {
  ...LIVING,
  view: calm => createRoomView(calm) as Generator<void, RoomScene<string>>,
  mat: calm => createMatView(calm),
  warmth: (isOn, dim) => Math.min(1, +isOn('lamp') * (dim ? 0.3 : 1) + +isOn('lights') * 0.3),
};
