// The doorbell: a capacitor that has dried out, and the graph paper that shows it.
import { isFixed, type Gadget, type Game } from '../game/game';
import { MINUS, post, type Part } from '../mat/board';
import { found } from '../mat/circuits';
import { blocked, changed, early, ending, fitting, guess, on, or, railed, saw, seeing, story, testing, untouched, usual } from './hall';
import { HEARD, ringJob } from './jobs';
import { remarks } from './parts';
import { onMat, PICK, spare, type Card } from './shared';

const A = post(3, 1), OLD = 'capacitor', BIG = 470e-6; // A: the capacitor's plus side
const store = (g: Game) => g.board.placed.flatMap(p => (p.part.kind === 'capacitor' ? [p.part] : []));
const isBig = (g: Game) => usual(g, OLD) && store(g)[0]!.farads === BIG;
const cap = (micro: number) => spare(`c${micro}`, `${micro} \u00b5F`, { name: `${micro} \u00b5F capacitor`, kind: 'capacitor', farads: Number(`${micro}e-6`) } as Omit<Part & { kind: 'capacitor' }, 'id'>);

/** What a new one that doesn't hold enough did in the trial. Rounded down, so that it never looks like enough. */
function tooShort(g: Game): Partial<Card> | null {
  const { lasts } = saw<{ lasts: number | null }>(g);
  return typeof lasts === 'number' && lasts > 0 ? { title: "It doesn't ring for long enough", nudge: "The old one's label said what it was meant to be.", hint: 'Tap 220 \u00b5F, then tap the capacitor on the mat.', body: `On an imagined copy, the chime was down to half in ${(Math.floor(lasts * 10) / 10).toFixed(1)} seconds. It needs at least 2, or nobody gets to the door in time. Try a bigger capacitor.` } : null;
}

export const doorbell: Gadget = {
  ...railed,
  id: 'doorbell',
  name: 'doorbell',
  note: 'It goes "d". It\'s meant to go "dinnnng". By the time I\'ve looked up, whoever it was has gone.',
  speeds: [0.1],
  labels: { [A]: 'A' },
  start: found.doorbell,
  spares: [
    cap(220), cap(47), cap(470), spare('wire', 'Wire', { name: 'Wire', kind: 'wire' }), spare('transistor', 'New transistor', { name: 'Transistor', kind: 'transistor' }),
    spare('r100', '100 ohms', { name: '100 ohm resistor', kind: 'resistor', ohms: 100 }), spare('r10000', '10,000 ohms', { name: '10,000 ohm resistor', kind: 'resistor', ohms: 10_000 }),
  ],
  warmth: () => 0,
  trials: () => ({ mended: ringJob }),
  watch: g => [{ id: 'held', post: A, from: MINUS, volts: 1 }, ...g.board.placed.flatMap(p => (p.part.kind === 'sounder' ? [{ id: 'rings', post: p.a, from: p.b, volts: HEARD * p.part.ohms }] : []))],
  notice: g => {
    const fell = (id: string) => g.happened.some(h => h.id === id && h.what === 'fell');
    return [...(g.tested?.id === OLD ? ['found'] : []), ...(fell('held') && untouched(g) && on(g, A, MINUS) ? ['seen-fall'] : []), ...(fell('rings') && isBig(g) ? ['rang-long'] : [])];
  },
  steps: [
    { id: 'try', ...story(or([], () => ({
      title: 'It goes "d"', nudge: "Press it the way you would at someone's door.", hint: 'Tap the label that says Button.',
      body: 'A **capacitor** is a small store. The button fills it, and once you let go, the store should go on working the chime. Press the button, and let go.',
    }))), done: g => g.did.has('pressed') || g.did.has('found') },
    { id: 'paper', ...story(or([], g => ({
      title: 'Over before it starts', nudge: 'The paper needs both leads before it can draw.', hint: `${on(g, A, MINUS) ? 'Tap' : 'Tap A, then the minus rail. Then tap'} Button, and watch the paper.`,
      body: 'The capacitor should hold its push for a while after you let go. The paper along the top draws push as time goes by, so you can see whether it does. Put the red lead on A, at the plus side of the capacitor, and the black lead on the minus rail. Then press the button again.',
    }))), done: g => g.did.has('seen-fall') || g.did.has('found') },
    {
      id: 'blame', title: 'The line fell off a cliff', body: 'When you let go, the push at A was gone almost at once. A good capacitor empties as well, but in a long curve that takes seconds. So what does the cliff say?',
      hints: ['Which part is there to keep things going?', "It's the capacitor."],
      choices: [{ label: 'The button is worn out', reply: 'Not the button. The push at A shot up when you pressed it.' }, { label: "The capacitor isn't holding what it should", did: 'blamed' }, { label: 'The chime is broken', reply: 'Not the chime. It rang for as long as anything was working it.' }],
      done: g => g.did.has('blamed') || g.did.has('found'),
    },
    { id: 'test', ...story(or([OLD], g => testing(g, OLD, 'Put it to the test', 'capacitor', 'It says 220 \u00b5F on its side, and that\'s how much it should hold.'))), done: g => g.did.has('found') },
    { id: 'mend', ...story(or([OLD], g => fitting(g, OLD, { name: 'capacitor', tray: '220 \u00b5F', why: 'The old one has dried out, so it holds next to nothing. It was meant to be 220 \u00b5F.', fails: tooShort }))), done: isFixed },
    {
      id: 'works', title: 'Dinnnng', hints: ['Press the button, and watch the line on the paper.', PICK], choices: [{ label: 'What if the capacitor is twice as big?', did: 'carry-on' }], done: g => g.did.has('carry-on'),
      body: g => (usual(g, OLD) ? 'While the button is down, the capacitor fills through 100 ohms, in the blink of an eye. After that the only way out is through 10,000 ohms, into the middle leg of the transistor. That takes seconds, and all the while the transistor keeps the chime ringing.'
        : 'While the button is down, the capacitor fills. Once you let go it empties slowly, and for as long as that takes, the chime goes on ringing.'),
    },
    guess('Guess before you look', "There's a 470 \u00b5F capacitor in the tray. That's about twice as big. What will it do?", ['It rings twice as loud', 'It rings for half as long'], 'It rings for about twice as long', 'What does the capacitor do after you let go?', [0, 2, 1], g => g.did.has('rang-long')),
    { id: 'swap', ...story(g => blocked(g) ?? changed(g, [OLD]) ?? (isBig(g) ? { title: 'Now find out', body: 'The big one is in. Press the button, let go, and see how long the chime keeps going.', nudge: 'The paper shows it as well.', hint: 'Tap Button. Then wait until the chime has gone quiet.' }
      : { title: 'Now find out', body: `${store(g).length ? 'Swap the 470 \u00b5F capacitor in for the one on the mat' : 'Put the 470 \u00b5F capacitor in, with its plus side on A'}. Then press the button, and see how long the chime keeps going.`, nudge: "It's in the tray.", hint: `Tap 470 \u00b5F, then tap ${store(g).length ? 'the capacitor on the mat' : 'A, then the minus rail'}. Then tap Button.` })), done: g => g.did.has('rang-long') },
    { id: 'answer', title: g => (g.did.has('guess:right') ? 'About twice as long. You called it.' : 'About twice as long'), body: "Twice the store takes about twice as long to empty by the same way out. It wasn't any louder, because with either one the transistor was fully on.", hints: ['Try them both, and compare the lines.', PICK], choices: [{ label: 'Finish', did: 'finish' }], done: g => g.did.has('finish') },
    ending('The doorbell works again', 'The old capacitor looked fine, and its label was true once. Capacitors like that can dry out with age, and it takes a meter to tell. When something stops too soon, look for what was meant to keep it going.'),
  ],
  early: early(g => seeing(g, OLD, 'capacitor')),
  remark: (g, action) => remarks(g, action),
};
