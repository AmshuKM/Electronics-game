// The cooker fan: nothing is broken. The learner picks a chip to begin with, and whatever does what the note asks counts, however it's wired. Anyone who's lost can be walked to a design that passes, one part at a time.
import type { Trial } from '../bench/trial';
import { FLAPS, isFixed, type Bar, type Choice, type Gadget, type Game } from '../game/game';
import { canPlace, isBlown, legsOf, MINUS, PLUS, type Part, type Placed } from '../mat/board';
import { cookerFan as pulsed, fridgeAlarm, handMixer, rampFan } from '../mat/circuits';
import { blocked, counted, ends, honest, isHome, isTurned, railed, sizeOf, spot, story } from './hall';
import { BETWEEN, cookerJob, QUIET, STRONG, verdict, WATTS, type CookerJob } from './kitchenjobs';
import { walking } from './kitchen';
import { remarks, waitingFor, wired } from './parts';
import { aName, lower, spare, type Card } from './shared';

type Whys = [id: string, why: string][];
/** What the mat starts with, once a chip has been picked: the chip and what it needs to be awake. */
const POWER: Record<'timer' | 'comparator', Whys> = {
  timer: [['chip', "It's what tells the transistor when to be on."], ['wire-1', 'It takes leg 8 to the plus rail, for its power.'], ['wire-3', 'It takes leg 1 to the minus rail, for its power.'], ['wire-2', 'Leg 4 keeps the chip off unless it gets a push, so this gives it one.']],
  comparator: [['chip', "It's what tells the transistor when to be on."], ['wire-1', 'It takes leg 8 to the plus rail, for its power.'], ['wire-2', 'It takes leg 4 to the minus rail, for its power.']],
};
const powered = (design: Placed[], type: 'timer' | 'comparator') => design.filter(p => p.part.kind === 'pack' || POWER[type].some(([id]) => id === p.part.id));
const TIMER = powered(pulsed, 'timer'), COMPARATOR = powered(rampFan, 'comparator');
const has = (g: Game, ...kinds: Part['kind'][]) => g.board.placed.some(p => kinds.includes(p.part.kind)), chipOf = (g: Game) => g.board.placed.flatMap(p => (p.part.kind === 'chip' ? [p.part.type] : []))[0];
/** Whether the chip's power legs reach the rails by plain wires. */
function hasPower(g: Game): boolean {
  const chip = g.board.placed.find(p => p.part.kind === 'chip'), same = wired(g.board), legs = chip ? legsOf(chip) : [];
  return !!chip && same(legs[7]!) === same(PLUS) && same(legs[chipOf(g) === 'timer' ? 0 : 3]!) === same(MINUS);
}
const answer = (g: Game) => g.found.mended as CookerJob | typeof FLAPS | undefined;

// ---- the bars
const NAMES = { quiet: ["Quiet when it's cold", 'Cold'], strong: ["Strong when it's hot", 'Hot'], follows: ['Follows along', 'Between'], cool: ['Nothing cooking', 'Heat'] } as const;
const NEEDS = { quiet: `It should be at ${Math.round(QUIET * 100)}% of full speed or less.`, strong: `It should be at ${Math.round(STRONG * 100)}% or more.`, follows: 'It should be somewhere clearly in between.', cool: `A transistor in warm air can only shed ${WATTS} watts.` };
type Id = keyof typeof NAMES;
/** Shares of full speed, as they're shown. One that isn't enough, or is too much, never looks as if it was. */
const percent = (share: number, least = 0, most = Infinity) => honest(Math.min(100, share * 100), 0, least * 100, most * 100);
const quietly = (e: CookerJob) => percent(e.shares[0], 0, QUIET), strongly = (e: CookerJob) => percent(e.shares[2], STRONG), heat = (e: CookerJob) => honest(e.watts, 2, 0, WATTS);
/** What's wrong with how it goes at 50 degrees, or null if nothing is. */
function between({ shares: [cold, warm, hot] }: CookerJob): 'the same' | 'backwards' | 'like cold' | 'like hot' | null {
  if (hot < cold - 0.02) return 'backwards';
  if (hot - cold < 2 * BETWEEN) return 'the same';
  return warm < cold + BETWEEN ? 'like cold' : warm > hot - BETWEEN ? 'like hot' : null;
}
export function cookerBars(g: Game): Bar[] {
  const e = answer(g), bar = (id: Id, is: Bar['is'], says: string, words: string, fill?: number): Bar => ({ id, name: NAMES[id][0], short: NAMES[id][1], is, says, fill: Math.min(1, Math.max(0, fill ?? 0)), full: `${NAMES[id][0]}: ${words}`, ...(id === 'follows' && { flat: true as const }) });
  const all = (why: string, quiet = false) => (Object.keys(NAMES) as Id[]).map((id): Bar => ({ ...bar(id, 'waiting', quiet ? '\u2026' : '\u2013', `${why} ${NEEDS[id]}`), ...(quiet && { quiet: true as const }) }));
  if (g.board.fuse === 'popped') return all('nothing to judge until the fuse is pressed.');
  if (!has(g, 'pack')) return all('nothing to judge without a battery.');
  if (!has(g, 'motor')) return all('nothing to judge without a motor.');
  if (e === undefined) return all('still being worked out.', true);
  if (e === FLAPS) return all('nothing to judge, since the trial stopped early.').map(b => (b.id === 'follows' ? bar('follows', 'fail', "won't settle", 'the chip switches on and off thousands of times a second.') : b));
  if (e.ends) return all(`nothing to judge. On an imagined copy, ${e.ends}.`);
  const is = verdict(e), judged = (ok: boolean) => (ok ? 'pass' : 'fail'), off = between(e), [cold, warm, hot] = e.shares;
  return [
    bar('quiet', judged(is.quiet), `${quietly(e)}%`, `${quietly(e)}% of full speed at 20 degrees. ${NEEDS.quiet}`, cold / QUIET / 2),
    bar('strong', judged(is.strong), `${strongly(e)}%`, `${strongly(e)}% of full speed at 80 degrees. ${NEEDS.strong}`, hot / STRONG / 2),
    bar('follows', judged(is.follows), off ?? `${percent(warm)}%`, `${off ? { 'the same': 'its speed hardly changes from 20 degrees to 80.', backwards: "it's slower at 80 degrees than at 20.", 'like cold': "at 50 degrees it's hardly any faster than at 20.", 'like hot': "at 50 degrees it's nearly as fast as at 80." }[off] : `${percent(warm)}% at 50 degrees.`} ${NEEDS.follows}`),
    bar('cool', judged(is.cool), `${heat(e)} W`, `the hottest any transistor got was ${heat(e)} watts. ${NEEDS.cool}`, e.watts / WATTS / 2),
  ];
}

// ---- the card
type Hints = Pick<Card, 'nudge' | 'hint'>;
const MIXER: Hints = { nudge: 'What sets how fast the motor goes in the hand mixer?', hint: 'Its dial does, by changing how long the gaps between the pulses are. A warmth sensor lets more through as it warms, so it could sit in the dial\'s place. The mixer is under Remind me.' };
const COMPARE: Hints = { nudge: 'One half of the chip can make a ramp, and the other can compare the warmth with it.', hint: 'Let one half fill a capacitor and empty it again, so that its push goes up and down. Compare that with a point that rises as the sensor warms, and the other half is on for longer the hotter it gets.' };
const LOUD: Hints = { nudge: 'Shorter pulses, or longer gaps, would slow it down.', hint: "In the mixer's circuit the 4700 ohms set how long each pulse is. With less there, the pulses are shorter." }, WEAK: Hints = { nudge: 'Longer pulses, or shorter gaps, would speed it up.', hint: "In the mixer's circuit the 4700 ohms set how long each pulse is. With more there, the pulses are longer." };
const usual = (g: Game): Hints => (chipOf(g) === 'comparator' ? COMPARE : MIXER);
/** Whether every motor has a diode beside it, from one of its ends to the other. */
function guarded(g: Game): boolean {
  const same = wired(g.board), { placed } = g.board, across = (p: Placed, q: Placed) => (same(p.a) === same(q.a) && same(p.b) === same(q.b)) || (same(p.a) === same(q.b) && same(p.b) === same(q.a));
  return placed.every(m => m.part.kind !== 'motor' || placed.some(d => d.part.kind === 'diode' && across(d, m)));
}
function givesOut(g: Game, what: string): Pick<Card, 'body' | 'nudge' | 'hint'> {
  const body = `On an imagined copy, ${what}.`;
  if (/transistor/.test(what) && !guarded(g)) return { body, nudge: "What happens to a motor's current when it's cut off?", hint: 'It shoves until something gives. A diode beside the motor gives it a way round, with its plus side on the end that faces the transistor.' };
  if (/fuse/.test(what)) return { body: `${body} At some point, too much was let through.`, nudge: 'Follow the push from the plus rail to the minus rail.', hint: 'Look for a way round with nothing in it to hold the current back.' };
  return { body, nudge: 'What was it asked to carry?', hint: 'Change one thing at a time, and see what the bars say.' };
}
function designing(g: Game): Card {
  const first = blocked(g), e = answer(g), copy = 'On an imagined copy,';
  if (first) return first;
  if (!has(g, 'pack')) return { title: 'It needs a battery', body: 'The battery box is off the mat. Put the pack back, from the plus rail to the minus rail.', nudge: 'The tray has one.', hint: 'Tap 6 V pack, then tap the plus rail, then the minus rail.' };
  if (walking(g) && !isFixed(g)) return towards(g);
  if (!has(g, 'motor')) return { title: 'A fan that minds itself', body: `Barely there at 20 degrees, going for it at 80, and somewhere in between on the way. ${chipOf(g) ? (hasPower(g) ? "The chip has its power. What it's told, and what it works, are up to you." : "The chip has no power as it is: one of its legs has to be on the plus side, and one on the minus side.") : 'There\'s no chip on the mat now, and the tray has both kinds.'}`, ...usual(g) };
  if (e === undefined) return { title: 'Warming the hob', body: 'An imagined copy is going from 20 degrees to 80, to see what the fan does.', ...usual(g) };
  if (e === FLAPS) return { title: "The chip won't settle", body: `${copy} it switched on and off thousands of times a second.`, nudge: 'What sets how long each pulse is?', hint: 'A capacitor that fills and empties does, and the resistors it does that through. More of either makes it slower.' };
  if (e.ends) return { title: 'Something gives out', ...givesOut(g, e.ends) };
  const is = verdict(e), [cold, warm, hot] = e.shares, off = between(e);
  if (Math.max(cold, warm, hot) < 0.02) return { title: "It doesn't turn yet", body: `${copy} the fan stood still from 20 degrees to 80.`, nudge: "Does the motor's own transistor ever get a push on its middle leg?", hint: 'Warm the sensor yourself, and measure from that middle leg to the minus rail. It takes about 0.8 V.' };
  if (!has(g, 'sensor')) return { title: 'It takes no notice of the hob', body: `${copy} it went at ${percent(cold)}% of full speed, and the hob made no difference. Nothing on the mat can feel the warmth.`, ...usual(g) };
  if (off === 'backwards') return { title: 'It slows down as it gets hotter', body: `${copy} it went at ${percent(cold)}% of full speed at 20 degrees, and ${percent(hot)}% at 80.`, nudge: 'A warmth sensor lets more through as it warms. What does that do here?', hint: "Put the sensor where letting more through makes the fan faster. In the mixer's circuit, that's where the dial is." };
  if (!is.cool) return { title: 'The transistor cooks', body: `${copy} one took ${heat(e)} watts, with the hob at about ${e.at} degrees. In warm air like this it can only shed ${WATTS}.`, nudge: "A transistor that's half on holds back a push and carries a current at once. That's what heats it.", hint: 'Keep it either fully on or fully off, a hundred times a second or more. Let the warmth decide how long it\'s on for each time.' };
  if (!is.quiet) return { title: 'Too loud for toast', body: `${copy} it went at ${quietly(e)}% of full speed at 20 degrees, and that should be ${Math.round(QUIET * 100)}% or less.`, ...LOUD };
  if (!is.strong) return { title: 'Too weak for frying', body: `${copy} it only got to ${strongly(e)}% of full speed at 80 degrees, and it needs ${Math.round(STRONG * 100)}%.`, ...WEAK };
  if (off === 'the same') return { title: 'It hardly changes', body: `${copy} it went at ${percent(cold)}% of full speed at 20 degrees, and ${percent(hot)}% at 80. That leaves no room for anything clearly in between.`, nudge: 'What else shares the sensor\'s job, and doesn\'t change?', hint: 'Whatever sits beside the sensor, or after it, hides some of its change. Try one resistor at a time, and watch the bars.' };
  return { title: 'It jumps', body: `${copy} it went at ${percent(warm)}% of full speed at 50 degrees, and that's hardly ${off === 'like hot' ? `less than the ${percent(hot)}% at 80` : `more than the ${percent(cold)}% at 20`}. It should be clearly in between.`, nudge: 'What decides how much it changes on the way?', hint: 'The sensor changes most when little else shares its job. Try one resistor at a time, and watch the bars.' };
}
function passing(g: Game): Card {
  const e = answer(g) as CookerJob, [, warm] = e.shares;
  return { title: 'It looks after itself', nudge: '', hint: '', body: `In the trial it went at ${quietly(e)}% of full speed at 20 degrees, ${percent(warm)}% at 50 and ${strongly(e)}% at 80. No transistor got hotter than **${heat(e)}** watts.${e.watts < 0.2 ? " One that's never half on hardly warms up, and that's what pulses are for." : ''}` };
}

// ---- one part at a time, for whoever asks
const FAN = {
  motor: 'This is what has to turn.', transistor: "The chip can't give a motor what it needs, so a transistor works it.", diode: "It gives the motor's current a way round each time it's cut off.",
};
const WHY: Record<'timer' | 'comparator', Whys> = {
  timer: [
    ['motor', FAN.motor], ['transistor', FAN.transistor], ['wire-9', 'It joins the motor to the transistor.'], ['diode', FAN.diode], ['wire-10', 'It joins the diode to the motor.'], ['base', 'Leg 3 works the transistor through this, or it would take too much.'], ['wire-8', "It goes on to the transistor's middle leg."],
    ['capacitor', "It fills and empties, and that's what times the pulses."], ['wire-7', 'It joins the capacitor to leg 2, which starts each pulse.'], ['wire-4', 'It joins leg 2 to leg 6, so that the same capacitor ends each pulse as well.'], ['charging', 'The capacitor fills through this, and that\'s how long each pulse lasts.'], ['wire-5', 'It joins that to leg 7, which lets the capacitor empty.'],
    ['steering', 'It lets the filling go straight past the sensor.'], ['sensor', "The capacitor empties through this. The warmer it is the more it lets through, so the gaps get shorter and the fan goes faster."], ['wire-6', 'It joins the sensor to the capacitor.'],
  ],
  comparator: [
    ['motor', FAN.motor], ['transistor', FAN.transistor], ['wire-12', 'It joins the motor to the transistor.'], ['diode', FAN.diode], ['wire-13', "It takes the diode's other end to the plus rail."], ['pull-2', "This chip can only pull down, so something has to pull leg 7 up."], ['wire-8', 'It joins that to leg 7.'], ['wire-11', "It takes leg 7 to the transistor's middle leg."],
    ['pull-1', 'The same goes for leg 1, which makes the ramp.'], ['wire-3', 'It joins that to leg 1.'], ['ramp', 'Leg 1 fills and empties the capacitor through this.'], ['capacitor', 'Its push goes up and down, like a ramp.'], ['wire-6', 'It joins the capacitor to leg 2.'], ['wire-7', 'It takes the ramp to leg 6 as well, for the other half of the chip.'],
    ['line-upper', 'Three equal resistors make the line where the ramp turns back. This one comes from the plus rail.'], ['back', 'This one comes from leg 1, so the line jumps each time the ramp turns.'], ['wire-4', 'It takes the line to leg 3.'], ['line-lower', 'And this one goes to the minus rail.'], ['wire-5', 'It joins that to the line.'],
    ['sensor', 'The warmer it is, the more it lets through.'], ['wire-9', 'It joins the sensor to leg 5.'], ['warm-lower', 'With this below the sensor, the point between them rises as the hob gets hotter.'], ['wire-10', "It joins that to leg 5. While the ramp is lower than leg 5, the fan is on."],
  ],
};
const tileFor = (g: Game, part: Part) => g.gadget.spares.find(s => { const p = s.make(); return p.kind === part.kind && sizeOf(p) === sizeOf(part) && (p.kind !== 'chip' || p.type === (part as typeof p).type); })!.label;
/** Where a part goes, as a sentence. */
const goes = (g: Game, { part, a, b }: Placed) => (part.kind === 'transistor' ? `Its middle leg goes on ${spot(g, a)}, and the leg that faces the motor on ${spot(g, b)}.` : part.kind === 'chip' ? `Its leg 1 goes on ${spot(g, a)}.` : `It goes from ${spot(g, a)} to ${spot(g, b)}.`);
/** "the diode from row 1, column 4 to the plus rail", since there may be two of a kind. */
const which = (g: Game, { part, a, b }: Placed) => `the ${lower(part.name)}${part.kind === 'transistor' || part.kind === 'chip' ? ` on ${spot(g, a)}` : ` from ${spot(g, a)} to ${spot(g, b)}`}`;
/** The next thing to do on the way to a design that passes, whatever has been built so far. */
function towards(g: Game): Card {
  const type = chipOf(g) === 'comparator' ? 'comparator' : 'timer', design = type === 'timer' ? pulsed : rampFan, order = [...POWER[type], ...WHY[type]];
  const { placed } = g.board, at = (s: Placed) => placed.find(p => isHome(p, s)), title = (what: string) => `Next, ${what}`;
  for (const [id, why] of order) {
    const s = design.find(p => p.part.id === id)!, now = at(s), name = s.part.kind === 'resistor' ? `the ${lower(s.part.name)}` : aName(s.part), tile = tileFor(g, s.part);
    if (!now) {
      if (canPlace(g.board, s.part, s.a, s.b) === 'ok') return { title: title(name), nudge: 'The tray has one.', body: counted(`${why} ${goes(g, s)}`), hint: counted(`Tap ${tile} in the tray. Then tap ${ends(g, s)}.`) };
      const inWay = [...placed].reverse().find(p => canPlace({ ...g.board, placed: placed.filter(q => q !== p) }, s.part, s.a, s.b) === 'ok');
      return inWay ? { title: title(name), nudge: "There's something in its way.", body: counted(`${goes(g, s)} The ${lower(inWay.part.name)} there is in its way, so lift that off first.`), hint: counted(`Tap ${which(g, inWay)}, then Lift off.`) }
        : { title: 'Make some room', nudge: 'More than one part is in the way.', body: counted(`${goes(g, s)} More than one part is in its way. Lift them off, or press Reset and begin again.`), hint: 'Press Reset for an empty mat.' };
    }
    if (isBlown(now.part) || now.part.fault || sizeOf(now.part) !== sizeOf(s.part) || (now.part.kind === 'chip' && s.part.kind === 'chip' && now.part.type !== s.part.type)) return { title: title(name), nudge: "It's a different one.", body: `There's ${aName(now.part)} where this design has ${name}. Swap it for one from the tray.`, hint: counted(`Tap ${tile} in the tray, then tap ${which(g, now)}.`) };
    if (isTurned(now, s)) return { title: `Turn the ${lower(now.part.name)} round`, nudge: 'It has a right way round.', body: 'In this design it lies the other way round.', hint: counted(`Tap ${which(g, now)}, then Turn round.`) };
  }
  const extra = placed.find(p => !design.some(s => isHome(p, s)));
  if (extra) return { title: "One thing it doesn't need", nudge: 'Everything this design needs is there.', body: counted(`This design has no ${which(g, extra).slice(4)}. Lift it off.`), hint: counted(`Tap ${which(g, extra)}, then Lift off.`) };
  return { title: 'Warming the hob', nudge: 'Every part is where it goes.', body: 'An imagined copy is going from 20 degrees to 80, to see what the fan does.', hint: 'Wait a moment.' };
}

const REMIND: Choice = { label: 'Remind me', remind: true }, ohms = [470, 1000, 2200, 3300, 4700, 10_000, 22_000];
export const cookerFan: Gadget = {
  ...railed,
  id: 'cooker-fan',
  name: 'cooker fan',
  note: "Could the fan over the hob look after itself? Barely there when I'm making toast, and going for it when I'm frying.",
  speeds: [0.001],
  fine: true,
  walks: true,
  slider: { least: 20, most: 80, step: 1 },
  labels: {},
  start: pulsed.slice(0, 1),
  spares: [
    spare('sensor', 'Warmth sensor', { name: 'Warmth sensor', kind: 'sensor', of: 'warmth', level: 20 }), spare('motor', 'Motor', { name: 'Motor', kind: 'motor', ohms: 6, size: 'big' }), spare('transistor', 'Transistor', { name: 'Transistor', kind: 'transistor' }), spare('diode', 'Diode', { name: 'Diode', kind: 'diode' }), spare('wire', 'Wire', { name: 'Wire', kind: 'wire' }),
    ...[0.22, 0.1].map(micro => spare(`c${String(micro).replace('.', '_')}`, `${micro} \u00b5F`, { name: `${micro} \u00b5F capacitor`, kind: 'capacitor', farads: Number(`${micro}e-6`) } as Omit<Part & { kind: 'capacitor' }, 'id'>)),
    ...ohms.map(n => { const said = n.toLocaleString('en', { useGrouping: n >= 1e4 }); return spare(`r${n}`, `${said} ohms`, { name: `${said} ohm resistor`, kind: 'resistor', ohms: n }); }),
    spare('timer', 'Timer chip', { name: 'Timer chip', kind: 'chip', type: 'timer' }), spare('comparator', 'Comparator chip', { name: 'Comparator chip', kind: 'chip', type: 'comparator' }), spare('pack6', '6 V pack', { name: '6 V pack', kind: 'pack', volts: 6 }),
  ],
  warmth: () => 0,
  trials: (g): Record<string, Trial> => (has(g, 'motor') && has(g, 'pack') ? { mended: cookerJob } : {}),
  dotted: waitingFor,
  bars: cookerBars,
  reminders: [{ name: 'Hand mixer', says: 'Its pulses set how fast a motor goes.', placed: handMixer }, { name: 'Fridge alarm', says: 'It compares the warmth with a line.', placed: fridgeAlarm }],
  notice: g => (isFixed(g) ? ['passed'] : []),
  steps: [
    {
      id: 'start', ...story(g => blocked(g) ?? {
        title: 'Pick a chip to begin with', body: 'A little battery fan in a pretend hood should speed up as the hob gets hotter. Either chip can do it, and you can change your mind. A real cooker hood runs on mains, and stays shut.',
        nudge: 'The timer makes pulses, as in the hand mixer. The comparator says which of two is higher, as in the fridge alarm.', hint: 'The timer needs fewer parts. Tap Timer.',
      }),
      choices: [{ label: 'Timer', lays: TIMER }, { label: 'Comparator', lays: COMPARATOR }, REMIND], done: g => g.board.placed.some(p => p.part.kind !== 'pack') || !g.board.placed.length,
    },
    { id: 'design', ...story(designing), choices: [REMIND], done: isFixed },
    { id: 'works', ...story(passing), choices: [REMIND, { label: 'Back to the room', leave: true }], done: () => false },
  ],
  remark: (g, action) => remarks(g, action),
};
