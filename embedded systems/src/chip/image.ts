// A program that's kept in the flash, to be handed the chip. It isn't C: just a few bytes that say what it would do, and more to make up the size.

/** What one of these programs does: it drives a pin for part of the time, and starts the chip again if a button is pressed. */
export interface Image { version: number; pin: number; percent: number; button: number }
export const IMAGE = 1024; // bytes
const MARK = 0x4c, PAGE = 256, NOBODY = 0xfe; // NOBODY: it doesn't listen to any button

export function imageOf({ version, pin, percent, button }: Omit<Image, 'button'> & { button?: number }): number[] {
  const bytes = Array.from({ length: IMAGE }, (_, i) => (i * 73 + version * 31 + (i >> 3)) % 251);
  bytes.splice(0, 5, version, MARK, percent, pin, button ?? NOBODY);
  bytes[IMAGE - 1] = bytes.slice(0, -1).reduce((a, b) => a + b, 0) & 0xff;
  return bytes;
}
/** The program at some place in the flash, or what's the matter with it. */
export function readImage(read: (n: number) => number): Image | 'none' | 'half' | 'damaged' {
  const bytes = Array.from({ length: IMAGE }, (_, n) => read(n)), blank = [0, 1, 2, 3].filter(p => bytes.slice(p * PAGE, (p + 1) * PAGE).filter(b => b !== 0xff).length < 9);
  if (blank.length === 4) return 'none';
  if (blank.length) return 'half';
  if (bytes[1] !== MARK || (bytes.slice(0, -1).reduce((a, b) => a + b, 0) & 0xff) !== bytes[IMAGE - 1]) return 'damaged';
  const [version, , percent, pin, button] = bytes as [number, number, number, number, number];
  return { version, percent, pin, button };
}
