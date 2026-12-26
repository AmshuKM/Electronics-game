// The hand mixer: a small capacitor that has shorted, so the chip is always being told to go, and the motor never gets a rest.
import { inVolts, isFixed, type Gadget, type Game } from '../game/game';
import { between, MINUS, PLUS, post, type Part, type Placed } from '../mat/board';
import { but, found, handMixer as good } from '../mat/circuits';
import { blocked, changed, early, ending, fitting, guess, or, railed, seeing, story, testing, untouched, usual } from './hall';
import { asHints, guided, jot, noted, notebook, open, reads, taking, type Hints, type Note } from './kitchen';
import { mixerJob, takesJob, type Takes } from './kitchenjobs';
import { remarks, waitingFor } from './parts';
import { onMat, PICK, spare } from './shared';

const A = post(2, 2), B = post(2, 1); // the chip's leg 3, which works the motor, and leg 2, which tells it to go
const OLD = 'capacitor', FLAT = 195; // radians a second, just under flat out
const MENDED = but(good, OLD, { id: 'c0_22-new' });
/** The motor always on, with 47 ohms in its way. Leg 2 is held down by a wire. */
const SLOWED: Placed[] = [...good.filter(p => p.part.id !== OLD && p.part.id !== 'wire-10').map(p => (p.part.id === 'motor' ? { ...p, a: post(0, 3), b: post(0, 4) } : p.part.id === 'diode' ? { ...p, a: post(0, 4), b: post(1, 4) } : p)),
  { part: { id: 'slow', name: '47 ohm resistor', kind: 'resistor', ohms: 47 }, a: PLUS, b: post(0, 3) }, { part: { id: 'wire-low', name: 'Wire', kind: 'wire' }, a: post(3, 1), b: MINUS }, { part: { id: 'wire-back', name: 'Wire', kind: 'wire' }, a: post(1, 4), b: PLUS }];

const dial = (g: Game) => g.board.placed.flatMap(p => (p.part.kind === 'trimmer' ? [p.part.ohms] : []))[0] ?? NaN, turning = (g: Game) => Math.abs(g.reading?.speed?.('motor') ?? 0);
const isSlowed = (g: Game) => !changed({ ...g, gadget: { ...g.gadget, start: SLOWED } }) && !blocked(g);
/** Just as it was found, but for the dial. */
const plain = (g: Game) => untouched(g) && !blocked(g), volts = (g: Game, at: string) => { const { text, unit } = inVolts(g.reading?.volts(at, MINUS) ?? 0, true); return `${text} ${unit}`; };

const NOTES: Note[] = [
  { id: 'dial', sees: g => g.did.has('low-end') && g.did.has('high-end'), says: 'At both ends of the dial, the motor went flat out.' },
  { id: 'out', sees: g => plain(g) && reads(g, A) && g.reading!.volts(A, MINUS) > 4 && volts(g, A), says: v => `Leg 3 read ${v}, and it held still.` },
  { id: 'low', sees: g => plain(g) && reads(g, B) && Math.abs(g.reading!.volts(B, MINUS)) < 0.05 && volts(g, B), says: v => `Leg 2 read ${v}. The chip goes whenever that one is low.` },
  { id: 'cap', sees: g => g.tested?.id === OLD, says: 'The small capacitor let current straight through, like a wire.' },
];
const knows = (g: Game) => g.did.has('found');
const fit = (g: Game) => fitting(g, OLD, { name: 'capacitor', tray: '0.22 \u00b5F', why: "The old one has shorted inside, so it's no better than a plain wire. It was meant to be 0.22 \u00b5F." });
function hints(g: Game): Hints {
  const old = onMat(g, OLD);
  if (!old && g.board.placed.some(p => p.part.kind === 'capacitor')) return asHints(fit(g));
  const there = g.board.placed.some(p => p.part.kind === 'capacitor' && between(p, post(3, 1), MINUS));
  if (knows(g)) return [`What ${there ? 'joins' : 'should join'} leg 2 to the minus rail?`, `${there ? 'The small capacitor does. It should' : 'A small capacitor should. It would'} fill and empty, over and over, and let nothing straight through.`, fit(g).hint];
  return ['Is it the motor, or is it what the motor is being told? Look at what comes out of the chip.', 'Leg 3, at A, is what works the motor. Leg 2, at B, is what tells the chip to go. Read them both against the minus rail, and turn the dial.',
    old ? 'Leg 2 never gets a push, so the chip is always being told to go. Lift off the small capacitor that joins it to the minus rail, and test it.' : "With the old capacitor in, leg 2 never got a push. Test it. It's in your hand, or in the tray."];
}
const DIAL = 'Tap Dial, and slide it from one end to the other.';

export const handMixer: Gadget = {
  ...railed,
  id: 'hand-mixer',
  name: 'hand mixer',
  note: 'It has a dial. The dial does nothing. There is batter on the ceiling.',
  speeds: [0.001],
  fine: true,
  walks: true,
  labels: { [A]: 'A', [B]: 'B' },
  start: found.handMixer,
  spares: [
    ...[0.22, 0.1].map(micro => spare(`c${String(micro).replace('.', '_')}`, `${micro} \u00b5F`, { name: `${micro} \u00b5F capacitor`, kind: 'capacitor', farads: Number(`${micro}e-6`) } as Omit<Part & { kind: 'capacitor' }, 'id'>)),
    spare('transistor', 'New transistor', { name: 'Transistor', kind: 'transistor' }), spare('diode', 'Diode', { name: 'Diode', kind: 'diode' }), spare('wire', 'Wire', { name: 'Wire', kind: 'wire' }),
    ...[47, 470, 4700].map(ohms => spare(`r${ohms}`, `${ohms} ohms`, { name: `${ohms} ohm resistor`, kind: 'resistor', ohms })),
  ],
  warmth: () => 0,
  sets: ['trimmer'],
  trials: g => ({ mended: mixerJob, ...(g.did.has('carry-on') && isSlowed(g) && { takes: takesJob }) }),
  dotted: waitingFor,
  notebook: notebook(NOTES),
  notice: g => {
    const facts = !plain(g) ? ['!low-end', '!high-end'] : turning(g) > FLAT ? [...(dial(g) <= 2500 ? ['low-end'] : []), ...(dial(g) >= 40_000 ? ['high-end'] : [])] : [];
    facts.push(...jot(NOTES, taking(g, facts)));
    const now = taking(g, facts);
    if (noted(now, 'low') || noted(now, 'cap')) facts.push('found');
    const takes = g.found.takes as Takes | undefined;
    if (typeof takes === 'object' && isSlowed(g)) facts.push(...[...g.did].filter(f => f.startsWith('took:')).map(f => `!${f}`), `took:${Math.round(takes.turns / 10) * 10}:${Math.round(takes.mA)}`);
    return facts;
  },
  steps: [
    open({ besides: [OLD], hints }),
    ...guided(
      { id: 'try', ...story(or([OLD], () => ({ title: 'The dial does nothing', nudge: "It's the blue square with a round knob on it.", body: 'Turning the dial should slow the motor down. Take it all the way to one end, and then to the other, and watch the wheel.', hint: DIAL }), OLD)), done: g => noted(g, 'dial') || noted(g, 'out') || knows(g) },
      { id: 'out', ...story(or([OLD], () => ({ title: 'What is the motor being told?', nudge: 'Leg 3 is what comes out of the chip.', body: "The chip's leg 3 works the transistor, and the transistor works the motor. Leg 3 is at A. Put the red lead there and the black lead on the minus rail, and turn the dial again.", hint: `Tap A, then the minus rail. ${DIAL}` }), OLD)), done: g => noted(g, 'out') || knows(g) },
      { id: 'low', ...story(or([OLD], () => ({ title: 'It was on, with no gaps', nudge: 'Something has to tell the chip when to go.', body: 'Leg 3 had all its push, so the motor got everything there was. The chip goes whenever leg 2 is low, and leg 2 is at B. Measure from B to the minus rail.', hint: 'Tap B, then the minus rail. Or take the blue lead from the tray, and put it on B.' }), OLD)), done: knows },
      {
        id: 'blame', title: 'Always being told to go', body: 'Leg 2 had no push at all. It should rise and fall as something small fills and empties, and each time it falls the chip goes again. What could be holding it down?',
        hints: ['What joined leg 2 to the minus rail?', 'Only the small capacitor did, as you found it.'],
        choices: [{ label: 'The dial', reply: 'Not the dial. As you found it, all it can do while leg 3 is on is help to pull leg 2 up.' }, { label: 'The small capacitor', did: 'blamed' }, { label: 'The transistor', reply: 'Not the transistor. It does what leg 3 tells it, and leg 3 was on.' }],
        done: g => g.did.has('blamed') || noted(g, 'cap') || !onMat(g, OLD),
      },
      { id: 'test', ...story(or([OLD], g => testing(g, OLD, 'Is that what it is?', 'capacitor', 'A good one holds a charge, and lets nothing straight through.'))), done: g => noted(g, 'cap') || g.board.placed.some(p => p.part.kind === 'capacitor' && p.part.id !== OLD) },
      { id: 'mend', ...story(or([OLD], fit)), done: isFixed },
    ),
    {
      id: 'works', title: 'It does as the dial says', hints: ['Put the leads from A to the minus rail, and slow the clock right down.', PICK], choices: [{ label: 'What if a resistor slowed it down instead?', did: 'carry-on' }], done: g => g.did.has('carry-on'),
      body: g => (usual(g, OLD) ? "While the capacitor fills, the motor is on. While it empties through the dial, the motor is off. That happens a hundred times a second or more, and the wheel is too heavy to follow, so it turns steadily in between. This is called **PWM**." : 'From one end of the dial to the other, its speed changes by at least half of flat out.'),
    },
    guess('Guess before you look', "Say the motor was always on, with a 47 ohm resistor in its way. It would go about as fast as it does with the dial at 10,000 ohms. Which of the two takes more from the battery?", ['The pulses do', 'They take the same'], 'The resistor does', "Where does the push go that the motor doesn't get?", [0, 2, 1], g => [...g.did].some(f => f.startsWith('took:'))),
    {
      id: 'swap', ...story(g => blocked(g) ?? (isSlowed(g) ? { title: 'Now find out', nudge: "It's being worked out.", body: "The motor is always on, and 47 ohms are in its way. An imagined copy is measuring what that takes.", hint: 'Wait a moment.' }
        : { title: 'Now find out', nudge: 'It takes a few changes, so have it done for you.', body: 'Have the mat laid out with leg 2 held down by a wire, and a 47 ohm resistor between the plus rail and the motor. Then see what the battery gives.', hint: 'Tap Do it for me.' })),
      choices: [{ label: 'Do it for me', lays: SLOWED }], done: g => [...g.did].some(f => f.startsWith('took:')),
    },
    {
      id: 'answer', title: g => (g.did.has('guess:right') ? 'The resistor takes more. You called it.' : 'The resistor takes more'), hints: ['Both numbers are for the whole mixer, chip and all.', PICK], choices: [{ label: 'Put it back', lays: MENDED, did: 'finish' }], done: g => g.did.has('finish'),
      body: g => { const [, turns, mA] = [...g.did].find(f => f.startsWith('took:'))?.split(':') ?? []; return `On an imagined copy, the resistor let the motor turn ${turns} times a minute, and the battery gave ${mA} mA. With pulses it takes about 44 mA to go nearly as fast. The difference turns into heat, in the resistor.`; },
    },
    ending('The hand mixer works again', "A motor like this is only ever on or off, and the gaps are what slow it down. The small capacitor had shorted. That's one of three ways a capacitor can let you down: it can also dry out, or leak. This mixer runs on batteries. Never open up one that plugs into the wall."),
  ],
  early: early(g => seeing(g, OLD, 'capacitor')),
  remark: (g, action) => remarks(g, action),
};
