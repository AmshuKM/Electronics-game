import '@fontsource/atkinson-hyperlegible/latin-400.css';
import '@fontsource/atkinson-hyperlegible/latin-700.css';
import '@fontsource/londrina-solid/latin-400.css';
import './style.css';
import './ui/guide.css';
import { openStore } from './save/store';
import { ADDRESSES, roomCalled, type Room } from './rooms/rooms';
import { createStage, type HouseStage } from './scene/stage';
import { createApp } from './ui/app';
import { createSound } from './ui/sound';

const BROKEN = 'Something went wrong while opening the game. Reload the page to try again.';
const NO_3D = "This needs 3D graphics, which this browser can't show. Try a current version of Chrome, Edge, Firefox or Safari.";

const UNFOLDED = 84; // pixels. How tall the graph paper is on a phone, as in strip.css
const canvas = document.querySelector<HTMLCanvasElement>('#mat')!;

/** Some browsers refuse even to be asked, for example with cookies blocked. */
function storage(): Storage | null {
  try { return localStorage; } catch { return null; }
}

function open(stage: HouseStage, room: Room, missing?: string) {
  const app = createApp(stage, createSound(), openStore(storage()), Date.now, room, roomCalled, missing);

  canvas.addEventListener('click', e => app.click(e.clientX, e.clientY));
  canvas.addEventListener('pointermove', e => { canvas.style.cursor = app.over(e.clientX, e.clientY) ? 'pointer' : ''; });
  canvas.addEventListener('pointerdown', e => { if (!e.button) app.down(e.clientX, e.clientY); });
  for (const end of ['pointerup', 'pointercancel']) addEventListener(end, app.up);
  addEventListener('keydown', e => { if (e.key === 'Escape') app.escape(); });
  let last = performance.now();
  requestAnimationFrame(function tick(now) { requestAnimationFrame(tick); app.tick(Math.max(0, now - last) / 1000); last = now; }); // the first frame can have begun before this line
  stage.onFrame(() => document.body.classList.toggle('moving', stage.moving));

  const fit = () => {
    // on a phone the tray sits on top of the card, whatever height the card is
    document.documentElement.style.setProperty('--card', `${document.getElementById('dock')!.offsetHeight}px`);
    const strip = document.getElementById('strip'), tall = innerWidth <= 820 && innerWidth <= innerHeight; // a phone held upright
    if (strip && !strip.hidden) { const { width, height } = app.free(); document.body.classList.toggle('folded', tall && height + strip.offsetHeight - UNFOLDED < Math.min(width * 0.8, 320)); } // the paper gives up its room before the mat does
    const free = app.free();
    for (const [name, size] of Object.entries(free)) document.documentElement.style.setProperty(`--free-${name}`, `${size}px`); // the back of the mat goes here too
    stage.frame(free);
  };
  addEventListener('resize', fit);
  fit();
  const watch = new ResizeObserver(fit);
  for (const id of ['top', 'dock', 'shelf']) watch.observe(document.getElementById(id)!);
}

/** Its own function, and not the file's last lines, since a room that's fetched here can't run until this file has finished. */
async function begin() {
  let trouble = BROKEN;
  try {
    const saved = openStore(storage()).load(), last = saved === 'newer' ? 'living' : saved.room;
    let missing: string | undefined;
    const room = await (ADDRESSES[location.hash]?.() ?? roomCalled(last).catch(error => { console.error(error); missing = last; return roomCalled('living'); })); // the living room is always here
    trouble = NO_3D;
    const stage = createStage(canvas, matchMedia('(prefers-reduced-motion: reduce)').matches, room);
    trouble = BROKEN;
    open(stage, room, missing);
    addEventListener('hashchange', () => { if (location.hash in ADDRESSES) location.reload(); });
  } catch (error) {
    console.error(error);
    document.body.innerHTML = '<p id="trouble"></p>';
    document.querySelector('#trouble')!.textContent = trouble;
  }
}
void begin();
