// The watchmaker's switch: its ends are doped through one mask and its red printed through another, so it only works when the two agree.
import { LANDS, type Job, type Run } from '../wafer/job';
import { read } from '../wafer/wafer';
import { early, ending, whatIf } from './shared';
import { EARLY, mendRecipe, TRY, UNFOUND } from './foundry';

export const LANDINGS = ['to the left', 'true', 'to the right'];
const IS = { gap: 'a gap', touching: 'red on silicon', solid: 'always on', none: 'no switch' };

export const watch: Job = {
  bench: 'wafer',
  id: 'watch',
  district: 3,
  name: "watchmaker's switch",
  note: 'I ordered three hundred of these switches. A hundred of them work. The rest look just the same to me.',
  drawing: 'masked thin red gates',
  wafer: { wide: 44, arrives: '', masks: { masked: [[6, 17], [26, 37]], gates: [[18, 25]] }, slips: 'gates', shelf: ['thin', 'red', 'gates', 'dope', 'masked'] },
  heads: ['Red lands', 'Should be', 'Is'],
  judge(slices) {
    const all = slices.map(s => { const { switches, flaws } = read(s); return switches.length === 1 ? null : (['touching', 'gap', 'solid'] as const).find(f => flaws.has(f)) ?? 'none'; });
    return {
      word: all.every(f => !f) ? 'works' : all.some(f => !f) ? 'sometimes' : all.find(f => f)!,
      rows: all.map((flaw, i) => ({ name: LANDINGS[i]!, want: 'a switch', is: flaw ? IS[flaw] : 'a switch', right: !flaw })),
    };
  },
  instead: word => ({
    sometimes: 'It still only works when the red lands true.',
    gap: "Now there's always a gap beside the red.",
    touching: 'Now the red lies right on the silicon, so the two are joined.',
    solid: "Now the doping runs all the way through, under the red as well. There's nothing left to switch.",
    none: "Now there's no switch at all: it needs two doped ends, with red on thin glass between them.",
  })[word] ?? 'Now it isn\'t a switch.',
  whatIf: ['touching'],
  notice: g => (g.drawing === g.chip.drawing && LANDS[g.landed] ? ['found'] : []),
  steps: [
    {
      id: 'miss',
      title: 'One in three works',
      body: "This is a switch from the side: two green ends, and red between them on a hair of **thin glass**. The first card dopes the ends through one mask. The last one prints the red through another. But nobody can land a mask exactly where the last one was. Press Red lands, to see it miss.",
      hints: ["It's the button over the recipe.", 'Press Red lands: true.'],
      done: g => g.did.has('found'),
    },
    {
      id: 'blame',
      title: 'A gap beside the red',
      body: "On one side, there's now a stretch of silicon with no red over it. The red can only open what it covers, so nothing gets across. What would make the red and the ends meet every time?",
      hints: ['Is there anything on the wafer that already knows where the red is?', "What if the ends didn't need a mask?"],
      choices: [
        { label: 'A wider red strip', reply: "It was done that way once. But then the red lies over the ends as well, and that makes a switch big and slow. There's a way that needs no luck at all." },
        { label: 'A steadier machine', reply: "Today's machines land a mask to within a few millionths of a millimetre. The switches are that small too." },
        { label: 'Let the red show the way', did: 'blamed' },
      ],
      done: g => g.did.has('blamed'),
    },
    mendRecipe(
      'Red first, then the ends',
      "Doping comes down from above like rain, and red keeps it off. So if the red is there already, the green ends begin **just where the red stops**, wherever that is. Do the doping last. Does it still need a mask of its own?",
      "Take out the masked doping. There's another kind that needs no mask.",
      'Press Dope, masked, then press Take out. Then press Print red, and add Dope green after it.',
    ),
    {
      id: 'works',
      title: 'It lines itself up',
      body: "Let the red land where it likes. The ends follow it, and there's never a gap. It even takes one mask fewer. Nearly every chip since the 1970s has been made with this trick.",
      hints: ['Press Red lands a few times, and watch the green.', TRY],
      choices: [{ label: 'What is the thin glass for?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf<Run>({
      body: "That hair of glass under the red is hardly there at all. Say you leave it out. What do you get?",
      hint: 'What would the red be touching?',
      right: 'No switch at all', wrong: ["A better switch, with less in the way", 'A slower switch'],
      how: 'Pick Thin glass, and take it out.',
      howHints: ["It's the first card, if the doping comes last.", 'Press Thin glass, then press Take out.'],
      seen: g => g.word === 'touching',
      because: "The red has to **pull** on the silicon without touching it. If they touch, the red is only another wire, joined to the strip. This glass is the **gate oxide**, and on a new chip it's just a few atoms thick. Doping is **ion implantation**, and a gate that shades its own ends is a **self-aligned gate**. A flash of heat, **annealing**, then mends what the doping knocked loose.",
    }),
    ending("The watchmaker's switch always works", "You didn't ask for a better aim. You changed the order, so that aim doesn't matter.", UNFOUND, 'recipe'),
  ],
  early: early('It works wherever the red lands', EARLY),
};
