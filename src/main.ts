import '@fontsource/atkinson-hyperlegible/latin-400.css';
import '@fontsource/atkinson-hyperlegible/latin-700.css';
import '@fontsource/londrina-solid/latin-400.css';
import './style.css';
import { createStage } from './scene/stage';
import { createApp } from './ui/app';
import { createSound } from './ui/sound';

const NO_3D = "This needs 3D graphics, which this browser can't show. Try a current version of Chrome, Edge, Firefox or Safari.";

const canvas = document.querySelector<HTMLCanvasElement>('#mat')!;

function open() {
  const stage = createStage(canvas, matchMedia('(prefers-reduced-motion: reduce)').matches);
  const sound = createSound(), app = createApp(stage, sound), view = stage.mat;
  stage.go('mat');

  canvas.addEventListener('click', e => { const spot = view.pick(e.clientX, e.clientY); if (spot) app.tap(spot); });
  canvas.addEventListener('pointermove', e => { canvas.style.cursor = view.pick(e.clientX, e.clientY) ? 'pointer' : ''; });
  addEventListener('keydown', e => { if (e.key === 'Escape') app.escape(); });

  const soundButton = document.querySelector<HTMLButtonElement>('#sound')!;
  soundButton.addEventListener('click', () => {
    sound.on = !sound.on;
    soundButton.querySelector('span')!.textContent = sound.on ? 'Sound on' : 'Sound off';
    soundButton.classList.toggle('off', !sound.on);
  });

  const fit = () => {
    // on a phone the tray sits on top of the card, whatever height the card is
    document.documentElement.style.setProperty('--card', `${document.getElementById('dock')!.offsetHeight}px`);
    stage.frame(app.free());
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
  document.body.innerHTML = '<p id="no-3d"></p>';
  document.querySelector('#no-3d')!.textContent = NO_3D;
}
