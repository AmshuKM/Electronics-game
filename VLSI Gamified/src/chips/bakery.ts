// The bakery window: its first pair of switches has the colours the wrong way round, so it only passes weak levels.
import { circuitOf, isWeak, settle } from '../chip/circuit';
import { at, GREEN, read, YELLOW } from '../chip/drawing';
import type { Chip } from '../game/game';
import { early, ending, instead, mend, PICK, whatIf } from './shared';

/** Both pairs in use, but with the first one's colours as they were found. */
const WEAK_THEN_GOOD = `
bbbbbbbbbbbbbbbbbbb
...b.r.....b.r.....
...1gxgg...2yzyy...
...ggxg1...yyzy2...
.....r.b.....r.b...
bb3rrr.bbbbbb3.bbbb
.....r.b.....r.b...
...yyzy2...ggxg1...
...2yzyy...1gxgg...
...b.r.....b.r.....
bbbbbbbbbbbbbbbbbbb`.trim();

export const bakery: Chip = {
  id: 'bakery',
  district: 1,
  name: 'bakery window',
  note: "When I'm open it looks shut, and when I'm shut it looks haunted.",
  drawing: `
bbbbbbbbbbbbbbbbbbb
...b.r.....b.r.....
...1gxgg...2yzyy...
...ggxg1...yyzy2...
.....r.b.....r.....
bb3rrr.bbbbbb3bbbbb
.....r.b.....r.....
...yyzy2...ggxg1...
...2yzyy...1gxgg...
...b.r.....b.r.....
bbbbbbbbbbbbbbbbbbb`.trim(),
  pads: [
    { name: 'Power', is: 'power', at: [0, 0] },
    { name: 'Open', is: 'input', at: [0, 5] },
    { name: 'Window', is: 'output', at: [18, 5] },
    { name: 'Ground', is: 'ground', at: [0, 10] },
  ],
  inputs: [{ name: 'Open', says: ['shut', 'open'] }],
  starts: [true],
  output: { name: 'Window', says: ['dark', 'lit'] },
  want: ([open]) => open!,
  word: (trial, circuit) => (trial.word === 'backwards' && [true, false].some(open => { const { levels } = settle(circuit, [open]); return [...circuit.matters].some(n => isWeak(levels[n]!)); }) ? 'weak inside' : undefined),
  instead: instead({
    weak: "The window is still never properly lit or properly dark.",
    backwards: 'Now the window is lit when the bakery is shut, and dark when it\'s open.',
    'weak inside': 'Now the window is lit when the bakery is shut, and one of the wires inside is weak.',
    'always on': 'Now the window is lit all the time.',
    'never on': 'Now the window is never lit.',
  }),
  whatIf: ['weak inside'],
  notice(g) {
    if (g.drawing !== g.chip.drawing) return [];
    const spot = g.looked?.spot, first = spot && spot[0] < 9 && at(read(g.drawing)!, spot) & (GREEN | YELLOW);
    return [...(g.tried.size === 2 ? ['both'] : []), ...(first ? ['found'] : [])];
  },
  steps: [
    {
      id: 'watch',
      title: 'Never quite lit, never quite dark',
      body: "The window should be bright while the bakery is open, and dark when it's shut. Press Open, and press it again. See what the table says each time.",
      hints: ['Open is the button at the left of the chip.', 'Press Open twice, so you see it both ways.'],
      done: g => g.did.has('both') || g.did.has('found'),
    },
    {
      id: 'look',
      title: 'A weak 1, and a weak 0',
      body: "The table says **weak** both times. Nothing is fighting, and the chip is cool. So the right switches are open, but they aren't passing on all that they get. Look at the strips in the first pair, on the left. Is anything different from the shop sign's?",
      hints: ['In the shop sign, which colour was next to the power rail?', 'Tap the green strip at the top left, next to the power rail.'],
      done: g => g.did.has('found'),
    },
    {
      id: 'blame',
      title: 'Green on top?',
      body: 'In the shop sign, yellow pulled up to power and green pulled down to ground. In this pair, green is next to power and yellow is next to ground. What\'s the trouble with that?',
      hints: ['It carries a 1 from the rail, but look what comes out.', 'Each colour is only good at passing one of the two levels.'],
      choices: [
        { label: "Green can't pass a full 1", did: 'blamed' },
        { label: 'The strips are too short', reply: "They're as long as the ones in the spare pair, on the right, and those are fine." },
        { label: 'The red strip is too thin', reply: "It's as wide as it was in the shop sign, and it crosses both strips." },
      ],
      done: g => g.did.has('blamed'),
    },
    mend(
      'Each is only good at one',
      'Green passes a full 0, but only a poor 1. Yellow passes a full 1, but only a poor 0. So **yellow belongs next to power, and green next to ground**. Swap the colours in the first pair. Drawing yellow over green takes its place, and the joints stay.',
      'Only the first pair needs it, on the left.',
      'Pick Yellow strip and draw over all ten squares of the green strip at the top left. Then pick Green strip, and draw over the yellow one at the bottom left.',
      {
        backwards: [
          'Bright, but backwards',
          "Both levels are strong now. But one pair always says the opposite, so the window is lit when the bakery's shut. Say the opposite **twice**, and you're back to where you started. There's a spare inverter on the right. The wire feeds it already, but runs straight past to the window, and nobody uses what comes out.",
          "The wire should stop at the spare's red strip. A new one should start from the joints on the right of its yellow and green strips.",
          "Rub out the blue square just to the right of the joint on the spare's red strip. Then draw blue straight down from the joint on the spare's yellow strip to the one on its green strip.",
        ],
        adrift: [
          'Part of the way', "At the moment there's a case where nothing pulls a wire that matters. That's to be expected if you've only changed some of it.",
          'The first pair needs yellow at the top and green at the bottom, on all of their squares.',
          'Give the first pair ten squares of yellow at the top, and ten of green at the bottom. If the window\'s wire has come loose, join it to the joints on the right of the spare pair.',
        ],
      },
    ),
    {
      id: 'works',
      title: 'The opposite of the opposite',
      body: "Two inverters in a row give back what went in, only stronger. That's called a **buffer**. Simple gates on a chip always say the opposite, and you've seen why: yellow opens on a 0 and is good at passing a 1, and green opens on a 1 and is good at passing a 0.",
      hints: ['Press Open, and follow the bright line through both pairs.', PICK],
      choices: [{ label: 'Can a good gate mend a weak level?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: 'Say you put the first pair back as you found it, with green at the top, so that its wire is weak again. The second pair stays as it is. What will the window be like?',
      hint: 'Is a weak 1 enough to work a switch?',
      right: 'Fully lit, at the wrong times', wrong: ['Dim, as it was before', 'Dark all the time'],
      how: 'Swap the colours of the first pair back again, or let the button do it. Then press Open both ways.',
      howHints: ['Draw it for me changes the whole tile. Undo brings yours back.', 'Press Draw it for me, then press Open twice.'],
      draws: WEAK_THEN_GOOD,
      seen: g => g.word === 'weak inside' && g.tried.size === 2,
      because: "A weak level is still enough to work a switch, so the second pair passes on a strong one. **A good gate cleans up what it's given.** That's why millions of them can follow one another without the message fading. It isn't free, though: a weak level leaves the next switch not quite shut, and that wastes power. The part that goes missing is called the **threshold voltage**.",
    }),
    ending('The bakery looks open', "You read what each wire carried, and saw that a level can be the right one and still not be good enough."),
  ],
  early: early('The window is bright when it should be, and dark when it should be'),
  usually: [true],
  visit: { inputs: [false], does: 'Shut the bakery', undoes: 'Open the bakery' },
};
/** Only so that the tests can check it's what the card says it is. */
export const weakThenGood = () => circuitOf(WEAK_THEN_GOOD, bakery.pads);
