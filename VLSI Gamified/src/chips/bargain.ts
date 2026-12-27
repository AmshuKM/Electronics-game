// The bargain bin: each chip is so big that nearly every one is hit by a speck of dust.
import { average, type Job, type Run } from '../wafer/job';
import { MOST } from '../wafer/pack';
import { early, ending, whatIf } from './shared';
import { TRY } from './foundry';

const percent = (n: number) => `${Math.round(n * 100)}%`;

export const bargain: Job = {
  bench: 'wafer',
  id: 'bargain',
  district: 3,
  name: 'bargain bin',
  note: 'Pocket calculators, all in one chip! Nine in ten go straight in the bin. Do you want one that can only do sevens?',
  drawing: 'cut:1',
  wafer: 'whole',
  heads: ['Over many wafers', 'Should be', 'Is'],
  judge(_, __, cut) {
    const { chips, thrown, sets } = average(cut);
    return {
      word: thrown < 0.5 ? 'works' : 'waste',
      rows: [
        { name: 'Chips on a wafer', want: '', is: String(Math.round(chips)), right: null },
        { name: 'Thrown away', want: 'under half', is: percent(thrown), right: thrown < 0.5 },
        { name: 'Calculators it makes', want: '', is: sets.toFixed(1), right: null },
      ],
    };
  },
  instead: () => 'More than half of the chips are being thrown away again.',
  whatIf: [],
  notice: g => (g.drawing === g.chip.drawing && g.seen >= 3 ? ['found'] : []),
  steps: [
    {
      id: 'look',
      title: 'Nine in ten go in the bin',
      body: "Here's a whole wafer, seen from above. Each square is one chip, and holds a whole calculator. The black dots are **specks** of dust that fell on it while it was being made. One speck is enough to spoil a chip. Look at a few more wafers.",
      hints: ['No two wafers are the same.', 'Press Another wafer, twice.'],
      done: g => g.did.has('found'),
    },
    {
      id: 'blame',
      title: 'Never the same, always bad',
      body: "The specks fall somewhere else each time, and nearly every chip still catches one. What is it about these chips?",
      hints: ["If you stood outside in light rain, what would keep you dry for longest?", 'Think of a big umbrella and a small one, and count the drops on each.'],
      choices: [
        { label: "There's too much dust", reply: "There's always some. The air in a chip factory is cleaner than in any operating theatre, and chips are still lost to it." },
        { label: "They're in the wrong place", reply: 'A speck is as likely to fall in one place as in another.' },
        { label: "They're very big", did: 'blamed' },
      ],
      done: g => g.did.has('blamed'),
    },
    {
      id: 'mend',
      title: 'Smaller squares',
      body: "A calculator doesn't have to be one chip. The same circuit can be cut into **pieces**, and good ones put together afterwards. Then a speck only spoils the piece that it lands on. Get it so that fewer than half are thrown away.",
      hints: ['Make the chips smaller.', 'Press Smaller chips.'],
      done: g => g.word === 'works',
    },
    {
      id: 'works',
      title: 'Most of them live',
      body: g => { const { sets, thrown } = average(g.cut); return `The dust hasn't changed, and now only ${percent(thrown)} of the chips are thrown away. One of these wafers makes about ${sets.toFixed(1)} calculators, where it used to make ${average(1).sets.toFixed(1)}. It takes ${g.cut ** 2} chips to make each one.`; },
      hints: ['Try a few more sizes, and watch the last row of the table.', TRY],
      choices: [{ label: 'What if I cut them tiny?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf<Run>({
      body: `Say you cut each calculator into ${MOST ** 2} tiny chips. Hardly any would catch a speck. Would a wafer make more calculators than with 9 pieces?`,
      hint: "Look at the gaps between the chips. What are they for?",
      right: 'No, it would make fewer', wrong: ['Yes, far more', 'About the same'],
      how: 'Press Smaller chips until each calculator is in 64 pieces. Look at the last row of the table.',
      howHints: ['You can see how many pieces there are over the wafer.', 'Keep pressing Smaller chips until it can\'t be pressed any more.'],
      seen: g => g.cut === MOST,
      because: `Only ${percent(average(MOST).thrown)} are thrown away, but a wafer makes ${average(MOST).sets.toFixed(1)} calculators, and with 9 pieces it made ${average(3).sets.toFixed(1)}. Every chip needs a strip round it for the saw, and with tiny ones the saw gets most of the wafer. The part that's good is the **yield**, one chip is a **die**, and the specks are its **defect density**. Big processors really are put together from pieces now. They're called **chiplets**.`,
    }),
    ending('The bargain bin is nearly empty', "You couldn't stop the dust, so you gave it less to hit.", 'look at more than one wafer, and ask what never changes', 'answer'),
  ],
  early: early('Fewer than half are thrown away', 'put the big chips back, and look at a few wafers'),
};
