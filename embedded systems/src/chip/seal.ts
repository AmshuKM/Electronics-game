// SHA-256, and HMAC on top of it: a seal on some bytes that only somebody with the key can make, and that anybody with the key can check.

const ROUNDS: number[] = [], BEGINS: number[] = [];
for (let n = 2; ROUNDS.length < 64; n++) { // the first bits after the point of the roots of the first primes
  if (Array.from({ length: Math.floor(Math.sqrt(n)) - 1 }, (_, i) => i + 2).some(d => n % d === 0)) continue;
  const part = (root: number) => ((root % 1) * 2 ** 32) | 0;
  if (BEGINS.length < 8) BEGINS.push(part(Math.sqrt(n)));
  ROUNDS.push(part(Math.cbrt(n)));
}
const turn = (x: number, n: number) => (x >>> n) | (x << (32 - n));

export function sha256(bytes: number[]): number[] {
  const size = bytes.length * 8, all = [...bytes, 0x80];
  while (all.length % 64 !== 56) all.push(0);
  for (let i = 7; i >= 0; i--) all.push(Math.floor(size / 256 ** i) & 0xff);
  const h = [...BEGINS], w = new Array<number>(64);
  for (let from = 0; from < all.length; from += 64) {
    for (let i = 0; i < 64; i++) {
      if (i < 16) { const k = from + i * 4; w[i] = (all[k]! << 24) | (all[k + 1]! << 16) | (all[k + 2]! << 8) | all[k + 3]!; continue; }
      const a = w[i - 15]!, b = w[i - 2]!;
      w[i] = (w[i - 16]! + (turn(a, 7) ^ turn(a, 18) ^ (a >>> 3)) + w[i - 7]! + (turn(b, 17) ^ turn(b, 19) ^ (b >>> 10))) | 0;
    }
    let [a, b, c, d, e, f, g, k] = h as [number, number, number, number, number, number, number, number];
    for (let i = 0; i < 64; i++) {
      const one = (k + (turn(e, 6) ^ turn(e, 11) ^ turn(e, 25)) + ((e & f) ^ (~e & g)) + ROUNDS[i]! + w[i]!) | 0, two = ((turn(a, 2) ^ turn(a, 13) ^ turn(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      [k, g, f, e, d, c, b, a] = [g, f, e, (d + one) | 0, c, b, a, (one + two) | 0];
    }
    [a, b, c, d, e, f, g, k].forEach((v, i) => { h[i] = (h[i]! + v) | 0; });
  }
  return h.flatMap(v => [v >>> 24, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff]);
}

export function hmac(key: number[], message: number[]): number[] {
  const short = key.length > 64 ? sha256(key) : key, block = (pad: number) => Array.from({ length: 64 }, (_, i) => (short[i] ?? 0) ^ pad);
  return sha256([...block(0x5c), ...sha256([...block(0x36), ...message])]);
}
