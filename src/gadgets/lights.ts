// The fairy lights: two strings side by side, one blown bulb that looks like the rest, and a story.
import { showVolts, type Action, type Gadget, type Game } from '../game/game';
import { between, post, settle, withSwitches, type Board, type Part, type Placed, type PostId } from '../mat/board';
import { aboutSwitch, aboutTest, anyBlown, asFound, deadMat, lower, onMat, PICK, repair, spare, switchOn } from './shared';

const OHMS = 15, VOLTS = 1.5; // one fairy light
const bulb = (n: number, row: number, col: number, broken = false): Placed =>
  ({ part: { id: `b${n}`, name: `Bulb ${n}`, kind: 'bulb', ohms: OHMS, volts: VOLTS, ...(broken && { fault: 'open' as const }) }, a: post(row, col), b: post(row, col + 1) });
const wire = (n: number, a: PostId, b: PostId): Placed => ({ part: { id: `w${n}`, name: 'Wire', kind: 'wire' }, a, b });

const START: Placed[] = [
  { part: { id: 'switch', name: 'Switch', kind: 'switch', on: false }, a: post(0, 1), b: post(0, 0) },
  { part: { id: 'pack', name: '6 V pack', kind: 'pack', volts: 6 }, a: post(0, 1), b: post(0, 2) },
  wire(1, post(0, 2), post(0, 3)), wire(2, post(0, 3), post(0, 4)), wire(3, post(0, 4), post(1, 4)), wire(4, post(1, 4), post(2, 4)),
  wire(5, post(0, 0), post(1, 0)), wire(6, post(1, 0), post(2, 0)),
  bulb(1, 1, 0), bulb(2, 1, 1), bulb(3, 1, 2), bulb(4, 1, 3),
  bulb(5, 2, 0), bulb(6, 2, 1, true), bulb(7, 2, 2), bulb(8, 2, 3),
];
export const THIRD: Placed[] = [
  wire(7, post(2, 0), post(3, 0)), wire(8, post(2, 4), post(3, 4)), bulb(9, 3, 0), bulb(10, 3, 1), bulb(11, 3, 2), bulb(12, 3, 3),
];

type Bulb = Part & { kind: 'bulb' };
interface Lit { part: Bulb; amps: number; volts: number; share: number } // share: of the voltage it's made for
const bulbs = (board: Board): Lit[] => {
  const now = settle(board);
  return now.board.placed.flatMap(({ part }) => {
    if (part.kind !== 'bulb') return [];
    const amps = Math.abs(now.reading?.amps(part.id) ?? 0);
    return [{ part, amps, volts: amps * part.ohms, share: (amps * part.ohms) / part.volts }];
  });
};
const isFairy = (b: Lit) => b.part.volts === VOLTS, glows = (b: Lit) => b.share > 0.2;
const right = (board: Board) => bulbs(board).filter(b => isFairy(b) && b.share >= 0.8 && b.share <= 1.2).length;
const lit = (board: Board) => right(board) >= 8;
const anyGlow = (board: Board) => bulbs(board).some(glows);
/** Mended means all eight light properly, and the switch is what lights them. */
const fixed = (board: Board) => lit(withSwitches(board, true)) && !anyGlow(withSwitches(board, false));

const TOP = ['b1', 'b2', 'b3', 'b4'], BOTTOM = ['b5', 'b6', 'b7', 'b8'];
const inPlace = (g: Game, id: string) => { const { a, b } = START.find(p => p.part.id === id)!; return g.board.placed.some(p => p.part.id === id && between(p, a, b)); };
/** With the switch on, the first string lights and all four of the second sit there dark. */
const oneStringWorks = (g: Game) => {
  const now = bulbs(withSwitches(g.board, true)), is = (id: string, on: boolean) => inPlace(g, id) && now.some(b => b.part.id === id && glows(b) === on);
  return TOP.every(id => is(id, true)) && BOTTOM.every(id => is(id, false));
};
/** Original parts that are off the mat, as long as everything else is where it was. */
const lifted = (g: Game): Part[] => {
  const off = START.filter(s => !onMat(g, s.part.id));
  return asFound(g.board, START.filter(s => !off.includes(s))) ? off.map(s => s.part) : [];
};
const thirdIsUp = (g: Game) => THIRD.every(p => onMat(g, p.part.id));
const onePack = (g: Game) => g.board.placed.filter(p => p.part.kind === 'pack').length === 1;
const tested6 = (g: Game) => g.did.has('tested:b6');
const mending = (g: Game) => repair(g, 'b6', { id: 'imagined', name: 'Bulb', kind: 'bulb', ohms: OHMS, volts: VOLTS });

export const lights: Gadget = {
  id: 'lights',
  name: 'fairy lights',
  note: 'Half of these went dark last winter. I never did find the bad one.',
  meter: 'two leads',
  readouts: ['battery', 'current'],
  flips: true,
  labels: {},
  start: START,
  spares: [
    spare('bulb', 'New bulb', { name: 'Bulb', kind: 'bulb', ohms: OHMS, volts: VOLTS }),
    spare('lamp-bulb', 'Lamp bulb', { name: 'Lamp bulb', kind: 'bulb', ohms: 60, volts: 6 }),
    spare('wire', 'New wire', { name: 'Wire', kind: 'wire' }),
    spare('pack6', '6 V pack', { name: '6 V pack', kind: 'pack', volts: 6 }),
    spare('switch', 'New switch', { name: 'Switch', kind: 'switch', on: false }),
  ],
  lit,
  fixed,
  warmth: g => 0.4 * Math.min(1, right(g.board) / 8),
  notice: g => {
    const facts = g.tested?.id === 'b6' ? ['found'] : [];
    if (!inPlace(g, 'b6') || !(Math.abs(g.across.b6 ?? 0) > 5)) return facts;
    const another = BOTTOM.some(id => id !== 'b6' && id in g.across && showVolts(g.across[id]!) === '0.0');
    return [...facts, 'found', ...(another ? ['traced'] : [])];
  },
  steps: [
    {
      id: 'try',
      title: 'Half the string is dark',
      body: 'Two strings of bulbs share one battery. Press the switch and see which ones light.',
      hints: ["It's at the top left.", 'Tap Switch: off.'],
      done: g => g.did.has('switched-on'),
    },
    {
      id: 'measure',
      title: g => (oneStringWorks(g) ? "One string works. One doesn't." : fixed(g.board) ? 'Did that do it?' : lifted(g).length ? "There's a gap now" : 'Something has changed'),
      body: g => {
        const off = lifted(g);
        if (off.length) return `${off.length > 1 ? `${off.length} parts are` : `${sentence(called(off[0]!))} is`} off the mat. You can test a part while it's off. Then put it back, tap one end of a dark bulb and then the other, to read the push **across** it.`;
        return oneStringWorks(g)
        ? "They sit side by side, and each gets the battery's full push. That's why one can fail alone. Both meter leads are free now. Tap one end of a dark bulb, then the other, to read the push **across** it. Try all four."
        : fixed(g.board) ? "You've changed something. Turn the switch on and see what lights."
          : "This isn't how the lights were when you found them. Put things back, or press Reset. Then tap one end of a dark bulb and then the other, to read the push **across** it.";
      },
      hints: ['Start with bulb 5.', 'Tap the post on each side of bulb 6.'],
      done: g => g.did.has('traced') || tested6(g) || (g.did.has('found') && (fixed(g.board) || !onMat(g, 'b6'))),
    },
    {
      id: 'blame',
      title: 'One bulb had all the push',
      body: 'The others had nothing across them. Which one is broken?',
      hints: ['Which one had 6 V across it?', "It's bulb 6."],
      choices: [5, 6, 7, 8].map(n => ({
        label: `Bulb ${n}`, ...(n === 6 ? { did: 'blamed' } : { reply: 'Not that one. A good bulb with no current through it has 0 V across it.' }),
      })),
      done: g => g.did.has('blamed') || tested6(g) || !onMat(g, 'b6'),
    },
    {
      id: 'test',
      title: 'Make sure',
      body: g => `${!onMat(g, 'b6') ? 'Bulb 6 is off the mat, so test it on the meter.' : `${switchOn(g) ? 'Switch off, lift' : 'Lift'} bulb 6, and test it on the meter.`} A good bulb lets current through. A broken one has no path.`,
      hints: [
        g => (onMat(g, 'b6') ? 'It has to come off the mat first.' : "It's in your hand, or in the tray."),
        g => (onMat(g, 'b6') ? 'Tap Bulb 6, then Lift off, then Test it.' : "If it isn't in your hand, tap Old bulb 6 in the tray. Then tap Test it."),
      ],
      done: g => tested6(g) || fixed(g.board),
    },
    {
      id: 'mend',
      title: 'Fit a new bulb',
      body: g => {
        const now = mending(g);
        switch (now.how) {
          case 'swap': return `Take a new bulb from the tray, then tap ${called(now.part)} to swap them.`;
          case 'join': return 'Take a new bulb from the tray, then tap the two posts in the gap.';
          case 'unbridge': return "There's a wire where the bulb should be, so lift it off. Then take a new bulb from the tray and tap the two posts in the gap.";
          case 'muddled': return anyBlown(g)
            ? 'Swap every blown bulb for a new one. Each string needs four small bulbs in a row, with no wire across any of them. Or press Reset.'
            : "Something else has changed as well, so a new bulb alone won't do it. Each string needs four small bulbs in a row, from one side of the battery to the other. Or press Reset.";
        }
      },
      hints: ['The tray has everything you need.', g => {
        const now = mending(g);
        switch (now.how) {
          case 'swap': return `Tap New bulb, then tap ${called(now.part)}.`;
          case 'join': return 'Tap New bulb, then tap the post on each side of the gap.';
          case 'unbridge': return 'Tap the wire in the gap, then Lift off. Then tap New bulb, and the post on each side of the gap.';
          case 'muddled': return 'Press Reset to put everything back where it was.';
        }
      }],
      done: g => fixed(g.board),
    },
    {
      id: 'power',
      title: 'Light them up',
      body: 'Both strings are whole again.',
      hints: ['Same switch as before.', 'Tap Switch: off.'],
      done: g => lit(g.board),
    },
    {
      id: 'works',
      title: 'All eight',
      body: g => `In a string, the bulbs share the push: 1.5 V each. Side by side, each string gets ${onePack(g) ? 'the full 6 V' : 'the full push'}. Press Flip to see the same circuit the way engineers draw it.`,
      hints: ['Try it and compare.', PICK],
      choices: [{ label: 'What about a third string?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    {
      id: 'guess',
      title: 'Would a third string dim the others?',
      body: "Here's another four bulbs, to hang beside the first two strings.",
      hints: ['Think about what each string gets.', "Pick any answer. You'll find out either way."],
      choices: [
        { label: "They'd get dimmer", did: 'guess:wrong' },
        { label: "They'd get brighter", did: 'guess:wrong' },
        { label: "They'd stay the same", did: 'guess:right' },
      ],
      done: g => g.did.has('guess:right') || g.did.has('guess:wrong') || right(g.board) >= 12,
    },
    {
      id: 'hang',
      title: 'Now find out',
      body: g => (!thirdIsUp(g) ? 'Hang it up and look at the first eight.'
        : !switchOn(g) ? "It's up. Now turn the switch on, and look at the first eight."
          : "It's up, but not every bulb is getting its share. Look for something that has moved or gone, and put it right to compare."),
      hints: ['Try it and compare.', g => (!thirdIsUp(g) ? 'Tap Hang the third string.' : !switchOn(g) ? 'Tap Switch: off.' : 'Every string needs four small bulbs in a row, joined at both ends.')],
      choices: [{ label: 'Hang the third string', adds: THIRD }],
      done: g => right(g.board) >= 12,
    },
    {
      id: 'answer',
      title: "They don't change",
      body: g => (onePack(g)
        ? 'Every string still gets the whole 6 V. But the battery now feeds three strings: about 300 mA in place of 200. It works harder, so it runs down sooner.'
        : 'Every string still gets the whole push. But three strings take half as much current again as two, so the batteries run down sooner.'),
      hints: ['Try it and compare.', PICK],
      choices: [{ label: 'Finish', did: 'finish' }],
      done: g => g.did.has('finish'),
    },
    {
      id: 'end',
      title: 'The fairy lights work again',
      body: g => (g.did.has('found')
        ? 'You found the bad bulb by measuring, not by swapping them one at a time. The broken part is the one with all the push across it.'
        : 'You got them going again. Next time, try finding the bad bulb with the meter first: the broken part is the one with all the push across it.'),
      hints: ['Try it and compare.', PICK],
      choices: [{ label: 'Back to the room', leave: true }, { label: 'Break it again', again: true }],
      done: () => false,
    },
  ],
  early: {
    id: 'early',
    title: 'That fixed it. How did you know?',
    body: 'They work, and it counts. To see how you could have been sure, put the old bulb back and read the push across each dark one.',
    hints: ['Try it and compare.', PICK],
    choices: [{ label: 'Carry on', did: 'early-seen' }, { label: 'Let me see', again: true }],
    done: g => g.did.has('early-seen'),
  },
  remark,
};

const sentence = (words: string) => words[0]!.toUpperCase() + words.slice(1);
/** "bulb 6", or "the lamp bulb" for one without a number. */
const called = (part: Part) => (/\d$/.test(part.name) ? lower(part.name) : `the ${lower(part.name)}`);

function remark(g: Game, action: Action): string | null {
  if (action.type === 'measure') return aboutReading(g);
  if (action.type === 'test') {
    const { part } = action;
    if (!g.tested) return null;
    return part.kind === 'bulb' && !part.fault && part.volts !== VOLTS
      ? `${g.tested.text}. It works, but it isn't like the others: they're ${OHMS} ohms each.` : aboutTest(part, g.tested.text);
  }
  return tooBright(g) ?? tooGreedy(g)
    ?? aboutSwitch(g, action, anyGlow, { round: 'Some of these stay lit with the switch off. The push has found a way round it.', none: "They light, but there's no switch to turn them off." });
}

/** They light, so it looks mended, but some are getting more than they're made for. */
function tooBright(g: Game): string | null {
  const hot = bulbs(g.board).filter(b => isFairy(b) && b.share > 1.2), each = [...new Set(hot.map(b => showVolts(b.volts)))];
  if (!hot.length) return null;
  const much = each.length === 1 && hot.length > 1 ? `Those bulbs each get ${each[0]} V, and they're made for ${VOLTS}. They'd burn out early.`
    : `The brightest gets ${showVolts(Math.max(...hot.map(b => b.volts)))} V, and it's made for ${VOLTS}. It would burn out early.`;
  const wires = g.board.placed.filter(p => p.part.kind === 'wire'), hasBulb = (w: Placed) => g.board.placed.some(p => p.part.kind === 'bulb' && between(p, w.a, w.b));
  const why = START.some(s => s.part.kind === 'bulb' && wires.some(w => between(w, s.a, s.b) && !hasBulb(w))) ? 'Fit a bulb there, not a wire.'
    : wires.some(hasBulb) ? 'A wire beside a bulb lets the push skip it, so lift the wire off.' : 'It takes four in a row to share 6 V.';
  return `They light, but some are too bright. ${much} ${why}`;
}

/** The lamp's bulb fits, but it takes most of the push in its string. */
function tooGreedy(g: Game): string | null {
  const now = bulbs(g.board);
  for (const big of now) if (!isFairy(big) && glows(big)) {
    const dim = now.find(b => isFairy(b) && b.share < 0.8 && Math.abs(b.amps - big.amps) < 1e-6); // the same current, so the same row
    if (dim) return `The lamp bulb takes ${showVolts(big.volts)} V of the push, which leaves the small bulbs in its row with ${showVolts(dim.volts)} V each. This string needs small bulbs all the way along.`;
  }
  return null;
}

/** Only explains a reading when the explanation is certain to be true. Otherwise it just says the number. */
function aboutReading(g: Game): string | null {
  const { red, black } = g.leads;
  if (!g.reading || !red) return null;
  if (!black) return 'Red lead on. Now tap where the black lead goes.';
  const dead = deadMat(g);
  if (dead) return dead;
  const now = g.reading.volts(red, black), volts = showVolts(now), found = asFound(g.board, START);
  const withSwitchOn = settle(withSwitches(g.board, true)).reading?.volts(red, black) ?? 0;
  if (volts === '0.0' && !switchOn(g) && (found || showVolts(withSwitchOn) !== '0.0')) return '0 V, but the switch is off. Turn it on and try again.';
  const spanned = found && switchOn(g) ? g.board.placed.find(p => p.part.kind === 'bulb' && between(p, red, black)) : undefined;
  const words = spanned && {
    '6.0': `6 V across ${lower(spanned.part.name)}. The whole push is here.`,
    '0.0': `0 V across ${lower(spanned.part.name)}. No current is flowing through it.`,
    '1.5': `1.5 V across ${lower(spanned.part.name)}. That's its share of the 6 V.`,
  }[volts.replace('-', '')];
  return (words ?? `${volts} V between those posts.`) + (volts.startsWith('-') ? ' The minus sign only means the leads are the other way round.' : '');
}
