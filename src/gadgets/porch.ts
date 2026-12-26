// The porch light: nothing is broken. The mat starts with a timer that has its power, and whatever does what the note asks counts, however it's wired.
import type { Trial } from '../bench/trial';
import { FLAPS, isFixed, type Bar, type Choice, type Gadget, type Game } from '../game/game';
import { isRail, legsOf, type Part } from '../mat/board';
import { nightLight, porchLight as design, stairLight } from '../mat/circuits';
import { DAY, DAY_LONG } from '../mat/evening';
import { blocked, railed, story } from './hall';
import { DUSK, evenings, eveningJob, HOLDS, intoDawn, LIT, minutesOf, MINUTES, NIGHTS, verdict, type Evenings, type Spell } from './jobs';
import { remarks, waitingFor, wired } from './parts';
import { spare, type Card } from './shared';

const START = design.filter(p => ['pack', 'chip'].includes(p.part.kind) || ['wire-1', 'wire-2', 'wire-3'].includes(p.part.id));
const has = (g: Game, ...kinds: Part['kind'][]) => g.board.placed.some(p => kinds.includes(p.part.kind));
const answer = (g: Game) => g.found.mended as Evenings | typeof FLAPS | undefined;

/** A number, with as many decimal places as it takes for one that's outside not to look as if it's inside. */
export function honest(value: number, places: number, least: number, most = Infinity): string {
  const out = value < least || value > most;
  let text = value.toFixed(places);
  for (let more = places + 1; out && Number(text) >= least && Number(text) <= most && more < 6; more++) text = value.toFixed(more);
  return text;
}
const nightsOf = (nights: number) => (nights >= NIGHTS ? String(Math.min(9999, Math.floor(nights))) : honest(nights, 0, NIGHTS));
/** Of both evenings, the one that isn't as it should be, or the first. */
const worse = (e: Evenings, fits: (s: Spell) => boolean): Spell | undefined => evenings(e).find(s => s && !fits(s)) ?? evenings(e).find(s => s);
/** These two are for a trial in which it came on in at least one evening. */
const lux = (e: Evenings) => { const s = worse(e, s => s.lux <= DUSK.most && s.lux >= DUSK.least)!; return { early: s.lux > DUSK.most, late: s.lux < DUSK.least, all: s.from % DAY_LONG === 0, says: honest(s.lux, s.lux < 9.95 ? 1 : 0, DUSK.least, DUSK.most) }; };
const minutes = (e: Evenings) => { const m = minutesOf(worse(e, s => minutesOf(s) >= MINUTES.least && minutesOf(s) <= MINUTES.most)!); return { short: m < MINUTES.least, forever: m === Infinity, says: m > 60 ? 'more than 60' : honest(m, 1, MINUTES.least, MINUTES.most) }; }; // after that long, what puts it out is too fine to give a time to
/** When it comes on besides its own time each evening. */
function others(e: Evenings): 'dawn' | 'day' | 'evening' | null {
  const own = evenings(e), more = e.spells.find(s => !own.includes(s)), at = more && more.from % DAY_LONG;
  return at === undefined ? null : at < DAY[4]![0] ? 'evening' : at < DAY[6]![0] ? 'dawn' : 'day';
}

const NAMES = { dusk: ['On at dusk', 'Dusk'], minutes: ['About five minutes', 'Minutes'], dark: ['Dark the rest of the time', 'Dark'], winter: ['Lasts the winter', 'Nights'] } as const, NEEDS = { dusk: `It should come on between ${DUSK.most} lux and ${DUSK.least}.`, minutes: `It should be on for between ${MINUTES.least} and ${MINUTES.most}.`, dark: 'It should come on once an evening, and at no other time.', winter: `It needs ${NIGHTS} nights.` };
export function porchBars(g: Game): Bar[] {
  const e = answer(g), bar = (id: keyof typeof NAMES, is: Bar['is'], says: string, words: string, fill?: number): Bar => ({ id, name: NAMES[id][0], short: NAMES[id][1], is, says, fill: Math.min(1, fill ?? 0), full: `${NAMES[id][0]}: ${words}`, ...(id !== 'winter' && { flat: true as const }) });
  const all = (why: string, quiet = false) => (Object.keys(NAMES) as (keyof typeof NAMES)[]).map((id): Bar => ({ ...bar(id, 'waiting', quiet ? '\u2026' : '\u2013', `${why} ${NEEDS[id]}`), ...(quiet && { quiet: true as const }) })), but = (one: Bar, why: string) => all(why).map(b => (b.id === one.id ? one : b));
  if (g.board.fuse === 'popped') return all('nothing to judge until the fuse is pressed.');
  if (!has(g, 'pack')) return all('nothing to judge without a battery.');
  if (!has(g, 'led', 'bulb')) return all('nothing to judge without a light.');
  if (e === undefined) return all('still being worked out.', true);
  const STOPPED = 'nothing to judge, since the trial stopped early.';
  if (e === FLAPS || e.trouble?.what === 'flips') return but(bar('dark', 'fail', "won't settle", 'the timer keeps switching on and off.'), STOPPED);
  if (e.trouble?.what === 'restarts') return but(bar('dusk', 'fail', 'restarts', `The timer keeps restarting ${moment(e.trouble.at)}.`), STOPPED);
  if (e.trouble) return but(bar('dark', 'fail', 'on and off', 'it keeps coming on and going off.'), STOPPED);
  if (e.ends) return all(`nothing to judge. On an imagined copy, ${e.ends}.`);
  if (!e.spells.length) return but(bar('dusk', 'fail', 'never', `it never comes on. ${NEEDS.dusk}`), 'nothing to judge until it comes on.');
  const is = verdict(e), judged = (ok: boolean) => (ok ? 'pass' : 'fail'), own = evenings(e).filter(s => s), more = others(e), too = own.length ? ' too' : '', always = e.spells[0]!.from === 0 && e.spells[0]!.to === null;
  const dark = is.dark ? bar('dark', 'pass', 'yes', 'it came on once each evening, and at no other time.')
    : bar('dark', 'fail', always ? 'always on' : more ? (more === 'evening' ? 'twice' : (more === 'dawn' ? 'dawn' : 'daytime') + too) : own.some(s => intoDawn(s!)) ? 'stays on' : 'one evening', `${always ? 'it was never off.' : more ? `it ${too && 'also '}came on ${WHEN[more]}.` : own.some(s => intoDawn(s!)) ? 'it was still on at dawn.' : 'it only came on one evening out of two.'} ${NEEDS.dark}`);
  const winter = bar('winter', judged(is.winter), nightsOf(e.nights), `${nightsOf(e.nights)} nights on one set of batteries. ${NEEDS.winter}`, e.nights / NIGHTS / 2);
  if (!own.length) return [bar('dusk', 'fail', 'never', `it came on in neither evening. ${NEEDS.dusk}`), all('nothing to judge until it comes on in the evening.')[1]!, dark, winter];
  const at = lux(e), long = minutes(e), once = !at.early && !at.late && own.length < 2;
  return [
    bar('dusk', judged(is.dusk), at.all ? 'all day' : once ? 'one evening' : `${at.says} lux`, `${at.all ? "it's already on in the afternoon." : once ? 'it only came on one evening out of two.' : `at ${at.says} lux.`} ${NEEDS.dusk}`),
    bar('minutes', judged(is.minutes), long.forever ? 'stays on' : `${long.says} min`, `${long.forever ? 'it never went out.' : `${long.says}.`} ${NEEDS.minutes}`),
    dark, winter,
  ];
}
/** When in the day something happened. The trial begins in the afternoon, and before that too. */
const moment = (at: number): string => { const t = at < 0 ? 0 : at % DAY_LONG; return t < DAY[1][0] ? 'in the afternoon' : t < DAY[3][0] ? 'at dusk' : t < DAY[4][0] ? 'in the night' : t < DAY[6][0] ? 'at dawn' : 'by day'; };
const WHEN = { dawn: 'at dawn', day: 'in the daytime', evening: 'a second time in the evening' };

const JOIN = 'Join the two with the timing capacitor itself: one end on the transistor that the sensor works, and the other on leg 2 of the timer. It passes on the change, and not the level.';
const SLOW = 'A real dusk is slow, and a timer needs one clear moment to start.', TIMING = 'The resistor and the capacitor on legs 2 and 6 set the time. More of either, and it takes longer.', SHARE = 'If the light waits for the sensor, the resistor that shares its push decides how dark it has to be. With the sensor on the minus side, a bigger one waits until it\'s darker, and a smaller one comes on sooner.';
type Hints = Pick<Card, 'nudge' | 'hint'>;
const NO_EYE: Hints = { nudge: 'Can anything on the mat tell day from night yet?', hint: 'A light sensor and a resistor, one after the other between the rails, make a point whose push changes with the light. The night light has one, under Remind me.' };
const BACKWARDS: Hints = { nudge: 'Light lets current through the sensor. Which way round does that work the light?', hint: 'In the night light, under Remind me, the sensor is on the minus side and its resistor on the plus side, so the point between them goes up as it gets dark.' };
/** Whether a capacitor already joins leg 2 to a leg of a transistor, so that it's no use saying so. */
function joined(g: Game): boolean {
  const same = wired(g.board), { placed } = g.board, chip = placed.find(p => p.part.kind === 'chip');
  if (!chip) return false;
  const trigger = same(legsOf(chip)[1]!), outer = new Set(placed.flatMap(p => (p.part.kind === 'transistor' ? [p.b, legsOf(p)[2]!].filter(l => !isRail(l)).map(same) : [])));
  return placed.some(p => p.part.kind === 'capacitor' && ((same(p.a) === trigger && outer.has(same(p.b))) || (same(p.b) === trigger && outer.has(same(p.a)))));
}
function designing(g: Game): Card {
  const first = blocked(g), e = answer(g), linked = joined(g), usual = { nudge: SLOW, hint: JOIN };
  if (first) return first;
  if (g.board.placed.length === START.length && START.every(s => g.board.placed.some(p => p.part.id === s.part.id))) {
    return { ...usual, title: 'A light for coming home', body: 'On by itself at dusk, off after five minutes, dark until the next evening, and a set of batteries that lasts the winter. The bars keep count.' };
  }
  if (!has(g, 'pack')) return { title: 'It needs a battery', body: 'The battery box is off the mat. Put a pack back, from the plus rail to the minus rail.', nudge: 'The tray has two kinds.', hint: 'Tap 6 V pack, then tap the plus rail, then the minus rail.' };
  if (!has(g, 'led', 'bulb')) return { ...usual, title: 'Nothing here gives light yet', body: 'It needs something to light, such as an LED with a resistor to hold its current back.', nudge: 'What works the light in the two circuits under Remind me?' };
  if (e === undefined) return { ...usual, title: 'Trying out two evenings', body: 'An imagined copy is going through two whole days and nights, dusk and dawn and all.' };
  const copy = 'On an imagined copy,', settle = { title: "The timer won't settle", nudge: 'What tells it to start again?', hint: JOIN };
  if (e === FLAPS) return { ...settle, body: `${copy} the timer switched on and off thousands of times a second.` };
  if (e.trouble?.what === 'flips') return { ...settle, body: `${copy} the timer switched on and off hundreds of times in one day.` };
  if (e.trouble?.what === 'restarts') return { title: 'The timer keeps restarting', body: `The timer keeps restarting ${moment(e.trouble.at)}: its power comes and goes. A real chip might do anything there. Give it the whole push of the battery all the time, and tell it when to begin some other way.`, nudge: 'Legs 1 and 8 are its power. What are they joined to?', hint: JOIN };
  if (e.trouble) return { title: 'It keeps coming on and going off', body: `${copy} it came on and went off more than a dozen times. The note asks for once an evening.`, nudge: 'What tells it to start again?', hint: JOIN };
  if (e.ends) return { title: 'Something gives out', ...givesOut(e.ends, copy) };
  if (!e.spells.length) return { ...(linked ? { nudge: 'Does the light work when leg 3 comes on?', hint: 'Slide the sensor into the dark yourself, and measure from leg 3 to the minus rail. If that goes up and nothing lights, look between leg 3 and the light. An LED only works one way round.' } : usual), title: "It doesn't come on yet", body: `Two evenings went by on an imagined copy, and ${e.most > 0.1 ? 'something glowed, but too faintly to count' : 'nothing lit up'}.` };
  const is = verdict(e), own = evenings(e), eye = has(g, 'sensor');
  if (!own.some(s => s)) return { title: 'It comes on at the wrong time', body: `${copy} it came on ${WHEN[others(e)!]}, and not in the evening.`, ...(eye ? BACKWARDS : NO_EYE) };
  if (!is.dusk) {
    const { early, all, says } = lux(e), share: Hints = eye ? { nudge: 'What decides how dark it has to be?', hint: SHARE } : NO_EYE;
    if (early) return { title: 'It comes on too early', ...(eye && all && e.spells[0]!.to !== null ? BACKWARDS : share), body: all ? `${copy} it was already on in the afternoon, in broad daylight.` : `${copy} it came on at ${says} lux, and that's still the afternoon. It should wait until there are fewer than ${DUSK.most}.` };
    if (own.every(s => s)) return { title: 'It comes on too late', ...share, body: `${copy} it came on at ${says} lux. By then it's too dark to find the door. It should be on before there are only ${DUSK.least}.` };
    return { ...(linked ? { nudge: 'What has to be ready again by the second evening?', hint: 'Each capacitor has to get back to how it was before it can pass on the next change.' } : usual), title: 'It only comes on one evening', body: own[0]?.to === null ? `${copy} it came on the first evening, and then it never went out.` : `${copy} it came on one evening, but not the ${own[0] ? 'second' : 'first'} evening of the two.` };
  }
  if (!is.minutes) {
    const { short, says } = minutes(e);
    return short ? { title: 'It goes out too soon', body: `${copy} it was on for ${says} minutes. Five would be about right, and ${MINUTES.least} is the least.`, nudge: 'What sets how long a timer waits?', hint: TIMING }
      : { title: 'It stays on too long', body: `${copy} it was on for ${says} minutes. Five would be about right, and ${MINUTES.most} is the most.`, ...(has(g, 'capacitor') ? { nudge: 'Is something still telling the timer to go when its time is up?', hint: `${TIMING} But if leg 2 is still low when the time is up, it stays on.${linked ? '' : ` ${JOIN}`}` } : { nudge: 'Does anything on the mat count the minutes yet?', hint: 'In the stair light, under Remind me, a capacitor fills through a resistor until the timer has had enough. That\'s what puts it out.' }) };
  }
  if (!is.dark) return { title: 'It comes on at other times too', body: `${copy} it also came on ${WHEN[others(e)!]}. It should come on once an evening, and then stay dark.`, nudge: 'The light outside passes the same point twice a day. Which way is it going?', hint: linked ? 'Look for anything besides the timing capacitor that has a say in when the light comes on.' : JOIN };
  // a bulb is the trouble if an LED's share of what it takes would be few enough
  const waste: Hints = has(g, 'bulb') && e.waits + e.lights / 5 <= HOLDS / NIGHTS ? { nudge: 'What could light the porch for less current?', hint: 'An LED, with a resistor to hold its current back, takes much less than a bulb.' }
    : e.lights > e.waits ? { nudge: 'It spends more on lighting than on waiting.', hint: "Fewer lights, or a bigger resistor for each LED, take less while it's lit." }
    : { nudge: 'What lets current through for hours on end, while nothing is lit?', hint: 'Look for the yellow marks with the sensor in the light, and then in the dark. A bigger resistor where they run wastes less.' };
  return { title: "The batteries won't last the winter", ...waste, body: `One set holds 2000 mAh. ${copy} this took about ${costs(e)}. So one set lasts ${nightsOf(e.nights)} nights, and it needs ${NIGHTS}.` };
}
/** What gave out in the trial, and what that kind of part can't stand. */
function givesOut(what: string, copy: string): Pick<Card, 'body' | 'nudge' | 'hint'> {
  const body = `${copy} ${what}.`;
  if (/LED/.test(what)) return { body: `${body} An LED can take 30 mA, and it got more than that.`, nudge: 'What holds the current back?', hint: 'An LED on the 6 V pack needs 150 ohms. On the 4.5 V one, 68 will do.' };
  if (/capacitor/.test(what)) return { body: `${body} A big one has a plus side, and at some point the push came from the other way.`, nudge: 'Which of its two ends has more push, by day and by night?', hint: 'Tap it, then Turn round. If it bursts that way as well, the push changes sides between day and night, and a big one can\'t go there.' };
  if (/fuse/.test(what)) return { body: `${body} At some point, too much was let through.`, nudge: 'Follow the push from the plus rail to the minus rail.', hint: 'Look for a way round with nothing in it to hold the current back.' };
  return { body, nudge: 'What was it asked to carry?', hint: 'Change one thing at a time, and see what the bars say.' };
}
const amount = (mAh: number) => (mAh < 5 ? mAh.toFixed(1) : String(Math.round(mAh))), costs = (e: Evenings) => `${amount(e.waits)} mAh a day to wait, and ${amount(e.lights)} to light`;
function passing(g: Game): Card {
  const e = answer(g) as Evenings, first = evenings(e)[0]!;
  return { title: "There's a light on the porch", nudge: '', hint: '', body: `In the trial it came on at ${honest(first.lux, 0, DUSK.least, DUSK.most)} lux, for ${honest(minutesOf(first), 1, MINUTES.least, MINUTES.most)} minutes. A set of batteries lasts **${nightsOf(e.nights)}** nights. ${e.waits > e.lights ? 'Waiting costs more than lighting: about' : 'It takes about'} ${costs(e)}.` }; // no hints: there's nothing left to be stuck on
}

const REMIND: Choice = { label: 'Remind me', remind: true }, RUN: Choice = { label: 'Run an evening', evening: true };
const ohms = [68, 150, 1000, 4700, 10_000, 33_000, 47_000, 68_000, 100_000, 270_000, 560_000, 2_700_000], cap = (micro: number) => spare(`c${micro}`, `${micro} \u00b5F`, { name: `${micro} \u00b5F capacitor`, kind: 'capacitor', farads: Number(`${micro}e-6`) } as Omit<Part & { kind: 'capacitor' }, 'id'>);
export const porchLight: Gadget = {
  ...railed,
  id: 'porch-light',
  name: 'porch light',
  note: "I'd like a light over the front door that comes on by itself at dusk, for about five minutes, while people are coming home. I don't want to change its batteries all winter.",
  speeds: [60],
  labels: {},
  start: START,
  spares: [
    spare('sensor', 'Light sensor', { name: 'Light sensor', kind: 'sensor', of: 'light', level: 720 }), spare('transistor', 'Transistor', { name: 'Transistor', kind: 'transistor' }), spare('led', 'LED', { name: 'LED', kind: 'led' }), spare('wire', 'Wire', { name: 'Wire', kind: 'wire' }),
    ...[100, 470, 1000].map(cap), ...ohms.map(n => { const said = n.toLocaleString('en', { useGrouping: n >= 1e4 }); return spare(`r${n}`, `${said} ohms`, { name: `${said} ohm resistor`, kind: 'resistor', ohms: n }); }),
    spare('bulb', 'Bulb', { name: 'Bulb', kind: 'bulb', ohms: 60, volts: 6 }), spare('pack6', '6 V pack', { name: '6 V pack', kind: 'pack', volts: 6 }), spare('pack45', '4.5 V pack', { name: '4.5 V pack', kind: 'pack', volts: 4.5 }),
  ],
  warmth: g => (g.board.placed.some(p => (p.part.kind === 'led' || p.part.kind === 'bulb') && Math.abs(g.reading?.amps(p.part.id) ?? 0) > LIT[p.part.kind]) ? 0.25 : 0),
  trials: (g): Record<string, Trial> => (has(g, 'led', 'bulb') && has(g, 'pack') ? { mended: eveningJob } : {}),
  dotted: waitingFor,
  bars: porchBars,
  reminders: [{ name: 'Night light', says: "It knows when it's dark.", placed: nightLight }, { name: 'Stair light', says: 'It goes out by itself.', placed: stairLight }],
  notice: g => (isFixed(g) ? ['passed'] : []),
  steps: [
    { id: 'design', ...story(designing), choices: [REMIND, RUN], done: isFixed },
    { id: 'works', ...story(passing), choices: [RUN, REMIND, { label: 'Back to the room', leave: true }], done: () => false },
  ],
  remark: (g, action) => remarks(g, action),
};
