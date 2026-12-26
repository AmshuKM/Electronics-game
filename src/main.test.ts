// @vitest-environment happy-dom
import { beforeEach, expect, test, vi } from 'vitest';
import page from '../index.html?raw';

const fail = { stage: false, app: false };
vi.mock('./scene/stage', () => ({ createStage: () => { if (fail.stage) throw new Error('no WebGL'); return { onFrame() {}, frame() {}, moving: false }; } }));
const opened: string[] = [], fetched = { tryout: 0 };
vi.mock('./ui/app', () => ({ createApp: (_: unknown, __: unknown, ___: unknown, ____: unknown, room: { id: string }) => { if (fail.app) throw new Error('a bug of ours'); opened.push(room.id); return { free: () => ({}), tick() {}, up() {}, down() {} }; } }));
vi.mock('./rooms/tryout', () => { fetched.tryout++; return { tryOutRoom: { id: 'try' } }; });

const open = async (what: Partial<typeof fail>) => {
  Object.assign(fail, { stage: false, app: false }, what);
  opened.length = 0;
  vi.spyOn(console, 'error').mockImplementation(() => {});
  await import('./main');
  await vi.waitFor(() => { if (!opened.length && !document.getElementById('trouble')) throw new Error('still opening'); });
  return document.body.textContent!;
};
beforeEach(() => {
  vi.resetModules();
  document.body.innerHTML = page.slice(page.indexOf('<body>') + 6, page.indexOf('</body>')).replace(/<script.*<\/script>/, '');
});

test('missing 3D is only blamed when 3D is what failed', async () => {
  expect(await open({ stage: true })).toContain('needs 3D graphics');
});
test('any other fault while opening is owned up to', async () => {
  const text = await open({ app: true });
  expect(text).toContain('Something went wrong'); expect(text).not.toContain('3D');
});
test('an ordinary address opens the living room, and never fetches the try-out mat', async () => { location.hash = ''; await open({}); expect(opened).toEqual(['living']); expect(fetched.tryout).toBe(0); });
test('the try-out mat opens at its own address', async () => { location.hash = '#try'; await open({}); expect(opened).toEqual(['try']); expect(fetched.tryout).toBe(1); location.hash = ''; });
