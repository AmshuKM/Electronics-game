// The kitchen scale: the beam gives a tiny push, and the half that should make it bigger doesn't. One of the two resistors that say how much bigger has cracked.
import { inVolts, isFixed, type Gadget, type Game } from '../game/game';
import { gaugeSays, asOurs } from './gauge';
import { post, type Part, type PostId } from '../mat/board';
import { but, found, kitchenScale as good } from '../mat/circuits';
import { blocked, changed, counted, early, ending, ends, fitting, guess, honest, named, or, railed, saw, seeing, story, testing, untouched, usual } from './hall';
import { asHints, guided, jot, noted, notebook, open, reads, taking, type Hints, type Note } from './kitchen';
import { HEAVY, NEAR, scaleJob, type ScaleJob } from './kitchenjobs';
import { remarks } from './parts';
import { onMat, PICK, spare, type Card } from './shared';

const A = post(2, 2), B = post(3, 1), C = post(3, 0); // the beam's side of the bridge, the other side, and what comes out of the chip
const OLD = 'gain', BACK = 'feedback', FULL = 4.95, SLAMS = 0.423; // kilograms. FULL: what says 5.0 on the slider. SLAMS: the least that takes the needle to full with nothing coming back
const MENDED = but(good, OLD, { id: 'r1800-new' });

const kilos = (g: Game) => g.board.placed.flatMap(p => (p.part.kind === 'sensor' ? [p.part.level] : []))[0] ?? NaN, gauge = (g: Game) => { const p = g.board.placed.find(p => p.part.kind === 'gauge'); return p ? g.reading?.volts(p.a, p.b) ?? 0 : 0; };
const plain = (g: Game) => untouched(g) && !blocked(g), full = (g: Game) => kilos(g) >= FULL;
const volts = (g: Game, at: PostId) => { const { text, unit } = inVolts(Math.abs(g.reading?.volts(at, B) ?? 0), true); return `${text} ${unit}`; };
/** Not much more than the bridge ever gives. For an instant after the battery goes on, the chip hasn't got going yet. */
const tiny = (g: Game, at: PostId) => Math.abs(g.reading?.volts(at, B) ?? 0) < 0.01;
/** Laid out with a good resistor in, and nothing to bring the chip's answer back to it. */
const open_ = (g: Game) => !g.board.placed.some(p => p.part.kind === 'resistor' && p.part.ohms === 1_000_000) && !blocked(g) && usual({ ...g, gadget: { ...g.gadget, start: g.gadget.start.filter(p => p.part.id !== BACK) } }, OLD);

const NOTES: Note[] = [
  { id: 'still', sees: g => plain(g) && full(g) && gauge(g) < 0.05, says: 'With 5 kg on the pan, the gauge stayed at empty.' },
  { id: 'empty-bridge', sees: g => plain(g) && kilos(g) < 0.05 && (reads(g, A, B) || reads(g, B, A)) && tiny(g, A) && volts(g, A), says: v => `With an empty pan, the bridge gave ${v}.` },
  { id: 'bridge', sees: g => plain(g) && full(g) && (reads(g, A, B) || reads(g, B, A)) && tiny(g, A) && volts(g, A), says: v => `With 5 kg on the pan, the bridge gave ${v}.` },
  { id: 'out', sees: g => plain(g) && full(g) && (reads(g, C, B) || reads(g, B, C)) && tiny(g, C) && volts(g, C), says: v => `With 5 kg on the pan, the chip gave the gauge ${v}.` },
  { id: 'gain', sees: g => g.tested?.id === OLD, says: 'The 1800 ohm resistor let nothing through.' },
];
const knows = (g: Game) => g.did.has('found');
/** The resistor where the cracked one goes, whichever it is. */
const gain = (g: Game) => g.board.placed.find(p => p.part.kind === 'resistor' && [p.a, p.b].includes(post(2, 1)) && [p.a, p.b].includes(B)), isIn = (g: Game) => !!gain(g), gainName = (g: Game) => named(g, gain(g)!);

/** Whether 1800 good ohms are where the cracked ones were. */
const usualGain = (g: Game) => { const p = gain(g)?.part; return p?.kind === 'resistor' && !p.fault && p.ohms === 1800; };

/** What the trial saw of another resistor that won't do. */
function unfit(g: Game): Partial<Card> | null {
  const { empty, full, ends } = saw<ScaleJob>(g); if (!isIn(g)) return null;
  const says = (full: number) => honest(full, 2, HEAVY * (1 - NEAR), HEAVY * (1 + NEAR)), hint = counted(`Tap 1800 ohms, then tap ${gainName(g)}.`);
  if (full === undefined || empty === undefined || ends || Math.abs(empty) > NEAR) return null;
  return full < HEAVY * (1 - NEAR) ? { title: 'It reads too light', body: `On an imagined copy, 5 kg made ${says(full)} V on the gauge. It should be 2, or within 0.1 of it. The smaller this resistor is, the more the chip multiplies.`, nudge: 'With a resistor in here, the bridge gives a little less than it did by itself. So the chip has to multiply by more than 450.', hint }
    : full > HEAVY * (1 + NEAR) ? { title: 'It reads too heavy', body: `On an imagined copy, 5 kg made ${says(full)} V on the gauge. It should be 2, or within 0.1 of it. The bigger this resistor is, the less the chip multiplies.`, nudge: 'The gauge should get about 450 times what the bridge gave by itself, and no more.', hint } : null;
}
const fit = (g: Game) => fitting(g, OLD, { name: 'resistor', tray: '1800 ohms', why: 'The old one has cracked. The 1,000,000 ohms, divided by this one, is about how many times bigger the chip makes things.', fails: unfit });
function hints(g: Game): Hints {
  const old = onMat(g, OLD);
  if (!old && isIn(g)) return asHints(fit(g));
  if (noted(g, 'gain')) return ['How many times bigger does 4.5 mV have to be, to make 2 V?', "About 450 times. The chip multiplies by 1,000,000 ohms divided by the one that cracked, which is about 550. It needs the extra, because the bridge gives a little less once a good one is in.", fit(g).hint];
  return ['One half of this feels the weight, and the other makes what it feels bigger. Which half is it?', 'Put all 5 kg on the pan. Measure what the bridge gives, from A to B, and then what the gauge gets, from C to B.',
    `The beam gives a little push, and the chip passes it on without making it any bigger. Two resistors tell it how much bigger. ${old ? 'Lift them off one at a time, and test them: the 1,000,000 ohms and the 1800.' : "Test the old 1800 ohm one. It's in your hand, or in the tray."}`];
}
const LOAD = 'Tap Beam, and slide it all the way up';

export const kitchenScale: Gadget = {
  ...railed,
  id: 'kitchen-scale',
  name: 'kitchen scale',
  note: 'A bag of flour and a feather weigh the same.',
  fine: true,
  walks: true,
  labels: { [A]: 'A', [B]: 'B', [C]: 'C' },
  start: found.kitchenScale,
  spares: [
    ...[220, 1800, 2200, 22_000, 1_000_000].map(ohms => { const said = ohms.toLocaleString('en', { useGrouping: ohms >= 1e4 }); return spare(`r${ohms}`, `${said} ohms`, { name: `${said} ohm resistor`, kind: 'resistor', ohms } as Omit<Part & { kind: 'resistor' }, 'id'>); }),
    spare('wire', 'Wire', { name: 'Wire', kind: 'wire' }),
  ],
  warmth: () => 0,
  trials: () => ({ mended: scaleJob }), sets: ['sensor'],
  watch: g => g.board.placed.flatMap(p => (p.part.kind === 'gauge' ? [{ id: 'full', post: p.a, from: p.b, volts: HEAVY * 0.97 }] : [])), // the chip takes a moment to answer, long after the slider has stopped
  notebook: notebook(NOTES),
  notice: g => {
    const facts = jot(NOTES, g), now = taking(g, facts);
    if (noted(now, 'gain') || noted(now, 'bridge', 'out')) facts.push('found');
    if (open_(g) && kilos(g) >= SLAMS && kilos(g) <= 1 && gaugeSays(asOurs(gauge(g), HEAVY)) === 'full') facts.push('slammed');
    return facts;
  },
  steps: [
    open({ besides: [OLD], hints }),
    ...guided(
      { id: 'try', ...story(or([OLD], () => ({ title: 'The needle hardly moves', nudge: "The beam is the strip of metal with a pan on it.", body: 'The gauge should be full with 5 kg on the pan. Tap the beam, and put all of it on. Then look at the gauge.', hint: `${LOAD}.` }), OLD, unfit)), done: g => noted(g, 'still') || noted(g, 'bridge') || knows(g) },
      { id: 'bridge', ...story(or([OLD], g => ({ title: 'Does it feel the weight?', nudge: full(g) ? 'Two posts with letters, and neither of them is a rail.' : 'It needs the whole 5 kg on it.', body: `Four resistors make two points, A and B, that should have the same push. One of the four is glued to the beam, and changes a little as the beam bends. ${full(g) ? 'Put' : 'Load the pan with all 5 kg, and put'} the red lead on A and the black lead on B.`, hint: `${full(g) ? 'Tap' : `${LOAD}. Then tap`} A, then B.` }), OLD, unfit)), done: g => noted(g, 'bridge') || knows(g) },
      { id: 'out', ...story(or([OLD], g => ({ title: 'A little goes in', nudge: 'What the gauge gets is between C and B.', body: `A few thousandths of a volt isn't much, but it's there, so the beam is doing its job. The chip should make it bigger. ${full(g) ? 'Measure' : 'With all 5 kg on the pan, measure'} what the gauge gets: red lead on C, black lead on B.`, hint: `${full(g) ? 'Tap' : `${LOAD}. Then tap`} C, then B. Or put the blue lead on C.` }), OLD, unfit)), done: g => noted(g, 'out') || knows(g) },
      {
        id: 'blame', title: 'And no more comes out', body: 'The gauge got no more than the bridge gave. The chip is an **op-amp**. It makes things bigger, and two resistors tell it how many times. So where is the fault?',
        hints: ['Which half did its job?', 'The beam gave a little push, as it should. The chip was never told to make it bigger.'],
        choices: [{ label: 'In the beam', reply: "Not the beam. It gave a few thousandths of a volt, and that's as much as one like this ever gives." }, { label: 'In its two resistors', did: 'blamed' }, { label: 'In the gauge', reply: "Not the gauge. It's full at 2 V, and it only got a few thousandths of one." }],
        done: g => g.did.has('blamed') || noted(g, 'gain') || !onMat(g, OLD),
      },
      { id: 'test', ...story(or([OLD], g => testing(g, OLD, 'One of two', '1800 ohm resistor', 'The two are 1,000,000 ohms and 1800, and one of them has cracked.'))), done: g => noted(g, 'gain') || (!onMat(g, OLD) && isIn(g)) },
      {
        id: 'sum', title: 'How many times bigger?', body: 'With 5 kg on the pan the bridge gives 4.5 thousandths of a volt, and the gauge is full at 2 V. How many times bigger does the chip have to make it?',
        hints: ['Divide what the gauge needs by what the bridge gives.', '2 divided by 0.0045.'],
        choices: [{ label: 'About 45', reply: '45 times 0.0045 V is only 0.2 V.' }, { label: 'About 450', did: 'summed' }, { label: 'About 4500', reply: '4500 times 0.0045 V would be 20 V, and the battery only has 4.5.' }],
        done: g => g.did.has('summed') || usual(g, OLD),
      },
      { id: 'mend', ...story(or([OLD], fit)), done: isFixed },
    ),
    {
      id: 'works', title: 'Flour weighs something again', hints: ['Load the pan a little at a time, and watch the needle follow.', PICK], choices: [{ label: "What if the chip's answer never came back to it?", did: 'carry-on' }], done: g => g.did.has('carry-on'),
      body: g => (usual(g, OLD) ? "Some of what comes out of the chip goes back in, through the 1,000,000 ohms. That tells it when it has done enough, and it's called **feedback**. So it multiplies by the same amount every time, and the needle follows the weight." : 'On an imagined copy, an empty pan read nothing, 5 kg read full, and half of that read about half.'),
    },
    guess('Guess before you look', "Say you lift off the 1,000,000 ohms, which brings the chip's answer back to it. Then you put half a kilogram on the pan. What does the gauge do?", ['It stays at empty', 'It reads a tenth of full'], 'It goes straight to full', 'What tells the chip that it has done enough?', [0, 2, 1], g => g.did.has('slammed')),
    {
      id: 'swap', ...story(g => blocked(g) ?? changed(g, [OLD, BACK]) ?? (!usualGain(g) ? { title: 'Now find out', nudge: 'It goes from leg 2 of the chip to B.', body: `This needs 1800 ohms where the cracked one was. ${gain(g) ? 'Swap that in, and then find out.' : 'Put that back, and then find out.'}`, hint: counted(`Tap 1800 ohms, then tap ${gain(g) ? gainName(g) : ends(g, g.gadget.start.find(p => p.part.id === OLD)!)}.`) } : open_(g) ? (kilos(g) > 1 ? { title: 'Now find out', nudge: 'Half a kilogram is all it takes.', body: "That's more flour than this needs. Take it down to half a kilogram, and look at the gauge.", hint: 'Tap Beam, and slide it to 0.5 kg.' } : { title: 'Now find out', nudge: "The slider says how much there is.", body: `Nothing brings its answer back now. ${kilos(g) >= 0.05 && kilos(g) < SLAMS ? `There's only ${kilos(g).toFixed(1)} kg on the pan, and that isn't quite enough. Make it half a kilogram,` : 'Put half a kilogram on the pan,'} and look at the gauge.`, hint: 'Tap Beam, and slide it to 0.5 kg.' })
        : { title: 'Now find out', nudge: "It lies between the chip's first two legs.", body: 'Lift off the 1,000,000 ohm resistor. Then put half a kilogram on the pan, and look at the gauge.', hint: 'Tap the 1,000,000 ohm resistor, then Lift off.' })), done: g => g.did.has('slammed'),
    },
    { id: 'answer', title: g => (g.did.has('guess:right') ? 'Straight to full. You called it.' : 'Straight to full'), body: "With nothing coming back, the chip makes any difference thousands of times bigger. So a little flour slammed the needle all the way over, and more of it changes nothing. All it can really say now is which side is higher, and a chip that's made for just that is called a **comparator**.", hints: ['Put it back, and compare.', PICK], choices: [{ label: 'Put it back', lays: MENDED, did: 'finish' }], done: g => g.did.has('finish') },
    ending('The kitchen scale works again', "The beam was fine, and so was the chip. When a reading is far too small, find out how far the signal gets before it's lost. A real chip like this can be out by a few thousandths of a volt itself, which is as much as the flour makes, so a real scale has to be set to zero first."),
  ],
  early: early(g => seeing(g, OLD, 'resistor')),
  remark: (g, action) => remarks(g, action),
};
