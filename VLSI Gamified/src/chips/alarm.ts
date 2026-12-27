// The night alarm: a NAND whose yellow switches are in a row when they should be side by side, so with one door open nothing pulls.
import type { Chip } from '../game/game';
import { early, ending, instead, mend, PICK, whatIf } from './shared';

/** The same gate upside down: yellows in a row, and greens side by side. */
const NOR = `
bbbbbbbbbbbbbbb
..b.r...r......
..2yzyyyzyy....
..yyzyyyzy2....
bb3rr...r.b....
....r...r.bbbbb
bbbbRbb3r.b....
..ggxgggxgGgg..
..1gxg1GXGGg1..
..b.r...r...b..
bbbbbbbbbbbbbbb`.trim();

export const alarm: Chip = {
  id: 'alarm',
  district: 1,
  name: 'night alarm',
  note: 'Some nights it rings when a door is open. Some nights it doesn\'t. Same door!',
  drawing: `
bbbbbbbbbbbbbbb
..b.r...r......
..2yzyyyzyy....
..yyzyyyzy2....
bb3rr...r.b....
....r...r.bbbbb
bbbbRbb3r.b....
..ggxgggxg1....
..1gxgggxgg....
..b.r...r......
bbbbbbbbbbbbbbb`.trim(),
  pads: [
    { name: 'Power', is: 'power', at: [0, 0] },
    { name: 'Front door', is: 'input', at: [0, 4] },
    { name: 'Back door', is: 'input', at: [0, 6] },
    { name: 'Bell', is: 'output', at: [14, 5] },
    { name: 'Ground', is: 'ground', at: [0, 10] },
  ],
  inputs: [{ name: 'Front door', says: ['open', 'shut'] }, { name: 'Back door', says: ['open', 'shut'] }],
  starts: [false, false],
  output: { name: 'Bell', says: ['quiet', 'ringing'] },
  want: ([front, back]) => !(front && back),
  word: ({ word, faults, rows }) => (word === 'wrong' && faults.size === 1 && rows.map(r => +(r.level === '1')).join('') === '1000' ? 'nor' : undefined),
  instead: instead({
    adrift: 'There\'s still a case where nothing pulls the bell\'s wire, so it keeps whatever it had.',
    nor: 'Now it only rings when both doors are open. One open door should be enough.',
    'always on': 'Now it rings all the time, even with both doors shut.',
    'never on': 'Now it never rings at all.',
    backwards: 'Now it rings only when both doors are shut.',
  }),
  whatIf: ['nor'],
  notice(g) {
    if (g.drawing !== g.chip.drawing) return [];
    return [...(g.tried.size > 1 ? ['one'] : []), ...([...g.tried.values()].some(values => values.size > 1) ? ['found'] : [])];
  },
  steps: [
    {
      id: 'watch',
      title: "It can't make up its mind",
      body: 'The bell should ring unless **both** doors are shut. They\'re both open now, and it\'s ringing. Shut the front door, and leave the back one open.',
      hints: ['The doors are the two buttons at the left of the chip.', 'Press Front door, so that it says 1.'],
      done: g => g.did.has('one') || g.did.has('found'),
    },
    {
      id: 'again',
      title: 'Now do it again',
      body: "One door is still open, and it's still ringing, as it should. Shut the other door as well, and it stops. Then open that same door again, so that everything is just as it is now.",
      hints: ['Keep an eye on the bell, and on the marked row of the table.', 'Press the door that says 0, then press it once more.'],
      done: g => g.did.has('found'),
    },
    {
      id: 'blame',
      title: 'Same doors, another answer',
      body: "This time it's silent. The table says its level is **left over**: nothing is pulling that wire, so it keeps whatever it had before. With a door open, something should be pulling it up. Follow the yellow strip from power, through one door's switch and then the other's, to the bell. When does it let a 1 through?",
      hints: ['A yellow switch is open when its red is 0, and that means its door is open.', 'Both switches are on one strip, so a shut one blocks the whole road.'],
      choices: [
        { label: 'When either door is open', reply: 'Follow it along. Both switches are on the same strip, so if one is shut, nothing gets past it.' },
        { label: 'Only when both doors are open', did: 'blamed' },
        { label: 'Never', reply: 'With both doors open, both of its switches are open too. It did ring then.' },
      ],
      done: g => g.did.has('blamed'),
    },
    mend(
      'In a row, or side by side',
      "Two switches **in a row** both have to be open. Two **side by side** only need one. The bell should ring if either door is open, so each yellow switch needs its own road from power to the bell. The left-hand end of the strip has power already. What if the right-hand end had it too, and the bell's wire came from the middle?",
      'Each yellow switch should have power on one side of it, and the bell on the other.',
      "Rub out the joint at the right-hand end of the yellow strip, and the blue under it. Draw blue down from the power rail onto that end's top square, and put a joint there. Then put a joint in the middle of the strip, on its lower row, and draw blue from it: one square down, then right until it meets the bell's wire.",
    ),
    {
      id: 'works',
      title: 'Always somebody pulling',
      body: "The green switches are in a row, and the yellow ones are side by side. So whenever one side lets go, the other pulls, whatever the doors are doing. This gate is called a **NAND**: it says 0 only when everything going in is 1. All of a computer's logic could be built from nothing else.",
      hints: ['Try all four rows of the table.', PICK],
      choices: [{ label: 'What if I turn it upside down?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: 'Say you turn it all upside down, with the yellow switches in a row and the green ones side by side. When will the bell ring?',
      hint: 'In a row at the top, every switch has to be open before a 1 gets through.',
      right: 'Only when both doors are open', wrong: ['When either door is open', 'Only when both doors are shut'],
      how: "That's a lot of drawing, so there's a button for it. Then try the doors, until you've seen at least three rows of the table.",
      howHints: ['Undo brings your own drawing back.', 'Press Draw it for me. Then press Front door, Back door, and Front door again.'],
      draws: NOR,
      seen: g => g.word === 'nor' && g.tried.size >= 3,
      because: "This one is a **NOR**: it says 1 only when everything going in is 0. The rule for both is the same. Wherever one colour is **in a row, the other is side by side**. Keep to that, and any gate you draw will always have somebody pulling, and never both.",
    }),
    ending('The night alarm can be trusted', "You didn't stop at the first right answer. You came back to the same case another way, and caught it out. Testers of real chips do just that."),
  ],
  early: early('The bell is right for every pair of doors'),
  usually: [true, true],
  visit: { inputs: [true, false], does: 'Open the back door', undoes: 'Shut the back door' },
};
export const nor = NOR;
