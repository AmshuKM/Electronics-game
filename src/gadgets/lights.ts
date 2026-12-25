// The fairy lights: two strings side by side, one blown bulb that looks like the rest, and a story.
import { showVolts, type Action, type Gadget, type Game } from '../game/game';
import { between, isBlown, post, settle, withSwitches, type Board, type Part, type Placed, type PostId } from '../mat/board';
import { aboutSwitch, aboutTest, asFound, called, deadMat, fuseWords, lower, mending, onMat, PICK, sentence, spare, switchOn, switchWords, type Words } from './shared';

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
interface Lit { part: Bulb; where: Placed; amps: number; volts: number; share: number } // share: of the voltage it's made for
const bulbs = (board: Board): Lit[] => {
  const now = settle(board);
  return now.board.placed.flatMap(where => {
    const { part } = where;
    if (part.kind !== 'bulb') return [];
    const amps = Math.abs(now.reading?.amps(part.id) ?? 0);
    return [{ part, where, amps, volts: amps * part.ohms, share: (amps * part.ohms) / part.volts }];
  });
};
const isFairy = (b: Lit) => b.part.volts === VOLTS, glows = (b: Lit) => b.share > 0.2, isRight = (b: Lit) => isFairy(b) && b.share >= 0.8 && b.share <= 1.2;
const right = (board: Board) => bulbs(board).filter(isRight).length;
const lit = (board: Board) => right(board) >= 8;
const anyGlow = (board: Board) => bulbs(board).some(glows);
/**
 * Mended means eight light properly, and the switch is what lights them. A new string beside a dark one doesn't mend it,
 * so every bulb in one of the eight places has to be right as well.
 */
const fixed = (board: Board) => {
  const on = bulbs(withSwitches(board, true)), inRow = ({ where }: Lit) => START.some(s => s.part.kind === 'bulb' && between(where, s.a, s.b));
  return on.filter(isRight).length >= 8 && on.every(b => isRight(b) || !inRow(b)) && !anyGlow(withSwitches(board, false));
};

const TOP = ['b1', 'b2', 'b3', 'b4'], BOTTOM = ['b5', 'b6', 'b7', 'b8'];
const SIX = START.find(p => p.part.id === 'b6')!;
/** With the switch on, the first string lights and nothing else does, while bulb 6 holds back the whole push from the second. */
const oneStringWorks = (g: Game) => {
  const on = withSwitches(g.board, true), now = bulbs(on), push = settle(on).reading?.volts(SIX.a, SIX.b) ?? 0;
  const inPlace = (id: string) => { const { a, b } = START.find(p => p.part.id === id)!; return g.board.placed.some(p => p.part.id === id && between(p, a, b)); };
  return Math.abs(push) > 5 && [...TOP, ...BOTTOM].every(inPlace) && now.filter(glows).map(b => b.part.id).sort().join() === TOP.join();
};
/** Original parts that are off the mat, as long as everything else is where it was. */
const lifted = (g: Game): Part[] => {
  const off = START.filter(s => !onMat(g, s.part.id));
  return asFound(g.board, START.filter(s => !off.includes(s))) ? off.map(s => s.part) : [];
};
/** How many of the third string's places are filled, by whichever parts. */
const hung = (g: Game) => THIRD.filter(p => g.board.placed.some(q => q.part.kind === p.part.kind && between(q, p.a, p.b))).length;
const onePack = (g: Game) => g.board.placed.filter(p => p.part.kind === 'pack').length === 1;
const provenByTest = (g: Game) => g.did.has('found:test');

/** The measuring card, for however the lights are now. */
function measuring(g: Game): Words {
  const fuse = fuseWords(g), blown = g.board.placed.filter(p => isBlown(p.part)).length, loose = switchWords(g, anyGlow), off = lifted(g);
  if (fuse) return fuse;
  if (blown) {
    return {
      title: blown > 1 ? `${blown} bulbs have blown` : 'A bulb has blown',
      body: 'Make sure whatever let too much push through is gone. Then swap each blown bulb for a new one from the tray.', hint: 'Tap New bulb, then tap a blown one.',
    };
  }
  if (oneStringWorks(g)) {
    return {
      title: "One string works. One doesn't.",
      body: "They sit side by side, and each gets the battery's full push. That's why one can fail alone. Both meter leads are free now. Tap one end of a dark bulb, then the other, to read the push **across** it. Try all four.",
      hint: 'Tap the post on each side of bulb 6.',
    };
  }
  if (fixed(g.board)) return { title: 'Did that do it?', body: "You've changed something. Turn the switch on and see what lights.", hint: 'Tap Switch: off.' };
  if (loose) {
    const has = g.board.placed.some(p => p.part.kind === 'switch');
    return { title: has ? "They light, but the switch doesn't work" : "They light, but there's no switch", body: `${loose.body} Then find out what was wrong with the dark ones.`, hint: loose.hint };
  }
  if (off.length) {
    const many = off.length > 1, tests = off.every(p => p.kind === 'pack') ? 'Put' : "You can test bulbs and wires on the meter while they're off. Then put";
    return {
      title: "There's a gap now",
      body: `${many ? `${off.length} parts are` : `${sentence(called(off[0]!))} is`} off the mat. ${tests} ${many ? 'them' : 'it'} back, and read the push **across** each dark bulb: tap one end, then the other.`,
      hint: 'Put back what is in the tray. Then tap the post on each side of bulb 6.',
    };
  }
  return {
    title: 'Something has changed',
    body: "This isn't how the lights were when you found them. Put things back, or press Reset. Then look for the dark bulbs, and read the push **across** each one: tap one end, then the other.",
    hint: 'Press Reset to put everything back where it was. Then tap the post on each side of bulb 6.',
  };
}

const mend = (g: Game) => mending(g, 'b6', { id: 'imagined', name: 'Bulb', kind: 'bulb', ohms: OHMS, volts: VOLTS }, anyGlow, {
  swap: part => ({ body: `Take a new bulb from the tray, then tap ${called(part)} to swap them.`, hint: `Tap New bulb, then tap ${called(part)}.` }),
  join: () => ({ body: 'Take a new bulb from the tray, then tap the two posts in the gap.', hint: 'Tap New bulb, then tap the post on each side of the gap.' }),
  unbridge: {
    body: "There's a wire where the bulb should be, so lift it off. Then take a new bulb from the tray and tap the two posts in the gap.",
    hint: 'Tap the wire in the gap, then Lift off. Then tap New bulb, and the post on each side of the gap.',
  },
  blown: { body: 'Swap every blown bulb for a new one. Each string needs four small bulbs in a row, with no wire across any of them. Or press Reset.', hint: 'Tap New bulb, then tap a blown one. Or press Reset to put everything back where it was.' },
  other: { body: 'Every string needs four small bulbs in a row, from one side of the battery to the other, with no wire across any of them. Put right whatever is different, or press Reset.', hint: 'Press Reset to put everything back where it was.' },
});

export const lights: Gadget = {
  id: 'lights',
  name: 'fairy lights',
  note: 'Half of these went dark last winter. I never did find the bad one.',
  meter: 'two leads',
  amps: false,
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
    if (fixed(g.board)) return []; // it's only finding the fault while there is one
    const facts = g.tested?.id === 'b6' ? ['found', 'found:test'] : [];
    if (!(Math.abs(g.across.b6 ?? 0) > 5)) return facts;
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
      title: g => measuring(g).title,
      body: g => measuring(g).body,
      hints: [g => (oneStringWorks(g) ? 'Start with bulb 5.' : fixed(g.board) ? 'What did you do the very first time?' : 'The tray has everything you need.'), g => measuring(g).hint],
      done: g => g.did.has('traced') || provenByTest(g) || (g.did.has('found') && (fixed(g.board) || !onMat(g, 'b6'))),
    },
    {
      id: 'blame',
      title: 'One bulb had all the push',
      body: 'The others had nothing across them. Which one is broken?',
      hints: ['Which one had 6 V across it?', "It's bulb 6."],
      choices: [5, 6, 7, 8].map(n => ({
        label: `Bulb ${n}`, ...(n === 6 ? { did: 'blamed' } : { reply: 'Not that one. A good bulb with no current through it has 0 V across it.' }),
      })),
      done: g => g.did.has('blamed') || provenByTest(g) || !onMat(g, 'b6'),
    },
    {
      id: 'test',
      title: 'Make sure',
      body: g => `${!onMat(g, 'b6') ? 'Bulb 6 is off the mat, so test it on the meter.' : `${switchOn(g) ? 'Switch off, lift' : 'Lift'} bulb 6, and test it on the meter.`} A good bulb lets current through. A broken one has no path.`,
      hints: [
        g => (onMat(g, 'b6') ? 'It has to come off the mat first.' : "It's in your hand, or in the tray."),
        g => (onMat(g, 'b6') ? 'Tap Bulb 6, then Lift off, then Test it.' : "If it isn't in your hand, tap Old bulb 6 in the tray. Then tap Test it."),
      ],
      done: g => provenByTest(g) || fixed(g.board),
    },
    {
      id: 'mend',
      title: 'Fit a new bulb',
      body: g => mend(g).body,
      hints: ['The tray has everything you need.', g => mend(g).hint],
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
      body: g => {
        const up = hung(g);
        if (up === 0) return 'Hang it up and look at the first eight.';
        if (up < THIRD.length) return "The third string isn't whole yet: there's a gap in it. Fill it from the tray, to match the strings above.";
        return switchOn(g) ? "It's up, but not every bulb is getting its share. Look for something that has moved or gone, and put it right to compare."
          : "It's up. Now turn the switch on, and look at the first eight.";
      },
      hints: ['Try it and compare.', g => {
        const up = hung(g);
        if (up === 0) return 'Tap Hang the third string.';
        if (up < THIRD.length) return 'Tap New bulb or New wire, then tap the post on each side of the gap.';
        return switchOn(g) ? 'Every string needs four small bulbs in a row, joined at both ends.' : 'Tap Switch: off.';
      }],
      choices: [{ label: 'Hang the third string', adds: THIRD }],
      done: g => right(g.board) >= 12,
    },
    {
      id: 'answer',
      title: "They don't change",
      body: g => (onePack(g)
        ? 'Every string still gets the whole 6 V. But three strings take about 300 mA from the battery, where two take 200. The harder it works, the sooner it runs down.'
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
