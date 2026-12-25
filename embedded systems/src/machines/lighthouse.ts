// What's on each floor, in the order it's best to mend things, and what the lighthouse's card says about it.
import type { Machine, MachineId } from '../game/game';
import type { Save } from '../save/record';
import { bell } from './bell';
import { clock } from './clock';
import { counter } from './counter';
import { egg } from './egg';
import { foghorn } from './foghorn';
import { lantern } from './lantern';
import { mooring } from './mooring';
import { signal } from './signal';
import { slipway } from './slipway';
import { tide } from './tide';

export type Floor = 'boathouse' | 'clock room';
export const FLOORS: Record<Floor, Machine[]> = { boathouse: [lantern, bell, slipway, foghorn, mooring], 'clock room': [tide, signal, clock, counter, egg] };
export const MACHINES: Machine[] = Object.values(FLOORS).flat();
export const machine = (id: MachineId): Machine => MACHINES.find(m => m.id === id)!;
export const floorOf = (id: MachineId): Floor => (FLOORS.boathouse.some(m => m.id === id) ? 'boathouse' : 'clock room');
export const otherFloor = (floor: Floor): Floor => (floor === 'boathouse' ? 'clock room' : 'boathouse');

const isMended = (save: Save, m: Machine) => save.machines[m.id]?.mended !== undefined;
/** The first thing on a floor that's still broken. */
export const suggested = (save: Save, floor: Floor): MachineId | null => FLOORS[floor].find(m => !isMended(save, m))?.id ?? null;
/** Where to begin: upstairs, once everything downstairs works. */
export const startsOn = (save: Save): Floor => (suggested(save, 'boathouse') ? 'boathouse' : 'clock room');
export const stairs = (from: Floor) => (from === 'boathouse' ? 'Up to the clock room' : 'Down to the boathouse');

const ASLEEP: Record<Floor, { title: string; body: string }> = {
  boathouse: { title: 'The lighthouse is asleep', body: 'Every machine here has a small chip inside, and every chip has been given the wrong orders. Open one up, find out why, and it wakes.' },
  'clock room': { title: 'The clock room has stopped', body: 'These machines count, tell the time and answer the door. To mend them, you have to go further into the chip.' },
};

export type Does = 'open' | 'power' | 'press' | 'restart' | 'stairs';
export interface RoomCard { title: string; body: string; note?: string; buttons: { label: string; does: Does; machine: MachineId }[] } // the stairs lead to the floor that machine is on

export function roomCard(save: Save, picked: MachineId | null, floor: Floor): RoomCard {
  const here = FLOORS[floor], next = suggested(save, floor), working = here.filter(m => isMended(save, m)).length, onTo = suggested(save, otherFloor(floor));
  if (!picked) {
    if (!next) {
      return {
        title: `The ${floor} is awake`,
        body: `Everything here is running your programs. ${onTo ? `The ${otherFloor(floor)} still needs you.` : "The five floors above are still asleep. They haven't been built yet."}`,
        buttons: onTo ? [{ label: stairs(floor), does: 'stairs', machine: onTo }] : [],
      };
    }
    const { name, brief } = machine(next), early = floor === 'clock room' && onTo && !working ? " It's easier once the boathouse is awake." : '';
    const { title, body } = working ? { title: working === 1 ? 'One machine is awake' : `${['', '', 'Two', 'Three', 'Four'][working]} machines are awake`, body: brief ? `One thing is still missing: ${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}. This one is yours to design.` : `Next, the ${name}.` } : ASLEEP[floor];
    return { title, body: body + early, buttons: [{ label: `${brief ? 'Design' : 'Open'} the ${name}`, does: 'open', machine: next }] };
  }
  const { id, name, note, parts, brief, endsForGood } = machine(picked), saved = save.machines[id];
  if (saved?.mended !== undefined) {
    return {
      title: `The ${name} works`, body: "It's running your program.",
      buttons: [
        parts.some(p => p.kind === 'button') ? { label: 'Press its button', does: 'press', machine: id } : { label: saved.on ? 'Turn it off' : 'Turn it on', does: 'power', machine: id },
        ...(endsForGood ? [{ label: 'Start it again', does: 'restart' as const, machine: id }] : []),
        { label: 'Open it again', does: 'open', machine: id },
      ],
    };
  }
  const first = next && here.findIndex(m => m.id === next) < here.findIndex(m => m.id === id) ? machine(next) : null;
  return { title: `The ${name}`, body: first ? (brief ? "This one's easier once everything else works." : `This one's easier after the ${first.name}.`) : '', note, buttons: [{ label: brief ? 'Design it' : 'Open it', does: 'open', machine: id }] };
}
