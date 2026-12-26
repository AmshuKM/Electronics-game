// The night light: a transistor that's stuck on, and how to tell it from the sensor that works it.
import { isFixed, showVolts, type Gadget, type Game } from '../game/game';
import { MINUS, PLUS, post, type Placed } from '../mat/board';
import { but, found, nightLight as mended } from '../mat/circuits';
import { blocked, changed, early, ending, fitting, guess, on, or, railed, saw, seeing, story, untouched, usual } from './hall';
import { LIT, nightJob } from './jobs';
import { remarks } from './parts';
import { PICK, spare, type Card } from './shared';

const A = post(3, 1), B = post(2, 2); // the middle point, and the leg of the transistor that faces the LED
const OLD = 'transistor', NEW = 'transistor-new', SENSOR = 'Tap Light sensor';
const MENDED = but(mended, OLD, { id: NEW }), SWAPPED: Placed[] = MENDED.map(p => (p.part.id === 'top' ? { ...p, a: A, b: MINUS } : p.part.id === 'sensor' ? { ...p, a: PLUS, b: post(0, 1) } : p));

const lux = (g: Game) => g.board.placed.flatMap(p => (p.part.kind === 'sensor' ? [p.part.level] : []))[0] ?? NaN, bright = (g: Game) => lux(g) >= 200, dark = (g: Game) => lux(g) <= 5;
const push = (g: Game, at: string) => Math.abs(g.reading?.volts(at, MINUS) ?? NaN);
/** Its own circuit, with the old transistor or a good one. */
const plain = (g: Game) => (untouched(g) || usual(g, OLD)) && !blocked(g);
const works = (g: Game) => ({ day: 0, dark: 0, ...saw<{ day: number; dark: number }>(g) }), isBackwards = (g: Game) => works(g).day >= LIT.led && works(g).dark < LIT.led / 2;

/** What a reading of one of the two posts with letters has just said. */
function known(g: Game): string | null {
  if (!plain(g) || (!bright(g) && !dark(g))) return null;
  const light = `with the sensor in the ${dark(g) ? 'dark' : 'light'}`, a = push(g, A);
  if (on(g, A, MINUS)) return dark(g) ? (a > 0.65 ? `A read ${showVolts(a)} V, ${light}. That's enough push to close a transistor.` : null) : a < 0.5 ? `A read ${showVolts(a)} V, ${light}. That's hardly any push.` : null;
  if (on(g, B, MINUS) && bright(g)) return push(g, B) < 0.05 ? `There was no push across the transistor, ${light}. A switch with no push across it is a closed switch, and nothing is telling this one to close.` : push(g, B) > 0.5 ? `There was some push across the transistor, ${light}. So it's open, as it should be.` : null;
  return null;
}

function across(g: Game): Card {
  return { title: 'Is the transistor letting go?', nudge: 'What should there be across a closed switch? And across an open one?', hint: `${bright(g) ? 'Tap' : `${SENSOR}, and slide it to daylight. Then tap`} B, then the minus rail.`,
    body: `Check it before you blame it. ${bright(g) ? 'With the sensor in the light, nothing is telling it to close.' : 'Put the sensor back in the light, so that nothing tells it to close.'} Measure across it: red lead on B, black lead on the minus rail.` };
}
const knowsWhy = (g: Game) => g.did.has('found');

export const nightLight: Gadget = {
  ...railed,
  id: 'night-light',
  name: 'night light',
  note: "The toadstool by the stairs never goes off. I've stopped noticing whether it's day or night.",
  labels: { [A]: 'A', [B]: 'B' },
  start: found.nightLight,
  spares: [
    spare('transistor', 'New transistor', { name: 'Transistor', kind: 'transistor' }), spare('led', 'LED', { name: 'LED', kind: 'led' }), spare('wire', 'Wire', { name: 'Wire', kind: 'wire' }),
    spare('r68', '68 ohms', { name: '68 ohm resistor', kind: 'resistor', ohms: 68 }), spare('r10000', '10,000 ohms', { name: '10,000 ohm resistor', kind: 'resistor', ohms: 10_000 }),
  ],
  warmth: g => (g.board.placed.some(p => p.part.kind === 'led' && Math.abs(g.reading?.amps(p.part.id) ?? 0) > LIT.led) ? 0.2 : 0),
  trials: () => ({ mended: nightJob }),
  notice: g => {
    const facts = g.tested?.id === OLD ? ['found'] : [];
    if (isBackwards(g) && !blocked(g) && g.reading) { // it has to be seen both ways, and not only worked out
      const most = Math.max(0, ...g.board.placed.map(p => (p.part.kind === 'led' ? Math.abs(g.reading!.amps(p.part.id)) : 0)));
      if (bright(g) && most > LIT.led) facts.push('on-by-day');
      if (dark(g) && most < LIT.led / 2) facts.push('off-at-night');
      if (['on-by-day', 'off-at-night'].every(f => facts.includes(f) || g.did.has(f))) facts.push('backwards');
    }
    if (!untouched(g) || blocked(g) || !g.reading) return facts;
    if (dark(g) && Math.abs(g.reading.amps('led')) > LIT.led) facts.push('shaded');
    if (on(g, A, MINUS) && bright(g) && push(g, A) < 0.5) facts.push('read-light');
    if (on(g, A, MINUS) && dark(g) && push(g, A) > 0.65) facts.push('read-dark');
    if (on(g, B, MINUS) && bright(g) && push(g, B) < 0.05) facts.push('found');
    return facts;
  },
  steps: [
    { id: 'try', ...story(or([], () => ({
      title: 'The toadstool never goes off', nudge: "It's the pale disc with a winding track on it.", hint: `${SENSOR}, then slide it all the way to the dark end.`,
      body: 'A light sensor lets current through easily in bright light, and hardly at all in the dark. Something here should turn that into off and on. Tap the light sensor, and slide it into the dark.',
    }), OLD)), done: g => g.did.has('shaded') || g.did.has('read-dark') || knowsWhy(g) },
    { id: 'middle', ...story(or([], g => ({
      title: 'Is the sensor doing its job?', nudge: 'Take one reading in the light, and one in the dark.', hint: `${on(g, A, MINUS) ? '' : 'Tap A, then the minus rail at the bottom. Then tap'}${on(g, A, MINUS) ? 'Tap' : ''} Light sensor, and slide it from one end to the other.`,
      body: 'Light or dark, the LED stays on. A is the point between the sensor and the resistor above it. Put the red lead on A and the black lead on the minus rail. Then slide the light up and down.',
    }), OLD)), done: g => (g.did.has('read-light') && g.did.has('read-dark')) || knowsWhy(g) },
    {
      id: 'blame', title: 'The sensor is doing its job',
      body: "In the light A had hardly any push, and in the dark it had more. That works the **transistor**, a switch with no moving parts. Push on its middle leg and it closes. Stop, and it opens. So why was the LED on in the light?",
      hints: ['Something between the LED and the battery should have been open.', 'It was the transistor that should have opened.'],
      choices: [{ label: 'The LED is stuck on', reply: "Not the LED. It only lights when something lets current through it." }, { label: "The transistor isn't opening", did: 'blamed' }, { label: 'The sensor is too slow', reply: 'Not the sensor. The push at A followed the light.' }],
      done: g => g.did.has('blamed') || knowsWhy(g),
    },
    { id: 'across', ...story(or([], across, OLD)), done: knowsWhy },
    { id: 'mend', ...story(or([OLD], g => fitting(g, OLD, { name: 'transistor', why: "The old one is stuck on, and that's how they often fail." }))), done: isFixed },
    {
      id: 'works', title: 'Off by day, on by night', hints: ['Slide the light up and down, and watch.', PICK], choices: [{ label: 'What if the sensor and the resistor swap places?', did: 'carry-on' }], done: g => g.did.has('carry-on'),
      body: g => (usual(g, OLD) ? 'In the light, the push goes straight through the sensor to minus, so A has hardly any and the transistor stays open. In the dark, A rises and it closes: a little current into its middle leg lets a lot through the LED.'
        : 'Light and dark change how much push gets to the middle leg of a transistor, and the transistor does the switching. A little current into its middle leg lets a lot more through the LED.'),
    },
    guess('Guess before you look', 'As you found it, the sensor sat between A and minus, and the resistor between plus and A. What if they swapped places?', ['It works just the same', 'It never comes on'], 'It comes on by day, and goes off at night', 'When the sensor lets current through, which way does A go now?', [0, 2, 1], g => g.did.has('backwards')),
    { id: 'swap', ...story(g => blocked(g) ?? (isBackwards(g) ? { title: 'Now find out', nudge: 'Take it all the way to both ends.', hint: `${SENSOR}, and slide it from one end to the other.`, body: 'Slide the light up and down, and watch what the LED does.' } : { title: 'Now find out', nudge: 'The sensor goes at the top, and the resistor at the bottom.', hint: 'Put the light sensor from the plus rail to the post below it, where the resistor was, and the resistor from A to the minus rail. Or tap Swap them for me.', body: 'Lift off the light sensor and the 10,000 ohm resistor, and put each where the other was. Or have it done for you. Then slide the light up and down.' })),
      choices: [{ label: 'Swap them for me', lays: SWAPPED }], done: g => g.did.has('backwards') },
    { id: 'answer', title: g => (g.did.has('guess:right') ? 'On by day, off at night. You called it.' : 'On by day, off at night'), body: 'With the sensor at the top, light raises A in place of lowering it. The same parts did the opposite job, and all that changed was which of two came first.',
      hints: ['Slide the light up and down, and watch.', PICK], choices: [{ label: 'Put them back', lays: MENDED, did: 'finish' }], done: g => g.did.has('finish') },
    ending('The night light works again', 'The sensor was fine all along. The fault was in the part that should have listened to it. When something never goes off, look for the switch that never opens.'),
  ],
  early: early(g => seeing(g, OLD, 'transistor')),
  remark: (g, action) => remarks(g, action, known),
};
