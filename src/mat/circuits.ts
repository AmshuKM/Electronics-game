// The ten circuits of the hallway and the kitchen, mended, exactly as the design lists them, and what's different about each when it's found. The try-out mat and the tests lay these out.
import { MINUS, PLUS, post, type Part, type Placed, type PostId } from './board';

type Fresh = Part extends infer P ? (P extends Part ? Omit<P, 'id'> : never) : never;
const lay = (id: string, part: Fresh, a: PostId, b: PostId): Placed => ({ part: { ...part, id } as Part, a, b });
const box = (volts: number) => lay('pack', { name: `${volts} V pack`, kind: 'pack', volts }, PLUS, MINUS);
const ohms = (id: string, n: number, a: PostId, b: PostId) => lay(id, { name: `${n < 1e4 ? n : n.toLocaleString('en')} ohm resistor`, kind: 'resistor', ohms: n }, a, b);
const holds = (id: string, micro: number, a: PostId, b: PostId) => lay(id, { name: `${micro} \u00b5F capacitor`, kind: 'capacitor', farads: Number(`${micro}e-6`) }, a, b);
/** middle: where its middle leg goes. load: where the leg that faces the lamp or motor goes. */
const transistor = (id: string, middle: PostId, load: PostId) => lay(id, { name: 'Transistor', kind: 'transistor' }, middle, load);
const chip = (type: 'timer' | 'comparator' | 'op-amp') => lay('chip', { name: `${{ timer: 'Timer', comparator: 'Comparator', 'op-amp': 'Op-amp' }[type]} chip`, kind: 'chip', type }, post(2, 0), post(1, 0));
const sounder = (id: string, sound: 'buzzer' | 'chime', a: PostId, b: PostId) => lay(id, { name: sound === 'chime' ? 'Chime' : 'Buzzer', kind: 'sounder', ohms: 200, sound }, a, b);
const button = (id: string, a: PostId, b: PostId) => lay(id, { name: 'Button', kind: 'button', down: false }, a, b);
const light = (a: PostId, b: PostId) => lay('sensor', { name: 'Light sensor', kind: 'sensor', of: 'light', level: 720 }, a, b);
const warmth = (level: number, a: PostId, b: PostId) => lay('sensor', { name: 'Warmth sensor', kind: 'sensor', of: 'warmth', level }, a, b);
const led = (a: PostId, b: PostId) => lay('led', { name: 'LED', kind: 'led' }, a, b);
const diode = (id: string, a: PostId, b: PostId) => lay(id, { name: 'Diode', kind: 'diode' }, a, b);
const motor = (size: 'small' | 'big', a: PostId, b: PostId) => lay('motor', { name: 'Motor', kind: 'motor', ohms: size === 'big' ? 6 : 12, size }, a, b);
/** "r0c1 r3c1; + r2c3" as wires, numbered in order. */
const wires = (pairs: string) => pairs.split('; ').map((pair, i) => { const [a, b] = pair.split(' ') as [PostId, PostId]; return lay(`wire-${i + 1}`, { name: 'Wire', kind: 'wire' }, a, b); });
const p = post;

export const nightLight: Placed[] = [box(4.5), ohms('top', 10_000, PLUS, p(0, 1)), light(p(3, 1), MINUS), transistor('transistor', p(3, 2), p(2, 2)), ohms('for-led', 68, PLUS, p(0, 2)), led(p(0, 2), p(1, 2)), ...wires('r0c1 r3c1; r3c1 r3c2; r1c2 r2c2')];
export const doorbell: Placed[] = [box(6), button('button', PLUS, p(0, 1)), ohms('filling', 100, p(0, 1), p(1, 1)), holds('capacitor', 220, p(3, 1), MINUS), ohms('base', 10_000, p(3, 2), p(3, 3)), transistor('transistor', p(3, 3), p(2, 3)), sounder('chime', 'chime', PLUS, p(0, 3)), ...wires('r1c1 r3c1; r3c1 r3c2; r0c3 r2c3')];
export const stairLight: Placed[] = [box(6), chip('timer'), ohms('timing', 100_000, PLUS, p(0, 1)), holds('capacitor', 100, p(3, 2), MINUS), ohms('pull-up', 10_000, PLUS, p(0, 2)), button('button', p(3, 1), MINUS), ohms('base', 1000, p(3, 3), p(3, 4)), transistor('transistor', p(1, 4), p(0, 4)), lay('bulb', { name: 'Bulb', kind: 'bulb', ohms: 60, volts: 6 }, PLUS, p(0, 4)), ...wires('r1c0 +; r2c3 +; r2c0 -; r1c1 r1c2; r0c1 r1c1; r1c2 r3c2; r0c2 r2c1; r2c1 r3c1; r2c2 r3c3; r3c4 r1c4; r2c4 -')];
export const doorAlarm: Placed[] = [box(6), sounder('buzzer', 'buzzer', PLUS, p(0, 1)), transistor('transistor-1', p(3, 1), p(2, 1)), ohms('top', 15_000, PLUS, p(0, 2)), transistor('transistor-2', p(3, 4), p(2, 4)), ohms('base', 10_000, p(1, 2), p(2, 2)), lay('door', { name: 'Door switch', kind: 'door', open: false }, p(2, 3), p(3, 3)), button('quiet', p(3, 2), MINUS), ...wires('r0c1 r2c1; r0c2 r3c1; r0c2 r2c4; r1c2 r2c1; r2c2 r2c3; r3c3 r3c4; r3c2 r3c1')];
export const porchLight: Placed[] = [box(6), chip('timer'), ohms('pull-up', 100_000, p(1, 0), p(0, 0)), holds('capacitor', 1000, p(2, 1), p(3, 1)), transistor('transistor-1', p(3, 3), p(3, 2)), ohms('top', 47_000, p(2, 3), p(3, 3)), light(p(3, 3), MINUS), ohms('timing', 270_000, PLUS, p(0, 1)), ohms('base', 4700, p(0, 2), p(0, 3)), transistor('transistor-2', p(2, 4), p(1, 4)), ohms('for-led', 150, PLUS, p(0, 4)), led(p(0, 4), p(1, 4)), ...wires('r1c0 +; r2c3 +; r2c0 -; r0c0 r3c1; r3c1 r3c2; r3c4 -; r0c1 r1c2; r1c2 r2c1; r2c2 r0c2; r0c3 r2c4')];
export const deskFan: Placed[] = [box(6), lay('switch', { name: 'Switch', kind: 'switch', on: false }, PLUS, p(0, 1)), ohms('base', 1000, p(0, 1), p(1, 1)), transistor('transistor', p(3, 2), p(2, 2)), motor('small', PLUS, p(0, 2)), diode('diode', p(0, 3), PLUS), ...wires('r1c1 r3c2; r0c2 r2c2; r0c3 r0c2')];
const pulses = (charging: number, size: 'small' | 'big', control: Placed): Placed[] => [box(6), chip('timer'), ohms('charging', charging, PLUS, p(0, 1)), diode('steering', p(1, 1), p(1, 2)), control, holds('capacitor', 0.22, p(3, 1), MINUS), ohms('base', 470, p(2, 2), p(3, 2)), transistor('transistor', p(3, 4), p(2, 4)), motor(size, PLUS, p(0, 4)), diode('diode', p(0, 3), PLUS),
  ...wires('r1c0 +; r2c3 +; r2c0 -; r2c1 r1c2; r0c1 r1c1; r0c2 r1c2; r2c1 r3c1; r3c2 r3c4; r0c4 r2c4; r0c3 r0c4')];
export const handMixer = pulses(4700, 'small', lay('dial', { name: 'Dial', kind: 'trimmer', ohms: 10_000, most: 50_000 }, p(0, 1), p(0, 2)));
export const fridgeAlarm: Placed[] = [box(6), chip('comparator'), ohms('top', 22_000, PLUS, p(0, 1)), warmth(4, p(3, 1), MINUS), ohms('line-upper', 10_000, PLUS, p(0, 2)), ohms('line-lower', 10_000, p(3, 2), MINUS), ohms('pull-up', 10_000, PLUS, p(0, 0)), ohms('back', 220_000, p(0, 2), p(0, 3)), ohms('base', 10_000, p(3, 3), p(3, 4)), transistor('transistor', p(3, 4), p(2, 4)), sounder('buzzer', 'buzzer', PLUS, p(0, 4)), ...wires('r1c0 +; r2c3 -; r0c1 r2c1; r2c1 r3c1; r0c2 r2c2; r2c2 r3c2; r0c0 r2c0; r0c3 r0c0; r2c0 r3c3; r0c4 r2c4')];
export const kitchenScale: Placed[] = [box(4.5), chip('op-amp'), ohms('bridge-1', 350, PLUS, p(0, 1)), ohms('bridge-2', 350, p(3, 1), MINUS), ohms('bridge-3', 350, PLUS, p(0, 2)), lay('beam', { name: 'Beam', kind: 'sensor', of: 'weight', level: 0 }, p(3, 2), MINUS), ohms('feedback', 1_000_000, p(2, 0), p(2, 1)), ohms('gain', 1800, p(2, 1), p(3, 1)), lay('gauge', { name: 'Gauge', kind: 'gauge', full: 2 }, p(3, 0), p(3, 1)), ...wires('r1c0 +; r2c3 -; r0c1 r3c1; r0c2 r2c2; r2c2 r3c2; r2c0 r3c0')];
export const cookerFan = pulses(2200, 'big', warmth(20, p(0, 1), p(0, 2)));
/** Two other cooker fans that people come to. One comparator makes a ramp, and the other lets the fan run for as long as the ramp is under the warm point. */
export const rampFan: Placed[] = [box(6), chip('comparator'), ohms('pull-1', 1000, PLUS, p(0, 0)), ohms('line-upper', 10_000, PLUS, p(0, 1)), ohms('back', 10_000, p(0, 0), p(0, 1)), ohms('line-lower', 10_000, p(3, 2), MINUS), ohms('ramp', 22_000, p(2, 0), p(2, 1)), holds('capacitor', 0.1, p(3, 1), MINUS), warmth(20, PLUS, p(0, 3)), ohms('warm-lower', 3300, p(3, 3), MINUS), ohms('pull-2', 1000, PLUS, p(0, 2)), transistor('transistor', p(3, 4), p(2, 4)), motor('big', PLUS, p(0, 4)), diode('diode', p(0, 4), p(1, 4)),
  ...wires('r1c0 +; r2c3 -; r0c0 r2c0; r0c1 r2c2; r2c2 r3c2; r2c1 r3c1; r1c2 r3c1; r0c2 r1c1; r0c3 r1c3; r1c3 r3c3; r1c1 r3c4; r0c4 r2c4; r1c4 +')];
/** The sensor goes straight onto a transistor, which is never quite on or off, and so it cooks. */
export const plainFan: Placed[] = [box(6), warmth(20, PLUS, p(0, 3)), ohms('warm-lower', 1000, p(3, 3), MINUS), transistor('transistor', p(3, 4), p(2, 4)), motor('big', PLUS, p(0, 4)), diode('diode', p(0, 4), p(1, 4)), ...wires('r0c3 r3c3; r3c3 r3c4; r0c4 r2c4; r1c4 +')];

/** The same mat with one part a little different. */
export const but = (placed: Placed[], id: string, more: object): Placed[] => placed.map(q => (q.part.id === id ? { ...q, part: { ...q.part, ...more } as Part } : q));
const moved = (placed: Placed[], id: string, a: PostId, b: PostId): Placed[] => placed.map(q => (q.part.id === id ? { ...q, a, b } : q));
export const found = {
  nightLight: but(nightLight, 'transistor', { fault: 'bridged' }),
  doorbell: but(doorbell, 'capacitor', { holds: 1e-6 }),
  stairLight: but(stairLight, 'capacitor', { leak: 100_000 }),
  doorAlarm: moved(doorAlarm, 'wire-4', p(1, 2), PLUS),
  deskFan: but(deskFan, 'diode', { fault: 'open' }),
  handMixer: but(handMixer, 'capacitor', { fault: 'bridged' }),
  fridgeAlarm: but(fridgeAlarm, 'back', { ohms: 2_200_000, name: '2,200,000 ohm resistor' }),
  kitchenScale: but(kitchenScale, 'gain', { fault: 'open' }),
};
