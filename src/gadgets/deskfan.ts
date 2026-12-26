// The desk fan: a transistor that keeps dying, and the cracked diode that lets it. The dead transistor is the result, and not the cause.
import { inVolts, isFixed, type Gadget, type Game } from '../game/game';
import { MINUS, PLUS, post, type Placed } from '../mat/board';
import { but, deskFan as good, found } from '../mat/circuits';
import { blocked, changed, early, ending, fitting, guess, railed, seeing, story, testing } from './hall';
import { asHints, guided, jot, noted, notebook, open, reads, taking, type Hints, type Note } from './kitchen';
import { fanJob } from './kitchenjobs';
import { remarks } from './parts';
import { onMat, PICK, spare, switchOn, type Card } from './shared';

const A = post(2, 2), B = post(3, 2); // where the motor meets the transistor, and the transistor's middle leg
const OLD = 'transistor', DIODE = 'diode';
const START = but(found.deskFan, OLD, { fault: 'bridged' }), MENDED = but(but(good, OLD, { id: 'transistor-new' }), DIODE, { id: 'diode-new' });
const BULB: Placed[] = MENDED.flatMap(p => (p.part.kind === 'diode' ? [] : p.part.kind === 'motor' ? [{ ...p, part: { id: 'bulb', name: 'Bulb', kind: 'bulb', ohms: 60, volts: 6 } as const }] : [p])).filter(p => p.part.id !== 'wire-3');

const transistor = (g: Game) => g.board.placed.find(p => p.part.kind === 'transistor'), diode = (g: Game) => g.board.placed.find(p => p.part.kind === 'diode');
const stuck = (g: Game) => transistor(g)?.part.fault === 'bridged', isOff = (g: Game) => g.board.placed.some(p => p.part.kind === 'pack' && !!p.part.off);
/** Laid out as it was found, whatever has become of the two parts that this is about. */
const laid = (g: Game) => !changed(g, [OLD, DIODE]) && transistor(g)?.b === A && g.board.fuse === 'ok' && !isOff(g), flows = (g: Game, id: string) => Math.abs(g.reading?.amps(id) ?? 0) > 0.05;
const caught = (g: Game) => { const d = diode(g); return !!d && !d.part.fault && d.a === post(0, 3); }; // a good diode, the right way round
/** The transistor that's in has had the motor running, and has just died as the switch went off. */
const died = (g: Game) => laid(g) && !switchOn(g) && g.happened.some(h => h.what === 'overvolts' && h.id === transistor(g)?.part.id) && g.did.has(`ran:${transistor(g)!.part.id}`);
/** The bulb's own mat, with nothing on it but what belongs there. */
const onBulb = (g: Game) => !changed({ ...g, gadget: { ...g.gadget, start: BULB } }) && !stuck(g) && !blocked(g);

const NOTES: Note[] = [
  { id: 'runs', sees: g => laid(g) && !switchOn(g) && stuck(g) && flows(g, 'motor') && g.did.has('switched-on'), says: 'With the switch off, the fan went on turning.' },
  { id: 'across', sees: g => laid(g) && !switchOn(g) && stuck(g) && flows(g, 'motor') && reads(g, A) && (({ text, unit }) => `${text} ${unit}`)(inVolts(g.reading!.volts(A, MINUS), true)), says: v => `With the switch off, there were ${v} across the transistor.` },
  { id: 'stuck', sees: g => g.tested?.id === OLD, says: 'The old transistor was stuck on.' },
  { id: 'again', sees: died, says: 'A new transistor worked, until the switch went off. After that it was stuck on as well.' },
  { id: 'kick', sees: g => died(g) && reads(g, A), says: 'As the switch went off, the push across the transistor shot past 45 V. The battery only has 6.' },
  { id: 'diode', sees: g => g.tested?.id === DIODE, says: 'The diode let nothing through, either way round.' },
];
const stops = (g: Game) => blocked(g, 'transistor'), telling = (card: (g: Game) => Card) => story(g => stops(g) ?? changed(g, [OLD, DIODE]) ?? card(g));
const knows = (g: Game) => g.did.has('found');

/** Fitting both new parts, the diode first. */
function mending(g: Game): Card {
  const first = fitting(g, DIODE, { name: 'diode', why: 'The old one is cracked, so it lets nothing through.' }), t = transistor(g);
  if (!caught(g)) return first;
  if (t?.part.fault && t.part.id !== OLD) return { title: 'Fit a new transistor', nudge: 'The tray never runs out.', body: "The diode is a good one now. But this transistor is stuck on, and a new diode can't change that. Swap it for a new one from the tray.", hint: 'Tap New transistor, then tap the dead one.' };
  return t?.part.id === OLD || !t || t.b !== A ? fitting(g, OLD, { name: 'transistor', why: 'The diode is a good one now, and the old transistor is still stuck on.' }) : first;
}
function hints(g: Game): Hints {
  const d = diode(g);
  if (d && d.part.id !== DIODE) return asHints(mending(g));
  if (knows(g)) return ["What gives the motor's current somewhere to go when it's cut off?", 'The diode beside the motor should. The current goes round through it until it has died away. The old one lets nothing through.', `${d ? 'Tap New diode, then tap the old one' : mending(g).hint.replace(/\.$/, '')}. ${stuck(g) || !transistor(g) ? 'Then fit a new transistor as well.' : 'Then try the switch.'}`];
  return ["Each new transistor dies, but is that what's wrong? Look at the moment that it happens.", 'Fit a new transistor, and put the leads across it: red on A, black on the minus rail. Switch on, slow the clock right down, switch off, and watch the paper.',
    `Something has to give the motor's current a way round when it's cut off, and that's the diode's job. ${d ? 'Lift the diode off, and test it.' : "Test the old diode. It's in your hand, or in the tray."}`];
}
/** Putting a new transistor in, and catching what kills it. */
function watching(g: Game): Card {
  if (transistor(g) && !transistor(g)!.part.fault && transistor(g)!.b !== A) return fitting(g, OLD, { name: 'transistor', why: '' });
  if (diode(g) && !diode(g)!.part.fault && !caught(g)) return fitting(g, DIODE, { name: 'diode', why: '' });
  const t = transistor(g), dead = !!t?.part.fault && t.part.id !== OLD, there = reads(g, A), title = dead ? 'That one is dead as well' : 'Put a new one in, and watch', leads = 'Put the red lead on A and the black lead on the minus rail, to see the push across it.';
  if (!t || t.part.fault) return { title, nudge: 'The tray never runs out.', body: `${dead && g.did.has(`ended:${t.part.id}`) ? 'It worked until the switch went off. ' : ''}Fit ${dead ? 'another one' : 'a new transistor'}${t ? '' : ' where the old one was'}.${there ? '' : ` ${leads}`}`, hint: `Tap New transistor, then tap ${t ? `the ${dead ? 'dead' : 'old'} one` : 'B for its middle leg, then A'}.` };
  if (!there) return { title, nudge: 'The paper needs both leads before it can draw.', body: `There's a good transistor in. ${leads}`, hint: 'Tap A, then the minus rail.' };
  if (!switchOn(g)) return { title, nudge: "Give the wheel a second or two to get up to speed.", body: 'Switch the fan on, and let it get going.', hint: 'Tap Switch: off.' };
  return { title, nudge: "What happens lasts a few millionths of a second, so the clock has to go very slowly.", body: 'Now slow the clock right down with the speed button. Then switch off, and watch the paper.', hint: 'Tap the speed button until it says 1000x slower. Then tap Switch: on.' };
}

export const deskFan: Gadget = {
  ...railed,
  id: 'desk-fan',
  name: 'desk fan',
  note: "It works once. I switch it off, and it won't stay off. I've put three new transistors in it.",
  speeds: [0.001],
  fine: true,
  walks: true,
  labels: { [A]: 'A', [B]: 'B' },
  start: START,
  spares: [
    spare('transistor', 'New transistor', { name: 'Transistor', kind: 'transistor' }), spare('diode', 'New diode', { name: 'Diode', kind: 'diode' }), spare('bulb', 'Bulb', { name: 'Bulb', kind: 'bulb', ohms: 60, volts: 6 }),
    spare('wire', 'Wire', { name: 'Wire', kind: 'wire' }), spare('r1000', '1000 ohms', { name: '1000 ohm resistor', kind: 'resistor', ohms: 1000 }),
  ],
  warmth: () => 0,
  trials: () => ({ mended: fanJob }), sets: ['switch'],
  watch: g => g.board.placed.flatMap(p => (p.part.kind === 'bulb' ? [{ id: 'bulb', post: p.a, from: p.b, volts: 1 }] : p.part.kind === 'motor' ? [{ id: 'motor', post: p.a, from: p.b, volts: 3 }] : [])),
  notebook: notebook(NOTES),
  notice: g => {
    const facts = jot(NOTES, g), now = taking(g, facts);
    if (noted(now, 'kick') || noted(now, 'diode')) facts.push('found');
    if (laid(g) && !switchOn(g) && stuck(g) && g.did.has('switched-on')) facts.push('ignored');
    if (laid(g) && switchOn(g) && !stuck(g) && (g.reading?.volts(PLUS, A) ?? 0) > 3) facts.push(`ran:${transistor(g)!.part.id}`);
    if (died(g)) facts.push(`ended:${transistor(g)!.part.id}`);
    if (!onBulb(g)) facts.push('!bulb-lit'); else if (switchOn(g) && flows(g, 'bulb')) facts.push('bulb-lit'); else if (!switchOn(g) && !flows(g, 'bulb') && g.did.has('bulb-lit')) facts.push('no-kick');
    return facts;
  },
  // the usual words would say at once what killed it, and that's what there is to find out
  failed: (g, what) => (!knows(g) && what.every(h => h.what === 'overvolts') ? "The transistor died just as the motor was cut off, and now it's stuck on." : null),
  steps: [
    open({ besides: [OLD, DIODE], hints, stops }),
    ...guided(
      { id: 'try', ...telling(g => ({ title: 'The switch makes no difference', nudge: 'Watch the wheel.', body: 'The switch should start this fan, and stop it. Press it on and off again, and see what it does.', hint: `Tap Switch: ${switchOn(g) ? 'on' : 'off. Then tap it again'}.` })), done: g => g.did.has('ignored') || transistor(g)?.part.id !== OLD || knows(g) },
      { id: 'stuck', ...telling(g => testing(g, OLD, 'Something never lets go', 'transistor', "It's what works the motor: when its middle leg gets no push, it should open.")), done: g => noted(g, 'stuck') || (transistor(g)?.part.id ?? OLD) !== OLD || knows(g) },
      { id: 'again', ...telling(watching), done: knows },
      {
        id: 'blame', title: '45 V, from a 6 V battery', body: "A motor is a coil of wire, and a coil's current won't stop dead. Cut it off, and it shoves until something gives. Here that was the transistor. What should have let the current go round instead?",
        hints: ['What else was there, right beside the motor?', 'Something that lets current through one way only: round the motor, and never straight from the battery.'],
        choices: [{ label: 'The switch', reply: "Not the switch. As you found it, the motor's current never goes that way." }, { label: 'The diode beside the motor', did: 'blamed' }, { label: 'The 1000 ohm resistor', reply: "Not the resistor. As you found it, all it does is feed the transistor's middle leg." }],
        done: g => g.did.has('blamed') || noted(g, 'diode') || (diode(g)?.part.id ?? DIODE) !== DIODE,
      },
      { id: 'test', ...telling(g => testing(g, DIODE, 'Put it to the test', 'diode', 'A good one lets current through one way only.')), done: g => noted(g, 'diode') || (diode(g)?.part.id ?? DIODE) !== DIODE },
      { id: 'mend', ...telling(mending), done: isFixed },
    ),
    {
      id: 'works', title: 'Off means off', hints: ['Slow the clock right down, switch off, and watch the paper.', PICK], choices: [{ label: "What if a bulb took the motor's place?", did: 'carry-on' }], done: g => g.did.has('carry-on'),
      body: g => (laid(g) && caught(g) && !stuck(g) ? "When the transistor cuts the motor off, its current goes round through the diode instead, and dies away in less than a thousandth of a second. So the push across the transistor only goes 0.7 V past the battery's." : 'On an imagined copy it started and stopped three times, and nothing gave out.'),
    },
    guess('Guess before you look', "Say there was a bulb where the motor is, and no diode at all. You switch it off. How far does the push across the transistor go?", ['Past 45 V again', 'To 12 V'], 'To 6 V, and no further', 'What was it about the motor that shoved?', [0, 2, 1], g => g.did.has('no-kick')),
    {
      id: 'swap', ...story(g => blocked(g) ?? (onBulb(g) ? { title: 'Now find out', nudge: 'The paper shows it best with the clock slowed right down.', body: 'The bulb is in, and there\'s no diode. Put the leads across the transistor if you like, from A to the minus rail. Then switch on, and off again.', hint: `Tap Switch: ${switchOn(g) ? 'on' : 'off. Then tap it again'}.` }
        : { title: 'Now find out', nudge: 'The bulb goes from the plus rail to the post below it.', body: 'Lift off the motor, and put a bulb where it was. Lift off the diode as well, and the wire that joins it. Or have it done for you.', hint: 'Tap Do it for me.' })),
      choices: [{ label: 'Do it for me', lays: BULB }], done: g => g.did.has('no-kick'),
    },
    { id: 'answer', title: g => (g.did.has('guess:right') ? 'No kick at all. You called it.' : 'No kick at all'), body: "With a bulb there, the push only goes back up to the battery's own 6 V. A bulb lets go of its current at once. A coil keeps a little energy of its own, and when it's cut off, that has to go somewhere.", hints: ['Try them both, and compare the lines.', PICK], choices: [{ label: 'Put them back', lays: MENDED, did: 'finish' }], done: g => g.did.has('finish') },
    ending('The desk fan works again', "When the same part dies again and again, look for what kills it. This motor's kick lasts millionths of a second, and a real transistor might live through a few of them. A bigger motor or coil can give you a nasty jolt. This fan runs on batteries. Never open up one that plugs into the wall."),
  ],
  early: early(g => seeing(g, DIODE, 'diode')),
  remark: (g, action) => remarks(g, action, () => (laid(g) && !switchOn(g) && stuck(g) && reads(g, A) ? 'There was no push across the transistor, with the switch off. A switch with no push across it is a closed switch.' : null)),
};
