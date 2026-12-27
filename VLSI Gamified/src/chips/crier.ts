// The town crier: one small gate has 256 listeners to fill, when several could each have done a part of it.
import type { PowerJob, Plan } from '../power/plan';
import { early, ending, whatIf } from './shared';
import { inTime, mendPlan, PLAY, PUT_BACK, slowest, SLOWEST, watched } from './power';

const WITHIN = 22, EIGHT = 'g1 g2 g4 g8 g16 g32 g64 g128';

export const crier: PowerJob = {
  bench: 'power',
  id: 'crier',
  district: 4,
  name: 'town crier',
  note: "Two hundred and fifty-six people in this square, and one of me. By the time they've all heard, it isn't news.",
  drawing: 'g1',
  works: { load: 256, sizes: [1, 2, 4, 8, 16, 32, 64, 128, 256], within: WITHIN, first: 0, pace: 50 },
  heads: ['From crier to crowd', 'Should be', 'Is'],
  judge: ({ timing }) => ({
    word: timing!.ticks <= WITHIN ? 'works' : timing!.stages.length >= 8 ? 'many' : 'late',
    rows: [inTime('Everybody hears', timing!, WITHIN), slowest(timing!), { name: 'Gates on the way', want: '', is: String(timing!.stages.length), right: null }],
  }),
  instead: word => (word === 'many' ? 'Now there are so many gates that the news spends all its time being passed on.' : 'It still takes too long for everybody to hear.'),
  whatIf: ['many', 'late'],
  notice: g => (watched(g) ? ['found'] : []),
  steps: [
    {
      id: 'shout',
      title: 'One small voice',
      body: 'One gate, of the smallest size, has the wires of 256 listeners to fill. Everybody should have heard within 22 ticks. Press Send a change, and wait.',
      hints: ['It does get there.', 'Press Send a change.'],
      done: g => g.did.has('found'),
    },
    {
      id: 'blame',
      title: '257 ticks',
      body: "It's the bath and the straw again. In the tram bell, a bigger gate was the answer. But this first gate has to **stay small**, because whatever drives it is small too. What else could fill so much, so soon?",
      hints: ['Who could the crier tell, instead of telling everybody?', 'It need not be done in one leap.'],
      choices: [
        { label: 'A gate for each listener', reply: 'Then something would have to fill 256 gates, and that is the same job over again.' },
        { label: 'Telling somebody bigger', did: 'blamed' },
        { label: 'Shouting twice', reply: 'The second shout has just as far to go as the first.' },
      ],
      done: g => g.did.has('blamed'),
    },
    mendPlan(
      'Pass it on',
      "The small gate can fill one that's **a bit** bigger, quickly. That one can fill one that's bigger still, and so on up to the crowd. Add a gate, choose its size, then add another after it.",
      'Try to give every gate about the same amount of work.',
      'Press Add a gate, then Bigger twice, for size 4. Add another after it and press Bigger twice, for size 16. Add one more and press Bigger twice, for size 64.',
      'If one gate takes far longer than the others, the leap after it is too big. If all of them are quick, there may be too many.',
    ),
    {
      id: 'works',
      title: 'Hear ye, hear ye',
      body: g => `Everybody has heard within ${Math.round(g.timing!.ticks)} ticks, where it used to take 257. None of these gates has a hard job, because each one is only a few times bigger than the last. There are more of them, and it's still more than ten times as quick.`,
      hints: ['What happens if two of the gates take different times?', PLAY],
      choices: [{ label: 'What if the steps are smaller still?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf<Plan>({
      body: 'Say you use eight gates, and each is only twice as big as the one before. Every gate has very little to do. Is it quicker than four gates that grow by four?',
      hint: 'However small its job is, does a gate ever take no time at all?',
      right: 'No, it takes longer', wrong: ['Yes, much quicker', "It's exactly the same"],
      how: 'You can build it, or let the button do it.',
      howHints: ['Their sizes are 1, 2, 4, 8, 16, 32, 64 and 128.', 'Press Draw it for me.'],
      draws: EIGHT,
      seen: g => g.timing!.stages.length >= 8,
      because: "Each gate takes 3 ticks, and there are eight of them: 24. With four gates it was 5 ticks each: 20. Every gate has itself to fill as well, so each one you add costs something. The best is for each to be about **four times** as big as the last, and chip designers use that rule every day. How much bigger is the **stage effort**, a line like this is a **buffer chain**, and a gate filling four like itself is an **FO4**.",
    }),
    ending('The whole square has heard', "You didn't make the shout any louder. You cut one big job into equal small ones.", SLOWEST, 'line'),
  ],
  early: early('Everybody hears in time', PUT_BACK),
};
