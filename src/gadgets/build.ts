// The page for building a book light with real parts: which light it describes, and every word on it. Someone will wire up a battery from this, so nothing here is guessed.
import { joined, post, settle, withSwitches, type Board, type Part, type Placed, type PostId } from '../mat/board';
import { LIGHT, meets, now, showNights, shown, type Measured } from './measure';
import { stripes } from './stripes';

/** Why the page isn't quite what's on the mat. */
export type Why = 'shared' | '47' | 'bulb' | 'several' | 'switch';
/** ohms: one resistor for each LED. m: how this light measures up, not the mat's. board: what the page draws, switched off. */
export interface Build { mah: number; ohms: number[]; same: boolean; why: Why[]; m: Measured; board: Board }
export interface Page { title: string; intro: string; differs: string; buy: [count: number, what: string][]; before: string[]; steps: string[]; dark: string[]; dim: string[] }

const LEAST = 68; // ohms. New batteries push harder than 4.5 V, and then 47 lets more than 30 mA through a real LED
/** One LED and one resistor in each loop, side by side. All of these pass. */
const SAFE: [mah: number, leds: number, ohms: number][] = [[1000, 2, 68], [1000, 3, 100], [2000, 2, 68], [2000, 3, 68], [2000, 3, 100], [2000, 4, 68], [2000, 4, 100]];
const COLUMNS = 4; // how many loops fit down the mat's columns

/** The pack on the left, the switch at the top, and one loop down each column. */
function sideBySide(mah: number, ohms: number[]): Board {
  const wire = (id: string, a: PostId, b: PostId): Placed => ({ part: { id, name: 'Wire', kind: 'wire' }, a, b });
  return { fuse: 'ok', placed: [
    { part: { id: 'pack', name: 'Pack', kind: 'pack', volts: 4.5, mah }, a: post(1, 0), b: post(2, 0) }, wire('up', post(1, 0), post(0, 0)), { part: { id: 'switch', name: 'Switch', kind: 'switch', on: false }, a: post(0, 0), b: post(0, 1) }, wire('home', post(2, 1), post(2, 0)),
    ...ohms.flatMap((each, i): Placed[] => [
      ...(i ? [wire(`top-${i}`, post(0, i), post(0, i + 1)), wire(`foot-${i}`, post(2, i + 1), post(2, i))] : []),
      { part: { id: `r${i}`, name: `${each} ohm resistor`, kind: 'resistor', ohms: each }, a: post(0, i + 1), b: post(1, i + 1) }, { part: { id: `led${i}`, name: `LED ${i + 1}`, kind: 'led' }, a: post(1, i + 1), b: post(2, i + 1) },
    ]),
  ] };
}

/** LEDs counted from 1. Taking one off the mat leaves a gap in its numbers, which would look like a missing LED on the page. */
function numbered(board: Board): Board {
  let n = 0;
  return { ...board, placed: board.placed.map(p => (p.part.kind === 'led' ? { ...p, part: { ...p.part, name: `LED ${++n}` } } : p)) };
}

type Resistor = Part & { kind: 'resistor' };
/** For a design that passes. The page always describes loops side by side, each with one LED and one resistor, behind one switch. If the mat is that, it's drawn just as it is, with its LEDs counted from 1. If not, this is the nearest thing that still passes. */
export function toBuild(board: Board): Build {
  const lit = meets(now(board)) ? board : withSwitches(board, true), m = now(lit), { reading } = settle(lit), amps = (p: Placed) => Math.abs(reading?.amps(p.part.id) ?? 0);
  const live = lit.placed.filter(p => amps(p) >= 0.00005), of = (kind: Part['kind']) => live.filter(p => p.part.kind === kind), leds = of('led'), pack = of('pack')[0]!, mah = pack.part.kind === 'pack' ? pack.part.mah ?? 2000 : 2000;

  const net = joined({ placed: live }, part => part.kind === 'wire' || part.kind === 'switch');
  const ends = [net(pack.a), net(pack.b)], touching = (at: PostId) => live.filter(p => p.part.kind !== 'wire' && p.part.kind !== 'switch' && (net(p.a) === at || net(p.b) === at));
  /** The resistor in a loop with this LED and nothing else, straight across the battery. */
  const own = (led: Placed): Resistor | undefined => [[net(led.a), net(led.b)], [net(led.b), net(led.a)]].flatMap(([between, far]) => {
    const [first, second, more] = touching(between!), other = first === led ? second : first;
    if (more || other?.part.kind !== 'resistor' || !ends.includes(far!)) return [];
    return ends.includes(net(other.a) === between ? net(other.b) : net(other.a)) ? [other.part] : [];
  })[0];

  const mine = leds.map(own), plain = mine.every(r => r !== undefined) && of('resistor').length === leds.length && !of('bulb').length, [onOff, second] = of('switch'), oneSwitch = !!onOff && !second && Math.abs(amps(onOff) - amps(pack)) < 0.00001;
  const shared = leds.some(p => leds.some(q => p !== q && net(p.a) === net(q.a) && net(p.b) === net(q.b))), low = mine.some(r => r && r.ohms < LEAST);
  const why: Why[] = [...(of('bulb').length ? ['bulb' as const] : []), ...(shared ? ['shared' as const] : []), ...(oneSwitch ? [] : ['switch' as const]), ...(plain && low ? ['47' as const] : []), ...(!plain && !shared && !of('bulb').length ? ['several' as const] : [])];
  const as = (drawn: Board, ohms: number[]): Build => ({ mah, ohms, same: !why.length, why, m: now(withSwitches(drawn, true)), board: numbered(withSwitches(drawn, false)) });
  if (plain) {
    const ohms = mine.map(r => Math.max(LEAST, r!.ohms)), raised = live.map(p => (p.part.kind === 'resistor' && p.part.ohms < LEAST ? { ...p, part: { ...p.part, ohms: LEAST, name: `${LEAST} ohm resistor` } } : p));
    const page = oneSwitch ? as({ placed: raised, fuse: 'ok' }, ohms) : ohms.length <= COLUMNS ? as(sideBySide(mah, ohms), ohms) : null;
    if (page && meets(page.m)) return page;
  }
  const near = SAFE.filter(([holds]) => holds === mah).map(([, many, each]) => as(sideBySide(mah, Array<number>(many).fill(each)), Array<number>(many).fill(each)));
  return near.sort((a, b) => Math.abs(a.ohms.length - leds.length) - Math.abs(b.ohms.length - leds.length) || Math.abs(a.m.out - m.out) - Math.abs(b.m.out - m.out))[0]!;
}

/** "c10", or "+9" and "-9" in the long columns. Every leg and wire end in the picture, and in the steps. */
export type Hole = string;
export const BREADBOARD = { switch: ['e3', 'e4', 'e5'], red: 'c4', black: '-7', on: ['a5', '+5'], resistor: ['+9', 'a10'], led: ['c10', 'c11'], home: ['a11', '-11'] } as const;
const APART = 3; // rows from one LED to the next, which leaves an empty one between them
/** Where the parts of the first LED go, or the second, and so on, counting from 0. */
export function holesFor(led: number): { resistor: [Hole, Hole]; led: [Hole, Hole]; home: [Hole, Hole] } {
  const down = ([from, to]: readonly [Hole, Hole]) => [from, to].map(hole => hole[0]! + (Number(hole.slice(1)) + APART * led)) as [Hole, Hole];
  return { resistor: down(BREADBOARD.resistor), led: down(BREADBOARD.led), home: down(BREADBOARD.home) };
}
/** Holes that are joined inside a breadboard give the same answer: a to e of a row, f to j of a row, and each long column. */
export const strip = (hole: Hole): string => (/^[+-]/.test(hole) ? hole[0]! : `${hole[0]! <= 'e' ? 'a-e' : 'f-j'} ${hole.slice(1)}`);

const REASONS: Record<Why, string> = {
  bulb: 'The old bulb is left out, because it mostly makes heat.',
  shared: 'On your mat, some LEDs share what holds their current back. Real LEDs never match exactly, so one would take more than its share.',
  switch: 'One switch is enough.',
  47: 'Your mat has 47 ohms. Brand-new batteries push a little harder than 4.5 V, and then that can let more than 30 mA through.',
  several: "On your mat, the LEDs and resistors are joined in a way that's hard to build.",
};
const list = (items: (string | number)[]) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items.at(-1)}` : String(items[0]));
const PLACES = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth'];

export function pageFor({ mah, ohms, same, why, m }: Build): Page {
  const cell = mah === 1000 ? 'AAA' : 'AA', many = ohms.length, values = [...new Set(ohms)], one = values.length === 1, takes = Math.min(...ohms) < 100 ? 30 : 20, [first = LEAST, ...others] = ohms, next = holesFor(1), last = Number(holesFor(many - 1).home[0].slice(1)), { switch: pins, red, on, resistor, led, home } = BREADBOARD;
  return {
    title: 'Build your book light',
    intro: `${many} white LEDs, ${one ? `each with a ${first} ohm resistor` : `with resistors of ${list(ohms)} ohms`}, on three ${cell} batteries. By the game's sums it gives **${shown(m.light, LIGHT)} mA** of light and lasts **${showNights(m.nights)} nights** of 45 minutes. Real ones will differ a little. Building it is up to you: the game doesn't need it.`,
    differs: same ? '' : ["This isn't quite what's on your mat.", ...why.map(reason => REASONS[reason]), `This page has ${many} LEDs, ${one ? `each with a ${first} ohm resistor of its own` : `with resistors of ${list(ohms)} ohms`}.`].join(' '),
    buy: [
      [1, `Holder for three ${cell} batteries, with stiff wire ends that push into a breadboard`],
      [3, `Ordinary alkaline ${cell} batteries, all new and all the same kind`],
      [many, `White LEDs, 5 mm, clear, with two legs, that can take ${takes} mA or more. Get a few extra`], // new batteries push 17 mA through 100 ohms, and 24 through 68
      ...values.map((each, i): [number, string] => { const count = ohms.filter(o => o === each).length; return [count, `Resistor${count > 1 ? 's' : ''}, ${each} ohms, quarter watt. Stripes: ${stripes(each).join(', ')}${i ? '' : '. Some have five stripes, so go by the packet'}`]; }),
      [1, 'Small slide switch with three pins 2.54 mm apart, made to fit a breadboard'],
      [1, last > 30 ? 'Breadboard, full size, with 63 rows' : 'Breadboard, half size or bigger, with at least 30 rows'],
      [many + 1, `Short jumper wires: 1 red and ${many} black`],
    ],
    before: [
      takes > 20 ? "**Check your LEDs' rating.** They vary. If yours say 20 mA, or you can't find out, use 100 ohms or more for each one. It will be a little dimmer." : "**Check your LEDs' rating.** They vary, and this light needs ones that can take 20 mA.",
      'Take the batteries out before you change anything.',
      "Never let the battery holder's two wires touch each other.",
      'If anything gets hot, take the batteries out straight away.',
      "Don't use a 9 V battery. It pushes far too hard for these resistors.",
      'Keep batteries away from small children.',
    ],
    steps: [
      `Push the switch into holes ${list([...pins])}. Leave the batteries out.`,
      `Put the holder's red wire in ${red}. Join ${on[0]} to the + column with a red wire.`,
      "Put the holder's black wire in the \u2212 column.",
      `Put one end of a ${first} ohm resistor in the + column, and the other in ${resistor[1]}. Either way round.`,
      `Put the LED's longer leg in ${led[0]}, and its shorter leg in ${led[1]}.`,
      `Join ${home[0]} to the \u2212 column with a black wire.`,
      'Put the batteries in, and slide the switch. It should light.',
      `Take the batteries out. Do steps 4 to 6 again for ${many > 2 ? 'each of the other LEDs, three rows further down each time. The second one uses' : 'the other LED, three rows further down. It uses'} ${list([next.resistor[1], ...next.led, next.home[0]])}.${one ? '' : ` Use ${list(others.map((each, i) => `${each}${i ? '' : ' ohms'} for the ${PLACES[i + 1]}`))}.`} Then put the batteries back.`,
    ],
    dark: [
      'Slide the switch the other way, and check that every battery is the right way round.',
      'Turn the LED round. Backwards, it stays dark, but no harm is done.',
      'Check that no two legs of the same part are in the same numbered row, and that every leg is in the row the step says.',
      'Push each leg and wire in firmly. On some long breadboards the + and \u2212 columns stop half way along, so keep everything in one half.',
      'Try another LED.',
    ],
    dim: ['Rechargeable batteries push less, so the light is much dimmer.', "It gets dimmer as the batteries empty. That's normal.", ...(one ? [] : ['An LED with more ohms is meant to be dimmer than the others.'])],
  };
}
