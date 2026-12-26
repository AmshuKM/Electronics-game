// The hallway: its things and words, its scene, and mats with two rails and a clock.
import { doorAlarm } from '../gadgets/alarm';
import { doorbell } from '../gadgets/doorbell';
import { nightLight } from '../gadgets/nightlight';
import { porchLight } from '../gadgets/porch';
import { stairLight } from '../gadgets/stairlight';
import { createHallwayView } from '../scene/hallwayView';
import { createMatView } from '../scene/matView';
import { RAILS } from '../scene/railMat';
import type { RoomScene } from '../scene/roomView';
import { kit } from './kit';
import type { Room } from './rooms';

export const hallwayRoom: Room = {
  id: 'hallway', name: 'hallway',
  things: [
    { id: 'night-light', name: nightLight.name, gadget: nightLight },
    { id: 'doorbell', name: doorbell.name, gadget: doorbell, plays: { label: 'Ring the bell', seconds: 4, voice: 'chime' } },
    { id: 'stair-light', name: stairLight.name, gadget: stairLight, plays: { label: 'Press the button', seconds: 30 } }, // longer than on the mat, where nobody wants to wait that long
    { id: 'door-alarm', name: doorAlarm.name, gadget: doorAlarm, plays: { label: 'Open the cupboard', stop: 'Shut the door and press quiet', voice: 'buzzer' } },
    { id: 'porch-light', name: porchLight.name, brief: true, gadget: porchLight },
  ],
  doors: [{ id: 'kitchen-door', to: 'kitchen' }],
  first: { title: 'The middle of the night', body: "The cat has followed you out here, and it has noticed a mouse. Nothing in the hallway does its job. Open something up, and find out why." },
  last: "One thing left, and it isn't broken. Someone would like a light over the front door.",
  done: { title: 'The hallway is finished', body: "It's the middle of the night, and everything here looks after itself. The kitchen door has opened a crack, but the kitchen isn't built yet. That's as far as the house goes for now." },
  view: calm => createHallwayView(calm) as Generator<void, RoomScene<string>>, mat: calm => createMatView(calm, RAILS),
  warmth: () => 0, // it stays night
  kit,
};
