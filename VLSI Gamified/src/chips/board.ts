// The notice board: right on paper, but two of its wires meet at a corner and one red strip stops short, so what's made is dead.
import type { Chip } from '../game/game';
import { early, ending, instead, mend, PICK, railed, whatIf } from './shared';

/** The same gate with more room between everything than anybody needs. */
const ROOMY = railed(15, `
.b..r....r.....
.2yyzyyyyzyy...
.yyyzyyyyzy2...
bb3rr....r.b...
....r....r.bbbb
bbbbRbb3rr.b...
.gggxggggxgGgg.
.1ggxgg1GXGGg1.
.b..r....r...b.`);

export const board: Chip = {
  id: 'board',
  district: 2,
  name: 'notice board',
  note: 'We checked the drawing three times. Then the chip came back from the factory, and it does nothing.',
  drawing: railed(15, `
..b.r...r......
..2yzyyyzyy....
..yyzyyyzy2....
bb3rr...r.b....
....r...r.bbbbb
bbbbRb3rr.b....
..ggxgg1XGGgg..
..1gxgggxggg1..
..b.....r...b..`),
  pads: [
    { name: 'Power', is: 'power', at: [0, 0] },
    { name: 'Daylight', is: 'input', at: [0, 4] },
    { name: 'Empty', is: 'input', at: [0, 6] },
    { name: 'Board', is: 'output', at: [14, 5] },
    { name: 'Ground', is: 'ground', at: [0, 10] },
  ],
  inputs: [{ name: 'Daylight', says: ['night', 'day'] }, { name: 'Empty', says: ['a notice on it', 'nothing on it'] }],
  starts: [true, false],
  output: { name: 'Board', says: ['dark', 'lit'] },
  want: ([day, empty]) => !day && !empty,
  factory: {},
  onPaper: true,
  instead: instead({
    fights: "It still goes wrong when it's made. The frames show which squares break a rule.",
    'never on': 'Now the board never lights up.',
    'always on': 'Now the board is lit all the time.',
  }),
  whatIf: [],
  notice(g) {
    if (g.drawing !== g.chip.drawing) return [];
    const facts = g.inputs.some(Boolean) ? [] : ['dead'], [x, y] = g.looked?.spot ?? [-1, -1];
    if ((x === 6 && y === 6) || (x === 7 && y === 7)) facts.push('corner');
    if (x === 4 && y === 8) facts.push('short');
    if (['corner', 'short'].every(f => facts.includes(f) || g.did.has(f))) facts.push('found');
    return facts;
  },
  steps: [
    {
      id: 'dead',
      title: "Right on paper, dead when it's made",
      body: "The board should light up at night, if there's a notice on it. This time the table has two answers: what the drawing does **on paper**, and what the chip does now that it's been **made**. Press Daylight, to make it night.",
      hints: ['Daylight is a button at the left of the chip.', 'Press Daylight, so that it says 0.'],
      done: g => g.did.has('dead') || g.did.has('found'),
    },
    {
      id: 'check',
      title: 'Nobody drew it wrong',
      body: "On paper, every case is right. But a factory prints strips far smaller than anything you could see, and their edges come out soft. So it has **rules** about what it can print, and a checker that goes over every square.",
      hints: ['The table says the drawing is fine. So what else could it be?', 'Press Check the rules.'],
      choices: [{ label: 'Check the rules', did: 'checked' }],
      done: g => g.did.has('checked') || g.did.has('found'),
    },
    {
      id: 'look',
      title: 'Three squares are marked',
      body: 'Each frame is round a square that breaks a rule. Look at them, and see what the factory made of them.',
      hints: ['Two of them meet at a corner, near the middle of the chip.', 'Tap the seventh square of the seventh row. Then tap the fifth square of the ninth row, where red crosses the bottom of the green.'],
      done: g => g.did.has('found'),
    },
    mend(
      'Give everything room',
      "Two wires that only met at a corner **ran together**. And a red strip that stopped level with the green came out short, so **current gets round its end**. Keep a clear square between things that aren't joined, corners too. And carry red one square past whatever it crosses.",
      'Mend the red first: see how far the other one goes past the green. Then take the wire on the green out from the row below.',
      "Pick Red strip, and tap the fifth square of the tenth row. Then rub out the joint at the eighth square of the eighth row, and the blue from there to the tenth square. Last, draw blue along the ninth row from the eighth square to the eleventh, and put a joint at the eighth.",
    ),
    {
      id: 'works',
      title: 'Made, and lit',
      body: "What was drawn and what was made agree at last. Every factory publishes its rules, and a drawing is checked against them before anybody pays to have it made. The grid has been keeping one rule for you all along: a strip is never thinner than one square, because that's the thinnest this factory can print.",
      hints: ['Try all four rows of the table.', PICK],
      choices: [{ label: 'What if I leave even more room?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: 'Say you draw it all again with wider gaps, just to be on the safe side. Will it work any better?',
      hint: 'The rules are kept already. What would the extra room be for?',
      right: 'No, but it takes more silicon', wrong: ['Yes, it will be stronger', 'No, it will stop working'],
      how: "That's a lot of drawing, so there's a button for it. Watch how many squares wide it is, at the top of the screen.",
      howHints: ['Undo brings your own drawing back.', 'Press Draw it for me.'],
      draws: ROOMY,
      seen: g => g.word === 'works' && g.factory!.wide >= 13,
      because: "It gives the very same answers, from more silicon, and silicon is paid for by the square. Draw everything at twice the size, and it would take four times as much. So designers go right up to the rules, and no further. These are **design rules**, and checking them is **DRC**. The gap is **minimum spacing**, and red going past the strip is **gate extension**.",
    }),
    ending('There is a notice up', "You didn't argue with the table. You asked what was different between the paper and the chip, and looked there."),
  ],
  early: early("The board works, even when it's been made"),
  usually: [false, false],
  visit: { inputs: [false, true], does: 'Take the notice down', undoes: 'Put it back up' },
};
