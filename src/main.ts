import './style.css';
import { play, start, type Action } from './game/game';
import { lamp } from './gadgets/lamp';
import { createMatView, type Spot } from './scene/matView';
import { emptyHands, pickUp, tapPart, tapPost, type Tap } from './ui/hands';
import { createPanel } from './ui/panel';
import { createTags } from './ui/tags';

const NO_3D = "This needs 3D graphics, which this browser can't show. Try a current version of Chrome, Edge, Firefox or Safari.";

const canvas = document.querySelector<HTMLCanvasElement>('#mat')!;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

function open() {
  const view = createMatView(canvas, calm);
  let game = start(lamp), hands = emptyHands, said: string | null = null;

  const send = (action: Action) => {
    game = play(game, action);
    said = null;
    hands = emptyHands;
    show();
  };
  const tap = (spot: Spot) => {
    if ('fuse' in spot) return game.board.fuse === 'popped' ? send({ type: 'reset-fuse' }) : undefined;
    const t: Tap = 'post' in spot ? tapPost(game, hands, spot.post) : tapPart(game, hands, spot.part);
    if (t.action) return send(t.action);
    hands = t.hands;
    said = t.say;
    show();
  };

  const panel = createPanel(send, part => {
    hands = part ? pickUp(hands, part) : emptyHands;
    said = null;
    show();
  });
  const tags = createTags(view, tap, send);

  function show() {
    view.show(game);
    panel.show(game, hands, said);
    tags.show(game, hands);
    document.documentElement.style.setProperty('--warmth', lamp.warmth(game).toFixed(3));
  }

  canvas.addEventListener('click', e => { const spot = view.pick(e.clientX, e.clientY); if (spot) tap(spot); });
  canvas.addEventListener('pointermove', e => { canvas.style.cursor = view.pick(e.clientX, e.clientY) ? 'pointer' : ''; });
  addEventListener('keydown', e => { if (e.key === 'Escape') { hands = emptyHands; said = null; show(); } });

  const fit = () => {
    // on a phone the tray sits on top of the card, whatever height the card is
    document.documentElement.style.setProperty('--card', `${document.getElementById('dock')!.offsetHeight}px`);
    view.frame(panel.free());
  };
  addEventListener('resize', fit);
  show();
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
