// The program on its sheet of paper: typing on it, running it, and the boxes that show what's in the chip's memory.
import { isEdited, isTrying, type Action, type Game } from '../game/game';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const GUTTER = 40; // pixels: where the line numbers are
const SHOWN = 16; // bits of the register: none of these machines uses a pin above 15
const INK = /(\/\/.*$|\/\*[^]*?(?:\*\/|$))|(#\s*\w+|\b(?:int|bool|uint|uint8_t|uint16_t|uint32_t|void|const|volatile|if|else|while|for|break|continue|return)\b)|("(?:[^"\\\n]|\\.)*"|\b(?:\d\w*|true|false|GPIO_\w+|uart[01]|i2c[01])\b)/gm;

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

/** What's on one line of the program that the chip has. */
export const lineOf = (g: Game, line: number) => g.loaded.split('\n')[line - 1]?.trim() ?? '';

export function createSheet(send: (a: Action) => void) {
  const code = $<HTMLTextAreaElement>('code'), ink = $('ink'), run = $('run'), load = $('load'), status = $('status'), memory = $('memory'), register = $('register'), manual = $<HTMLDetailsElement>('manual'), stopAt = $('stop'), told = $('told'), where = $('where');
  let shown: string | null = null, marked = -1, wrong = -1, boxes = '', running = false, page = '', bits = -1, canStop = false, stops: ReadonlySet<number> = new Set();
  const cells = Array.from({ length: SHOWN }, (_, i) => { const cell = document.createElement('span'); cell.dataset.pin = String(SHOWN - 1 - i); return cell; });
  $('bits').append(...cells);

  run.addEventListener('click', () => send({ type: running ? 'pause' : 'run' }));
  $('step').addEventListener('click', () => send({ type: 'step' }));
  load.addEventListener('click', () => send({ type: 'load' }));
  const cursor = () => code.value.slice(0, code.selectionStart).split('\n').length;
  stopAt.addEventListener('click', () => send({ type: 'stop at', line: cursor() }));
  code.addEventListener('click', e => { if (canStop && e.offsetX < GUTTER) send({ type: 'stop at', line: cursor() }); });
  // a screen reader can't see the numbers down the side, so it's told which line the cursor is on
  for (const e of ['focus', 'keyup', 'click']) code.addEventListener(e, () => put(where, `Line ${cursor()}`));
  code.addEventListener('blur', () => put(where, ''));
  code.addEventListener('input', () => send({ type: 'write', sheet: code.value }));
  code.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.isComposing) return;
    const before = code.value.slice(0, code.selectionStart), indent = /[ \t]*/.exec(before.slice(before.lastIndexOf('\n') + 1))![0];
    e.preventDefault();
    // an old command, but the only one that keeps the browser's own undo working
    if (!document.execCommand('insertText', false, `\n${indent}`)) { code.setRangeText(`\n${indent}`, code.selectionStart, code.selectionEnd, 'end'); send({ type: 'write', sheet: code.value }); }
  });

  manual.addEventListener('toggle', () => { if (!running) ink.children[marked - 1]?.scrollIntoView({ block: 'nearest' }); }); // it takes room from the program

  const put = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text; };
  function mark(was: number, now: number, name: string): number {
    if (was === now && ink.children[now - 1]?.classList.contains(name)) return now;
    ink.children[was - 1]?.classList.remove(name);
    ink.children[now - 1]?.classList.add(name);
    return now;
  }

  function show(g: Game) {
    if (page !== g.machine.id) open(g);
    register.hidden = !/\bsio_hw\b/.test(g.loaded);
    canStop = !!g.machine.canStop;
    stopAt.hidden = !canStop;
    $('sheet-bar').classList.toggle('four', canStop);
    if (code.value !== g.sheet) { code.value = g.sheet; code.setSelectionRange(0, 0); } // setting it loses the cursor, so only when it has to
    if (g.sheet !== shown) {
      shown = g.sheet;
      ink.replaceChildren(...g.sheet.split('\n').map(inkLine));
      stops = new Set();
    }
    if (stops !== g.stops || isEdited(g)) {
      stops = isEdited(g) ? new Set() : g.stops; // its lines aren't these lines any more
      [...ink.children].forEach((row, i) => row.classList.toggle('stop', stops.has(i + 1)));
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

  /** The page of the chip's manual for this machine, folded away until it's wanted. */
  function open({ machine: { id, manual: about } }: Game) {
    page = id;
    manual.hidden = !about;
    manual.open = false;
    if (!about) return;
    $('manual-about').textContent = about.about;
    $('manual-entries').replaceChildren(...about.entries.flatMap(([name, does]) => {
      const dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = name;
      dd.textContent = does;
      return [dt, dd];
    }));
  }

  /** What changes as the chip runs. */
  function live(g: Game) {
    const { chip } = g, line = isEdited(g) ? -1 : chip.line ?? -1; // its lines aren't these lines any more
    marked = mark(marked, line, 'now');
    put(status, isTrying(g) ? 'The chip is trying one part alone. Your sheet is just as you left it.'
      : isEdited(g) ? "You've changed the sheet. The chip still has the old program."
      : !chip.powered ? 'There is no power.'
      : chip.handed ? `The chip is running version ${chip.handed.version} now. This program is over.`
      : chip.stopped ? (chip.stopped.crashed ? 'The chip has crashed.' : 'The program has finished.')
      : (g.running ? 'Running.' : `Paused. Line ${chip.line} is next.`) + (chip.restarts ? ` The watchdog has restarted it ${chip.restarts === 1 ? 'once' : `${chip.restarts} times`}.` : ''));

    if (!register.hidden && chip.outs !== bits) {
      bits = chip.outs;
      cells.forEach((cell, i) => { const on = (bits >> (SHOWN - 1 - i)) & 1; put(cell, String(on)); cell.classList.toggle('one', on === 1); });
      const ones = cells.flatMap(cell => (cell.classList.contains('one') ? [cell.dataset.pin!] : []));
      register.setAttribute('aria-label', `The register gpio_out. ${ones.length ? `There is a 1 for pin ${ones.join(', ')}` : 'Every bit is 0'}.`);
    }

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
    now.forEach(({ shows }, i) => put(memory.children[i]!.lastElementChild as HTMLElement, shows));
  }

  /** The line that's marked, in words, for a screen reader. */
  function tell(g: Game) {
    put(told, isEdited(g) ? status.textContent! : g.running || marked < 1 ? '' : `Next is line ${marked}: ${lineOf(g, marked)}`);
  }

  return { show, live, tell };
}
