// The program on its sheet of paper: typing on it, running it, and the boxes that show what's in the chip's memory.
import { isEdited, type Action, type Game } from '../game/game';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const INK = /(\/\/.*$|\/\*[^]*?(?:\*\/|$))|(#\s*\w+|\b(?:int|bool|void|const|if|else|while|for|break|continue|return)\b)|(\b(?:\d\w*|true|false|GPIO_OUT|GPIO_IN)\b)/gm;

/** One line of the program, coloured in. Typed text only ever goes in as text. */
function inkLine(text: string): HTMLElement {
  const row = document.createElement('span');
  let at = 0;
  for (const m of text.matchAll(INK)) {
    const piece = document.createElement('span');
    piece.className = m[1] ? 'note' : m[2] ? 'word' : 'value';
    piece.textContent = m[0];
    row.append(text.slice(at, m.index), piece);
    at = m.index + m[0].length;
  }
  row.append(`${text.slice(at)}\n`);
  return row;
}

export function createSheet(send: (a: Action) => void) {
  const code = $<HTMLTextAreaElement>('code'), ink = $('ink'), run = $('run'), load = $('load'), status = $('status'), memory = $('memory');
  let shown: string | null = null, marked = -1, wrong = -1, boxes = '', running = false;

  run.addEventListener('click', () => send({ type: running ? 'pause' : 'run' }));
  $('step').addEventListener('click', () => send({ type: 'step' }));
  load.addEventListener('click', () => send({ type: 'load' }));
  code.addEventListener('input', () => send({ type: 'write', sheet: code.value }));
  code.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.isComposing) return;
    const before = code.value.slice(0, code.selectionStart), indent = /[ \t]*/.exec(before.slice(before.lastIndexOf('\n') + 1))![0];
    e.preventDefault();
    // an old command, but the only one that keeps the browser's own undo working
    if (!document.execCommand('insertText', false, `\n${indent}`)) { code.setRangeText(`\n${indent}`, code.selectionStart, code.selectionEnd, 'end'); send({ type: 'write', sheet: code.value }); }
  });

  const put = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text; };
  function mark(was: number, now: number, name: string): number {
    if (was === now && ink.children[now - 1]?.classList.contains(name)) return now;
    ink.children[was - 1]?.classList.remove(name);
    ink.children[now - 1]?.classList.add(name);
    return now;
  }

  function show(g: Game) {
    if (code.value !== g.sheet) code.value = g.sheet; // setting it loses the cursor, so only when it has to
    if (g.sheet !== shown) {
      shown = g.sheet;
      ink.replaceChildren(...g.sheet.split('\n').map(inkLine));
    }
    wrong = mark(wrong, g.mistake?.line ?? -1, 'wrong');
    running = g.running;
    put($('echo'), g.say); // on a phone the card may be out of sight
    put(run, running ? 'Pause' : 'Run');
    put(load, isEdited(g) ? 'Load' : 'Restart');
    load.classList.toggle('waiting', isEdited(g));
    live(g);
    if (!g.running && !isEdited(g) && marked > 0 && document.activeElement !== code) ink.children[marked - 1]?.scrollIntoView({ block: 'nearest' });
  }

  /** What changes as the chip runs. */
  function live(g: Game) {
    const { chip } = g, line = isEdited(g) ? -1 : chip.line ?? -1; // its lines aren't these lines any more
    marked = mark(marked, line, 'now');
    put(status, isEdited(g) ? "You've changed the sheet. The chip still has the old program."
      : chip.stopped ? (chip.stopped.crashed ? 'The chip has crashed.' : 'The program has finished.')
      : g.running ? 'Running.' : `Paused. Line ${chip.line} is next.`);

    const now = chip.memory(), names = now.map(m => m.name).join();
    if (names !== boxes) {
      boxes = names;
      memory.replaceChildren(...now.map(({ name }) => {
        const box = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
        dt.textContent = name;
        box.append(dt, dd);
        return box;
      }));
    }
    now.forEach(({ type, value }, i) => put(memory.children[i]!.lastElementChild as HTMLElement, type === 'bool' ? String(value !== 0) : String(value)));
  }

  return { show, live };
}
