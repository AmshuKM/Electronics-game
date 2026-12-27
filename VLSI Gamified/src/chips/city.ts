// The city: which chips are in it, which to do next, and what the card says there.
import { fits, isDesign, type Chip, type ChipId, type District } from '../game/game';
import type { Save } from '../save/record';
import { fitsJob, type Job } from '../wafer/job';
import { alarm } from './alarm';
import { bakery } from './bakery';
import { bargain } from './bargain';
import { board } from './board';
import { fare } from './fare';
import { first } from './first';
import { inverter } from './inverter';
import { lamp } from './lamp';
import { library } from './library';
import { news } from './news';
import { roof } from './roof';
import { sign } from './sign';
import { tickets } from './tickets';
import { tram } from './tram';
import { watch } from './watch';

/** A chip is mended on one of two benches: some have a drawing, and some a recipe. */
export type AnyChip = Chip | Job;
export const isJob = (c: AnyChip): c is Job => 'bench' in c;
export const CHIPS: AnyChip[] = [lamp, sign, bakery, alarm, tram, board, tickets, fare, news, library, first, watch, roof, bargain, inverter];
/** Whether stored text could be this chip's drawing, or its recipe. */
export const fitsChip = (c: AnyChip, text: string) => (isJob(c) ? fitsJob(c, text) : fits(c, text));
export const chipsIn = (district: District) => CHIPS.filter(c => c.district === district);
export const chip = (id: ChipId): AnyChip => CHIPS.find(c => c.id === id)!;

export const isAwake = (save: Save, id: ChipId) => save.chips[id]?.mended !== undefined;
/** The first thing in this district that still needs doing. */
export const suggested = (save: Save, district: District): ChipId | null => chipsIn(district).find(c => !isAwake(save, c.id))?.id ?? null;

export const DISTRICTS: { id: District; name: string; silent: [title: string, body: string]; awake: string }[] = [
  {
    id: 1, name: 'Lantern Street',
    silent: ['The city is silent', 'Everything here is worked by a small chip, and a chip is only a drawing: strips of different colours, laid across each other. These ones were drawn wrong. Open one up, find out why, and that part of the city wakes.'],
    awake: 'Every light on it is worked by a chip that you drew.',
  },
  {
    id: 2, name: 'The Drawing Office',
    silent: ['The Drawing Office is shut', "This is where the city's chips are drawn before they go off to be made. A drawing can be right and still be impossible to make, or right and not what anybody asked for. That's what went wrong here."],
    awake: 'Every chip on this square could go to a factory tomorrow.',
  },
  {
    id: 3, name: 'The Foundry',
    silent: ['The Foundry is cold', "This is where drawings become things. A chip is printed on a slice of silicon with light, one layer on top of another, from a recipe. Every recipe here has something wrong with it."],
    awake: 'The furnaces are lit, and what comes out of them works.',
  },
];
const districtOf = (id: District) => DISTRICTS.find(d => d.id === id)!;
/** Where somebody should find themselves when they come back: where they last drew something, unless there's nothing left to do there. */
export function startsIn(save: Save): District {
  const [last] = CHIPS.filter(c => save.chips[c.id]).sort((a, b) => save.chips[b.id]!.changed - save.chips[a.id]!.changed);
  return last && suggested(save, last.district) ? last.district : DISTRICTS.find(d => suggested(save, d.id))?.id ?? last?.district ?? 1;
}

export interface CityCard { title: string; body: string; note?: string; buttons: { label: string; does: 'open' | 'visit' | 'go'; to: ChipId | District }[] }
const COUNTED = ['', '', 'Two', 'Three', 'Four'];

export function cityCard(save: Save, district: District, picked: ChipId | null, visiting: ReadonlySet<ChipId>): CityCard {
  const next = suggested(save, district), awake = chipsIn(district).filter(c => isAwake(save, c.id)).length, here = districtOf(district);
  if (!picked) {
    if (!next) {
      const on = DISTRICTS.find(d => suggested(save, d.id));
      return { title: `${here.name} is awake`, body: `${here.awake} ${on ? '' : "The rest of the city is still dark, and hasn't been built yet."}`.trim(), buttons: on ? [{ label: `Go to ${on.name.replace('The', 'the')}`, does: 'go', to: on.id }] : [] };
    }
    const { name } = chip(next), design = isDesign(chip(next)), buttons: CityCard['buttons'] = [{ label: `${design ? 'Design' : 'Open'} the ${name}`, does: 'open', to: next }];
    if (!awake) return { title: here.silent[0], body: here.silent[1], buttons };
    return { title: awake > 1 ? `${COUNTED[awake]} ${district === 3 ? 'recipes are right' : 'chips are mended'}` : district === 1 ? 'One light is on' : district === 2 ? 'One chip is mended' : 'One recipe is right', body: design ? `One thing is still missing: a ${name}. This one is yours to design.` : `Next, the ${name}.`, buttons };
  }
  const it = chip(picked), { id, name, note } = it, design = isDesign(it);
  if (isAwake(save, id)) {
    return {
      title: `The ${name} works`, body: isJob(it) ? "It's made by your recipe." : "It's running your drawing.",
      buttons: isJob(it) ? [{ label: 'Open it again', does: 'open', to: id }] : [{ label: visiting.has(id) ? it.visit.undoes : it.visit.does, does: 'visit', to: id }, { label: 'Open it again', does: 'open', to: id }],
    };
  }
  const first = next && CHIPS.indexOf(chip(next)) < CHIPS.indexOf(chip(id)) ? chip(next) : null;
  return { title: `The ${name}`, body: first ? `This one's easier ${design ? 'once everything else works' : `after the ${first.name}`}.` : '', note, buttons: [{ label: design ? 'Design it' : 'Open it', does: 'open', to: id }] };
}
