// The ticket machine: a good inverter, but nothing ties down the well that its yellow strips lie in, so the first jolt jams it.
import { valueOf } from '../chip/circuit';
import { outputOf, type Chip } from '../game/game';
import { early, ending, instead, mend, PICK, railed, whatIf } from './shared';

const WELL = 5;
/** The same chip, with whatever is given in the row under the power rail. */
const chipWith = (top: string) => railed(17, `
${top}
...2yzyy.........
...yyzy2.........
.....r.b.........
bb3rrr.bbbbbbbbbb
.....r.b.........
...ggxg1.........
...1gxgg.........
...b.r...2.......`);
const isIn = (inputs: boolean[]) => !inputs[0]; // a coin, that is

export const tickets: Chip = {
  id: 'tickets',
  district: 2,
  name: 'ticket machine',
  note: 'It takes one coin, then prints until the roll runs out. I have to pull the plug to stop it.',
  drawing: chipWith('...b.r...........'),
  pads: [
    { name: 'Power', is: 'power', at: [0, 0] },
    { name: 'Slot empty', is: 'input', at: [0, 5] },
    { name: 'Printer', is: 'output', at: [16, 5] },
    { name: 'Ground', is: 'ground', at: [0, 10] },
  ],
  inputs: [{ name: 'Slot empty', says: ['a coin is in it', 'no coin'] }],
  starts: [true],
  output: { name: 'Printer', says: ['still', 'printing'] },
  want: isIn,
  factory: { well: WELL },
  instead: instead({
    'always on': 'Now it prints all the time.',
    'never on': 'Now it never prints at all.',
    backwards: "Now it prints when there's no coin, and stops when there is one.",
  }),
  whatIf: ['jams'],
  notice(g) {
    const facts = [...(g.jammed ? ['jammed'] : g.did.has('jammed') ? ['freed'] : []), ...(g.jammed && !isIn(g.inputs) && valueOf(outputOf(g)) === 1 ? ['stuck'] : [])];
    const spot = g.looked?.spot, isBare = !!spot && g.looked!.net < 0;
    if (g.drawing !== g.chip.drawing || !isBare) return facts;
    facts.push(spot[1] < WELL ? 'well' : 'tile');
    if (['well', 'tile'].every(f => facts.includes(f) || g.did.has(f))) facts.push('found');
    return facts;
  },
  steps: [
    {
      id: 'coin',
      title: 'It works exactly once',
      body: "It should print while there's a coin in the slot, and stop when the coin has dropped. You've met this chip before: it's an inverter, just like the shop sign's. Press Slot empty to put a coin in. Then press it again, to let the coin drop.",
      hints: ['Slot empty is a button at the left of the chip.', "Press it twice, so that it says 0 and then 1."],
      done: g => g.did.has('stuck') || g.did.has('found'),
    },
    {
      id: 'cut',
      title: 'Nothing gets through to it',
      body: "The slot is empty again, and it's still printing. The chip is hot, too, so current is pouring straight through it somewhere. Press what you like: it takes no notice. There's only one thing that a jammed chip notices.",
      hints: ['What does the owner do?', 'Press Cut the power.'],
      done: g => g.did.has('freed') || g.did.has('found'),
    },
    {
      id: 'look',
      title: 'What are the strips lying on?',
      body: "It's fine again, until the next coin. Every strip and wire is right, so look at the silicon **underneath** them. The top of the tile is a different colour. That's the **well**: silicon of another kind, which yellow strips have to lie in. Look at a bare square of it, and at a bare square lower down.",
      hints: ["A bare square is one with nothing drawn on it.", 'Tap the last square of the second row, then the last square of the seventh.'],
      done: g => g.did.has('found'),
    },
    {
      id: 'blame',
      title: 'One is tied down, and one is loose',
      body: "Near the bottom there's a small yellow square that isn't part of any switch. It's a **tap**, and it ties the silicon there to ground. The well has nothing like it. What should the well be tied to?",
      hints: ["The yellow strips in it carry 1s. The well should never be any lower than they are.", 'The other tap leads to the rail beside it.'],
      choices: [
        { label: 'Ground, like the rest', reply: 'Then current would pour out of the yellow strips, which carry a 1, straight into the well.' },
        { label: 'Power', did: 'blamed' },
        { label: "The slot's wire", reply: 'That goes up and down with every coin, and the well has to hold still.' },
      ],
      done: g => g.did.has('blamed'),
    },
    mend(
      'Tie the well down',
      'Outside the well, a **yellow** square is the tap, and it leads to ground. In the well it\'s the other way round: a **green** square, joined to power. Draw one, clear of the yellow strips, and put a joint on it that meets the power rail.',
      'A joint in the row just under the power rail touches the rail.',
      'Pick Green strip, and tap the tenth square of the second row. Then pick Joint, and tap the same square.',
      { jams: ['Still loose', "It still gives the right answers, and one coin will still jam it. The well needs a **green** square with a joint on it that leads to power, no more than 8 squares from the switch.", 'Look at bare silicon in the well: it says whether anything ties it down.', 'Pick Green strip, and tap the tenth square of the second row. Then pick Joint, and tap the same square.'] },
    ),
    {
      id: 'works',
      title: 'One coin, one ticket',
      body: "Wherever a well has an edge, the silicon makes a hidden **pair of switches** that nobody drew. A jolt can open one of them. Then it holds the other one open, and that one holds the first, so power pours to ground until it's cut off. Taps hold the silicon still, so the first one never opens.",
      hints: ['Put a few more coins in.', PICK],
      choices: [{ label: 'What if the tap is far away?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: "Say the well's only tap is at the far end of the tile, ten squares from the switch. What happens when a coin goes in?",
      hint: "Silicon isn't a good wire. What does a long way through it do?",
      right: 'It can still jam', wrong: ["It's just as safe", "It won't print at all"],
      how: 'Rub out your tap, and make another at the far right of the well. Or let the button do it. Then put a coin in.',
      howHints: ['The new tap needs a joint that touches the power rail, just like the old one.', 'Press Draw it for me, then press Slot empty until it says 0.'],
      draws: chipWith('...b.r.........1.'),
      seen: g => g.jammed && g.factory!.tied.well,
      because: "Silicon resists current, and over a long way that adds up. So a tap can only hold what's near it, and factories have a rule for how far that is. Jamming like this is **latch-up**. The two kinds of tap are **well taps** and **substrate taps**, the well is an **n-well**, and where the jolts are worst, a whole **guard ring** of taps goes round the switches.",
    }),
    ending('The ticket machine behaves', 'Every strip was right, so you looked at what was underneath. A good many faults on real chips are in something that nobody drew.'),
  ],
  early: early('It prints one ticket for one coin'),
  usually: [true],
  visit: { inputs: [false], does: 'Put a coin in', undoes: 'Let the coin drop' },
};
