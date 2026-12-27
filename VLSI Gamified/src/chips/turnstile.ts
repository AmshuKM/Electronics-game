// The turnstile: three doors that are all open at the same time, so one push lets a whole stream of people through.
import type { ClockJob, Turn } from '../clock/turn';
import { AS_IT_WAS, CHART, GO_ON, mendTurn, seen } from './clock';
import { early, ending, whatIf } from './shared';

const typical = (perPush: number[]) => Math.max(...perPush.slice(1));

export const turnstile: ClockJob = {
  bench: 'clock',
  id: 'turnstile',
  district: 5,
  name: 'turnstile',
  note: "Three doors, one after another. You'd think that would slow them down! One push, and three of them are in the street.",
  drawing: 'h h h p12',
  works: { kind: 'doors', beats: [12, 16, 24] },
  heads: ['At the turnstile', 'Should be', 'Is'],
  judge({ passed, beat }) {
    const { perPush } = passed!, one = perPush.slice(1).every(n => n === 1);
    return { word: one ? 'works' : 'stream', rows: [{ name: 'Let out by each push', want: '1', is: String(typical(perPush)), right: one }, { name: 'From one push to the next', want: '', is: `${beat} ticks`, right: null }] };
  },
  instead: () => 'One push still lets out more than one of them.',
  whatIf: ['stream'],
  notice: seen,
  steps: [
    {
      id: 'push',
      title: 'One push, three people',
      body: "Each push of the clock opens the doors for a while, then shuts them. One push should let **one** person out. Press Run it, and watch the first few pushes.",
      hints: ['Follow one person all the way.', 'Press Run it.'],
      done: g => g.did.has('found'),
    },
    {
      id: 'blame',
      title: 'Three doors might as well be none',
      body: 'Look at the chart. The three doors open at the very same time, and shut at the very same time. While they\'re open, somebody can walk through all of them without stopping, and so can the next. What would stop that?',
      hints: ['Is there ever a moment when one door is open and the next is shut?', 'Think of how a canal lock works.'],
      choices: [
        { label: 'A fourth door', reply: "If it opens with the others, they'll walk through that one too." },
        { label: 'A slower clock', reply: "Would that help? The doors would be open for longer. You'll get a chance to try it." },
        { label: 'Doors that take turns', did: 'blamed' },
      ],
      done: g => g.did.has('blamed'),
    },
    mendTurn(
      'Never both at once',
      "The clock goes up and down, up and down. So one door can open while it's **high**, and the next while it's **low**. Then somebody is let into the space between them, and has to wait there for the other half of the beat. Pick a door, and change when it opens.",
      'Two doors next to each other should never be open together.',
      'Press Door 2, then press Open on the other half.',
      'Look at the chart for two doors in a row that take turns.',
    ),
    {
      id: 'works',
      title: 'One push, one person',
      body: "Now there's always a shut door ahead. While the clock is high somebody steps in, and while it's low they step on. However long either half lasts, only one can get by. Two doors that take turns are the most useful thing in this whole district.",
      hints: ['Does it matter which of the doors is the odd one out?', GO_ON],
      choices: [{ label: 'Would a slower clock have done it?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf<Turn>({
      body: 'Slowing things down is what everybody tries first. Say you put the three doors back as they were, all opening together, and run the clock at half the speed. How many get out with each push?',
      hint: 'How long are the doors open for now?',
      right: 'Even more than before', wrong: ['Only one', 'Three, just the same'],
      how: "There's a button that puts the old doors back, with the slower clock.",
      howHints: ['Undo brings your own doors back.', 'Press Draw it for me.'],
      draws: 'h h h p24',
      seen: g => g.word === 'stream' && g.beat === 24,
      because: "Six of them, because the doors are open for twice as long. A slow clock can't cure a fault like this, and that's how engineers tell it from the next one you'll meet. A door that lets things through for as long as it's open is a **latch**, and it's **transparent**. Two that take turns are a **flip-flop**, the **master** and the **slave** in older books. It only ever lets one thing by, at the **edge** of the clock. Running straight through is a **race**, and it breaks what's called the **hold time**.",
    }),
    ending('The turnstile counts them out', 'You looked at when things happen, and not only at what happens.', CHART, 'row of doors'),
  ],
  early: early('One push lets out one person', AS_IT_WAS),
};
