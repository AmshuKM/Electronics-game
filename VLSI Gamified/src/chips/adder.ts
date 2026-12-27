// The Clock Tower's commission: an adding machine that's right but slow, to be cut up so that it keeps up with a quick beat.
import { beatsOf, needs } from '../clock/sims';
import { piecesOf, type ClockJob, type Ran } from '../clock/turn';
import { GO_ON } from './clock';

const WITHIN = 10, MOST = 4;
const sum = (n: number) => [((n * 7) % 9) + 1, ((n * 5) % 8) + 2] as const;
const facts = (r: Pick<Ran, 'pieces' | 'beat'>) => { const pieces = piecesOf(r.pieces); return { beats: beatsOf(pieces), needs: needs(pieces) }; };

const WHY: Record<string, [title: string, nudge: string]> = {
  wrong: ['Caught half done', "The beat is quicker than the longest stretch can manage. Slow it down again, or cut that stretch in two."],
  slow: ['Right, but slow', "Cut the work up with flip-flops until the longest stretch needs 10 ticks or less. Then make the clock quicker."],
  late: ['Right and quick, but a long wait', "Every flip-flop makes each sum wait another beat. Is there one that isn't earning its place?"],
};

export const adder: ClockJob = {
  bench: 'clock',
  id: 'adder',
  district: 5,
  name: 'adding machine',
  note: "The bank adds up a sum on every beat now. This old thing gets them all right, but we've had lunch by then.",
  drawing: 'f g3 g5 g2 g6 g4 g4 f p26',
  works: { kind: 'line', beats: [6, 8, 10, 12, 14, 18, 22, 26], says: (n, done) => { const [a, b] = sum(n); return done ? String(a + b) : `${a}+${b}`; } },
  heads: ['At the bank', 'Should be', 'Is'],
  judge(r) {
    const { right } = r.worked!, { beats, needs } = facts(r), slow = r.beat > WITHIN, late = beats > MOST;
    return {
      word: !right ? 'wrong' : slow ? 'slow' : late ? 'late' : 'works',
      rows: [
        { name: 'The sums', want: 'all right', is: right ? 'all right' : 'nonsense', right }, { name: 'Ticks in a beat', want: `${WITHIN} or less`, is: String(r.beat), right: !slow },
        { name: 'Beats to wait for a sum', want: `up to ${MOST}`, is: String(beats), right: !late }, { name: 'The longest stretch needs', want: '', is: `${needs} ticks`, right: null },
      ],
    };
  },
  instead: () => '',
  whatIf: [],
  notice: () => [],
  brief: {
    step: g => (g.drawing === g.chip.drawing ? 'blank' : 'build'),
    checks: g => { const { beats } = facts(g); return [{ says: 'Every sum is right', done: g.worked!.right }, { says: `A beat of ${WITHIN} ticks or less`, done: g.beat <= WITHIN }, { says: `Each sum ready within ${MOST} beats`, done: beats <= MOST }]; },
  },
  steps: [
    {
      id: 'blank',
      title: 'Right, and far too slow',
      body: "To add two numbers you go column by column, and carry. Here are six pieces of that work, which take **3, 5, 2, 6, 4 and 4** ticks. It's right on a beat of 26. The bank wants a beat of **10 or less**, with each sum ready within **4 beats**. Add flip-flops where you like, then quicken the clock.",
      hints: ['Cut it into stretches that are about as long as each other.', "A stretch takes 2 ticks more than the work in it. So for a beat of 10, there's room for 8 ticks of work."],
      done: () => false,
    },
    {
      id: 'build',
      title: g => WHY[g.word]?.[0] ?? 'Coming along',
      body: g => { const f = facts(g); return `The longest stretch needs ${f.needs} ticks, and the beat is ${g.beat}. Each sum takes ${f.beats} ${f.beats === 1 ? 'beat' : 'beats'} to come out. ${f.needs < g.beat ? 'So the clock could go quicker than it does.' : f.needs > g.beat ? 'So the beat comes too soon.' : "So the clock can't go any quicker, unless you cut that stretch."}`; },
      hints: [
        g => WHY[g.word]?.[1] ?? 'Change one thing at a time, and watch the table.',
        'Put a flip-flop after the piece that takes 5, and another after the piece that takes 6. That makes three stretches of 8. Then press Quicker clock until the beat is 10.',
      ],
      done: () => false,
    },
    {
      id: 'works',
      title: 'A sum on every beat',
      body: g => { const f = facts(g); return `Every sum is right, on a beat of ${g.beat}, and each is ready in ${f.beats} beats. ${f.beats === 3 ? "That's as short a wait as there can be. The three stretches come out just the same length." : 'It can be done with a wait of only 3 beats, if the cuts are in the right places.'} A processor is this same idea, over and over: work, catch it, work, catch it, billions of times a second.`; },
      hints: ['How quick could the beat be, if nobody minded the wait?', GO_ON],
      choices: [{ label: 'Back to the city', leave: true }, { label: 'Start again', again: true }],
      done: () => false,
    },
  ],
};
