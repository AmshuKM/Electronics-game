// The street lamp: its wire lies on the end of the yellow strip, but nothing joins the two.
import type { Chip } from '../game/game';
import { valueOf } from '../chip/circuit';
import { outputOf } from '../game/game';
import { early, ending, instead, mend, PICK, whatIf } from './shared';

const isNight = (inputs: boolean[]) => !inputs[0];

export const lamp: Chip = {
  id: 'lamp',
  district: 1,
  name: 'street lamp',
  note: "It's been dark out here for weeks. I've walked into the postbox twice.",
  drawing: `
bbbbbbbbbbb
...b.r.....
...2yzyy...
...yyzyY...
.....r.b...
bb3rrr.bbbb
...........`.trim(),
  pads: [
    { name: 'Power', is: 'power', at: [0, 0] },
    { name: 'Daylight', is: 'input', at: [0, 5] },
    { name: 'Lamp', is: 'output', at: [10, 5], drains: true },
  ],
  inputs: [{ name: 'Daylight', says: ['night', 'day'] }],
  starts: [true],
  output: { name: 'Lamp', says: ['dark', 'lit'] },
  want: isNight,
  instead: instead({
    'always on': 'Now the lamp is lit all day as well.',
    'never on': 'The lamp still never comes on.',
    backwards: 'Now the lamp is lit by day and dark at night.',
    adrift: "Now the red strip isn't joined to anything, so nobody can say whether it's shutting the yellow one.",
  }),
  whatIf: ['always on'],
  notice(g) {
    if (g.drawing !== g.chip.drawing || !isNight(g.inputs)) return [];
    const facts = ['night'], { looked, circuit } = g;
    if (!looked) return facts;
    const [x, y] = looked.spot, end = circuit.net([6, 3], 2);
    if (looked.net === circuit.net([10, 5], 8)) facts.push('wire');
    if (looked.net === end || (x === 7 && (y === 2 || y === 3))) facts.push('strip');
    if (facts.length === 3 || (facts.includes('wire') && g.did.has('strip')) || (facts.includes('strip') && g.did.has('wire'))) facts.push('found');
    return facts;
  },
  steps: [
    {
      id: 'night',
      title: 'It should come on at night',
      body: "This is the street lamp's chip, made big enough to draw on. **Blue** strips are wires. The long one along the top is **power**, which always carries a 1. The lamp lights when a 1 reaches it. Press Daylight to make it night.",
      hints: ['Daylight is a button at the left of the chip.', 'Press Daylight, so that it says 0.'],
      done: g => g.did.has('night') || g.did.has('found'),
    },
    {
      id: 'look',
      title: 'Night, and still dark',
      body: "So the 1 isn't getting from the power rail to the lamp. **Look** is picked already. Tap the way it should go: down from the rail, along the yellow strip, and out along the blue wire to the lamp. What does each one carry?",
      hints: ['A bright line runs down everything that carries a 1.', "Tap the right-hand end of the yellow strip, where the blue wire lies on top of it."],
      done: g => g.did.has('found'),
    },
    {
      id: 'blame',
      title: 'Where does the 1 stop?',
      body: 'The yellow strip carries a 1 right to its end. The blue wire lies on top of that very end, and gets nothing. What\'s missing?',
      hints: ['Compare it with the other end of the yellow strip.', 'The left-hand end has a brass joint on it.'],
      choices: [
        { label: 'The wire is broken', reply: 'The wire is whole, all the way to the lamp. Look at it, and every bit of it lights up together.' },
        { label: 'A joint between the two', did: 'blamed' },
        { label: 'The red strip is in the way', reply: 'At night the red strip carries a 0, and that lets current through a yellow one. The 1 has already got past it.' },
      ],
      done: g => g.did.has('blamed'),
    },
    mend(
      "Crossing isn't joining",
      "On a chip, wires run over each other all the time, and nothing passes between them unless there's a **joint**. Pick Joint, and put one where the blue wire lies on the end of the yellow strip.",
      'Compare the two ends of the yellow strip.',
      'Pick Joint, then tap the eighth square of the fourth row, where the blue wire covers the yellow strip.',
    ),
    {
      id: 'works',
      title: 'And there it is',
      body: "Press Daylight both ways. Where the red strip crosses the yellow one, it makes a **switch**. A 1 on the red shuts the yellow road, and a 0 opens it. That's all a switch on a chip is: one strip across another.",
      hints: ['Watch the bright line stop where the red strip crosses.', PICK],
      choices: [{ label: 'What if I take the red away?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: 'Say you rub out the red strip just where it crosses the yellow one. What will the lamp do?',
      hint: "With nothing across it, what's a yellow strip?",
      right: 'It stays on, day and night', wrong: ['It never comes on', 'It comes on by day instead'],
      how: 'Pick Rub out, and drag down the two squares where red crosses yellow. Then try both day and night.',
      howHints: ["Rub out takes the top layer, so the yellow stays.", 'They\'re the sixth squares of the third and fourth rows. After that, press Daylight so that it says 1.'],
      seen: g => g.word === 'always on' && !isNight(g.inputs) && valueOf(outputOf(g)) === 1,
      because: "With nothing across it, a strip is only a road, and the 1 goes straight through. Here are the names that chip makers use. Blue is **metal**, red is **polysilicon**, yellow is **p-type diffusion**, and a joint is a **contact**. The switch is a **pMOS transistor**. The chip in a phone has billions of them.",
    }),
    ending('The street lamp is lit', "You found the fault by following the 1 until it stopped, not by guessing. That's how faults on real chips are found, too."),
  ],
  early: early('The lamp comes on at night'),
  usually: [false],
  visit: { inputs: [true], does: 'Let the sun up', undoes: 'Make it night' },
};
