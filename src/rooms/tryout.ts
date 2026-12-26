// A mat to try things on, at an address of its own. It isn't a room in the house, and nothing in the game leads to it.
import { PerspectiveCamera, Scene } from 'three';
import { tryOut } from '../gadgets/tryout';
import { createMatView } from '../scene/matView';
import { RAILS } from '../scene/railMat';
import type { RoomScene } from '../scene/roomView';
import { kit } from './kit';
import type { Room } from './rooms';

function* nowhere(): Generator<void, RoomScene<string>> { return { scene: new Scene(), camera: new PerspectiveCamera(), show() {}, where: () => null, pick: () => null, point() {}, tick: () => 'still', towards() {}, approach() {} }; }
const words = { title: '', body: '' };

export const tryOutRoom: Room = {
  id: 'try', name: 'try-out mat', things: [{ id: 'try-out', name: tryOut.name, gadget: tryOut }], doors: [], first: words, last: '', done: words,
  view: nowhere, mat: calm => createMatView(calm, RAILS), warmth: () => 0, kit, only: { opens: 'try-out', back: 'living' },
};
