// The Foundry's commission: a whole inverter from a bare wafer, in as few masks as the learner can manage.
import type { Job, Run } from '../wafer/job';
import { hasMask, read, type Slice } from '../wafer/wafer';
import { TRY } from './foundry';
import { LANDINGS } from './watch';

type Fault = 'green' | 'yellow' | 'apart' | 'joined';
const [GROUND, OUT, POWER] = [5, 25, 48]; // a column under each of the three wires
/** What's still missing from one finished slice. */
function faultsIn(slice: Slice): Set<Fault> {
  const { switches, blue, red, silicon, ground, power } = read(slice), faults = new Set<Fault>(), green = switches.find(s => s.kind === 'green' && !s.inWell), yellow = switches.find(s => s.kind === 'yellow' && s.inWell);
  if (!green) faults.add('green');
  if (!yellow) faults.add('yellow');
  const [g, o, p] = [blue(GROUND), blue(OUT), blue(POWER)], reaches = (wire: number, x: number | undefined) => wire >= 0 && x !== undefined && wire === silicon(x);
  if (!reaches(g, green?.ends[0]) || !reaches(o, green?.ends[1]) || !reaches(o, yellow?.ends[0]) || !reaches(p, yellow?.ends[1])) faults.add('apart');
  const wires = [g, o, p].filter(w => w >= 0), gates = slice.map((_, x) => red(x)).filter(r => r >= 0);
  if (new Set(wires).size < wires.length || o === ground || o === power || g === power || p === ground || gates.some(r => wires.includes(r))) faults.add('joined');
  return faults;
}
const FAULTS: Fault[] = ['green', 'yellow', 'joined', 'apart'];
const SAYS: Record<Fault, string> = { green: 'no green switch', yellow: 'no yellow switch', joined: 'wires that touch', apart: 'wires that miss' };
export const masksIn = (g: Pick<Run, 'cards'>) => g.cards.filter(c => hasMask(c.does) || c.does === 'light').length;

const WHY: Record<string, [title: string, nudge: string]> = {
  green: ['It needs a green switch', "On the left, outside the well: red on thin glass, with green on both sides of it. Dope after the red is printed, so that the ends line themselves up."],
  yellow: ['It needs a yellow switch', "On the right, inside the well. Yellow needs a mask, or it would spoil the green ends too."],
  joined: ['Something touches', "Tap along the slice. Green that reaches the edge of the well is joined to power. Thick glass left between the two switches keeps the doping apart, and so does a mask for the green."],
  apart: ["The wires don't reach", 'They need glass under them, holes down to the four ends, and level ground to run on.'],
};

export const inverter: Job = {
  bench: 'wafer',
  id: 'inverter',
  district: 3,
  name: 'inverter',
  note: "The furnace door has a chip of its own, and it's worn out. There's a bare wafer on the bench. You know enough now.",
  drawing: '',
  wafer: {
    wide: 56, arrives: '', slips: 'gates', shelf: ['glass', 'islands', 'well', 'thin', 'red', 'gates', 'dope', 'masked', 'yellow', 'insulate', 'polish', 'holes', 'blue', 'wires'],
    masks: { islands: [[4, 21], [32, 51]], well: [[28, 55]], gates: [[11, 14], [40, 43]], masked: [[4, 21]], yellow: [[32, 51]], holes: [[5, 6], [18, 19], [34, 35], [48, 49]], wires: [[3, 8], [17, 36], [47, 52]] },
  },
  heads: ['Red lands', 'Should be', 'Is'],
  judge(slices) {
    const all = slices.map(s => { const faults = faultsIn(s); return FAULTS.find(f => faults.has(f)); });
    return { word: all.find(Boolean) ?? 'works', rows: all.map((f, i) => ({ name: LANDINGS[i]!, want: 'an inverter', is: f ? SAYS[f] : 'an inverter', right: !f })) };
  },
  instead: () => '',
  whatIf: [],
  notice: () => [],
  brief: {
    step: g => (g.cards.length ? 'build' : 'blank'),
    checks(g) {
      const finished = g.slices.at(-1)!, faults = faultsIn(finished), begun = g.cards.length > 0;
      return [
        { says: 'A green switch, outside the well', done: !faults.has('green') },
        { says: 'A yellow switch, inside the well', done: !faults.has('yellow') },
        { says: 'All four ends reached by their wires', done: !faults.has('apart') },
        { says: "Nothing touching that shouldn't", done: begun && !faults.has('joined') },
        { says: 'All of it wherever the red lands', done: g.word === 'works' },
      ];
    },
  },
  steps: [
    {
      id: 'blank',
      title: 'From bare silicon',
      body: "Make the shop sign's inverter, all of it: a green switch on the left, a yellow one in a **well** on the right, and three wires over the top, for ground, the output and power. Every card you've met is here, and each mask knows its place. Masks cost more than anything else in a factory, so use as few as you can.",
      hints: ['Go from the bottom up: silicon first, then red, then the ends, then glass, and blue last of all.', "Press Start me off. You'll get the well and the red strips, and the ends come next."],
      choices: [{ label: 'Start me off', draws: 'glass islands well thin red gates' }],
      done: () => false,
    },
    {
      id: 'build',
      title: g => WHY[g.word]?.[0] ?? 'Coming along',
      body: g => `The list says how the finished wafer does, and the table tries the red's mask in three places. ${masksIn(g) === 1 ? "There's one mask" : `There are ${masksIn(g)} masks`} in your recipe so far. New cards go in after the one you've picked.`,
      hints: [
        g => WHY[g.word]?.[1] ?? 'Go along the recipe a card at a time, and stop where the wafer isn\'t what you wanted.',
        'Seven masks will do it like this: Grow glass, Print islands, Print the well, Thin glass, Lay red, Print red, Dope masked, Yellow masked, Insulate, Polish, Print holes, Lay blue, Print blue.',
      ],
      done: () => false,
    },
    {
      id: 'works',
      title: 'Out of the furnace',
      body: g => {
        const n = masksIn(g);
        return `A whole inverter, from bare silicon, in ${n} masks. ${n < 6 ? "That's fewer than the builder of this game ever managed." : n === 6 ? "The plain way takes seven, so you've saved one." : 'It can be done in six. Does every mask do something that nothing else would have done?'} A modern chip takes more than sixty, and three months on the way. Its switches stand up like fins, so that the red can hold them on three sides. But it's these same steps, over and over.`;
      },
      hints: ['Yellow is the heavier dose, so it wins wherever it lands on green. And thick glass keeps every doping off.', TRY],
      choices: [{ label: 'Back to the city', leave: true }, { label: 'Start again', again: true }],
      done: () => false,
    },
  ],
};
