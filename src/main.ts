import './style.css';
import { play, start } from './game/game';
import { lamp } from './gadgets/lamp';
import { createMatView } from './scene/matView';

const canvas = document.querySelector<HTMLCanvasElement>('#mat')!;
const view = createMatView(canvas, matchMedia('(prefers-reduced-motion: reduce)').matches);
let game = start(lamp);

const fit = () => view.frame({ x: 0, y: 0, width: innerWidth, height: innerHeight });
addEventListener('resize', fit);
fit();
view.show(game);

// Temporary, until the controls exist: tapping a switch presses it.
canvas.addEventListener('click', e => {
  const spot = view.pick(e.clientX, e.clientY);
  if (spot && 'part' in spot) view.show((game = play(game, { type: 'press', id: spot.part })));
});
