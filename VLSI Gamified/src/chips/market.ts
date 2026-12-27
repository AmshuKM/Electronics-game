// The night market: every stall's clock runs all night, shut or not, and flattens the battery not long after midnight.
import { BATTERY, clockAt, HOURS, PATIENCE, STALLS } from '../power/market';
import type { PowerJob, Plan } from '../power/plan';
import { early, ending, whatIf } from './shared';
import { mendPlan, PLAY, PUT_BACK, watched } from './power';

const n = (x: number) => String(Math.round(x));

export const market: PowerJob = {
  bench: 'power',
  id: 'market',
  district: 4,
  name: 'night market',
  note: "Fresh battery every evening. Gone soon after midnight, and that's when the tea stall gets busy.",
  drawing: STALLS.map(() => 'on').join(' '),
  works: 'market',
  heads: ['One night, on one battery', 'Should be', 'Is'],
  judge({ bill }) {
    const { work, clocks, leaks, lasts, forgets, slow } = bill!, flat = lasts < HOURS, late = slow > PATIENCE;
    return {
      word: forgets ? 'forgets' : late ? 'slow' : flat ? 'flat' : 'works',
      rows: [
        { name: 'The battery lasts', want: 'until 6 am', is: flat ? clockAt(lasts) : 'all night', right: !flat },
        { name: 'Customers served', want: 'in time', is: late ? 'too slowly' : 'in time', right: !late },
        { name: "The bookstall's ledger", want: 'kept', is: forgets ? 'forgotten' : 'kept', right: !forgets },
        { name: 'Spent on work', want: '', is: n(work), right: null }, { name: 'Spent on clocks', want: '', is: n(clocks), right: null }, { name: 'Lost to leaks', want: '', is: n(leaks), right: null },
      ],
    };
  },
  instead: word => ({
    flat: "The battery still doesn't last the night.",
    forgets: "The bookstall's ledger is gone. Without power, a chip forgets everything it knew.",
    slow: 'The battery lasts, but the stalls are so slow now that the customers give up.',
  })[word] ?? 'The market still has a bad night.',
  whatIf: ['slow'],
  notice: g => (watched(g) ? ['found'] : []),
  steps: [
    {
      id: 'night',
      title: 'Dark by midnight',
      body: 'Five stalls share one battery, from six in the evening until six in the morning. They open and shut at different times. Press Run the night, and see how long the battery lasts.',
      hints: ['Watch the battery, and which stalls are open.', 'Press Run the night.'],
      done: g => g.did.has('found'),
    },
    {
      id: 'blame',
      title: 'Where does it all go?',
      body: 'The battery holds 220. The bottom of the table shows what a whole night would take: 50 for work, 300 for **clocks**, and 60 for **leaks**. A clock is the beat that keeps a chip in step, and it fills and empties its wires many times a second. What can you do without?',
      hints: ['Most of the stalls are shut for most of the night.', 'Who needs a beat when nothing is going on?'],
      choices: [
        { label: 'The work', reply: "That's what the market is for, and it's the smallest part." },
        { label: 'The clocks of stalls that are shut', did: 'blamed' },
        { label: 'The leaks', reply: "They're worth having, but there are only 60 in all. Look for something bigger first." },
      ],
      done: g => g.did.has('blamed'),
    },
    mendPlan(
      'Stop what nobody needs',
      "Pick a stall, and choose what it does while it's **shut**. You can stop its clock. Or you can cut its power, which stops the leaks as well, but then the chip **forgets** everything. One of the stalls has something to remember.",
      'Stopping the clocks saves the most. If that isn\'t quite enough, go after the leaks.',
      'Press Soup, then Power off when shut. Do the same for Fish, Flowers and Tea. Then press Books, and Clock off when shut.',
      'Stop every clock first. Then look for stalls that have nothing to remember, and cut their power too.',
    ),
    {
      id: 'works',
      title: 'Still open at dawn',
      body: g => `A whole night takes ${n(BATTERY - g.bill!.left.at(-1)!)} of the 220 now. Nothing that anybody wanted has gone. Your phone does this all day long: at any moment, most of its chip has its clock stopped or its power cut.`,
      hints: ['Which saves more, stopping a clock or cutting the power after that?', PLAY],
      choices: [{ label: 'What if I halve the voltage?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf<Plan>({
      body: 'You can turn the **voltage** down as well, for all the stalls at once. Say you halve it. What happens?',
      hint: 'A wire that only fills half as high needs less. But how hard does the gate push?',
      right: 'Far less energy, and far slower', wrong: ['Half the energy, and nothing else', 'Nothing, a chip is on or off'],
      how: 'Press Lower voltage twice, and look at the table.',
      howHints: ['It goes from full to three quarters, then to half.', 'Press Lower voltage until it says half.'],
      seen: g => g.night!.volts === 2,
      because: "Energy goes with the **square** of the voltage, so half the voltage takes only a quarter. But the gates hardly open, and everything takes two and a half times as long. The queue gives up. Filling and emptying wires is **dynamic power**, and how often they change is the **activity factor**. Stopping a clock is **clock gating**, cutting the power is **power gating**, and what gets away through a shut switch is **leakage**. Turning the voltage up and down as it's needed is **voltage scaling**.",
    }),
    ending('The night market sees the dawn', "You read the bill before you cut anything, and began with the biggest line on it.", 'look at what the night is spent on, and start with the biggest', 'plan for the night'),
  ],
  early: early('The battery lasts all night', PUT_BACK),
};
