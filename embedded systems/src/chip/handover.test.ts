// Programs that wait in the flash, handing the chip over to one, and seals that only somebody with the key can make.
import { expect, test } from 'vitest';
import { createChip } from './chip';
import { compile } from './compile';
import { imageOf, readImage } from './image';
import { hmac, sha256 } from './seal';
import type { World } from './world';

const MS = 1000, APP = 0x100000;
const chipFor = (source: string, world?: World) => { const got = compile(`#include "pico/stdlib.h"\n#include "handover.h"\n#include "mbedtls/md.h"\n#include "hardware/watchdog.h"\n${source}`); if ('mistake' in got) throw new Error(`line ${got.mistake.line}: ${got.mistake.says}`); return createChip(got.program, world); };
const says = (source: string) => { const got = compile(source); return 'mistake' in got ? got.mistake.says : 'fine'; };

test('seals are the same as everybody else makes', async () => { // the browser has its own to compare with, but it won't be hurried, and the chip can't wait
  const its = crypto.subtle, list = (b: ArrayBuffer) => [...new Uint8Array(b)];
  for (const size of [0, 1, 55, 56, 64, 65, 200]) {
    const bytes = Array.from({ length: size }, (_, i) => (i * 37 + size) & 0xff), key = bytes.slice(0, 80).map(b => b ^ 0x55);
    expect(sha256(bytes), `${size}`).toEqual(list(await its.digest('SHA-256', new Uint8Array(bytes)))); if (!size) continue;
    expect(hmac(key, bytes), `${size}`).toEqual(list(await its.sign('HMAC', await its.importKey('raw', new Uint8Array(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), new Uint8Array(bytes))));
  }
});

test('a program can seal a message, by its real name', () => {
  const c = chipFor(`const uint8_t KEY[] = { 1, 2, 3 };\nuint8_t word[4] = { 9, 8, 7, 6 };\nuint8_t seal[32];\nint main() { mbedtls_md_hmac(mbedtls_md_info_from_type(MBEDTLS_MD_SHA256), KEY, 3, word, 4, seal); while (true) { } }`); c.run(2 * MS);
  expect(c.bytes().find(b => b.name === 'seal')!.values).toEqual(hmac([1, 2, 3], [9, 8, 7, 6]));
  const crash = (args: string) => { const d = chipFor(`const uint8_t KEY[] = { 1, 2, 3 };\nuint8_t word[4];\nuint8_t seal[8];\nint main() { mbedtls_md_hmac(${args}); }`); d.run(2 * MS); return d.stopped!.says; };
  expect(crash('mbedtls_md_info_from_type(MBEDTLS_MD_SHA256), KEY, 3, word, 4, seal')).toContain('32 bytes of seal, which only has room for 8'); expect(crash('mbedtls_md_info_from_type(3), KEY, 3, word, 4, word')).toContain("a kind of seal that this chip doesn't know");
  expect(says('#include "mbedtls/md.h"\nconst uint8_t K[] = { 1 };\nint main() { mbedtls_md_hmac(mbedtls_md_info_from_type(MBEDTLS_MD_SHA256), K, 1, K, 1, K); }')).toContain('const'); // the seal can't go on top of the key
});

const saved = (...images: [at: number, bytes: number[]][]): World => ({ saved: images.map(([at, bytes]) => ({ at, bytes })) }), RUNS = { version: 1, pin: 15, percent: 40, button: 14 };
test('a program in the flash can be told from half of one, and from a damaged one', () => {
  const whole = imageOf(RUNS), read = (bytes: number[]) => readImage(n => bytes[n] ?? 0xff); expect(whole).toHaveLength(1024); expect(read(whole)).toEqual(RUNS);
  expect(read([])).toBe('none'); expect(read(whole.slice(0, 600))).toBe('half'); expect(read(whole.map((b, i) => (i === 700 ? b ^ 4 : b)))).toBe('damaged');
});

test('the chip can be handed over, and that is the end of this program', () => {
  const c = chipFor(`int main() { sleep_ms(5); start_program(${APP}); sleep_ms(5); gpio_put(15, 0); }`, saved([APP, imageOf(RUNS)])); c.run(4 * MS); expect(c.handed).toBeNull(); c.run(2 * MS); expect(c.handed).toMatchObject({ version: 1, place: APP });
  expect([c.line, c.memory(), c.level(15), c.stopped]).toEqual([null, [], 0.4, null]); const { lines } = c; c.run(50 * MS); c.step(); expect(c.lines).toBe(lines); expect(c.now).toBeGreaterThan(150 * MS);
});

test('handing over to nothing, or to half of something, is a crash', () => {
  const crash = (bytes: number[]) => { const c = chipFor(`int main() { start_program(${APP}); }`, saved([APP, bytes])); c.run(MS); return c.stopped!.says; }, whole = imageOf(RUNS);
  expect(crash([])).toContain("There's no program at 0x100000"); expect(crash(whole.slice(0, 512))).toContain('Part of the program at 0x100000 is missing'); expect(crash(whole.map((b, i) => b ^ +(i === 9)))).toContain('is damaged');
  const c = chipFor('int main() { start_program(0); }'); c.run(MS); expect(c.stopped!.says).toContain('no place for another program');
});

test('the other program starts the chip again when its button is pressed, and not while it is still held from before', () => {
  const c = chipFor(`volatile int n = 0;\nint main() { n++; gpio_init(14); gpio_pull_up(14); sleep_ms(1); if (!gpio_get(14)) sleep_ms(50); start_program(${APP}); }`, saved([APP, imageOf(RUNS)])), n = () => c.memory().find(m => m.name === 'n')?.value;
  c.run(5 * MS); expect(c.handed).not.toBeNull(); c.hold(14, true); c.run(MS); expect(c.handed).toBeNull(); expect(n()).toBe(1); c.run(100 * MS); expect(c.handed).not.toBeNull(); c.run(100 * MS); expect(c.handed).not.toBeNull();
  c.hold(14, false); c.run(10 * MS); expect(c.handed).not.toBeNull(); c.hold(14, true); c.run(MS); expect(c.handed).toBeNull(); expect(c.restarts).toBe(0);
});

test('a program that hangs does not look after the watchdog, and one that works does', () => {
  const run = (bytes: number[]) => { const c = chipFor(`int main() { if (watchdog_caused_reboot()) { while (true) { } } watchdog_enable(100, true); start_program(${APP}); }`, saved([APP, bytes])); c.run(500 * MS); return c; };
  expect(run(imageOf(RUNS)).restarts).toBe(0); const hung = run(imageOf({ version: 3, pin: 15, percent: 0 })); expect(hung.restarts).toBe(1); expect(hung.handed).toBeNull();
  const c = chipFor(`int main() { start_program(${APP}); }`, saved([APP, imageOf(RUNS)])); c.run(5 * MS); c.cut(); expect(c.handed).toBeNull(); c.power(); c.run(5 * MS); expect(c.handed).toMatchObject({ version: 1 }); // what's in the flash lasts
});
