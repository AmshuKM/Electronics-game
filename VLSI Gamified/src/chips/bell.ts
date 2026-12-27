// The tram bell: the smallest gate there is has to fill the bell's long wire, so it rings when the tram has gone.
import type { PowerJob, Plan } from '../power/plan';
import { early, ending, whatIf } from './shared';
import { inTime, mendPlan, PLAY, PUT_BACK, SLOWEST } from './power';

const WITHIN = 24;
const second = (g: Plan) => g.line!.parts[1];

export const bell: PowerJob = {
  bench: 'power',
  id: 'bell',
  district: 4,
  name: 'tram bell',
  note: "It does ring. By then the tram's round the corner, and somebody's running after it with their hat.",
  drawing: 'g1 g1',
  works: { load: 64, sizes: [1, 2, 4, 8, 16, 32, 64], within: WITHIN, first: 0, pace: 17 },
  heads: ['From tram to bell', 'Should be', 'Is'],
  judge: ({ timing }) => ({
    word: timing!.ticks <= WITHIN ? 'works' : 'late',
    rows: [inTime('The bell rings', timing!, WITHIN), ...timing!.stages.map((s, i) => ({ name: `Gate ${i + 1} takes`, want: '', is: `${Math.round(s.ticks)}`, right: null }))],
  }),
  instead: () => "The bell still rings too late.",
  whatIf: ['late'],
  notice: g => (g.drawing === g.chip.drawing && g.at === 1 && g.sent > 0 ? ['found'] : []),
  steps: [
    {
      id: 'watch',
      title: 'Late for its own tram',
      body: "When a tram pulls in, a **change** sets off along this line. A gate has to **fill** the wire after it, and the next gate only notices once that's half full. Press Send a change, and watch it go. Then press the gate that you think is holding it up.",
      hints: ['Send a change as often as you like. Where does it wait?', 'Press Send a change, then press Gate 2.'],
      done: g => g.did.has('found'),
    },
    {
      id: 'blame',
      title: 'Two gates, and one long wait',
      body: "The bell has to ring within 24 **ticks**. A tick is how long the smallest gate takes to fill another one like it. Gate 1 does its part in 2. Gate 2 is just as small, but the bell's wire is **64 times** as big. It takes 65. What would help?",
      hints: ['Think of filling a bath through a straw.', "The bath can't get any smaller."],
      choices: [
        { label: 'A smaller bell', reply: "It has to be heard at the other end of the street. The bell stays as it is." },
        { label: 'A bigger gate', did: 'blamed' },
        { label: 'More patience', reply: "The tram has a timetable. It won't wait." },
      ],
      done: g => g.did.has('blamed'),
    },
    mendPlan(
      'A wider tap',
      'A bigger gate lets more through, so it fills the same wire sooner. Pick gate 2, and press Bigger, until the bell is in time. Keep an eye on gate 1 while you do it.',
      'Each press makes the gate twice as big.',
      'Press Gate 2, then press Bigger three times, to make it size 8.',
      'Gate 1 has its own work to do. What does it have to fill?',
    ),
    {
      id: 'works',
      title: 'Before the doors shut',
      body: g => `The bell rings after ${Math.round(g.timing!.ticks)} ticks. But did you see gate 1? It got **slower** each time gate 2 grew. A bigger gate pushes harder, and it's also more to fill, so whatever comes before it has more to do.`,
      hints: ['Press Bigger and Smaller, and compare the two gates.', PLAY],
      choices: [{ label: 'What if I make it as big as it goes?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf<Plan>({
      body: 'Say gate 2 were size 64, as big as the bell itself. When would the bell ring?',
      hint: 'Gate 2 would be very quick. And gate 1?',
      right: 'As late as it ever did', wrong: ['Sooner than ever', 'A little sooner'],
      how: 'Pick gate 2, and press Bigger until it won\'t go any further.',
      howHints: ['Look at what gate 1 takes.', 'Press Gate 2, then press Bigger until it says size 64.'],
      seen: g => second(g) === 64,
      because: "It takes 67 ticks again. The wait didn't go away. It **moved**, from gate 2 to gate 1. The best size is somewhere in between. How long a gate takes is its **resistance** times the **capacitance** it has to fill, or **RC delay**. A gate's size is its **drive strength**, and what it is to fill is its **input capacitance**.",
    }),
    ending('The tram bell is on time', 'You found where the time was going before you changed anything. Two numbers were enough: 2 and 65.', SLOWEST, 'line'),
  ],
  early: early('The bell rings in time', PUT_BACK),
};
