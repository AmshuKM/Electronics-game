// The stair light: a timer chip that waits for a push its leaking capacitor never reaches.
import { isFixed, type Gadget, type Game } from '../game/game';
import { MINUS, PLUS, post, type Part } from '../mat/board';
import { found } from '../mat/circuits';
import { blocked, changed, early, ending, fitting, guess, on, or, railed, saw, seeing, story, testing, untouched, usual } from './hall';
import { LIT, stairJob } from './jobs';
import { remarks, waitingFor } from './parts';
import { aName, PICK, spare, type Card } from './shared';

const A = post(1, 2), OLD = 'capacitor', TIRED = 4.4, STALLED = 2.9; // A: leg 6 of the chip. STALLED: volts, just under where the leaking one stops
const isLit = (g: Game) => g.board.placed.some(p => p.part.kind === 'bulb' && Math.abs(g.reading?.amps(p.part.id) ?? 0) > LIT.bulb), push = (g: Game) => g.reading?.volts(A, MINUS) ?? 0;
const isTired = (g: Game) => g.board.placed.some(p => p.part.kind === 'pack' && p.part.volts === TIRED);
/** Its own circuit with a good capacitor in, on either pack. */
const plain = (g: Game) => usual({ ...g, board: { ...g.board, placed: g.board.placed.map(p => (p.part.kind === 'pack' ? g.gadget.start.find(s => s.part.kind === 'pack')! : p)) } }, OLD);
const cap = (micro: number, label = `${micro} \u00b5F`) => spare(`c${micro}`, label, { name: `${micro} \u00b5F capacitor`, kind: 'capacitor', farads: Number(`${micro}e-6`) } as Omit<Part & { kind: 'capacitor' }, 'id'>);
const packed = (g: Game): Card | null => blocked(g) ?? changed({ ...g, board: { ...g.board, placed: g.board.placed.map(p => (p.part.kind === 'pack' ? g.gadget.start.find(s => s.part.kind === 'pack')! : p)) } }, [OLD]);

/** The two packs are compared with the same capacitor, or the times would say nothing. */
const unlike = (g: Game): Card | null => {
  const other = g.board.placed.map(p => p.part).find(p => p.kind === 'capacitor' && p.farads !== 1e-4);
  return other ? { title: 'Something has changed', body: `There's ${aName(other)} on the mat, and this needs a 100 \u00b5F one, or the two packs can't be compared.`, nudge: "It's a different size.", hint: 'Tap 100 \u00b5F, then tap the capacitor on the mat.' } : null;
};

/** What the trial saw of a new one that isn't the right size. A time that's too short is rounded down. */
function wrongSize(g: Game): Partial<Card> | null {
  const { lit, lasts } = saw<{ lit: boolean; lasts: number | null }>(g), same = { nudge: "The old one's label said what it was meant to be.", hint: 'Tap 100 \u00b5F, then tap the capacitor on the mat.' };
  if (!lit) return null;
  return lasts === null ? { ...same, title: 'It stays on too long', body: 'On an imagined copy, the light was still on after a minute. A bigger capacitor takes longer to fill, so try a smaller one.' }
    : { ...same, title: 'It goes out too soon', body: `On an imagined copy, the light was out again in ${(Math.floor((lasts ?? 0) * 10) / 10).toFixed(1)} seconds, which is hardly enough to climb the stairs. A smaller capacitor fills sooner, so try a bigger one.` };
}

export const stairLight: Gadget = {
  ...railed,
  id: 'stair-light',
  name: 'stair light',
  note: 'You press the button at the bottom and it lights you up to bed. Then it lights the stairs all night, for nobody.',
  speeds: [60],
  labels: { [A]: 'A' },
  start: found.stairLight,
  spares: [
    cap(100), cap(10), cap(1000), spare('tired', 'Tired pack', { name: 'Tired pack', kind: 'pack', volts: TIRED }), spare('pack', '6 V pack', { name: '6 V pack', kind: 'pack', volts: 6 }), spare('wire', 'Wire', { name: 'Wire', kind: 'wire' }), spare('transistor', 'New transistor', { name: 'Transistor', kind: 'transistor' }),
    ...[1000, 10_000, 100_000].map(ohms => { const said = ohms.toLocaleString('en', { useGrouping: ohms >= 1e4 }); return spare(`r${ohms}`, `${said} ohms`, { name: `${said} ohm resistor`, kind: 'resistor', ohms }); }),
  ],
  warmth: g => Math.min(1, g.board.placed.reduce((sum, { part }) => sum + (part.kind === 'bulb' ? (g.reading?.amps(part.id) ?? 0) ** 2 * part.ohms : 0), 0) / 0.6),
  trials: () => ({ mended: stairJob }),
  dotted: waitingFor,
  watch: g => [{ id: 'near', post: A, from: MINUS, volts: STALLED }, ...g.board.placed.flatMap(p => (p.part.kind === 'bulb' ? [{ id: 'lamp', post: p.a, from: p.b, volts: LIT.bulb * p.part.ohms }] : []))],
  notice: g => [
    ...(g.tested?.id === OLD ? ['found'] : []),
    ...(untouched(g) && isLit(g) && on(g, A, MINUS) && push(g) >= STALLED - 0.01 ? ['stalled'] : []),
    ...(isTired(g) && plain(g) && !unlike(g) && g.happened.some(h => h.id === 'lamp' && h.what === 'fell') ? ['timed'] : []),
  ],
  steps: [
    { id: 'try', ...story(or([], () => ({
      title: 'All night, for nobody', nudge: 'The button is by the bottom rail.', hint: 'Tap the label that says Button.',
      body: 'Press the button, and the lamp over the stairs comes on. A minute later it should be out again, all by itself. Press it, and see.',
    }), OLD)), done: g => g.did.has('pressed') || g.did.has('found') },
    { id: 'paper', ...story(or([], g => {
      const late = push(g) >= STALLED - 0.01, there = on(g, A, MINUS);
      return { title: 'What is it waiting for?', nudge: 'The speed button at the top can hurry the clock along.', hint: `${there ? '' : 'Tap A, then the minus rail. '}${late ? 'Tap Battery: on, and tap it again. Then tap Button, and watch the paper.' : isLit(g) ? 'Then wait, and watch the paper.' : 'Then tap Button, and watch the paper.'}`.replace(/^Then w/, 'W').replace(/^Then t/, 'T'),
        body: `The chip is a **timer**. While the light is on the capacitor fills, and once leg 6 gets to 4 V the chip should switch the light off. Leg 6 is at A. Put the red lead there and the black lead on the minus rail, and watch.${late ? ' To see it from the start, switch the battery box off and on, and press again.' : ''}` };
    }, OLD)), done: g => g.did.has('stalled') || g.did.has('found') },
    {
      id: 'blame', title: 'It never gets there', body: "The capacitor filled as far as 3 V, and there it stopped. The chip was waiting for 4, so it went on waiting. What would keep a capacitor from filling up?",
      hints: ['It stops where it loses as much as it gains.', 'It loses its charge as fast as the resistor can fill it. It leaks.'],
      choices: [{ label: 'The resistor is too big', reply: 'Not the resistor. With a good capacitor, a bigger one only takes longer.' }, { label: 'The capacitor leaks', did: 'blamed' }, { label: 'The chip is broken', reply: 'Not the chip. It lets go when leg 6 gets to 4 V, and leg 6 never got there.' }],
      done: g => g.did.has('blamed') || g.did.has('found'),
    },
    { id: 'test', ...story(or([OLD], g => testing(g, OLD, 'Is that what it is?', 'capacitor', 'The meter can tell a leak.'))), done: g => g.did.has('found') },
    { id: 'mend', ...story(or([OLD], g => fitting(g, OLD, { name: 'capacitor', tray: '100 \u00b5F', why: 'The old one leaks, so it can never fill up. It was meant to be 100 \u00b5F.', fails: wrongSize }))), done: isFixed },
    {
      id: 'works', title: 'Out by itself', hints: ['Press the button, and watch the line on the paper.', PICK], choices: [{ label: 'What if the battery is tired?', did: 'carry-on' }], done: g => g.did.has('carry-on'),
      body: g => { const { lasts } = saw<{ lasts: number | null }>(g), took = lasts ? ` On an imagined copy, the light stayed on for about ${Math.round(lasts)} seconds.` : ''; return `${plain(g) ? 'The capacitor fills until leg 6 has what the chip was waiting for. Then the chip switches the light off, and leg 7 empties the capacitor, ready for the next time.' : "It goes out by itself, and the next press lights it again."}${took}`; },
    },
    guess('Guess before you look', "There's a tired pack in the tray. It only has 4.4 V left. How long will the light stay on with that one?", ['Not as long', 'Longer'], 'Just as long', "What if the chip isn't really waiting for 4 V?", [0, 1, 2], g => g.did.has('timed')),
    { id: 'tired', ...story(g => packed(g) ?? unlike(g) ?? (isTired(g) ? { title: 'Now find out', body: "The tired pack is in. Press the button, and see how long it takes to go out by itself.", nudge: 'The seconds are along the bottom of the paper.', hint: 'Tap Button. Then wait until the light goes out.' }
      : { title: 'Now find out', body: 'Swap the tired pack in for the one on the mat. Then press the button, and see how long the light stays on.', nudge: "It's in the tray.", hint: 'Tap Tired pack, then tap the battery on the mat. Then tap Button.' })), done: g => g.did.has('timed') },
    { id: 'answer', title: g => (g.did.has('guess:right') ? 'Just as long. You called it.' : 'Just as long'), body: "The chip was never waiting for 4 V. It waits for **two thirds** of whatever battery it has, which is 2.9 V on the tired one. A weaker push fills the capacitor more slowly, but it doesn't have as far to go, and the two cancel out.", hints: ['Try both packs, and compare the lines.', PICK], choices: [{ label: 'Finish', did: 'finish' }], done: g => g.did.has('finish') },
    ending('The stair light works again', "A resistor, a capacitor, and a chip that waits for a line to be crossed: that's a timer. The chip was fine. It was waiting for something that never came."),
  ],
  early: early(g => seeing(g, OLD, 'capacitor')),
  remark(g, action) { // the light can be on because of this very press. A capacitor that has begun to fill shows that it was on before, and one that's full, that its time was up
    if (action.type === 'hold' && action.down && isLit(g) && push(g) > 0.06 && push(g) < Math.abs(g.reading!.volts(PLUS, MINUS)) * 0.65 && plain(g) && !blocked(g)) return "It was still on from the last press, and a press while it's on doesn't start it over."; // it stays on show after the light has gone out
    return remarks(g, action);
  },
};
