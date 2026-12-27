import '@fontsource/atkinson-hyperlegible/latin-400.css';
import '@fontsource/atkinson-hyperlegible/latin-700.css';
import '@fontsource/londrina-solid/latin-400.css';
import '../../src/style.css';
import './style.css';
import { openStore } from '../../src/save/store';
import { stageFor } from '../../src/scene/stage';
import { createSound, NOTES } from '../../src/ui/sound';
import type { ChipId } from './game/game';
import { emptySave, merge, parse } from './save/record';
import { createCityView, type CityView } from './scene/cityView';
import { createBenchView, type BenchView } from './scene/bench';
import { createApp, type SoundName } from './ui/app';

const NO_3D = "This needs 3D graphics, which this browser can't show. Try a current version of Chrome, Edge, Firefox or Safari.";

const canvas = document.querySelector<HTMLCanvasElement>('#mat')!;

/** Some browsers refuse even to be asked, for example with cookies blocked. */
function storage(): Storage | null {
  try { return localStorage; } catch { return null; }
}

/** The house's sounds, with a bell. Browsers refuse any sound until the page has been touched. */
function voice() {
  const sound = createSound<SoundName>({ ...NOTES, bell: [[1320, 0.5, 0.05, 'sine'], [1985, 0.35, 0.03, 'sine'], [1320, 0.5, 0.05, 'sine', 0.22], [1985, 0.35, 0.03, 'sine', 0.22]] });
  const { play } = sound;
  sound.play = e => { if (navigator.userActivation?.hasBeenActive !== false) play(e); };
  return sound;
}

function open() {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stage = stageFor<BenchView, ChipId, CityView>(canvas, calm, createBenchView(calm), createCityView(calm));
  const app = createApp(stage, voice(), openStore(storage(), { key: 'silent-city', empty: emptySave, parse, merge }));

  let finger: number | null = null; // only one draws at a time
  const touching = new Map<number, { x: number; y: number }>(); // two of them zoom instead
  /** Where the fingers are on average, and how far apart. */
  const held = () => {
    const all = [...touching.values()], x = all.reduce((sum, p) => sum + p.x, 0) / all.length, y = all.reduce((sum, p) => sum + p.y, 0) / all.length;
    return { at: { x, y }, apart: Math.max(1, Math.hypot(all[0]!.x - x, all[0]!.y - y)) };
  };
  canvas.addEventListener('click', e => app.click(e.clientX, e.clientY));
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch') touching.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touching.size > 1) { app.cancel(); finger = null; return; }
    if (e.button !== 0 || finger !== null) return;
    finger = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    app.down(e.clientX, e.clientY);
  });
  canvas.addEventListener('pointermove', e => {
    if (touching.size > 1 && touching.has(e.pointerId)) {
      const was = held();
      touching.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const is = held();
      return app.pinch(was.at, is.at, is.apart / was.apart);
    }
    if (finger !== null ? e.pointerId !== finger : e.pointerType === 'touch') return; // what's left of a pinch draws nothing
    app.move(e.clientX, e.clientY, e.pointerType === 'mouse');
    canvas.style.cursor = app.over(e.clientX, e.clientY) ? 'pointer' : '';
  });
  for (const end of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(end, e => { touching.delete(e.pointerId); if (e.pointerId === finger) { finger = null; app.up(); } });
  canvas.addEventListener('wheel', e => { // a trackpad's pinch arrives as Ctrl and the wheel too
    if (!e.ctrlKey) return;
    e.preventDefault();
    const at = { x: e.clientX, y: e.clientY };
    app.pinch(at, at, Math.exp(-Math.max(-25, Math.min(25, e.deltaY)) / 100));
  }, { passive: false });
  stage.onFrame(() => document.body.classList.toggle('moving', stage.moving));

  const root = document.documentElement.style;
  const fit = () => {
    root.setProperty('--card', `${document.getElementById('dock')!.getBoundingClientRect().height}px`); // on a phone the tray sits on top of the card, whatever height the card is
    const free = app.free();
    for (const side of ['x', 'y', 'width', 'height'] as const) root.setProperty(`--free-${side}`, `${free[side]}px`); // the zoom buttons sit inside it
    stage.frame(free);
  };
  addEventListener('resize', fit);
  fit();
  const watch = new ResizeObserver(fit);
  for (const id of ['top', 'dock', 'shelf']) watch.observe(document.getElementById(id)!);
}

try {
  open();
} catch (error) {
  console.error(error);
  document.body.innerHTML = '<p id="trouble"></p>';
  document.querySelector('#trouble')!.textContent = NO_3D;
}
