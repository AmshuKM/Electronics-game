// A mat for trying things out: every new part, and the stair light laid out on it. It isn't part of the game, and nothing in the game leads to it.
import { broke, type Trial } from '../bench/trial';
import { bulbWatts, FLAPS, type Action, type Gadget, type Game } from '../game/game';
import type { Board, Placed } from '../mat/board';
import { handMixer, stairLight } from '../mat/circuits';
import { aboutLeg, liftedSays, liftedText, showFarads, waitingFor } from './parts';
import { deadMat, lower, spare } from './shared';

const WATCHED = 60, SOON = 3; // seconds that a light is watched for, and that one gets to come on in
interface Pressed { what: string; lasts: number | null } // null: still on at the end
interface Ends { ends: string } // something gave out
const the = (name: string) => (/^LED/.test(name) ? name : `the ${lower(name)}`);
/** Presses the one button on a mat that has just been switched on, and sees which light comes on, and for how long. A light counts as on by how bright it looks over a moment, or a flickering one would depend on the instant. */
const press: Trial = function* (mat) {
  const button = mat.board.placed.find(p => p.part.kind === 'button')!.part.id, lights = mat.board.placed.filter(p => p.part.kind === 'bulb' || p.part.kind === 'led');
  const bright = new Map(lights.map(p => [p.part.id, 0])), watch = (passed: number) => { for (const [id, was] of bright) bright.set(id, was + (Math.abs(mat.amps(id)) - was) * (1 - Math.exp(-passed / 0.02))); };
  const level = ({ part }: Placed) => bright.get(part.id)! / (part.kind === 'led' ? 0.005 : 0.05), shines = (p: Placed) => level(p) > 1, isDark = (p: Placed) => level(p) < 0.5; // in between, it's neither, or one that flickers there would seem to come on
  const whole = mat.board.placed;
  if ([...(yield* mat.wait(0.02)), ...(yield* mat.wait(0.48, watch))].some(broke)) return undefined; // that isn't the press's doing
  const dark = lights.filter(isDark);
  let lit: Placed | undefined, past = 0, from = 0, until: number | null = null; // seconds since the press: now, when it came on, and when it went out
  const look = (passed: number) => { watch(passed); past += passed; if (!lit) { lit = dark.find(shines); from = past; } else if (until === null && isDark(lit)) until = past; };
  mat.hold(button, true);
  const news = yield* mat.wait(0.1, look);
  mat.hold(button, false);
  const after = yield* mat.wait(0.02, look), gone = whole.filter(p => [...news, ...after].some(h => broke(h) && h.id === p.part.id)).map(p => p.part);
  if (gone.length) return { ends: gone.some(p => p.kind === 'pack') ? 'the fuse has popped' : gone.length > 1 ? `${gone.length} parts have broken` : `${the(gone[0]!.name)} has broken` } satisfies Ends;
  while (!lit && past < SOON) yield* mat.wait(0.5, look);
  if (!lit) return null;
  while (until === null && past - from < WATCHED) yield* mat.wait(1, look);
  return { what: (lit as Placed).part.name, lasts: until === null ? null : until - from } satisfies Pressed;
};
const buttons = (board: Board) => board.placed.filter(p => p.part.kind === 'button').length;

const same = (board: Board, laid: Placed[]) => board.fuse === 'ok' && board.placed.length === laid.length && laid.every(l => board.placed.some(p => p.part.id === l.part.id && p.a === l.a && p.b === l.b && p.part.name === l.part.name && !p.part.fault && !(p.part.kind === 'capacitor' && p.part.leak)));
const INTRO = "It isn't part of the game yet.";
function body(g: Game): string {
  const laid = same(g.board, stairLight) ? " It's laid out as the stair light." : same(g.board, handMixer) ? " It's laid out as the hand mixer. Tap its dial, and measure leg 3." : ' Build what you like.';
  if (g.found.press === FLAPS) return `${INTRO}${laid} **On an imagined copy,** the chip flips on and off thousands of times a second.`;
  const ends = (g.found.press as Ends | null | undefined)?.ends;
  if (ends) return `${INTRO}${laid} **On an imagined copy,** by the end of one press, ${ends}.`;
  const tried = g.found.press as Pressed | null | undefined, it = tried ? the(tried.what) : '';
  const would = tried === undefined ? '' : ` **On an imagined copy,** one press ${!tried ? `doesn't light anything in the first ${SOON} seconds.` : tried.lasts === null ? `lights ${it}, and a minute later it's still on.` : `lights ${it} for ${tried.lasts < 1 ? 'less than a second' : `about ${tried.lasts < 9.95 ? tried.lasts.toFixed(1) : Math.round(tried.lasts)} seconds`}.`}`;
  return `${INTRO}${laid}${would}`;
}

const cap = (micro: number, more = {}) => ({ name: `${showFarads(micro / 1e6)} capacitor`, kind: 'capacitor' as const, farads: Number(`${micro}e-6`), ...more });
const ohms = (n: number) => { const said = n.toLocaleString('en', { useGrouping: n >= 1e4 }); return spare(`r${n}`, `${said} ohms`, { name: `${said} ohm resistor`, kind: 'resistor', ohms: n }); };

export const tryOut: Gadget = {
  id: 'try-out',
  name: 'try-out mat',
  note: '',
  rails: true,
  speeds: [60, 0.1, 0.001],
  meter: 'two leads',
  amps: true,
  readouts: [],
  flips: true,
  labels: {},
  start: stairLight,
  spares: [
    spare('wire', 'Wire', { name: 'Wire', kind: 'wire' }),
    spare('button', 'Button', { name: 'Button', kind: 'button', down: false }),
    ...[100, 0.22, 220, 1000].map(n => spare(`c${String(n).replace('.', '_')}`, cap(n).name, cap(n))),
    spare('leaky', 'Leaky 100 \u00b5F', cap(100, { name: 'Leaky 100 \u00b5F capacitor', leak: 100_000 })),
    ...[68, 470, 1000, 4700, 10_000, 100_000, 1_000_000].map(ohms),
    spare('transistor', 'Transistor', { name: 'Transistor', kind: 'transistor' }), spare('diode', 'Diode', { name: 'Diode', kind: 'diode' }),
    spare('led', 'LED', { name: 'LED', kind: 'led' }), spare('bulb', 'Bulb', { name: 'Bulb', kind: 'bulb', ohms: 60, volts: 6 }),
    spare('timer', 'Timer chip', { name: 'Timer chip', kind: 'chip', type: 'timer' }), spare('comparator', 'Comparator chip', { name: 'Comparator chip', kind: 'chip', type: 'comparator' }), spare('opamp', 'Op-amp chip', { name: 'Op-amp chip', kind: 'chip', type: 'op-amp' }),
    spare('motor', 'Motor', { name: 'Motor', kind: 'motor', ohms: 12, size: 'small' }), spare('buzzer', 'Buzzer', { name: 'Buzzer', kind: 'sounder', ohms: 200, sound: 'buzzer' }), spare('chime', 'Chime', { name: 'Chime', kind: 'sounder', ohms: 200, sound: 'chime' }),
    spare('light', 'Light sensor', { name: 'Light sensor', kind: 'sensor', of: 'light', level: 300 }), spare('warmth', 'Warmth sensor', { name: 'Warmth sensor', kind: 'sensor', of: 'warmth', level: 20 }), spare('beam', 'Beam', { name: 'Beam', kind: 'sensor', of: 'weight', level: 0 }),
    spare('dial', 'Dial', { name: 'Dial', kind: 'trimmer', ohms: 10_000, most: 50_000 }), spare('gauge', 'Gauge', { name: 'Gauge', kind: 'gauge', full: 2 }),
    spare('switch', 'Switch', { name: 'Switch', kind: 'switch', on: false }), spare('door', 'Door switch', { name: 'Door switch', kind: 'door', open: false }),
    spare('pack6', '6 V pack', { name: '6 V pack', kind: 'pack', volts: 6 }), spare('pack45', '4.5 V pack', { name: '4.5 V pack', kind: 'pack', volts: 4.5 }), spare('tired', 'Tired pack', { name: 'Tired pack', kind: 'pack', volts: 4.4 }),
  ],
  lit: () => false,
  fixed: () => false,
  warmth: g => Math.min(1, bulbWatts(g) / 0.6),
  notice: () => [],
  trials: g => ({ ...(buttons(g.board) === 1 && { press }) }),
  dotted: waitingFor,
  test: liftedText,
  steps: [{
    id: 'try',
    title: 'The try-out mat',
    body,
    hints: ['', ''],
    choices: [{ label: 'Stair light', lays: stairLight }, { label: 'Hand mixer', lays: handMixer }, { label: 'Empty mat', lays: stairLight.slice(0, 1) }, { label: 'Speed test', times: true }],
    done: () => false,
  }],
  remark(g: Game, action: Action): string | null {
    if (action.type === 'test') return liftedSays(action.part);
    if (action.type !== 'measure') return null;
    const { red, black } = g.leads, pack = g.board.placed.find(p => p.part.kind === 'pack')?.part, off = pack?.kind === 'pack' && pack.off;
    return [aboutLeg(g, action.post), red && !black ? 'Red lead on. Now tap where the black lead goes.' : '', red && black ? deadMat(g) ?? (off ? 'Nothing anywhere: the battery box is switched off.' : '') : ''].filter(Boolean).join(' ') || null;
  },
};
