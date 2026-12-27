// The library cell: a design brief with no table to match. Whatever the learner's drawing does, cleanly, is what it's for.
import type { Trial } from '../chip/circuit';
import type { Chip } from '../game/game';
import { instead, PICK, pullChecks, railed, shortChecks, switchesIn } from './shared';

const REDS = '....r.r.r........', BARE = '.'.repeat(17), PAD = `b${'.'.repeat(16)}`;
/** Three switches on unbroken strips, tied down and joined to the inputs, with nothing said yet about power, ground or the output. */
const THREE = railed(17, `
.1..r.r.r......1.
...yzyzyzy.......
${REDS}
${REDS}
${REDS}
bbbb3.r.r........
${REDS}
bbbbRb3.r.......b
${REDS}
bbbbRbRb3........
${REDS}
${REDS}
${REDS}
...gxgxgxg.......
.2..r.r.r......2.`);

const isIn = (n: number, i: number, many: number) => (n >> (many - 1 - i)) & 1;
/** Which inputs ever make a difference to what comes out. */
export const used = ({ rows }: Pick<Trial, 'rows'>) => rows[0]!.inputs.map((_, i) => i).filter(i => rows.some((r, n) => r.level !== rows[n ^ (1 << (rows[0]!.inputs.length - 1 - i))]!.level));
const all = (v: number[]) => v.every(Boolean), any = (v: number[]) => v.some(Boolean);
const KNOWN: [name: string, says: string, rule: (v: number[]) => boolean, many?: number][] = [
  ['NAND', "it says 0 only when everything going in is 1", v => !all(v)], ['NOR', 'it says 1 only when everything going in is 0', v => !any(v)],
  ['AND', 'it says 1 only when everything going in is 1', all], ['OR', 'it says 0 only when everything going in is 0', any],
  ['AOI21', "it's the fare gate's rule, AND, then OR, then INVERT", ([a, b, c]) => !((a && b) || c), 3], ['OAI21', "it's the news-stand's rule, OR, then AND, then INVERT", ([a, b, c]) => !((a || b) && c), 3],
  ['XOR', 'it says 1 when the two going in are different', ([a, b]) => a !== b, 2], ['XNOR', 'it says 1 when the two going in are the same', ([a, b]) => a === b, 2],
];
const ORDERS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
/** What engineers call the gate, whichever way round its inputs are, or null if it has no usual name. */
export function nameOf(trial: Pick<Trial, 'rows'>): { name: string; says: string } | null {
  const inputs = used(trial), many = trial.rows[0]!.inputs.length;
  const got = KNOWN.find(([, , rule, only]) => (!only || only === inputs.length) && ORDERS.some(order => trial.rows.every((r, n) => {
    const v = inputs.map(i => isIn(n, i, many));
    return rule(order.filter(i => i < v.length).map(i => v[i]!)) === (r.level === '1');
  })));
  return got ? { name: `${got[0]}${['AOI21', 'OAI21'].includes(got[0]) ? '' : inputs.length}`, says: got[1] } : null;
}

const WHY: Record<string, [title: string, nudge: string]> = {
  adrift: ['Something is adrift', 'Each end of a strip, and each square between two switches, can lead to power, to ground, to the lamp, or nowhere. Set the inputs to a case that\'s adrift, and look for a road that should be there.'],
  fights: ['Power is leaking to ground', 'Wherever green has its switches in a row, yellow should have them side by side, and the other way round.'],
  short: ['Power meets ground', "Look at the power rail. Everything joined to it lights up, and ground shouldn't."],
  weak: ['Right, but weak', 'Yellow belongs next to power, and green next to ground.'],
  jams: ['It could jam', 'Every switch needs a tap within 8 squares: green in the well, joined to power, and yellow outside it, joined to ground.'],
  rules: ['It breaks a rule', 'The frames show where. Look at one, and it says what the matter is.'],
  wide: ['Too wide', "Where two switches have the same thing between them, they can share a square."],
  idle: ['Always the same answer', "It has to depend on at least two of its inputs. Which of them does it ignore?"],
};

export const library: Chip = {
  id: 'library',
  district: 2,
  name: 'library cell',
  note: "This library lends out drawings, not books. There's a gap on the shelf. Would you draw something for it?",
  drawing: railed(17, [BARE, BARE, BARE, BARE, BARE, PAD, BARE, `b${'.'.repeat(15)}b`, BARE, PAD, BARE, BARE, BARE, BARE, BARE].join('\n')),
  pads: [
    { name: 'Power', is: 'power', at: [0, 0] },
    { name: 'A', is: 'input', at: [0, 6] },
    { name: 'B', is: 'input', at: [0, 8] },
    { name: 'C', is: 'input', at: [0, 10] },
    { name: 'Lamp', is: 'output', at: [16, 8] },
    { name: 'Ground', is: 'ground', at: [0, 16] },
  ],
  inputs: ['A', 'B', 'C'].map(name => ({ name, says: ['off', 'on'] as [string, string] })),
  starts: [false, false, false],
  output: { name: 'Lamp', says: ['dark', 'lit'] },
  want: () => false, // never asked, because the brief says that the drawing decides
  factory: { well: 5, slot: 9 },
  word: trial => (trial.word === 'works' && used(trial).length < 2 ? 'idle' : undefined),
  instead: instead({}),
  whatIf: [],
  notice: () => ['checked'],
  brief: {
    own: true,
    step: g => (g.circuit.switches.length ? 'build' : 'blank'),
    checks: g => [...pullChecks(g), { says: 'Uses at least two inputs', done: g.circuit.switches.length > 0 && !g.trial.faults.has('adrift') && used(g.trial).length > 1 }, ...shortChecks(g)],
  },
  steps: [
    {
      id: 'blank',
      title: 'Something for the shelf',
      body: "A library cell is a gate that anybody may borrow, so it has to be clean: pulled properly in every case, inside every rule, and narrow enough for its slot. What it **does** is up to you. There's no table to match this time. The table shows what you've made.",
      hints: ["A NAND of all three inputs is a good first one: green switches in a row, and yellow ones side by side.", "Press Start me off. You'll get three switches on each strip, with their inputs joined up. What you join to power, to ground and to the lamp decides which gate it is."],
      choices: [{ label: 'Start me off', draws: THREE }],
      done: () => false,
    },
    {
      id: 'build',
      title: g => WHY[g.word]?.[0] ?? 'Coming along',
      body: g => `The list says how your drawing does, and the table shows what comes out in each case. ${switchesIn(g) === 1 ? "There's one switch" : `There are ${switchesIn(g)} switches`} on the tile so far.`,
      hints: [
        g => WHY[g.word]?.[1] ?? 'Decide what the green side should do first. Then give yellow the opposite: side by side where green is in a row.',
        'For a NAND: on green, join the left-hand end to ground and the right-hand end to the lamp. On yellow, go along the strip and join its squares to power, lamp, power, lamp. One blue wire can link the two lamp squares, two rows below the strip.',
      ],
      done: () => false,
    },
    {
      id: 'works',
      title: g => { const known = nameOf(g.trial); return known ? `You've made ${/^[AOX]/.test(known.name) ? 'an' : 'a'} ${known.name}` : "You've made something new"; },
      body: g => {
        const known = nameOf(g.trial), n = switchesIn(g), wide = g.factory!.wide;
        return `It's on the shelf, and it passes every check. ${known ? `In a real library it would be filed under **${known.name}**: ${known.says}.` : "It has no usual name, so you may choose one."} It has ${n} switches, and takes ${wide} squares of the slot. Real libraries hold hundreds of cells like this, and most of the chips you own were put together from them.`;
      },
      hints: ['Change what is joined to power and to ground, and see which other gates you can find.', PICK],
      choices: [{ label: 'Back to the city', leave: true }, { label: 'Start again', again: true }],
      done: () => false,
    },
  ],
  usually: [false, false, false],
  visit: { inputs: [true, true, true], does: 'Turn every input on', undoes: 'Turn them off' },
};
