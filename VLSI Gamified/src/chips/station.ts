// The station clock: it takes its hour from the tower, which has a clock of its own, and now and then looks just as that changes.
import { between, slips } from '../clock/sims';
import type { ClockJob, Turn } from '../clock/turn';
import { AS_IT_WAS, GO_ON, mendTurn, seen } from './clock';
import { early, ending, whatIf } from './shared';

const ENOUGH = 1 / (100 * 365); // slips in a day

export const station: ClockJob = {
  bench: 'clock',
  id: 'station',
  district: 5,
  name: 'station clock',
  note: "I've had it apart three times and it's perfect. Then on Tuesday it was wrong for no reason. Then it was fine.",
  drawing: 'f',
  works: { kind: 'cross' },
  heads: ['Told by the tower', 'Should be', 'Is'],
  judge({ pieces }) {
    const right = slips(pieces.length) < ENOUGH;
    return { word: right ? 'works' : 'slips', rows: [{ name: 'Between mistakes', want: 'over 100 years', is: between(pieces.length), right }, { name: 'Beats before it shows', want: '', is: String(pieces.length), right: null }] };
  },
  instead: () => 'It still goes wrong several times a day.',
  whatIf: [],
  notice: seen,
  steps: [
    {
      id: 'meet',
      title: 'Two towers, two clocks',
      body: "The station takes the hour from the tower. Each of them has a clock, and nothing keeps the two in step. So sooner or later the tower's signal changes **just as** the station looks at it. Press Run it, to watch that happen.",
      hints: ['Look at the moment when both of them change.', 'Press Run it.'],
      done: g => g.did.has('found'),
    },
    {
      id: 'blame',
      title: 'It can\'t make up its mind',
      body: "A flip-flop has a loop in it, like the cloakroom's, with two ways to rest. Catch it in the middle of a change, and it's like a ball left on top of a hill. It **will** roll down one side or the other, but nobody can say when. And everybody who asks before then may hear something different. What does it need?",
      hints: ['A ball on a hilltop does come down in the end.', 'Who is asking too soon?'],
      choices: [
        { label: 'A better flip-flop', reply: 'Every loop with two ways to rest has a hilltop between them. There is no making one without.' },
        { label: 'The right moment to look', reply: "It can't know when that is. That's just what having two clocks means." },
        { label: 'Time to come down', did: 'blamed' },
      ],
      done: g => g.did.has('blamed'),
    },
    mendTurn(
      'Count to one',
      "Don't let anybody see the first flip-flop. Put a **second** one behind it, on the station's own clock. That one only looks a whole beat later, and by then the ball has nearly always come down.",
      "The second one doesn't have to be any better than the first.",
      'Press Add a flip-flop.',
      'How many flip-flops does the hour go through now?',
    ),
    {
      id: 'works',
      title: 'Once in eight hundred years',
      body: "The first one still dithers just as often. But it has a whole beat to stop before anybody looks, and it hardly ever needs that long. It used to go wrong 4 times a day. Everything that crosses from one clock to another needs this, and a big chip has thousands of such crossings.",
      hints: ['What did it cost? Look at the last row of the table.', GO_ON],
      choices: [{ label: 'Would a third one settle it for good?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf<Turn>({
      body: 'Eight hundred years is a long time. But a million stations like this would see one fail every few hours. Say you add a third flip-flop. Can it still go wrong?',
      hint: 'Is there a time by which the ball is certain to have come down?',
      right: 'Yes, but far more rarely', wrong: ['No, never again', 'Yes, just as often'],
      how: 'Add one more, and look at the table.',
      howHints: ['It makes no difference which one you add it after.', 'Press Add a flip-flop.'],
      seen: g => g.pieces.length >= 3,
      because: "Once in a billion years, and still not never. Every beat you wait makes it about a million times less likely, and nothing makes it impossible. Not knowing which way to fall is **metastability**. Two or three flip-flops in a row are a **synchroniser**, a signal going from one clock to another is a **clock domain crossing**, and the time between two failures is its **MTBF**. A slower clock helps here too, since a beat is longer. But no test in a workshop would ever have found this fault.",
    }),
    ending('The station agrees with the tower', "You couldn't get rid of the doubt, so you gave it time to settle before anybody had to rely on it.", 'watch the first flip-flop just after the tower changes', 'row of flip-flops'),
  ],
  early: early('It goes wrong less than once in a hundred years', AS_IT_WAS),
};
