// The kitchen: its things and words, its scene, and mats with two rails, a finer meter and a second pen.
import { cookerFan } from '../gadgets/cooker';
import { deskFan } from '../gadgets/deskfan';
import { fridgeAlarm } from '../gadgets/fridge';
import { handMixer } from '../gadgets/mixer';
import { kitchenScale } from '../gadgets/scale';
import { createKitchenView } from '../scene/kitchenView';
import { createMatView } from '../scene/matView';
import { RAILS } from '../scene/railMat';
import type { RoomScene } from '../scene/roomView';
import { kit } from './kit';
import type { Room } from './rooms';

export const kitchenRoom: Room = {
  id: 'kitchen', name: 'kitchen',
  things: [
    { id: 'desk-fan', name: deskFan.name, gadget: deskFan },
    { id: 'hand-mixer', name: handMixer.name, gadget: handMixer, plays: { label: 'Mix the batter', seconds: 7, voice: 'motor' } },
    { id: 'fridge-alarm', name: fridgeAlarm.name, gadget: fridgeAlarm, plays: { label: 'Leave the fridge open', seconds: 4, voice: 'buzzer' } },
    { id: 'kitchen-scale', name: kitchenScale.name, gadget: kitchenScale, plays: { label: 'Weigh some flour', seconds: 6 } },
    { id: 'cooker-fan', name: cookerFan.name, brief: true, gadget: cookerFan, plays: { label: 'Turn up the hob', seconds: 10, voice: 'motor' } },
  ],
  doors: [{ id: 'music-door', to: 'music' }],
  first: { title: 'Just before dawn', body: "It's still dark outside, and the cat is already waiting by the fridge. Nothing in the kitchen does what it should. Open something up, and find out why." },
  last: "One thing left, and it isn't broken. Someone would like a fan over the hob that looks after itself.",
  done: { title: 'The kitchen is finished', body: "The sun is up, there's a robin on the sill, and everything works. The music room door has opened a crack, but the music room isn't built yet. That's as far as the house goes for now." },
  view: calm => createKitchenView(calm) as Generator<void, RoomScene<string>>, mat: calm => createMatView(calm, RAILS),
  warmth: (_, __, mended = 0) => mended / 5, // the morning, which comes with mending and not with what's on
  kit,
};
