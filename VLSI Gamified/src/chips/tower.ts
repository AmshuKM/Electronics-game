// The tower clock: twelve ticks of work between two flip-flops, on a beat of eight, so every answer is caught half done.
import { beatsOf, needs } from '../clock/sims';
import { piecesOf, type ClockJob, type Turn } from '../clock/turn';
import { AS_IT_WAS, CHART, GO_ON, mendTurn, seen } from './clock';
import { early, ending, whatIf } from './shared';

const WITHIN = 8;
const longest = (g: Pick<Turn, 'pieces'>) => needs(piecesOf(g.pieces));

export const tower: ClockJob = {
  bench: 'clock',
  id: 'tower',
  district: 5,
  name: 'tower clock',
  note: "It's a good clock. It's right all morning. Then there's noon, and twelve strikes to count, and it all comes out as nonsense.",
  drawing: 'f g2 g4 g4 g2 f p8',
  works: { kind: 'line', beats: [4, 6, 8, 10, 12, 14, 16], says: n => String(((n + 23) % 12) + 1) },
  heads: ['At noon', 'Should be', 'Is'],
  judge(r) {
    const { right } = r.worked!, slow = r.beat > WITHIN;
    return {
      word: !right ? 'wrong' : slow ? 'slow' : 'works',
      rows: [{ name: 'What it strikes', want: 'the hour', is: right ? 'the hour' : 'nonsense', right }, { name: 'Ticks in a beat', want: `${WITHIN} or less`, is: String(r.beat), right: !slow }, { name: 'The longest stretch needs', want: '', is: `${longest(r)} ticks`, right: null }],
    };
  },
  instead: word => (word === 'slow' ? "Now it's right, but the beat is too slow for noon." : "It still strikes nonsense: the beat comes before the work is done."),
  whatIf: ['wrong'],
  notice: seen,
  steps: [
    {
      id: 'noon',
      title: 'Wrong, but only in a hurry',
      body: "A **flip-flop** is two doors that take turns: it catches what's in front of it on each beat, and holds it until the next. Between these two there are four pieces of work, which take 2, 4, 4 and 2 ticks. Press Run it, and see what the second flip-flop catches.",
      hints: ['A question mark is a sum that isn\'t finished.', 'Press Run it, then look at the bottom track of the chart.'],
      done: g => g.did.has('found'),
    },
    {
      id: 'blame',
      title: 'Caught half done',
      body: "The work adds up to 12 ticks. A flip-flop takes 1 to show what it caught, and needs the next thing to have been still for 1 before the beat. That makes **14**, and the beat comes every 8. So it always catches the work half done. At noon it can't be any slower than 8. What would help?",
      hints: ['Does all of the work have to be done between two beats?', 'Think of people passing buckets along a line.'],
      choices: [
        { label: 'A slower beat', reply: "At 14 ticks it would be right every time. But it has to strike noon, and noon won't wait." },
        { label: 'Doing half of it, then the rest', did: 'blamed' },
        { label: 'Asking it twice', reply: "It would be caught half done both times." },
      ],
      done: g => g.did.has('blamed'),
    },
    mendTurn(
      'Put it down halfway',
      'Put another flip-flop in the middle of the work. The first half is caught and held, and on the next beat the second half goes on from there. Meanwhile the first half has started on **the next one**. Pick a piece of work, and add a flip-flop after it.',
      'Both halves should be as long as each other.',
      'Press the third card, which is the first piece of work that takes 4. Then press Add a flip-flop.',
      'The table says what the longest stretch needs. Which stretch is it?',
    ),
    {
      id: 'works',
      title: 'Twelve strikes, all of them right',
      body: g => `Each stretch is short enough for the beat now. Every answer takes ${beatsOf(piecesOf(g.pieces))} beats to come out, where it used to take one. But there's a new answer on **every** beat, because each part is always busy with the next one.`,
      hints: ['Pick the new flip-flop, and look at what goes in and what comes out.', GO_ON],
      choices: [{ label: 'What if I cut it even smaller?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf<Turn>({
      body: 'One cut nearly halved the beat. Say you cut between every two pieces of work, and halve the beat again, to 4 ticks. Does it keep up?',
      hint: 'What does a flip-flop itself take, before any work is done?',
      right: 'No, it goes wrong again', wrong: ['Yes, with time to spare', 'Yes, but only just'],
      how: "That's three flip-flops and a quicker clock, so there's a button for it.",
      howHints: ['Undo brings your own line back.', 'Press Draw it for me.'],
      draws: 'f g2 f g4 f g4 f g2 f p4',
      seen: g => g.word === 'wrong' && g.beat === 4,
      because: "The slowest piece takes 4 ticks, and its flip-flops take 2 more. So the beat can't be under 6, however many cuts there are. The slowest stretch is the **critical path**, and the time to spare on it is its **slack**. Being still before the beat is **setup time**. Cutting work up like this is **pipelining**, the wait for an answer is its **latency**, and going over every stretch of a chip to check is **static timing analysis**. A fault like this one **is** cured by a slower clock.",
    }),
    ending('The tower clock strikes twelve', "You didn't hurry anybody. You gave the work somewhere to rest halfway.", CHART, 'line of work'),
  ],
  early: early('It strikes the hour at noon', AS_IT_WAS),
};
