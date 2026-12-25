// The chip's flash: memory that lasts without power. Rubbing out sets a whole sector to 1s. Writing can only turn 1s into 0s.

export const FLASH = 2 * 1024 * 1024, SECTOR = 4096, PAGE = 256, WINDOW = 0x10000000; // bytes, and where the flash can be read from
export const OURS = 0x40000; // the program itself lives below this
export const ERASES = 45_000, WRITES = 400; // microseconds, for a sector and for a page
/** A sector that has been used: where it is, what's in it, and how often it has been rubbed out. */
export interface Sector { at: number; bytes: Uint8Array; erased: number }

export function createFlash() {
  const sectors = new Map<number, Sector>();
  const sector = (at: number): Sector => {
    const from = at - (at % SECTOR);
    if (!sectors.has(from)) sectors.set(from, { at: from, bytes: new Uint8Array(SECTOR).fill(0xff), erased: 0 });
    return sectors.get(from)!;
  };
  return {
    read: (at: number) => { const s = sectors.get(at - (at % SECTOR)); return s ? s.bytes[at % SECTOR]! : 0xff; },
    erase(at: number) { const s = sector(at); s.bytes.fill(0xff); s.erased++; },
    write(at: number, bytes: number[]) { bytes.forEach((b, i) => { const s = sector(at + i); s.bytes[(at + i) % SECTOR]! &= b; }); },
    /** The sectors that have been used, lowest first. */
    used: () => [...sectors.values()].sort((a, b) => a.at - b.at),
  };
}
