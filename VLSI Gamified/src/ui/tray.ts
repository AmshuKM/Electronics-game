// The tray of tools along the bottom of the mat.
import type { Tool } from '../chip/drawing';
import type { Action, Game } from '../game/game';

const strip = (fill: string, marks = '') => `<rect x="5" y="16" width="48" height="18" rx="4" fill="${fill}"/>${marks}`;
const TOOLS: { tool: Tool; name: string; does: string; art: string }[] = [
  { tool: 'look', name: 'Look', does: 'Look at a square', art: '<circle cx="25" cy="22" r="13" fill="#fff"/><path d="M34.500 31.500 48 45" stroke-width="6"/>' },
  { tool: 'green', name: 'Green strip', does: 'Draw green strip', art: strip('#5f9e4c', '<path d="M15 25h.01M29 25h.01M43 25h.01" stroke-width="5"/>') },
  { tool: 'yellow', name: 'Yellow strip', does: 'Draw yellow strip', art: strip('#f0b93a', '<path d="m13 33 10-16m4 16 10-16m4 16 8-13" stroke-width="2"/>') },
  { tool: 'red', name: 'Red strip', does: 'Draw red strip', art: '<rect x="22" y="3" width="14" height="44" rx="4" fill="#d63f2b"/>' },
  { tool: 'blue', name: 'Blue wire', does: 'Draw blue wire', art: '<path d="M8 40V16a6 6 0 0 1 6-6h36" stroke="#17302f" stroke-width="13"/><path d="M8 40V16a6 6 0 0 1 6-6h36" stroke="#3f86bd" stroke-width="8"/>' },
  { tool: 'joint', name: 'Joint', does: 'Put in a joint', art: '<rect x="5" y="16" width="48" height="18" rx="4" fill="#3f86bd"/><circle cx="29" cy="25" r="11" fill="#d9a441"/>' },
  { tool: 'rub', name: 'Rub out', does: 'Rub out the top layer', art: '<path d="m12 32 20-22 16 14-15 17H20z" fill="#f3b7ab"/><path d="m21 22 16 14M8 45h42"/>' },
];

export function createTray(send: (a: Action) => void) {
  const tray = document.getElementById('tray')!, undo = document.getElementById('undo') as HTMLButtonElement;
  const tiles = TOOLS.map(({ tool, name, does, art }) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tile';
    b.setAttribute('aria-label', does);
    b.innerHTML = `<svg viewBox="0 0 58 50" aria-hidden="true" fill="none" stroke="#17302f" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${art}</svg>${name}`;
    b.addEventListener('click', () => send({ type: 'tool', tool }));
    return { tool, b };
  });
  tray.prepend(...tiles.map(t => t.b));
  undo.addEventListener('click', () => send({ type: 'undo' }));
  return {
    show(g: Game) {
      for (const { tool, b } of tiles) b.setAttribute('aria-pressed', String(tool === g.tool));
      undo.setAttribute('aria-disabled', String(!g.past.length));
    },
  };
}
