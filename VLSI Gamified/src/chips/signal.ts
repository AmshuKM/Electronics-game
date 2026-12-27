// The Power House's commission: a line that has a time limit and an energy allowance, and can only meet both at a lower voltage.
import { gatesIn, type Plan, type PowerJob } from '../power/plan';
import { inTime, PLAY, slowest } from './power';

const WITHIN = 45, ALLOWANCE = 50;
const atVolts = (g: Plan) => ({ 4: 'full voltage', 3: 'three quarters of the voltage', 2: 'half the voltage' })[g.line!.volts];
const round = (n: number) => String(Math.round(n * 10) / 10);

const WHY: Record<string, [title: string, nudge: string]> = {
  late: ['Too late', 'Look for the slowest gate. If it has a long wire after it, put a gate part of the way along. If it has the signal to fill, it needs to be bigger.'],
  hungry: ['In time, but too hungry', "Everything on the line costs energy, so make nothing bigger than it need be. And if there's time to spare, the voltage can come down."],
  both: ['Too late, and too hungry', 'Get it in time first, at full voltage. Then see what you can give away.'],
};

export const signal: PowerJob = {
  bench: 'power',
  id: 'signal',
  district: 4,
  name: 'tram signal',
  note: "There's a new signal on the hill, eight streets off. It runs on a small battery, and the tram won't wait for it. Can you?",
  drawing: `g1${' w'.repeat(8)}`,
  works: { load: 32, sizes: [1, 2, 4, 8, 16, 32], within: WITHIN, allowance: ALLOWANCE, first: 0, pace: 18 },
  heads: ['From tram to signal', 'Should be', 'Is'],
  judge({ timing }) {
    const late = timing!.ticks > WITHIN, hungry = timing!.energy > ALLOWANCE;
    return {
      word: late && hungry ? 'both' : late ? 'late' : hungry ? 'hungry' : 'works',
      rows: [inTime('The signal changes', timing!, WITHIN), { name: 'Energy for each change', want: `up to ${ALLOWANCE}`, is: round(timing!.energy), right: !hungry }, slowest(timing!)],
    };
  },
  instead: () => '',
  whatIf: [],
  notice: () => [],
  brief: {
    step: g => (g.drawing === g.chip.drawing ? 'blank' : 'build'),
    checks: g => [{ says: 'The signal changes in time', done: g.timing!.ticks <= WITHIN }, { says: 'It stays inside its energy allowance', done: g.timing!.energy <= ALLOWANCE }],
  },
  steps: [
    {
      id: 'blank',
      title: 'Quick, on a small battery',
      body: "One small gate, eight streets of wire, and a signal that's 32 to fill. It has to change within **45 ticks**, on **50** of energy or less. You can add gates at the start or on any corner, choose their sizes, and turn the voltage down. As it is now, it only just keeps inside its energy, and it's nowhere near in time.",
      hints: ["Forget the energy at first, and make it quick.", 'Get it well inside the time at full voltage. Then lower the voltage by one step.'],
      done: () => false,
    },
    {
      id: 'build',
      title: g => WHY[g.word]?.[0] ?? 'Coming along',
      body: g => `It takes ${Math.round(g.timing!.ticks)} ticks and ${round(g.timing!.energy)} of energy, with ${gatesIn(g)} ${gatesIn(g) === 1 ? 'gate' : 'gates'} at ${atVolts(g)}. ${g.line!.volts === 4 && g.word === 'hungry' ? "It's quicker than it has to be. Could you spend that time on something?" : 'A bigger gate is quicker, and costs more. A lower voltage costs less, and is slower.'}`,
      hints: [
        g => WHY[g.word]?.[1] ?? 'Change one thing at a time, and watch both numbers.',
        'With gate 1 picked, press Add a gate, then Bigger twice, for size 4. Press Corner 4, and add a gate there. Press Corner 7, add a gate, and press Bigger, for size 8. Then press Lower voltage once.',
      ],
      done: () => false,
    },
    {
      id: 'works',
      title: 'Green for go',
      body: g => `It changes in ${Math.round(g.timing!.ticks)} ticks, on ${round(g.timing!.energy)} of energy, at ${atVolts(g)}. You made it **faster than it had to be**, then spent the spare time on a lower voltage. Designers trade time for energy like this on every chip. It's why a phone lasts a day, and why it slows down when the battery is low.`,
      hints: ['Can you get the energy under 40, and still be in time?', PLAY],
      choices: [{ label: 'Back to the city', leave: true }, { label: 'Start again', again: true }],
      done: () => false,
    },
  ],
};
