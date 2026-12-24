// The reading lamp: its parts, its hidden fault and its story.
import { showVolts, type Action, type Gadget, type Game, type Spare } from '../game/game';
import { post, settle, withSwitches, type Board, type Part } from '../mat/board';

const A = post(0, 1), B = post(0, 2), C = post(1, 4), D = post(2, 4);
const PLUS = post(1, 0), MINUS = post(2, 0);
const FULL_POWER = 0.6; // watts, on the 6 V pack

const lit = (board: Board): boolean => {
  const reading = settle(board).reading;
  return !!reading && board.placed.some(p => p.part.kind === 'bulb' && Math.abs(reading.amps(p.part.id)) > 0.04);
};
/** Mended means it lights, and the switch is what lights it. */
const fixed = (board: Board): boolean => lit(withSwitches(board, true)) && !lit(withSwitches(board, false));
const onMat = (g: Game, id: string) => g.board.placed.some(p => p.part.id === id);
const switchOn = (g: Game) => g.board.placed.some(p => p.part.kind === 'switch' && p.part.on);
const litOnSmallPack = (g: Game) => lit(g.board) && g.board.placed.some(p => p.part.kind === 'pack' && p.part.volts === 3);

// Not crypto.randomUUID(): browsers hide it when a phone opens the dev server over the home network.
type Fresh = Part extends infer P ? (P extends Part ? Omit<P, 'id'> : never) : never;
const spare = (id: string, label: string, part: Fresh): Spare =>
  ({ id, label, make: () => ({ ...part, id: `${id}-${Math.random().toString(36).slice(2, 8)}` }) as Part });

const PICK = "Pick an answer below when you're ready.";

export const lamp: Gadget = {
  id: 'lamp',
  labels: { [A]: 'A', [B]: 'B', [C]: 'C', [D]: 'D' },
  start: [
    { part: { id: 'pack', name: '6 V pack', kind: 'pack', volts: 6 }, a: PLUS, b: MINUS },
    { part: { id: 'wire-a', name: 'Wire', kind: 'wire' }, a: PLUS, b: A },
    { part: { id: 'switch', name: 'Switch', kind: 'switch', on: false }, a: A, b: B },
    { part: { id: 'old-wire', name: 'Wire', kind: 'wire', fault: 'open' }, a: B, b: C },
    { part: { id: 'bulb', name: 'Bulb', kind: 'bulb', ohms: 60 }, a: C, b: D },
    { part: { id: 'wire-back', name: 'Wire', kind: 'wire' }, a: D, b: MINUS },
  ],
  spares: [
    spare('wire', 'New wire', { name: 'Wire', kind: 'wire' }),
    spare('pack6', '6 V pack', { name: '6 V pack', kind: 'pack', volts: 6 }),
    spare('pack3', '3 V pack', { name: '3 V pack', kind: 'pack', volts: 3 }),
    spare('bulb', 'New bulb', { name: 'Bulb', kind: 'bulb', ohms: 60 }),
    spare('switch', 'New switch', { name: 'Switch', kind: 'switch', on: false }),
  ],
  lit,
  fixed,
  warmth: g => {
    const watts = g.board.placed.reduce((sum, { part }) => sum + (part.kind === 'bulb' ? (g.reading?.amps(part.id) ?? 0) ** 2 * part.ohms : 0), 0);
    return Math.min(1, watts / FULL_POWER);
  },
  steps: [
    {
      id: 'try',
      title: 'Three parts and some wire',
      body: "That's all this lamp is. The battery pushes, the switch lets the push through, and the bulb glows. Press the switch and see what happens.",
      hints: ['The switch is the red rocker at the top.', 'Tap the label that says Switch: off.'],
      done: g => g.did.has('switched-on'),
    },
    {
      id: 'measure',
      title: 'Nothing. So where does the push stop?',
      body: "Something is broken where you can't see it. Your meter reads **voltage**: how hard the battery is pushing at one spot. Touch it to A, B, C and D.",
      hints: ['Start at A and follow the wire round.', 'With the switch on, tap A, B, C and D.'],
      done: g => ['A', 'B', 'C', 'D'].every(l => g.did.has(`measured:${l}`)),
    },
    {
      id: 'blame',
      title: 'B has 6 V. C has nothing.',
      body: 'The push gets as far as B, then disappears before C. Which piece is to blame?',
      hints: ['Which piece sits between B and C?', "It's the wire from B to C."],
      choices: [
        { label: 'Battery pack', reply: "Not the battery. A reads 6 V, so it's pushing just fine." },
        { label: 'Switch', reply: 'Not the switch. The push goes in at A and comes out at B.' },
        { label: 'Wire from B to C', did: 'blamed' },
        { label: 'Bulb', reply: 'The bulb might be fine. C reads 0 V, so no push has reached it yet.' },
      ],
      done: g => g.did.has('blamed') || !onMat(g, 'old-wire'),
    },
    {
      id: 'off',
      title: 'A snapped wire',
      body: "The red plastic looked fine, but the copper inside had broken. You found it without seeing it. Switch the lamp off before you swap the wire. It's a good habit for any repair.",
      hints: ['Use the same switch as before.', 'Tap Switch: on.'],
      done: g => !switchOn(g) || fixed(g.board),
    },
    {
      id: 'mend',
      title: 'Fit a new wire',
      body: 'Take a new wire from the tray, then tap the old one to swap them.',
      hints: ['The tray has everything you need.', 'Tap New wire, then tap the old wire.'],
      done: g => fixed(g.board),
    },
    {
      id: 'power',
      title: 'Try the switch again',
      body: 'The loop is whole again: battery, switch, wire, bulb, and back to the battery.',
      hints: ['What did you do the very first time?', 'Tap Switch: off.'],
      done: g => lit(g.board),
    },
    {
      id: 'works',
      title: 'Let there be lamp',
      body: 'The yellow marks show **current**, going out of the battery, through the bulb and back. It has to be a full loop. Break it anywhere and everything stops at once.',
      hints: ['Follow the yellow marks all the way round.', PICK],
      choices: [{ label: 'What if I change the battery?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    {
      id: 'guess',
      title: 'Guess before you look',
      body: "Here's a pack with half the batteries: 3 V in place of 6 V. How bright will the bulb be?",
      hints: ['Think about both the push and the current.', "Pick any answer. You'll find out either way."],
      choices: [
        { label: 'Just as bright', did: 'guess:wrong' },
        { label: 'Half as bright', did: 'guess:wrong' },
        { label: 'Much dimmer than half', did: 'guess:right' },
      ],
      done: g => g.did.has('guess:right') || g.did.has('guess:wrong') || litOnSmallPack(g),
    },
    {
      id: 'swap-pack',
      title: 'Now find out',
      body: 'Switch off, swap in the 3 V pack, then switch on and watch the numbers at the top.',
      hints: ['The tray has a 3 V pack.', 'Tap 3 V pack, then tap the pack on the mat. Then turn the switch on.'],
      done: litOnSmallPack,
    },
    {
      id: 'answer',
      title: g => (g.did.has('guess:right') ? 'Much dimmer. You called it.' : g.did.has('guess:wrong') ? 'Dimmer than that' : 'Much dimmer'),
      body: "Half the push moves half the current: 50 mA. Bulb power is push times current, and both have halved. So the bulb gets a **quarter** of the power. A real bulb's filament changes as it cools, so its numbers would differ a little.",
      hints: ['Try both packs and compare.', PICK],
      choices: [{ label: 'Finish', did: 'finish' }],
      done: g => g.did.has('finish'),
    },
    {
      id: 'end',
      title: 'The lamp works again',
      body: "You found the fault by measuring, not guessing. That's how real repairs go: follow the push until it stops.",
      hints: ['Try both packs and compare.', PICK],
      choices: [{ label: 'Break it again', again: true }],
      done: () => false,
    },
  ],
  early: {
    id: 'early',
    title: 'That fixed it. How did you know?',
    body: 'The lamp works, and it counts. To see how you could have been sure, put the old wire back and measure B and C.',
    hints: ['Follow the yellow marks all the way round.', PICK],
    choices: [{ label: 'Carry on', did: 'carry-on' }, { label: 'Let me see', again: true }],
    done: g => g.did.has('carry-on'),
  },
  remark,
};

function remark(g: Game, action: Action): string | null {
  if (lit(withSwitches(g.board, false))) return "It lights, but the switch can't turn it off any more. The push has found a way round it.";
  if (['lift', 'swap', 'turn'].includes(action.type) && g.before && lit(g.before.board))
    return "That works, but switch off first next time. It's a good habit for any repair.";
  if (action.type !== 'measure') return null;

  if (g.board.fuse === 'popped') return 'Nothing anywhere: the fuse has popped.';
  if (!g.board.placed.some(p => p.part.kind === 'pack')) return "Nothing anywhere: there's no battery.";
  const label = lamp.labels[action.post], volts = showVolts(g.shown[action.post] ?? 0);
  if (label && volts === '0.0' && !switchOn(g)) return '0 V, but the switch is off, so no push gets past it. Turn it on and try again.';
  const expected: Record<string, [string, string]> = {
    A: ['6.0', '6 V at A. The battery is pushing.'],
    B: ['6.0', '6 V at B. The switch lets it through.'],
    C: ['0.0', '0 V at C. No push here.'],
    D: ['0.0', '0 V at D. This side goes back to the battery, so 0 is right.'],
  };
  const known = label && onMat(g, 'old-wire') ? expected[label] : undefined;
  return known && known[0] === volts ? known[1] : `${volts} V here.`;
}
