// The fare gate: a good chip, but not the one on the plan. The wires from two of its inputs go to each other's red strips.
import type { Chip } from '../game/game';
import { early, ending, instead, mend, PICK, railed, whatIf } from './shared';

export const fare: Chip = {
  id: 'fare',
  district: 2,
  name: 'fare gate',
  note: "Takings are down by half. And the staff have started climbing over it.",
  drawing: railed(20, `
.1...r.b.r...r...1..
...yyzy2yzyyyzyy....
...2yzyyyzy2yzy2....
...bbRbbbRbb.r.b....
.....r...r...r.b....
bbbbb3...r...r.b....
.....r...r...r.bbbbb
bbbbbRbbbRbbb3.b....
.....r...r...r.b....
bbbbbRbbb3...r.b....
...ggxgggxgggxgGgg..
...1gxgggxg1GXGGg1..
.2.b.r...r...r...b.2`),
  pads: [
    { name: 'Power', is: 'power', at: [0, 0] },
    { name: 'Coin 1', is: 'input', at: [0, 6] },
    { name: 'Coin 2', is: 'input', at: [0, 8] },
    { name: 'Staff', is: 'input', at: [0, 10] },
    { name: 'Gate', is: 'output', at: [19, 7] },
    { name: 'Ground', is: 'ground', at: [0, 14] },
  ],
  inputs: [{ name: 'Coin 1', says: ['not paid', 'paid'] }, { name: 'Coin 2', says: ['not paid', 'paid'] }, { name: 'Staff', says: ['no card', 'card shown'] }],
  starts: [false, false, false],
  output: { name: 'Gate', says: ['open', 'shut'] },
  want: ([one, two, staff]) => !((one && two) || staff),
  factory: { well: 5 },
  plan: { green: ['Coin 1 + Coin 2', 'Staff'], yellow: ['Coin 1 + Staff', 'Coin 2 + Staff'] },
  instead: instead({
    fights: "Now there's a case where green and yellow both pull. The two sides no longer say the same rule.",
    'always on': 'Now the gate never opens.',
    'never on': 'Now the gate is always open.',
    backwards: 'Now it opens for everybody but the people who paid.',
  }),
  whatIf: ['fights'],
  notice: g => (g.drawing === g.chip.drawing && g.trial.rows.some(r => !r.ok && r.inputs.every((is, i) => is === g.inputs[i])) ? ['free', 'found'] : []),
  steps: [
    {
      id: 'free',
      title: 'Somebody gets in for nothing',
      body: 'The gate should open for **both** coins, or for a **staff card**, and stay shut for anything else. With three inputs, the table has eight cases. Go through them, and find one where the gate does the wrong thing.',
      hints: ['Try one input at a time.', 'Press Coin 2, and nothing else.'],
      done: g => g.did.has('free'),
    },
    {
      id: 'plan',
      title: 'A good chip, but the wrong one',
      body: "It runs cool, it breaks no rules, and something always pulls. So there's nothing wrong with it, except that it isn't the chip anybody asked for. Every drawing is made from a **plan**. Set the two side by side.",
      hints: ['Nothing here is badly drawn.', 'Press Compare it with the plan.'],
      choices: [{ label: 'Compare it with the plan', did: 'checked' }],
      done: g => g.did.has('checked'),
    },
    {
      id: 'blame',
      title: 'What was asked for, and what was drawn',
      body: "On the plan, there are two green roads from the gate's wire down to ground: one through **Coin 1 and Coin 2** in a row, and one through **Staff** alone. The end of the list shows the roads that are really in the drawing. What's happened?",
      hints: ['Read the green line of the list, and compare it with the plan.', 'Which name is in the place where another should be?'],
      choices: [
        { label: "There's a switch missing", reply: 'The plan has six switches, and so has the chip.' },
        { label: 'Two inputs have changed places', did: 'blamed' },
        { label: 'Green and yellow are mixed up', reply: 'Yellow is at the top and green is at the bottom, just as they should be.' },
      ],
      done: g => g.did.has('blamed'),
    },
    mend(
      'Put each input on its own strip',
      "Each input works one long red strip, which crosses the yellow and the green. The strips are fine. It's the **joints** that sit on the wrong ones. A wire can run over a red strip without touching it, so there isn't much to redraw.",
      "Coin 2's wire should be joined to the middle red strip, and Staff's to the last one.",
      'On the ninth row, rub out the joint at the fourteenth square, and put one at the tenth. On the eleventh row, rub out the joint at the tenth square, draw the blue on to the fourteenth, and put a joint there.',
    ),
    {
      id: 'works',
      title: 'As it was planned',
      body: "One gate can take in a whole rule. This one is **not (Coin 1 and Coin 2, or Staff)**, and it takes six switches. Made from separate gates it would take ten: four for a NAND, two for an inverter and four for a NOR. Wherever the greens are in a row, the yellows are side by side, just as in the night alarm.",
      hints: ['Try all eight rows of the table.', PICK],
      choices: [{ label: 'What if I only change the green side?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: 'Say you join the green strip to ground between the two coin switches, and leave the yellow side as it is. Then Coin 2 goes in alone. What does the gate do?',
      hint: 'Follow green down from the gate\'s wire, then follow yellow down from power. Which of them has an open road?',
      right: 'Both sides pull, and it gets hot', wrong: ['It opens, as if both had been paid', 'Nothing changes'],
      how: 'Put a joint on the green strip between the first two red strips, on its lower row. Draw blue from it down to the ground rail. Then put in Coin 2 alone.',
      howHints: ['It needs Coin 1 at 0, Coin 2 at 1, and Staff at 0.', 'The joint goes on the eighth square of the thirteenth row, and the blue on the square under it. Then press the coins until only Coin 2 says 1.'],
      seen: g => g.word === 'fights' && g.now.hot,
      because: "Green had a new road to ground, but yellow didn't give up its road to power. **The two sides are one rule, written twice**, so nobody may change just one of them. A gate of this shape is an **AOI**, for AND, OR, INVERT. Its two sides are the **pull-down** and **pull-up** networks. Comparing a drawing with its plan is called **LVS**, and every real chip has to pass it.",
    }),
    ending('The fare gate is fair', 'The chip did nothing wrong by its own lights. You found the fault by asking what it was meant to be.'),
  ],
  early: early('The gate opens for the right people'),
  usually: [false, false, false],
  visit: { inputs: [true, true, false], does: 'Put both coins in', undoes: 'Let them through' },
};
