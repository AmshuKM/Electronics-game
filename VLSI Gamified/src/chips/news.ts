// The news-stand: a gate that's right, but its third switch has strips of its own, so it's two squares too wide for its slot.
import type { Chip } from '../game/game';
import { early, ending, instead, mend, PICK, railed, whatIf } from './shared';

/** The first two switches, with the third cleared away. */
const TWO = railed(15, `
.1.br.r......1.
...2zyz2.......
....r.rb.......
bbbb3.rbbbbbb..
....r.r.....b..
bbbbRb3.....b..
....r.r.....bbb
bbbbRbRb....b..
....r.r.....b..
...bRbRb....b..
...br.rb....b..
...1x1x1....b..
.2..rbr.......2`);
/** An unbroken strip, with the keeper's switch in the middle. */
const KEEPER_MIDDLE = railed(15, `
.1.br.r.rb...1.
...2zyz2z2.....
....r.rbr......
bbbb3.rbRbbbb..
....r.r.r...b..
bbbbRbRb3...b..
....r.r.r...bbb
bbbbRb3.r...b..
....r.r.r...b..
...bRbRbr...b..
...br.rbr...b..
...1x1x1x1bbb..
.2..rbr.r.....2`);
const LAY = 'Draw yellow on the ninth and tenth squares of the third row, and green on the same two squares of the thirteenth. Draw red down the ninth column, from the second row to the fourteenth. Then put in three joints: at the tenth square of the third row, with blue up to power; at the ninth square of the ninth row; and at the tenth square of the thirteenth row, with blue along to the thirteenth square.';

export const news: Chip = {
  id: 'news',
  district: 2,
  name: 'news-stand',
  note: "It's a lovely chip. But it won't go into the slot, and there's no more room on the counter.",
  drawing: railed(15, `
.1.br.r...rb.1.
...2zyz2.2z2...
....r.rb.br....
bbbb3.rbbbRbb..
....r.r...r.b..
bbbbRb3...r.b..
....r.r...r.bbb
bbbbRbRbbb3.b..
....r.r...r.b..
...bRbRbbbr.b..
...br.rb.br.b..
...1x1x1.1x1b..
.2..rbr...r...2`),
  pads: [
    { name: 'Power', is: 'power', at: [0, 0] },
    { name: 'Papers', is: 'input', at: [0, 4] },
    { name: 'Sweets', is: 'input', at: [0, 6] },
    { name: 'Keeper', is: 'input', at: [0, 8] },
    { name: 'Shutter', is: 'output', at: [14, 7] },
    { name: 'Ground', is: 'ground', at: [0, 14] },
  ],
  inputs: [{ name: 'Papers', says: ['none left', 'in stock'] }, { name: 'Sweets', says: ['none left', 'in stock'] }, { name: 'Keeper', says: ['away', 'here'] }],
  starts: [true, false, true],
  output: { name: 'Shutter', says: ['up', 'down'] },
  want: ([papers, sweets, keeper]) => !((papers || sweets) && keeper),
  factory: { well: 4, slot: 7 },
  word: ({ word, faults, rows }) => (word === 'wrong' && faults.size === 1 && rows.map(r => +(r.level === '1')).join('') === '11101100' ? 'keeper-middle' : undefined),
  instead: instead({
    'always on': 'Now the shutter never goes up.',
    'never on': 'Now the shutter never comes down.',
    backwards: "Now the shutter goes up only when there's nothing to sell, or nobody to sell it.",
    'keeper-middle': "Now it's another gate: it opens for sweets, as long as there's a paper or a keeper.",
  }),
  whatIf: ['keeper-middle'],
  notice(g) {
    const { looked, circuit, drawing, chip } = g, facts = ['checked'];
    if (drawing === chip.drawing && looked && [circuit.net([7, 2], 2), circuit.net([7, 12], 1)].includes(looked.net)) facts.push('found');
    return facts;
  },
  steps: [
    {
      id: 'gap',
      title: 'Two squares too wide',
      body: "The shutter should go up when the keeper is here and there's something to sell. It does, in all eight cases. But its strips take up **9** squares from side to side, and the slot on the counter holds **7**. Look at the yellow strip, on either side of the gap.",
      hints: ['Everything that\'s joined to what you tap lights up together.', 'Tap the eighth square of the third row.'],
      done: g => g.did.has('found'),
    },
    {
      id: 'blame',
      title: 'The same thing twice',
      body: "Both sides of the gap light up together, because a blue wire joins them. So two squares of strip carry the very same thing, with a clear square between them. What's that gap for?",
      hints: ['A gap keeps apart things that carry different things.', 'What would change if the two squares were one?'],
      choices: [
        { label: 'It keeps two signals apart', reply: "Look again: it's one signal. The wire joins the two sides anyway." },
        { label: 'It lets the wires through', reply: 'Blue runs on a floor of its own, above the strips. It needs no gap in them.' },
        { label: 'Nothing. They could be one square', did: 'blamed' },
      ],
      done: g => g.did.has('blamed'),
    },
    {
      ...mend(
        'Share the square',
        "The green strip has a gap just like it. Move the third switch two squares to the left, so that its strips **start where the second one's end**. It's quite a lot to redraw, so there's a button that clears the old switch away for you.",
        "The third red strip belongs in the ninth column. Yellow and green carry on underneath it, with no gap.",
        `Press Clear the third switch. ${LAY}`,
        { adrift: ['Room for one more', "The third switch isn't working yet, so there are cases where nothing pulls. Its red strip belongs in the ninth column, with yellow and green carried on underneath it. At the far end, yellow needs power, and green needs the shutter's wire.", 'At the far end of the yellow strip, put a joint and go up to the power rail. At the far end of the green one, put a joint and go along to the wire on the right.', LAY] },
      ),
      choices: [{ label: 'Clear the third switch', draws: TWO }],
    },
    {
      id: 'works',
      title: 'It fits',
      body: "The second and third switches **share** a square of strip on each side, so there's no gap, and two joints fewer. Chip makers keep whole libraries of gates like this one. They're all **one height**, so that when they stand in a row, their rails meet up by themselves.",
      hints: ['Try building it another way. The checker measures only the strips.', PICK],
      choices: [{ label: 'What if the keeper goes in the middle?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: "Say you leave the strips just as they are, all in one piece, and only change places: Keeper on the middle red strip, and Sweets on the last. What do you get?",
      hint: 'Which two switches are side by side now, and which one is in a row with them?',
      right: "A gate that's wrong", wrong: ['Just the same gate', 'A chip that gets hot'],
      how: "Move the joints of those two wires, or let the button do it. Then look at the table.",
      howHints: ['It gives the wrong answer in two of the eight cases.', 'Press Draw it for me.'],
      draws: KEEPER_MIDDLE,
      seen: g => g.word === 'keeper-middle',
      because: "With Keeper in the middle, the right gate can only be drawn with a **break** in the green strip, and then it won't fit. Without a break, the strip has to go through every switch exactly once, on both sides, in the same order. A walk like that is an **Euler path**, and layout tools look for one in every gate. A gate drawn to a fixed height is a **standard cell**, and sharing a square of strip is **diffusion sharing**.",
    }),
    ending('The news-stand is open', 'It was right from the start, and you still made it better. Space is what a chip costs.'),
  ],
  early: early('It fits in the slot now'),
  usually: [true, false, false],
  visit: { inputs: [true, false, true], does: 'Send the keeper in', undoes: 'Send the keeper home' },
};
