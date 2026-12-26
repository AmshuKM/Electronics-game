// The hallway: its things and words, its scene, and mats with two rails and a clock.
import { doorAlarm } from '../gadgets/alarm';
import { doorbell } from '../gadgets/doorbell';
import { nightLight } from '../gadgets/nightlight';
import { porchLight } from '../gadgets/porch';
import type { Evenings } from '../gadgets/jobs';
import { stairLight } from '../gadgets/stairlight';
import { luxAt } from '../mat/evening';
import { createHallwayView } from '../scene/hallwayView';
import { createMatView } from '../scene/matView';
import { RAILS } from '../scene/railMat';
import type { RoomScene } from '../scene/roomView';
import { kit } from './kit';
import { EVENING, type Room } from './rooms';

const CLOCK = [[0, 900], [13, 3600], [15, 39_600], [EVENING, 47_500]] as const; // seconds of watching, and what they show of a day. Dusk gets the most, and the middle of the night goes by at a rush
const timeAt = (at: number) => { const i = Math.max(1, CLOCK.findIndex(([t]) => t >= at)), [a, x] = CLOCK[i - 1]!, [b, y] = CLOCK[i]!; return x + ((Math.min(at, EVENING) - a) / (b - a)) * (y - x); };
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
/** What the trial saw of its first evening and night. */
const evening: Room['evening'] = (found, at) => {
  const e = found as Evenings | null;
  if (typeof e !== 'object' || !e?.spells || e.trouble || e.ends || !e.nights) return null;
  const now = timeAt(at), begun = e.spells.filter(s => s.from <= now), lit = begun.some(s => s.to === null || s.to > now), over = at >= EVENING;
  const title = over ? 'One evening and one night' : now < 4800 ? 'Dusk' : now < 40_800 ? 'The middle of the night' : 'Dawn', outside = now < 4800 ? "It's getting dark outside." : now < 40_800 ? 'The hours go by.' : "It's getting light again.";
  const already = begun[0]?.from === 0, more = begun.length - +already, gone = over ? 'went out' : 'has gone out';
  const light = !begun.length ? (over ? 'The light never came on.' : "The light hasn't come on yet.")
    : lit ? (over ? 'The light is still on.' : begun.length > 1 ? 'The light has come on again.' : already ? 'The light was on already.' : 'The light has come on.')
    : already ? `The light was on already, and it ${gone} by itself.${more ? ` Then it came on again ${times(more)}, and went out.` : ''}` : `The light ${over ? 'came' : 'has come'} on ${times(more)}, and ${over ? 'went' : 'gone'} out by itself.`;
  return { lux: luxAt(now), lit, card: { title, body: over ? light : `${outside} ${light}` } };
};

export const hallwayRoom: Room = {
  id: 'hallway', name: 'hallway',
  things: [
    { id: 'night-light', name: nightLight.name, gadget: nightLight },
    { id: 'doorbell', name: doorbell.name, gadget: doorbell, plays: { label: 'Ring the bell', seconds: 4, voice: 'chime' } },
    { id: 'stair-light', name: stairLight.name, gadget: stairLight, plays: { label: 'Press the button', seconds: 30 } }, // longer than on the mat, where nobody wants to wait that long
    { id: 'door-alarm', name: doorAlarm.name, gadget: doorAlarm, plays: { label: 'Open the cupboard', stop: 'Shut the door and press quiet', voice: 'buzzer' } },
    { id: 'porch-light', name: porchLight.name, brief: true, gadget: porchLight, plays: { label: 'Let it be dusk', seconds: 8 } },
  ],
  doors: [{ id: 'kitchen-door', to: 'kitchen' }],
  first: { title: 'The middle of the night', body: "The cat has followed you out here, and it has noticed a mouse. Nothing in the hallway does its job. Open something up, and find out why." },
  last: "One thing left, and it isn't broken. Someone would like a light over the front door.",
  done: { title: 'The hallway is finished', body: "It's the middle of the night, and everything here looks after itself. The kitchen door has opened a crack, but the kitchen isn't built yet. That's as far as the house goes for now." },
  view: calm => createHallwayView(calm) as Generator<void, RoomScene<string>>, mat: calm => createMatView(calm, RAILS),
  warmth: () => 0, // it stays night
  kit, evening,
};
