// What the toy train's battery gauge says for the voltage across it.

export const FULL = 3; // volts
/** Where its needle is: 0 at empty, 1 at full, and it stops at both. */
export const needle = (volts: number): number => Math.min(1, Math.max(0, volts / FULL));

export type Says = 'empty' | 'a quarter' | 'half' | 'three quarters' | 'nearly full' | 'full';
const QUARTERS: Says[] = ['empty', 'a quarter', 'half', 'three quarters'];
/** In words, as someone would read it out. */
export function gaugeSays(volts: number): Says {
  const at = needle(volts);
  return volts >= 2.9 ? 'full' : at >= 0.85 ? 'nearly full' : QUARTERS[Math.round(at * 4)]!;
}
