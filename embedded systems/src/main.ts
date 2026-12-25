import '@fontsource/atkinson-hyperlegible/latin-400.css';
import '@fontsource/atkinson-hyperlegible/latin-700.css';
import '@fontsource/londrina-solid/latin-400.css';
import '../../src/style.css';
import './style.css';
import { openStore } from '../../src/save/store';
import { stageFor } from '../../src/scene/stage';
import { createSound, NOTES } from '../../src/ui/sound';
import type { MachineId } from './game/game';
import { emptySave, merge, parse } from './save/record';
import { createBenchView, type BenchView } from './scene/benchView';
import { createTowerView } from './scene/towerView';
import { createApp, type SoundName } from './ui/app';

const NO_3D = "This needs 3D graphics, which this browser can't show. Try a current version of Chrome, Edge, Firefox or Safari.";

const canvas = document.querySelector<HTMLCanvasElement>('#mat')!;

/** Some browsers refuse even to be asked, for example with cookies blocked. */
function storage(): Storage | null {
  try { return localStorage; } catch { return null; }
}

/** The house's sounds, with a bell and a foghorn. Browsers refuse any sound until the page has been touched. */
function voice() {
  const sound = createSound<SoundName>({
    ...NOTES,
    bell: [[1320, 0.5, 0.05, 'sine'], [1985, 0.35, 0.03, 'sine'], [2640, 0.2, 0.015, 'sine']],
    horn: [[98, 0.42, 0.07, 'sawtooth'], [147, 0.42, 0.035, 'sawtooth'], [49, 0.42, 0.08, 'sine']],
  });
  const { play } = sound;
  sound.play = e => { if (navigator.userActivation?.hasBeenActive !== false) play(e); };
  return sound;
}

function open() {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stage = stageFor<BenchView, MachineId, ReturnType<typeof createTowerView>>(canvas, calm, createBenchView(calm), createTowerView(calm));
  const app = createApp(stage, voice(), openStore(storage(), { key: 'sleeping-lighthouse', empty: emptySave, parse, merge }));

  canvas.addEventListener('click', e => app.click(e.clientX, e.clientY));
  canvas.addEventListener('pointerdown', e => { if (e.button === 0) { canvas.setPointerCapture(e.pointerId); app.down(e.clientX, e.clientY); } });
  for (const end of ['pointerup', 'pointercancel']) canvas.addEventListener(end, app.up);
  canvas.addEventListener('pointermove', e => { canvas.style.cursor = app.over(e.clientX, e.clientY) ? 'pointer' : ''; });
  stage.onFrame(() => document.body.classList.toggle('moving', stage.moving));

  let last = performance.now();
  const tick = (now: number) => {
    requestAnimationFrame(tick);
    app.tick((now - last) / 1000);
    last = now;
  };
  requestAnimationFrame(tick);

  const root = document.documentElement.style;
  const fit = () => {
    const dock = document.getElementById('dock')!.getBoundingClientRect();
    root.setProperty('--card', `${dock.height}px`); // on a phone the strip sits on top of the card, whatever height the card is
    root.setProperty('--dock-left', `${dock.left}px`);
    stage.frame(app.free());
  };
  addEventListener('resize', fit);
  fit();
  const watch = new ResizeObserver(fit);
  for (const id of ['top', 'dock', 'strip']) watch.observe(document.getElementById(id)!);
}

try {
  open();
} catch (error) {
  console.error(error);
  document.body.innerHTML = '<p id="no-3d"></p>';
  document.querySelector('#no-3d')!.textContent = NO_3D;
}
