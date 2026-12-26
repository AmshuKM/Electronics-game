// Book lights to test with. Only tests use this.
import { post, type Board, type Part, type Placed, type PostId } from '../mat/board';

let n = 0;
const lay = (part: object, a: PostId, b: PostId): Placed => ({ part: { id: `m${n++}`, ...part } as Part, a, b });
export const pack = (mah: number, a = post(1, 0), b = post(2, 0)) => lay({ name: mah === 1000 ? 'Small pack' : 'Bigger pack', kind: 'pack', volts: 4.5, mah }, a, b);
export const flick = (a: PostId, b: PostId, on = true) => lay({ name: 'Switch', kind: 'switch', on }, a, b);
export const wire = (a: PostId, b: PostId) => lay({ name: 'Wire', kind: 'wire' }, a, b);
export const ohms = (n: number, a: PostId, b: PostId) => lay({ name: `${n} ohm resistor`, kind: 'resistor', ohms: n }, a, b);
export const led = (a: PostId, b: PostId) => lay({ name: 'LED', kind: 'led' }, a, b);
export const bulb = (a: PostId, b: PostId) => lay({ name: 'Lamp bulb', kind: 'bulb', ohms: 60, volts: 6 }, a, b);
export const mat = (...placed: Placed[]): Board => ({ placed, fuse: 'ok' });
/** The pack on the left, the switch at the top, and a resistor and an LED down each column. */
export const rails = (mah: number, each: number[], on = true): Board => mat(
  pack(mah), wire(post(1, 0), post(0, 0)), flick(post(0, 0), post(0, 1), on), wire(post(2, 1), post(2, 0)),
  ...each.flatMap((o, i) => [...(i ? [wire(post(0, i), post(0, i + 1)), wire(post(2, i + 1), post(2, i))] : []), ohms(o, post(0, i + 1), post(1, i + 1)), led(post(1, i + 1), post(2, i + 1))]),
);
