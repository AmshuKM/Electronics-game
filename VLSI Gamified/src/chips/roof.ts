// The rooftop wire: blue is laid over glass that has the bumps of the red strips below, and it breaks at every step.
import type { Job, Run } from '../wafer/job';
import { read } from '../wafer/wafer';
import { early, ending, whatIf } from './shared';
import { EARLY, mendRecipe, sees, TRY, UNFOUND } from './foundry';

const yes = (is: boolean) => (is ? 'yes' : 'no');

export const roof: Job = {
  bench: 'wafer',
  id: 'roof',
  district: 3,
  name: 'rooftop wire',
  note: "The lights along the roofs won't come on. The wire's fine where it's flat. It's the climbing that does it.",
  drawing: 'insulate holes blue wires',
  wafer: { wide: 44, arrives: 'thin red gates dope', masks: { gates: [[12, 15], [28, 31]], holes: [[21, 22]], wires: [[3, 40]] }, shelf: ['insulate', 'polish', 'holes', 'blue', 'wires'] },
  heads: ['The blue wire', 'Should be', 'Is'],
  judge([slice]) {
    const { blue, red, silicon } = read(slice!), ends = [blue(4), blue(39)], whole = ends[0]! >= 0 && ends[0] === ends[1], reaches = blue(21) >= 0 && blue(21) === silicon(21);
    const touches = [13, 29].some(x => red(x) >= 0 && [...ends, blue(21)].includes(red(x)));
    return {
      word: touches ? 'touches' : !whole ? 'broken' : !reaches ? 'apart' : 'works',
      rows: [
        { name: 'Whole, from end to end', want: 'yes', is: yes(whole), right: whole },
        { name: 'Joined to the green strip', want: 'yes', is: yes(reaches), right: reaches },
        { name: 'Joined to a red strip', want: 'no', is: yes(touches), right: !touches },
      ],
    };
  },
  instead: word => ({
    broken: "The wire still isn't whole from one end to the other.",
    touches: 'Now the wire touches a red strip on its way past.',
    apart: "Now the wire is whole, but it doesn't reach down to the green strip.",
  })[word] ?? 'Now the wire is wrong.',
  whatIf: ['touches'],
  notice: g => (sees(g, 'blue') ? ['found'] : []),
  steps: [
    {
      id: 'climb',
      title: 'It breaks where it climbs',
      body: "The switches are made, and now they need a wire over the top. So the recipe lays glass on them, prints a hole down to the green strip between them, and lays blue. The table says that the wire isn't whole. Press Lay blue, and follow it along from the left.",
      hints: ['Look at the top of the slice, where it goes over a red strip.', 'Press the card called Lay blue.'],
      done: g => g.did.has('found'),
    },
    {
      id: 'blame',
      title: 'Snow on a wall',
      body: "The glass has just the same **bumps** as the strips below it. Blue falls on it like snow: it lies thick on the flat, and hardly at all on the side of a step. So at each step there's a break. What would cure it?",
      hints: ['What would the blue lie on, if you could choose?', 'It never breaks where the glass is level.'],
      choices: [
        { label: 'Lay it on thicker', reply: 'That might do for one floor of wire. But the next floor would have those bumps as well as these, and real chips have ten floors and more.' },
        { label: 'Lay it on something flat', did: 'blamed' },
        { label: 'Take the wire round', reply: 'There are strips nearly everywhere on a chip. There is no way round.' },
      ],
      done: g => g.did.has('blamed'),
    },
    mendRecipe(
      'Grind it flat',
      'The glass is far thicker than the bumps are tall. So its top can be **polished** down until it\'s level, and still cover the strips. Add a step that does it, at the right moment.',
      'What has to be flat before the blue goes on?',
      'Press Insulate. Then, under Add after it, press Polish.',
    ),
    {
      id: 'works',
      title: 'Level ground',
      body: "The wire runs straight across, as if there were nothing below it. Where the hole was, blue goes down like a peg, and joins the green strip. Another floor of wire could go on top of this one, and another on top of that.",
      hints: ['Press the cards on both sides of Polish.', TRY],
      choices: [{ label: 'What if I polish for too long?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf<Run>({
      body: "Polishing flat was good. Say somebody goes for lunch and leaves it running. What happens to the wire?",
      hint: 'What lies under the glass, waiting to be reached?',
      right: 'It touches the red strips', wrong: ["It's flatter still, and better", 'It breaks again'],
      how: 'Pick Polish, and press Longer.',
      howHints: ['Polish has a time that you can change.', 'Press Polish, then press Longer once. Look at the top of the red strips.'],
      seen: g => g.word === 'touches',
      because: "It ground right through the glass to the tops of the strips, and the wire was laid straight on them. So polishers are made to stop within a hair of the right place. This is **CMP**, chemical mechanical polishing. The glass between floors is the **interlayer dielectric**, a peg between them is a **contact** or a **via**, and how well metal covers a step is **step coverage**. In new factories the wires are copper, and they're polished level too.",
    }),
    ending('The rooftops are lit', 'You looked under the thing that broke. The wire was never the trouble: it was what it was lying on.', UNFOUND, 'recipe'),
  ],
  early: early('The wire is whole, and joined where it should be', EARLY),
};
