// The torch: an LED that keeps dying, the resistor that should have protected it, and the story of telling the two apart.
import { showMilliamps, showVolts, type Action, type Gadget, type Game } from '../game/game';
import { between, canPlace, isBlown, place, post, settle, swap, turn, withSwitches, type Board, type Part, type Placed, type PostId } from '../mat/board';
import { aboutLeads, aboutSwitch, aboutTest, anyBlown, called, fuseWords, lifted, oneNewPart, onMat, PICK, putRight, sentence, spare, switchOn, switchWords, type Mend, type NewPart, type Words } from './shared';

const VOLTS = 4.5;
const wire = (n: number, a: PostId, b: PostId): Placed => ({ part: { id: `w${n}`, name: 'Wire', kind: 'wire' }, a, b });

const START: Placed[] = [
  { part: { id: 'pack', name: '4.5 V pack', kind: 'pack', volts: VOLTS }, a: post(1, 1), b: post(2, 1) },
  wire(1, post(1, 1), post(0, 1)),
  { part: { id: 'switch', name: 'Switch', kind: 'switch', on: false }, a: post(0, 1), b: post(0, 2) },
  { part: { id: 'resistor', name: '68 ohm resistor', kind: 'resistor', ohms: 68, fault: 'bridged' }, a: post(0, 2), b: post(0, 3) },
  wire(2, post(0, 3), post(1, 3)),
  { part: { id: 'led', name: 'LED', kind: 'led', fault: 'open' }, a: post(1, 3), b: post(2, 3) },
  wire(3, post(2, 3), post(2, 2)), wire(4, post(2, 2), post(2, 1)),
];
const HOME = START.find(p => p.part.id === 'led')!;
const NEW_LED: Part = { id: 'imagined-led', name: 'LED', kind: 'led' }, GOOD: Part = { id: 'imagined', name: '68 ohm resistor', kind: 'resistor', ohms: 68 };

interface Led { where: Placed; amps: number; push: number } // push: from its plus side to its minus side, so below 0 when it's backwards
const leds = (board: Board): Led[] => {
  const now = settle(board);
  return now.board.placed.filter(p => p.part.kind === 'led')
    .map(where => ({ where, amps: Math.abs(now.reading?.amps(where.part.id) ?? 0), push: now.reading?.volts(where.a, where.b) ?? 0 }));
};
const glowing = (board: Board) => leds(board).filter(l => l.amps >= 0.0005); // less than this and the meter would say 0
const glows = (board: Board) => glowing(board).length > 0;
const lit = (board: Board) => leds(board).some(l => l.amps >= 0.01); // over 30 mA it would be dead
/** Mended means an LED lights properly, nothing dies when it does, and the switch is what lights it. */
const fixed = (board: Board) => {
  const on = withSwitches(board, true);
  return lit(on) && !settle(on).blown.length && !glows(withSwitches(board, false));
};

/** Good LEDs that are backwards, and would be holding back the push if the switch were on. */
const turned = (board: Board) => leds(withSwitches(board, true)).filter(l => !l.where.part.fault && l.push < -1);
const turnedBack = (board: Board) => turned(board).reduce((b, l) => turn(b, l.where.part.id), board);

const pushOnOld = (board: Board) => leds(board).find(l => l.where.part.id === 'led')?.push ?? 0;
const isWhole = (push: number) => Math.abs(push - VOLTS) < 0.05;
/** With the switch on, the old LED gets the whole push the right way round, and nothing lights. Only then does a reading prove it's dead. */
const reachesOld = (board: Board) => board.placed.filter(p => p.part.kind === 'pack').length === 1
  && isWhole(pushOnOld(withSwitches(board, true))) && Math.abs(pushOnOld(withSwitches(board, false))) < 0.05 && !glows(withSwitches(board, true));
const proven = (board: Board) => isWhole(pushOnOld(board)) && reachesOld(board);
const theOld = (board: Board) => (board.placed.filter(p => p.part.kind === 'led').length > 1 ? 'the old LED' : 'the LED');

/** The battery, the resistor and the current, when the light comes from one of each and one LED in a single loop. */
function oneLoop(board: Board) {
  const { board: now, reading } = settle(board), amps = (p: Part) => Math.abs(reading?.amps(p.id) ?? 0), busy = now.placed.map(p => p.part).filter(p => amps(p) > 1e-6);
  const [pack, pack2] = busy.flatMap(p => (p.kind === 'pack' ? [p] : [])), [resistor, resistor2] = busy.flatMap(p => (p.kind === 'resistor' ? [p] : []));
  return pack && !pack2 && resistor && !resistor2 && !resistor.fault && busy.filter(p => p.kind === 'led').length === 1 ? { pack, resistor, amps: amps(resistor) } : null;
}

/** The measuring card, for however the torch is now. The old LED is still on the mat. */
function measuring(g: Game): Words {
  const fuse = fuseWords(g), loose = switchedWords(g), off = lifted(g), it = theOld(g.board), read = `the push across ${it}: tap the post at each end of it.`, hint = `Tap the post at each end of ${it}, with the switch on.`;
  if (fuse) return fuse;
  if (loose) return { ...loose, body: `${loose.body} Then find out why the old LED stays dark.` };
  if (reachesOld(g.board)) {
    return { title: 'Is the push getting to the LED?', body: `${proven(g.board) ? "It's switched on, but dark. Read" : 'Turn the switch back on, then read'} ${read}`, hint };
  }
  if (pushOnOld(withSwitches(g.board, true)) < -1) {
    return { title: 'The LED is the wrong way round', body: `Like that, it would block even if nothing was wrong with it. Tap it and choose Turn round, then read ${read}`, hint: 'Tap the LED, then Turn round.' };
  }
  if (off.length) {
    const many = off.length > 1, them = many ? 'them' : 'it';
    const next = !many && off[0]!.id === 'resistor' && g.did.has('found') ? 'Fit a good one from the tray'
      : off.some(p => p.kind === 'pack') ? `Put ${them} back` : `You can test ${them} on the meter while ${many ? "they're" : "it's"} off. Then put ${them} back`;
    return {
      title: "There's a gap now", body: `${many ? `${off.length} parts are` : `${sentence(called(off[0]!))} is`} off the mat. ${next}, and read ${read}`,
      hint: `Fill the gap from the tray. Then tap the post at each end of ${it}, with the switch on.`,
    };
  }
  return { title: 'Something has changed', body: `This isn't how the torch was when you found it. Put things back, or press Reset. Then read ${read}`, hint: `Press Reset to put everything back where it was. Then tap the post at each end of ${it}, with the switch on.` };
}

const switchedWords = (g: Game): Words | null => {
  const loose = switchWords(g, glows);
  return loose && { title: g.board.placed.some(p => p.part.kind === 'switch') ? "It lights, but the switch doesn't work" : "It lights, but there's no switch", ...loose };
};
const dimWords = (board: Board): Words | null => (lit(board) || !glows(board) ? null : oneLoop(board)
  ? { title: 'Choose a resistor', body: 'The resistor is holding back too much. Try a smaller number.', hint: 'Fit the 68 ohm resistor.' }
  : { title: 'It glows, but barely', body: 'That is too little current to be much use. One LED with one resistor is enough.', hint: 'Keep one LED and one resistor in the loop. The 68 ohm one will do.' });

/** One way the LED could be put right. The first is to leave it alone. */
interface Repair { board: Board; words: Words | null; fresh: boolean; also: string } // fresh: it takes a new LED. also: said when the resistor needs work too
function ledRepairs(g: Game): Repair[] {
  const { board } = g, all = board.placed.filter(p => p.part.kind === 'led'), dark = leds(withSwitches(board, true)).filter(l => l.amps < 0.0005).map(l => l.where.part.id);
  const fitted = all.filter(p => p.part.fault).map(({ part }): Repair => ({
    board: swap(board, part.id, NEW_LED), fresh: true, ...(isBlown(part) ? {
      words: { title: 'Fit a new LED', body: "There's a dead LED on the mat. Swap it for a new one from the tray.", hint: 'Tap New LED, then tap the dead one.' },
      also: "There's a dead LED on the mat as well, so swap that for a new one, or nothing can light.",
    } : {
      words: { title: 'Fit a new LED', body: `${switchOn(g) ? 'Switch off, swap' : 'Swap'} in a new LED from the tray, then switch on.`, hint: 'Tap New LED, tap the old one, then switch on.' },
      also: '',
    }),
  }));
  return [
    { board, words: null, fresh: false, also: '' },
    ...all.filter(p => !p.part.fault && dark.includes(p.part.id)).map(({ part }): Repair => ({
      board: turn(board, part.id), fresh: false, also: 'The LED is the wrong way round as well, so tap it and choose Turn round.',
      words: { title: 'Turn the LED round', body: "The LED is the wrong way round, so it's blocking. Tap it and choose Turn round.", hint: 'Tap the LED, then Turn round.' },
    })),
    ...fitted, ...fitted.map(r => ({ ...r, board: turn(r.board, NEW_LED.id) })), // a new one goes in the way the old one was, and can be turned next
    ...(all.length || canPlace(board, NEW_LED, HOME.a, HOME.b) !== 'ok' ? [] : [[HOME.a, HOME.b], [HOME.b, HOME.a]] as const).map(([a, b]): Repair => ({
      board: place(board, NEW_LED, a, b), fresh: true, also: '',
      words: { title: 'Fit a new LED', body: 'Take a new LED from the tray, then tap the two posts where the old one was.', hint: 'Tap New LED, then tap the post on each side of the gap.' },
    })),
  ];
}
const rest = (g: Game, broken: string[]): Words => ({
  title: 'Put the rest right', ...putRight(g, broken, glows, {
    other: { body: 'It takes one loop: a battery, a switch, a resistor and an LED, one after the other, with no wire across any of them. Put right whatever is different, or press Reset.', hint: 'Press Reset to put everything back where it was.' },
  }),
});

/** Fitting a new LED, before anyone suspects the resistor. So it only has to come on, even if that kills it. */
function relighting(g: Game): Words {
  const comesOn = ({ board }: Repair) => { const on = settle(withSwitches(board, true)); return on.blown.length > 0 || glows(on.board); };
  const first = fuseWords(g) ?? dimWords(g.board) ?? switchedWords(g), repair = ledRepairs(g).find(comesOn);
  return first ?? (repair ? repair.words ?? { title: 'Fit a new LED', body: 'The new LED is in. Now switch on.', hint: 'Tap Switch: off.' } : rest(g, ['led']));
}

/** Choosing a resistor, and whatever else is still needed for the torch to work. */
function mend(g: Game): Words {
  const first = fuseWords(g) ?? dimWords(g.board);
  if (first) return first;
  for (const repair of ledRepairs(g)) {
    if (repair.words && fixed(repair.board)) return repair.words;
    const fit = oneNewPart(repair.board, torch, 'resistor', GOOD);
    if (fit) return { title: 'Choose a resistor', ...choosing(g, fit, repair) };
  }
  return rest(g, ['resistor', 'led']);
}
function choosing(g: Game, fit: NewPart, { words, fresh, also }: Repair): Mend {
  const bigger = 'The bigger the number, the less current it lets through. This LED can take 30 mA.', nothing = 'Nothing there is holding the current back yet.';
  const untried = fit.how === 'swap' && !fit.part.fault;
  if (untried && !words && !switchOn(g)) return { body: `Now switch on and see. ${bigger}`, hint: 'Tap Switch: off.' };
  const act = untried ? 'Try a different resistor from the tray.' : fit.how === 'swap' ? `${nothing} Swap the old resistor for one from the tray.`
    : fit.how === 'unbridge' ? `${nothing} Lift the wire off, and fit a resistor from the tray.` : `Fit a resistor from the tray${fresh && !also ? ' and a new LED' : ''}.`;
  const led = also || (fresh && fit.how !== 'join' ? 'It needs a new LED as well.' : '');
  return { body: [act, bigger, led].filter(Boolean).join(' '), hint: `${fit.how === 'unbridge' ? 'Lift the wire off. Then fit' : 'Fit'} the 68 ohm resistor${fresh ? ' and a new LED' : ''}.` };
}

/** Ohm's law with the numbers from this mat, or nothing when it isn't a sum this simple. */
function sum(board: Board): string {
  const loop = oneLoop(withSwitches(board, true));
  if (!loop) return '';
  const { pack, resistor, amps } = loop, push = showVolts(amps * resistor.ohms);
  return `The battery gives ${pack.volts} V. The LED takes about 3 of it, which leaves about ${push} V across the resistor. ${push} V across ${resistor.ohms} ohms lets ${showMilliamps(amps)} mA through. `;
}

const notThat = (label: string) => ({ label, reply: "Not that one. It isn't there to hold current back." });

export const torch: Gadget = {
  id: 'torch',
  name: 'torch',
  note: 'I treated myself to a new LED. It worked for about a second.',
  meter: 'two leads',
  amps: true,
  readouts: [],
  flips: true,
  labels: {},
  start: START,
  spares: [
    spare('led', 'New LED', { name: 'LED', kind: 'led' }),
    ...[10, 68, 100, 1000].map(ohms => spare(`r${ohms}`, `${ohms} ohm resistor`, { name: `${ohms} ohm resistor`, kind: 'resistor', ohms })),
    spare('wire', 'New wire', { name: 'Wire', kind: 'wire' }),
    spare('pack', '4.5 V pack', { name: '4.5 V pack', kind: 'pack', volts: VOLTS }),
    spare('switch', 'New switch', { name: 'Switch', kind: 'switch', on: false }),
  ],
  lit,
  fixed,
  warmth: g => (lit(g.board) ? 0.2 : 0),
  notice: g => [
    ...('led' in g.across && proven(g.board) ? ['traced'] : []),
    ...(anyBlown(g) ? ['burnt'] : []), // the one that was dead at the start never shows as blown
    ...(g.tested?.id === 'resistor' ? ['found'] : []),
  ],
  steps: [
    {
      id: 'try',
      title: "The torch won't light",
      body: 'A battery, a switch, a resistor and an LED, the little light. There are no numbers along the top this time, so the meter is the only way to know. Press the switch.',
      hints: ["It's at the top.", 'Tap Switch: off.'],
      done: g => g.did.has('switched-on'),
    },
    {
      id: 'measure',
      title: g => measuring(g).title,
      body: g => measuring(g).body,
      hints: [g => (reachesOld(g.board) ? `One lead goes on each side of ${theOld(g.board)}.` : 'The tray has everything you need.'), g => measuring(g).hint],
      done: g => g.did.has('traced') || !onMat(g, 'led') || fixed(g.board),
    },
    {
      id: 'dead',
      title: 'All that push, and no light',
      body: "The LED had the battery's whole push across it and stayed dark. What does that tell you?",
      hints: ['Plenty of push, no light.', 'The LED is dead.'],
      choices: [
        { label: 'The battery is flat', reply: 'Not flat. You read its whole push across the LED.' },
        { label: 'The LED is dead', did: 'blamed' },
        { label: 'The switch is broken', reply: 'Not the switch. The push got through it to the LED.' },
      ],
      done: g => g.did.has('blamed') || !onMat(g, 'led'),
    },
    {
      id: 'relight',
      title: g => relighting(g).title,
      body: g => relighting(g).body,
      hints: ['The tray has as many as you need.', g => relighting(g).hint],
      done: g => g.did.has('burnt') || g.did.has('found') || fixed(g.board),
    },
    {
      id: 'why',
      title: 'That one died too',
      body: "Two in a row isn't bad luck. Something let too much current through. One part's whole job is to hold current back. Which one?",
      hints: ['Which part is measured in ohms?', "It's the resistor."],
      choices: [notThat('Battery pack'), notThat('Switch'), { label: 'Resistor', did: 'suspect' }, notThat('LED')],
      done: g => g.did.has('suspect') || g.did.has('found') || !onMat(g, 'resistor') || fixed(g.board),
    },
    {
      id: 'test',
      title: 'Check the resistor',
      body: g => (onMat(g, 'resistor') ? `Its stripes say 68 ohms. ${switchOn(g) ? 'Switch off, lift' : 'Lift'} it off, and test it on the meter.` : 'The old resistor is off the mat, so test it on the meter. Its stripes say 68 ohms.'),
      hints: [
        g => (onMat(g, 'resistor') ? 'It has to come off the mat first.' : "It's in your hand, or in the tray."),
        g => (onMat(g, 'resistor') ? 'Tap the resistor, then Lift off, then Test it.' : "If it isn't in your hand, tap Old 68 ohm resistor in the tray. Then tap Test it."),
      ],
      done: g => g.did.has('found') || fixed(g.board),
    },
    {
      id: 'mend',
      title: g => mend(g).title,
      body: g => mend(g).body,
      hints: ['Its stripes said what it was meant to be.', g => mend(g).hint],
      done: g => fixed(g.board),
    },
    {
      id: 'power',
      title: 'Try the switch',
      body: 'The resistor and the LED are both in place.',
      hints: ['Same switch as before.', 'Tap Switch: off.'],
      done: g => lit(g.board),
    },
    {
      id: 'works',
      title: "There's the beam",
      body: g => `${sum(g.board) || 'The ohms in the loop set the current. '}That's **Ohm's law**: current is push divided by ohms. ${lit(g.board) ? 'Tap' : 'Switch it back on, then tap'} a wire and choose Read current to check.`,
      hints: ['Try it and compare.', PICK],
      choices: [{ label: 'What if the LED goes in backwards?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    {
      id: 'guess',
      title: 'What if the LED goes in backwards?',
      body: 'An LED has a right way round. What happens if you turn it?',
      hints: ['Try it and compare.', PICK],
      choices: [
        { label: 'It lights just the same', did: 'guess:wrong' },
        { label: 'It stays dark', did: 'guess:right' },
        { label: 'It dies', did: 'guess:wrong' },
      ],
      done: g => g.did.has('guess:right') || g.did.has('guess:wrong') || turned(g.board).length > 0,
    },
    {
      id: 'turn',
      title: 'Now find out',
      body: g => (turned(g.board).length ? "It's round the other way. Now switch on, and look at it."
        : fixed(g.board) ? `${switchOn(g) ? 'Switch off, tap' : 'Tap'} the LED and choose Turn round, then switch on.` : mend(g).body),
      hints: ['Try it and compare.', g => (turned(g.board).length ? 'Tap Switch: off.' : fixed(g.board) ? 'Tap the LED, then Turn round. Then turn the switch on.' : mend(g).hint)],
      done: g => leds(g.board).some(l => !l.where.part.fault && l.push < -1),
    },
    {
      id: 'answer',
      title: g => (anyBlown(g) ? 'Now that one is dead' : 'Dark, but not dead'),
      body: g => `An LED only lets current through one way. Backwards, it blocks, and no harm is done. ${canTurnBack(g) ? 'Turn it back round and it will light again.' : mend(g).body}`,
      hints: ['Try it and compare.', g => (canTurnBack(g) ? 'Tap the LED, then Turn round.' : mend(g).hint)],
      done: g => fixed(g.board) && !turned(g.board).length,
    },
    {
      id: 'end',
      title: 'The torch works again',
      body: 'The LED was what died, but the resistor was what broke. When something fails, ask what was meant to protect it.',
      hints: ['Try it and compare.', PICK],
      choices: [{ label: 'Back to the room', leave: true }, { label: 'Break it again', again: true }],
      done: () => false,
    },
  ],
  early: {
    id: 'early',
    title: 'That fixed it. How did you know?',
    body: g => `It works, and it counts. ${onMat(g, 'resistor') ? 'To see what was wrong, switch off, lift the old resistor off, and test it on the meter.'
      : g.did.has('burnt') ? 'To see what was wrong, test the old resistor on the meter.' : 'To see what went wrong, put the old resistor back with a new LED, and watch.'}`,
    hints: ['Try it and compare.', PICK],
    choices: [{ label: 'Carry on', did: 'early-seen' }, { label: 'Let me see', again: true }],
    done: g => g.did.has('early-seen'),
  },
  remark,
};

const canTurnBack = ({ board }: Game) => turned(board).length > 0 && fixed(turnedBack(board));

function remark(g: Game, action: Action): string | null {
  if (action.type === 'measure') {
    const onOld = (red: PostId, black: PostId) => proven(g.board) && g.board.placed.some(p => p.part.id === 'led' && between(p, red, black));
    return aboutLeads(g, (volts, red, black) => (onOld(red, black) ? `${volts} V across ${theOld(g.board)}, and it's still dark.` : undefined));
  }
  if (action.type === 'test') return g.tested && aboutTest(action.part, g.tested.text);
  if (action.type === 'current') return aboutCurrent(g);
  return tooDim(g.board) ?? aboutSwitch(g, action, glows, {
    round: "It lights, but the switch can't turn it off any more. The push has found a way round it.",
    none: "It lights, but there's no switch to turn it off.",
  });
}

function tooDim(board: Board): string | null {
  const now = lit(board) ? [] : glowing(board), most = showMilliamps(Math.max(0, ...now.map(l => l.amps)));
  if (now.length > 1) return `They glow, but barely: the brightest gets ${most} mA.`;
  return now.length ? `It glows, but barely: ${most} mA.${oneLoop(board) ? ' That resistor is holding back too much.' : ''}` : null;
}

/** What the meter reads in a wire's place. It only says it's the same everywhere when it is. */
function aboutCurrent(g: Game): string | null {
  if (!g.through) return null;
  const { amps } = g.through, flowing = g.board.placed.map(p => Math.abs(g.reading?.amps(p.part.id) ?? 0)).filter(a => a > 1e-6), shown = showMilliamps(amps);
  if (amps <= 1e-6) return `0 mA. Nothing is flowing${flowing.length ? ' through this wire' : ''}.`;
  if (shown === '0') return 'Less than 1 mA through this wire.';
  return `${shown} mA through this wire.${flowing.every(a => Math.abs(a - amps) < amps * 0.01) ? " It's the same all the way round the loop." : ''}`;
}
