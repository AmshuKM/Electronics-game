// The reading lamp again: its switch has corroded. There are no steps this time, only what's wrong with it, and a hint for whoever asks.
import { bulbWatts, isFixed, type Action, type Gadget, type Game } from '../game/game';
import { between, post, settle, withSwitches, type Board, type Part } from '../mat/board';
import { lamp } from './lamp';
import { aboutCurrent, aboutLeads, aboutSwitch, aboutTest, fuseWords, mending, spare, type Card } from './shared';

const A = post(0, 1), B = post(0, 2), BRIGHT = 0.55; // watts, nearly all of what it had when it was first mended
const watts = (board: Board) => { const { reading } = settle(board); return board.placed.reduce((most, { part }) => Math.max(most, part.kind === 'bulb' ? (reading?.amps(part.id) ?? 0) ** 2 * part.ohms : 0), 0); };
const glows = (board: Board) => watts(board) > 0.1, lit = (board: Board) => watts(board) >= BRIGHT;
/** Mended means it's as bright as it was, and the switch is what lights it. */
const fixed = (board: Board) => lit(withSwitches(board, true)) && !glows(withSwitches(board, false));
const old = (g: Game) => g.board.placed.find(p => p.part.kind === 'switch' && p.part.corroded), GOOD: Part = { id: 'imagined', name: 'Switch', kind: 'switch', on: false };

function card(g: Game): Card {
  const fuse = fuseWords(g), title = 'The lamp by the armchair again';
  if (fuse) return { ...fuse, nudge: 'Nothing can light until the fuse is pressed.' };
  if (fixed(g.board)) return { title, body: "You've changed something. Turn the switch on, and see if it's any brighter.", nudge: 'What did you do the very first time?', hint: 'Tap Switch: off.' };
  const body = '"It works, but I can hardly read by it." That\'s all the note says. There are no steps this time. Measure what you like, and ask if you get stuck.';
  if (g.did.has('found') || !old(g) || !fixed({ ...g.board, placed: g.board.placed.map(p => (p === old(g) ? { ...p, part: GOOD } : p)) })) {
    const { hint } = mending(g, 'switch', GOOD, glows, {
      swap: () => ({ body: '', hint: 'Tap New switch, then tap the old one. Then turn it on.' }), join: () => ({ body: '', hint: 'Tap New switch, then tap A, then B. Then turn it on.' }),
      blown: { body: '', hint: 'Tap New bulb, then tap the blown one.' }, other: { body: '', hint: 'Press Reset to put everything back where it was.' },
    });
    return { title, body, nudge: g.did.has('found') ? "A closed switch shouldn't take any of the push for itself." : `Something is different from how you found it.${g.aside.length ? ' The tray has what came off.' : ''}`, hint };
  }
  return { title, body, nudge: "The bulb isn't getting the whole push of the battery. So where does the rest of it go?", hint: `Turn the switch on, and measure ${between(old(g)!, A, B) ? 'from A to B, right across it' : 'right across it, from one side to the other'}. What should there be across a closed switch?` };
}

export const dimLamp: Gadget = {
  ...lamp,
  id: 'lamp-dim',
  note: 'The lamp by the armchair again. It works, but I can hardly read by it.',
  meter: 'two leads',
  amps: true,
  start: lamp.start.map(p => ({ ...p, part: p.part.kind === 'switch' ? { ...p.part, corroded: 40 } : p.part.fault ? { id: p.part.id, name: 'Wire', kind: 'wire' } : p.part })),
  spares: [spare('switch', 'New switch', { name: 'Switch', kind: 'switch', on: false }), spare('bulb', 'New bulb', { name: 'Bulb', kind: 'bulb', ohms: 60, volts: 6 }), spare('wire', 'New wire', { name: 'Wire', kind: 'wire' }), spare('pack6', '6 V pack', { name: '6 V pack', kind: 'pack', volts: 6 })],
  lit, fixed,
  warmth: g => Math.min(1, bulbWatts(g) / 0.6),
  notice: g => { const s = old(g); return (g.tested?.id === 'switch' && /ohm/.test(g.tested.text)) || (s?.part.kind === 'switch' && s.part.on && (g.across[s.part.id] ?? 0) ** 2 > 1) ? ['found'] : []; },
  steps: [
    { id: 'dim', title: g => card(g).title, body: g => card(g).body, hints: [g => card(g).nudge, g => card(g).hint], done: g => isFixed(g) && lit(g.board) },
    { id: 'works', title: 'Bright again', body: g => old(g) ? 'It\'s as bright as it was, with the old switch still in. The metal inside that one has corroded, and it holds the current back like a resistor of 40 ohms. A good switch wouldn\'t take any of the push for itself.' : 'With the old switch on there were 2.4 V across it, so the bulb only got the other 3.6. The metal inside had corroded, and it held the current back like a resistor of 40 ohms. A good switch takes none of the push for itself.', hints: ['Turn it off and on, and measure across the switch.', "Pick an answer below when you're ready."], choices: [{ label: 'Back to the room', leave: true }, { label: 'Break it again', again: true }], done: () => false },
  ],
  early: { ...lamp.early!, body: g => (old(g) ? 'It works, and it counts, with the old switch still in. To see what that one does, measure across it while it\'s on.' : 'It works, and it counts. To see how you could have been sure, put the old switch back, turn it on, and measure from A to B.') },
  remark(g: Game, action: Action) {
    if (action.type === 'test') return g.tested && aboutTest(action.part, g.tested.text);
    if (action.type === 'current') return aboutCurrent(g);
    if (action.type === 'measure') return aboutLeads(g, (volts, red, black) => { const s = g.board.placed.find(p => p.part.kind === 'switch' && between(p, red, black)); return s?.part.kind === 'switch' && s.part.on && s.part.corroded && Number(volts) > 1 ? `${volts} V across the switch, and it's on. A closed switch should have none.` : undefined; });
    return aboutSwitch(g, action, glows, { round: "It lights, but the switch can't turn it off any more. The push has found a way round it.", none: "It lights, but there's no switch to turn it off." });
  },
};
