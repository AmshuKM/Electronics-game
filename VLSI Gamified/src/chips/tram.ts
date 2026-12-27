// The tram stop's lamp: a design brief on a blank tile. It should light when either button is pressed.
import type { Chip } from '../game/game';
import { instead, PICK, pullChecks, switchesIn as switches } from './shared';

const RAIL = 'b'.repeat(21), BARE = '.'.repeat(21), PAD = `b${'.'.repeat(20)}`;
/** The first half of the usual answer: a NOR, with its wire waiting for an inverter. */
const NOR = `
bbbbbbbbbbbbbbbbbbbbb
..b.r...r............
..2yzyyyzyy..........
..yyzyyyzy2..........
bb3rr...r.b..........
....r...r.bbb.......b
bbbbRbb3r.b..........
..ggxgggxgGgg........
..1gxg1GXGGg1........
..b.r...r...b........
bbbbbbbbbbbbbbbbbbbbb`.trim();

const WHY: Record<string, [title: string, nudge: string]> = {
  adrift: ['Something is adrift', 'For every case, there should be a road of open switches from the output to power or to ground. Set the inputs to a case that\'s wrong, and look for it.'],
  fights: ['Power is leaking to ground', 'Wherever one colour has its switches in a row, the other should have them side by side.'],
  short: ['Power meets ground', 'Look at the power rail. Everything joined to it lights up, and ground shouldn\'t.'],
  weak: ['Right, but weak', 'Yellow belongs next to power, and green next to ground.'],
  backwards: ['Exactly backwards', 'Right in every case, only the wrong way round. What turns a level into its opposite?'],
};

export const tram: Chip = {
  id: 'tram',
  district: 1,
  name: 'tram stop lamp',
  note: "The driver can't see who's waiting. Could there be a lamp, and a button at each end of the bench?",
  drawing: [RAIL, BARE, BARE, BARE, PAD, `${'.'.repeat(20)}b`, PAD, BARE, BARE, BARE, RAIL].join('\n'),
  pads: [
    { name: 'Power', is: 'power', at: [0, 0] },
    { name: 'Left', is: 'input', at: [0, 4] },
    { name: 'Right', is: 'input', at: [0, 6] },
    { name: 'Lamp', is: 'output', at: [20, 5] },
    { name: 'Ground', is: 'ground', at: [0, 10] },
  ],
  inputs: [{ name: 'Left', says: ['up', 'pressed'] }, { name: 'Right', says: ['up', 'pressed'] }],
  starts: [false, false],
  output: { name: 'Lamp', says: ['dark', 'lit'] },
  want: ([left, right]) => left! || right!,
  instead: instead({}),
  whatIf: [],
  notice: () => [],
  brief: {
    step: g => (g.circuit.switches.length ? 'build' : 'blank'),
    checks(g) {
      const { trial: { faults, rows }, circuit } = g, begun = circuit.switches.length > 0 && !faults.has('short');
      return [{ says: 'Right in all four cases', done: begun && rows.every(r => r.ok || r.level.startsWith('weak')) && !faults.has('wrong') }, ...pullChecks(g)];
    },
  },
  steps: [
    {
      id: 'blank',
      title: 'A tile of your own',
      body: "The lamp should light when somebody presses **either** button, or both. Nothing is broken here, because nothing has been drawn: there are only the rails and the pads. You've met every part you need.",
      hints: [
        'The alarm turned upside down says 1 only when both of its inputs are 0. How does that compare with what you want?',
        "Draw a NOR, and put an inverter after it. If you'd like the NOR done for you, press Start me off.",
      ],
      choices: [{ label: 'Start me off', draws: NOR }],
      done: () => false,
    },
    {
      id: 'build',
      title: g => WHY[g.word]?.[0] ?? 'Coming along',
      body: g => (g.word === 'backwards' ? "It's right in every case, only the wrong way round. You've mended that before, in the bakery."
        : `The list says how your drawing does, and the table shows every case. ${switches(g) === 1 ? "There's one switch" : `There are ${switches(g)} switches`} on the tile so far.`),
      hints: [
        g => WHY[g.word]?.[1] ?? 'Find a row of the table that\'s wrong, set the buttons to match it, and use Look to follow the wire back from the lamp.',
        'After the NOR, draw an inverter like the shop sign\'s: yellow above, green below, one red strip down across both, and blue from the right-hand joints to the lamp.',
      ],
      done: () => false,
    },
    {
      id: 'works',
      title: 'Somebody is waiting',
      body: g => {
        const n = switches(g);
        return `Your own chip, and it's right in every case. It has ${n} switches. ${n === 6 ? "That's the usual number: four in a NOR and two in an inverter." : n < 6 ? "The usual number is six, so you've found something clever." : 'The usual number is six, if you\'d ever like to try for fewer.'} Chip makers call this rule an **OR** gate.`;
      },
      hints: ['There\'s more than one way to do it. A NAND with an inverter on each of its inputs works too.', PICK],
      choices: [{ label: 'Back to the city', leave: true }, { label: 'Start again', again: true }],
      done: () => false,
    },
  ],
  usually: [false, false],
  visit: { inputs: [true, false], does: 'Press a button', undoes: 'Let go' },
};
