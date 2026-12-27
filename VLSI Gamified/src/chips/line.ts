// The cross-town line: sixteen streets of wire with nothing on the way, so the wire itself holds everything up.
import { parse, time } from '../power/line';
import type { PowerJob, Plan } from '../power/plan';
import { early, ending, whatIf } from './shared';
import { inTime, mendPlan, PLAY, PUT_BACK, watched } from './power';

const WITHIN = 34, LOAD = 4, STREETS = 16, gates = (g: Plan) => g.timing!.stages.length;
const straight = (streets: number) => `g4${' w'.repeat(streets)}`, HALF = time(parse(straight(STREETS / 2))!, LOAD);

export const line: PowerJob = {
  bench: 'power',
  id: 'line',
  district: 4,
  name: 'cross-town line',
  note: "To the next street, it's there in no time. Across town, I could walk it over myself.",
  drawing: straight(STREETS),
  works: { load: LOAD, sizes: [4], within: WITHIN, first: 0, pace: 12 },
  heads: ['Across sixteen streets', 'Should be', 'Is'],
  judge: ({ timing }) => ({
    word: timing!.ticks <= WITHIN ? 'works' : timing!.stages.length > 8 ? 'many' : 'late',
    rows: [
      inTime('It arrives', timing!, WITHIN), { name: 'Only half as far', want: '', is: `${Math.round(HALF.ticks)} ticks`, right: null },
      { name: 'Energy for each change', want: '', is: String(Math.round(timing!.energy)), right: null },
    ],
  }),
  instead: word => (word === 'many' ? 'Now it stops at so many gates that it gets there no sooner.' : 'It still takes too long to get across town.'),
  whatIf: ['many', 'late'],
  notice: g => (watched(g) ? ['found'] : []),
  steps: [
    {
      id: 'far',
      title: 'Twice as far, and far later',
      body: "There's nothing wrong with the gate at the start. It fills eight streets in 18 ticks. This wire is sixteen streets long, so you might expect 36. Press Send a change, and watch how the light moves along the wire.",
      hints: ['Does the far end fill as quickly as the near end?', 'Press Send a change.'],
      done: g => g.did.has('found'),
    },
    {
      id: 'blame',
      title: 'The wire is in its own way',
      body: "It takes 50. Twice as long a wire is twice as much to **fill**, and it has to be filled through twice as much **wire**. So the wire's own part takes nearly four times as long. What would get it across sooner?",
      hints: ['Where does the change have the hardest time?', 'Eight streets took 18 ticks. What if you did that twice?'],
      choices: [
        { label: 'A bigger gate at the start', reply: "The gate's part is only 10 of the 50 ticks. The other 40 belong to the wire, and a bigger gate can't touch those." },
        { label: 'A thinner wire', reply: "That's less to fill, but it's harder to push anything through. It comes to much the same." },
        { label: 'A fresh push on the way', did: 'blamed' },
      ],
      done: g => g.did.has('blamed'),
    },
    mendPlan(
      'Hand it on',
      'A gate in the middle of the wire fills only the part after it. Two short wires take far less time than one long one. Pick a **corner**, and add a gate there. One may not be enough.',
      'Cut the wire into equal parts.',
      'Press Corner 4, then press Add a gate. Do the same at corner 8 and at corner 12.',
      'Are the pieces of wire about the same length? The longest one costs the most.',
    ),
    {
      id: 'works',
      title: 'Across town in time',
      body: g => `It takes ${Math.round(g.timing!.ticks)} ticks now, with ${gates(g) - 1 === 1 ? 'one gate' : `${gates(g) - 1} gates`} along the way. Those gates don't work anything out. They're only there to push. On a big chip there are hundreds of thousands like them, on every long wire.`,
      hints: ['Try them at other corners.', PLAY],
      choices: [{ label: 'What if there is one on every corner?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf<Plan>({
      body: 'A few gates helped a good deal. Say you put one on all fifteen corners. How long does it take?',
      hint: 'The wire would hardly cost anything. What would?',
      right: 'As long as with none', wrong: ['Hardly any time at all', 'About as long as now'],
      how: "Fifteen gates are a lot to add, so there's a button for it.",
      howHints: ['Undo brings your own line back.', 'Press Draw it for me.'],
      draws: `g4 w${' g4 w'.repeat(STREETS - 1)}`,
      seen: g => gates(g) > 8,
      because: "It takes 50 ticks, just like the bare wire. The wire costs next to nothing, and the time goes on fifteen stops. It takes nearly four times the energy, too. A gate like this is a **repeater**. The sum that says where to put them is **Elmore delay**, and how hard a wire is to push through is its **sheet resistance**. Gates have got quicker with every new kind of chip. Wires haven't, so a good part of designing a chip today is keeping them short.",
    }),
    ending('The line crosses town', 'You saw that the gate was never to blame, and left it alone.', 'watch how the light moves along the wire', 'line'),
  ],
  early: early('It gets across town in time', PUT_BACK),
};
