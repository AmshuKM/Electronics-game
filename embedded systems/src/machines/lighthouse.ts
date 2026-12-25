// What's in the boathouse, in the order it's best to mend things, and what the lighthouse's card says about it.
import type { Machine, MachineId } from '../game/game';
import type { Save } from '../save/record';
import { bell } from './bell';
import { foghorn } from './foghorn';
import { lantern } from './lantern';
import { mooring } from './mooring';
import { slipway } from './slipway';

export const MACHINES: Machine[] = [lantern, bell, slipway, foghorn, mooring];
export const machine = (id: MachineId): Machine => MACHINES.find(m => m.id === id)!;

const isMended = (save: Save, m: Machine) => save.machines[m.id]?.mended !== undefined;
/** The first thing that's still broken. */
export const suggested = (save: Save): MachineId | null => MACHINES.find(m => !isMended(save, m))?.id ?? null;

export type Does = 'open' | 'power' | 'press' | 'restart';
export interface RoomCard { title: string; body: string; note?: string; buttons: { label: string; does: Does; machine: MachineId }[] }

export function roomCard(save: Save, picked: MachineId | null): RoomCard {
  const next = suggested(save), working = MACHINES.filter(m => isMended(save, m)).length;
  if (!picked) {
    if (!next) return { title: 'The boathouse is awake', body: "Everything here is running your programs. The six floors above are still asleep. They haven't been built yet.", buttons: [] };
    const { name, brief } = machine(next);
    return {
      ...(working ? { title: working === 1 ? 'One machine is awake' : `${['', '', 'Two', 'Three', 'Four'][working]} machines are awake`, body: brief ? `One thing is still missing: a ${name}. This one is yours to design.` : `Next, the ${name}.` }
        : { title: 'The lighthouse is asleep', body: 'Every machine here has a small chip inside, and every chip has been given the wrong orders. Open one up, find out why, and it wakes.' }),
      buttons: [{ label: `${brief ? 'Design' : 'Open'} the ${name}`, does: 'open', machine: next }],
    };
  }
  const { id, name, note, parts, brief } = machine(picked), saved = save.machines[id];
  if (saved?.mended !== undefined) {
    return {
      title: `The ${name} works`, body: "It's running your program.",
      buttons: [
        parts.some(p => p.kind === 'button') ? { label: 'Press its button', does: 'press', machine: id } : { label: saved.on ? 'Turn it off' : 'Turn it on', does: 'power', machine: id },
        ...(brief ? [{ label: 'Start it again', does: 'restart' as const, machine: id }] : []), // its button puts it out for good
        { label: 'Open it again', does: 'open', machine: id },
      ],
    };
  }
  const first = next && MACHINES.findIndex(m => m.id === next) < MACHINES.findIndex(m => m.id === id) ? machine(next) : null;
  return { title: `The ${name}`, body: first ? (brief ? "This one's easier once everything else works." : `This one's easier after the ${first.name}.`) : '', note, buttons: [{ label: brief ? 'Design it' : 'Open it', does: 'open', machine: id }] };
}
