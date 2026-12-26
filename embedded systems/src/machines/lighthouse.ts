// What's on each floor, in the order it's best to mend things, and what the lighthouse's card says about it.
import { canPress, isDesign, type Machine, type MachineId } from '../game/game';
import type { Save } from '../save/record';
import { beacon } from './beacon';
import { bell } from './bell';
import { buoys } from './buoys';
import { chart } from './chart';
import { clock } from './clock';
import { controller } from './controller';
import { counter } from './counter';
import { crane } from './crane';
import { desk } from './desk';
import { egg } from './egg';
import { fog } from './fog';
import { foghorn } from './foghorn';
import { great } from './great';
import { harbour } from './harbour';
import { hoist } from './hoist';
import { lantern } from './lantern';
import { link } from './link';
import { log } from './log';
import { logbook } from './logbook';
import { mooring } from './mooring';
import { motor } from './motor';
import { own } from './own';
import { pump } from './pump';
import { radio } from './radio';
import { reading } from './reading';
import { keptAs } from './relief';
import { remote } from './remote';
import { ships } from './ships';
import { signal } from './signal';
import { slipway } from './slipway';
import { station } from './station';
import { thermometer } from './thermometer';
import { tide } from './tide';
import { winch } from './winch';
import { wind } from './wind';
import { winter } from './winter';

export type Floor = 'boathouse' | 'clock room' | 'weather room' | 'engine room' | 'radio room' | 'watch room' | 'lamp room';
/** From the ground up. */
export const FLOORS: Record<Floor, Machine[]> = {
  boathouse: [lantern, bell, slipway, foghorn, mooring], 'clock room': [tide, signal, clock, counter, egg], 'weather room': [reading, thermometer, log, wind, station],
  'engine room': [winch, motor, pump, crane, hoist], 'radio room': [radio, chart, link, logbook, buoys],
  'watch room': [desk, ships, harbour, beacon, winter], 'lamp room': [controller, remote, fog, great, own],
};
export const STOREYS = Object.keys(FLOORS) as Floor[];
export const MACHINES: Machine[] = Object.values(FLOORS).flat();
export const machine = (id: MachineId): Machine => MACHINES.find(m => m.id === id)!;
export const floorOf = (id: MachineId): Floor => STOREYS.find(f => FLOORS[f].some(m => m.id === id))!;
/** The floor above this one, or below it, if there is one. */
export const nextTo = (floor: Floor, way: 1 | -1): Floor | undefined => STOREYS[STOREYS.indexOf(floor) + way];

const isMended = (save: Save, m: Machine) => save.machines[m.id]?.mended !== undefined;
/** The ones that come back, in the order that they do. */
const RETURNS = MACHINES.filter(m => m.back).sort((a, b) => MACHINES.indexOf(machine(a.back!.after)) - MACHINES.indexOf(machine(b.back!.after)));
/** The machine that has gone wrong again, if there is one. It stays the one until it's been mended or put back, whatever else is mended meanwhile. */
export const waiting = (save: Save): MachineId | null => {
  const saved = (m: Machine) => save.machines[keptAs(m.id)], due = RETURNS.filter(m => isMended(save, m) && isMended(save, machine(m.back!.after)) && saved(m)?.mended === undefined);
  return (due.find(saved) ?? due[0])?.id ?? null;
};
/** The first thing on a floor that's still broken. */
export const suggested = (save: Save, floor: Floor): MachineId | null => FLOORS[floor].find(m => !isMended(save, m))?.id ?? null;
/** Where to begin: the lowest floor with something left to mend, or the top one. */
export const startsOn = (save: Save): Floor => STOREYS.find(f => suggested(save, f)) ?? STOREYS.at(-1)!;
export const stairs = (from: Floor, to: Floor) => `${STOREYS.indexOf(to) > STOREYS.indexOf(from) ? 'Up' : 'Down'} to the ${to}`;
/** Another floor that still has something to mend: the nearest one above, or else the lowest. */
export const elsewhere = (save: Save, floor: Floor): Floor | undefined => {
  const left = STOREYS.filter(f => f !== floor && suggested(save, f));
  return left.find(f => STOREYS.indexOf(f) > STOREYS.indexOf(floor)) ?? left[0];
};

const ASLEEP: Record<Floor, { title: string; body: string }> = {
  boathouse: { title: 'The lighthouse is asleep', body: 'Every machine here has a small chip inside, and every chip has been given the wrong orders. Open one up, find out why, and it wakes.' },
  'clock room': { title: 'The clock room has stopped', body: 'These machines count, tell the time and answer the door. To mend them, you have to go further into the chip.' },
  'weather room': { title: 'The weather room is all at sea', body: 'So far a pin has only been on or off. Up here the chips have to dim, measure, write things down, and talk to each other.' },
  'engine room': { title: 'The engine room has seized up', body: "These machines move things, and the things push back. From here on nobody will tell you where to look, but the hints are there if you want them." },
  'radio room': { title: 'The radio room is full of noise', body: "Up here things keep arriving, whether the chip is ready for them or not. Some of them are wrong. And the power can't be trusted either." },
  'watch room': { title: 'The watch room can\'t keep up', body: "Up here one chip has several jobs at once. Each of them is right by itself. It's when two of them meet that things go wrong, and that's no fault of any one line." },
  'lamp room': { title: 'The top of the lighthouse', body: "Once you've gone home, these will have to look after themselves. They're sent new programs, strangers talk to them, and things happen that nobody thought of. And in the middle of it all is the great lamp, dark for forty years." },
};

export type Does = 'open' | 'power' | 'press' | 'restart' | 'stairs' | 'see' | 'open again' | 'put back'; // the last three are for a machine that has gone wrong again
export interface RoomCard { title: string; body: string; note?: string; buttons: { label: string; does: Does; machine: MachineId }[] } // the stairs lead to the floor that machine is on

export function roomCard(save: Save, picked: MachineId | null, floor: Floor): RoomCard {
  const here = FLOORS[floor], next = suggested(save, floor), working = here.filter(m => isMended(save, m)).length, other = elsewhere(save, floor), below = STOREYS.slice(0, STOREYS.indexOf(floor)).find(f => suggested(save, f));
  const again = waiting(save), visit = again ? ` The relief keeper has been, too, and the ${machine(again).name} has gone wrong again.` : '';
  const see: RoomCard['buttons'] = again ? [{ label: `See the ${machine(again).name}`, does: 'see', machine: again }] : [];
  if (!picked) {
    if (!next && !other) {
      const way: RoomCard['buttons'] = [floor === 'boathouse' ? { label: stairs(floor, 'lamp room'), does: 'stairs', machine: 'great' } : { label: 'Go outside', does: 'stairs', machine: 'lantern' }];
      if (again) return { title: 'The lighthouse is awake', body: `You've mended everything in it, from the boathouse to the great lamp.${visit}`, buttons: [...way, ...see] };
      return floor === 'boathouse' ? { title: 'The lighthouse is awake', body: "Every light, bell and motor in it is running a program of yours, and so is the great lamp. Ships can see it from twenty miles away. They don't know your name, but they know where they are.", buttons: way }
        : { title: 'The lighthouse is awake', body: 'From the boathouse to the great lamp, everything in it is running a program of yours. There\'s nothing left to mend. Go outside, and see what it looks like from there.', buttons: way };
    }
    if (!next) {
      return {
        title: `The ${floor} is awake`,
        body: `${here.some(m => m.id === again) ? "You've mended everything here" : 'Everything here is running your programs'}. The ${other} still needs you.${visit}`,
        buttons: [...(other ? [{ label: stairs(floor, other), does: 'stairs' as const, machine: suggested(save, other)! }] : []), ...see],
      };
    }
    const { name } = machine(next), design = isDesign(machine(next)), early = below && !working ? ` It's easier once the ${below} is awake.` : '';
    const { title, body } = working ? { title: working === 1 ? 'One machine is awake' : `${['', '', 'Two', 'Three', 'Four'][working]} machines are awake`, body: design ? `One thing is still missing: ${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}. This one is yours to design.` : `Next, the ${name}.` } : ASLEEP[floor];
    return { title, body: body + early + visit, buttons: [{ label: `${design ? 'Design' : 'Open'} the ${name}`, does: 'open', machine: next }, ...see] };
  }
  const { id, name, note, parts, endsForGood, back } = machine(picked), design = isDesign(machine(picked)), saved = save.machines[id];
  if (saved?.mended !== undefined) {
    const work: RoomCard['buttons'][number] = parts.some(canPress) ? { label: parts.find(canPress)!.verb ?? 'Press its button', does: 'press', machine: id } : { label: saved.on ? 'Turn it off' : 'Turn it on', does: 'power', machine: id };
    if (id === again) {
      return {
        title: `The ${name} has gone wrong again`, note: back!.note, body: "A program doesn't wear out. If it worked yesterday and it doesn't today, something has changed.",
        buttons: [{ label: 'Open it', does: 'open again', machine: id }, { label: 'Put my program back', does: 'put back', machine: id }, work],
      };
    }
    return {
      title: `The ${name} works`, body: "It's running your program.",
      buttons: [
        work,
        ...(endsForGood ? [{ label: 'Start it again', does: 'restart' as const, machine: id }] : []),
        { label: 'Open it again', does: 'open', machine: id },
        ...(back && save.machines[keptAs(id)]?.mended !== undefined ? [{ label: "Open the relief keeper's version", does: 'open again' as const, machine: id }] : []),
      ],
    };
  }
  const first = next && here.findIndex(m => m.id === next) < here.findIndex(m => m.id === id) ? machine(next) : null;
  return { title: `The ${name}`, body: first ? (design ? "This one's easier once everything else works." : `This one's easier after the ${first.name}.`) : '', note, buttons: [{ label: design ? 'Design it' : 'Open it', does: 'open', machine: id }] };
}
