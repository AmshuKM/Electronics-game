import '@fontsource/atkinson-hyperlegible/latin-400.css';
import '@fontsource/atkinson-hyperlegible/latin-700.css';
import '@fontsource/londrina-solid/latin-400.css';
import './style.css';
import './ui/guide.css';
import { openStore } from './save/store';
import { createStage, type Stage } from './scene/stage';
import { createApp } from './ui/app';
import { createSound } from './ui/sound';

const BROKEN = 'Something went wrong while opening the game. Reload the page to try again.';
const NO_3D = "This needs 3D graphics, which this browser can't show. Try a current version of Chrome, Edge, Firefox or Safari.";

const canvas = document.querySelector<HTMLCanvasElement>('#mat')!;

/** Some browsers refuse even to be asked, for example with cookies blocked. */
function storage(): Storage | null {
  try { return localStorage; } catch { return null; }
}

function open(stage: Stage) {
  const app = createApp(stage, createSound(), openStore(storage()));

  canvas.addEventListener('click', e => app.click(e.clientX, e.clientY));
  canvas.addEventListener('pointermove', e => { canvas.style.cursor = app.over(e.clientX, e.clientY) ? 'pointer' : ''; });
  addEventListener('keydown', e => { if (e.key === 'Escape') app.escape(); });
  stage.onFrame(() => document.body.classList.toggle('moving', stage.moving));

  const fit = () => {
    // on a phone the tray sits on top of the card, whatever height the card is
    document.documentElement.style.setProperty('--card', `${document.getElementById('dock')!.offsetHeight}px`);
    const free = app.free();
    for (const [name, size] of Object.entries(free)) document.documentElement.style.setProperty(`--free-${name}`, `${size}px`); // the back of the mat goes here too
    stage.frame(free);
  };
  addEventListener('resize', fit);
  fit();
  const watch = new ResizeObserver(fit);
  for (const id of ['top', 'dock', 'shelf']) watch.observe(document.getElementById(id)!);
}

let trouble = NO_3D;
try {
  const stage = createStage(canvas, matchMedia('(prefers-reduced-motion: reduce)').matches);
  trouble = BROKEN;
  open(stage);
} catch (error) {
  console.error(error);
  document.body.innerHTML = '<p id="trouble"></p>';
  document.querySelector('#trouble')!.textContent = trouble;
}
