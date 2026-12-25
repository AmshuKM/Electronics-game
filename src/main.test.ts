// @vitest-environment happy-dom
import { beforeEach, expect, test, vi } from 'vitest';
import page from '../index.html?raw';

const fail = { stage: false, app: false };
vi.mock('./scene/stage', () => ({ createStage: () => { if (fail.stage) throw new Error('no WebGL'); return { onFrame() {}, frame() {}, moving: false }; } }));
vi.mock('./ui/app', () => ({ createApp: () => { if (fail.app) throw new Error('a bug of ours'); return { free: () => ({}) }; } }));

const open = async (what: Partial<typeof fail>) => {
  Object.assign(fail, { stage: false, app: false }, what);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  await import('./main');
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
