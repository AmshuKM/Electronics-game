// The first wafer: the acid is poured on before the resist has been developed, so it never reaches the glass.
import type { Job, Run } from '../wafer/job';
import type { Mask, Slice } from '../wafer/wafer';
import { early, ending, whatIf } from './shared';
import { EARLY, mendRecipe, sees, TRY, UNFOUND } from './foundry';

const GROOVES: Mask = [[8, 11], [20, 23], [32, 35]], WIDE = 44;
/** The places where the glass has gone, as columns from and to. */
function grooves(slice: Slice): Mask {
  const found: Mask = [];
  slice.forEach((c, x) => {
    if (c.on.some(l => l.stuff === 'glass')) return;
    if (found.at(-1)?.[1] === x - 1) found.at(-1)![1] = x; else found.push([x, x]);
  });
  return found;
}
const wider = (by: number) => GROOVES.map(([from, to]) => [from - by, to + by].join()).join(' ');

export const first: Job = {
  bench: 'wafer',
  id: 'first',
  district: 3,
  name: 'first wafer',
  note: "My first day, and I followed the recipe to the letter. It went in blank, and it's come out blank.",
  drawing: 'glass resist light etch develop strip',
  wafer: { wide: WIDE, arrives: '', masks: { light: GROOVES }, shelf: ['glass', 'resist', 'light', 'develop', 'etch', 'strip'] },
  heads: ['On the finished wafer', 'Should be', 'Is'],
  judge([slice]) {
    const cut = grooves(slice!), text = cut.map(g => g.join()).join(' '), isBare = !slice!.some(c => c.on.some(l => l.stuff === 'glass')), many = isBare ? 0 : cut.length;
    const left = slice!.some(c => c.on.some(l => l.stuff === 'resist' || l.stuff === 'lit')), widths = [...new Set(cut.map(([from, to]) => to - from + 1))];
    const right = text === wider(0);
    return {
      word: isBare ? 'bare' : !many ? 'blank' : left ? 'covered' : right ? 'works' : text === wider(1) ? 'wide' : text === wider(-1) ? 'narrow' : 'wrong',
      rows: [
        { name: 'Grooves in the glass', want: '3', is: isBare ? 'no glass' : String(many), right: many === 3 },
        { name: 'How wide they are', want: '4', is: many ? widths.join(' and ') : '-', right: many > 0 && right },
        { name: 'Resist left on it', want: 'none', is: left ? 'some' : 'none', right: !left },
      ],
    };
  },
  instead: word => ({
    blank: "It still comes out blank. Nothing has reached the glass, or there's no glass to reach.",
    bare: "Now there's no glass left at all. The acid found nothing in its way.",
    covered: 'There are grooves, but the wafer still has resist on it.',
    wide: 'Now the grooves come out too wide.', narrow: 'Now the grooves come out too narrow.',
  })[word] ?? "Now the grooves aren't where the mask is clear.",
  whatIf: ['wide'],
  notice: g => (sees(g, 'etch') ? ['found'] : []),
  steps: [
    {
      id: 'watch',
      title: 'In blank, and out blank',
      body: "A chip is printed with light, like a photograph. This recipe should leave three grooves in a layer of glass. You're looking at a **slice** through the wafer, from the side. Press each card in turn, to see the wafer as it was just after that step. Which one lets you down?",
      hints: ['Start with Grow glass, and go to the right.', 'Press Etch. It says "no change".'],
      done: g => g.did.has('found'),
    },
    {
      id: 'blame',
      title: 'The acid did nothing',
      body: '**Resist** is a coat that acid can\'t get through. Light weakens it wherever the mask is clear. But when the acid was poured on, the glass was as whole afterwards as before. Why?',
      hints: ['What lies on top of the glass at that moment, all the way across?', 'Press Shine light, and look at the resist. Some of it has changed, but is any of it gone?'],
      choices: [
        { label: 'The acid is too weak', reply: 'It eats glass well enough. It just never touched any.' },
        { label: 'The resist was still whole', did: 'blamed' },
        { label: 'The light missed', reply: 'Look at the card before: the light has landed in three places, just where the grooves should be.' },
      ],
      done: g => g.did.has('blamed'),
    },
    mendRecipe(
      'Open the way first',
      '**Developing** washes away the resist that the light has weakened, and leaves the rest. Only then can acid reach the glass. So it has to come before the etch. Pick a card, and move it with Earlier or Later.',
      'Two cards need to change places.',
      'Press Etch, then press Later.',
    ),
    {
      id: 'works',
      title: 'Three grooves',
      body: "Go along the recipe once more. The mask's pattern goes into the resist, then from the resist into the glass. Then the resist comes off, and its work is done. A chip is made by doing this again and again, dozens of times, with a new mask each time.",
      hints: ['Watch what each card changes.', TRY],
      choices: [{ label: 'What if the light is left on too long?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf<Run>({
      body: 'Say somebody forgets to turn the light off in time. What happens to the grooves?',
      hint: 'Light creeps a little way under the edges of the mask.',
      right: 'They come out too wide', wrong: ['They come out deeper', "Nothing, once it's lit it's lit"],
      how: 'Press Shine light, then press Longer. The table shows what comes out at the end.',
      howHints: ['Shine light has a time that you can change.', 'Pick Shine light, and press Longer once.'],
      seen: g => g.word === 'wide',
      because: "Light spreads past the edge of the mask, and the longer it shines, the further it gets. So nothing is ever printed quite as it was drawn, and that's where the Drawing Office's rules come from. Printing with light is **photolithography**. The coat is **photoresist**. From now on, all five steps from resist to washing off come as **one card**, such as Print red.",
    }),
    ending('The first wafer is printed', "You didn't trust the list. You looked at the wafer after every step, until one of them had done nothing.", UNFOUND, 'recipe'),
  ],
  early: early('There are three clean grooves', EARLY),
};
