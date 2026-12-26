// The drawings under the program: the counter that makes fast pulses, what was said on the bus, the printer's paper, the plan of a state machine, and the stack. Each only shows when the program has a use for it.
import { STACK, type Chip } from '../chip/chip';
import type { Message } from '../chip/world';
import { wavesOf } from '../chip/world';
import { outputsOf, type Game, type Machine } from '../game/game';
import { stepsIn } from '../machines/chart';

const $ = (id: string) => document.getElementById(id)!;
const put = (el: Element, text: string) => { if (el.textContent !== text) el.textContent = text; };
const draw = (id: string, d: string) => { const el = $(id); if (el.getAttribute('d') !== d) el.setAttribute('d', d); };
export const hex = (n: number) => `0x${n.toString(16).toUpperCase().padStart(2, '0')}`;

const ROUNDS = 3, WIDE = 300, LOW = 84, TOP = 34, OFF = 118, ON = 98; // the counter's drawing: three times round, with the pin underneath
/** The counter as it climbs and starts again, its level, and what that makes the pin do. A level it never gets to is drawn above it. */
export function counterLines({ wrap, level }: { wrap: number; level: number }): { count: string; level: string; pin: string } {
  const round = WIDE / ROUNDS, part = Math.min(1, level / (wrap + 1)), y = level > wrap + 1 ? 14 : LOW - part * (LOW - TOP), each = Array.from({ length: ROUNDS }, (_, i) => i * round);
  return {
    count: each.map(x => `${x ? 'L' : 'M'}${x} ${LOW}L${x + round} ${TOP}`).join(''),
    level: `M0 ${Math.round(y)}H${WIDE}`,
    pin: `M0 ${part ? ON : OFF}${each.map(x => (part === 1 ? '' : part === 0 ? '' : `${x ? `V${ON}` : ''}H${Math.round(x + part * round)}V${OFF}H${x + round}`)).join('')}${part === 0 || part === 1 ? `H${WIDE}` : ''}`,
  };
}

/** What a message amounted to, in a few short pieces. */
export const piecesOf = ({ address, reads, answered, bytes }: Message): string[] => [hex(address), reads ? 'read' : 'write', answered ? 'answered' : 'nobody answered', ...bytes.map(hex)];
/** The two wires while it went by, the clock above the data. */
export function busLines(m: Message): { scl: string; sda: string } {
  const steps = wavesOf(m), each = WIDE / steps.length, line = (of: 'scl' | 'sda', high: number, low: number) => steps.reduce((d, s, i) => `${d}${i ? 'V' : 'M0 '}${s[of] ? high : low}H${((i + 1) * each).toFixed(1)}`, '');
  return { scl: line('scl', 4, 18), sda: line('sda', 26, 40) };
}

/** Who is holding what on the stack, the newest first, with the same thing over and over told only once. */
export function holding(calls: ReturnType<Chip['calls']>): string[] {
  const rows: { name: string; line: number; bytes: number; times: number }[] = [];
  for (const c of [...calls].reverse()) {
    const last = rows.at(-1);
    if (last?.name === c.name && last.line === c.line) last.times++; else rows.push({ ...c, times: 1 });
  }
  return rows.map(({ name, line, bytes, times }) => `${name}${times > 1 ? ` \u00d7 ${times}` : ''}, at line ${line}: ${bytes} bytes${times > 1 ? ' each' : ''}`);
}

type Plan = NonNullable<Machine['plan']>;
const SVG = 'http://www.w3.org/2000/svg', R = 37, MIDDLE = 66;
const shape = (tag: string, has: Record<string, string | number>, text = '') => {
  const el = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(has)) el.setAttribute(name, String(value));
  el.textContent = text;
  return el;
};
/** Three states in a row, with an arrow from each to the next, and one that comes back round underneath. */
function drawPlan({ states, arrows }: Plan): SVGElement[] {
  const x = (i: number) => 60 + i * 150, head = (tx: number, ty: number, a: number) => shape('path', { d: `M${tx} ${ty}l-11 -6v12z`, class: 'head', transform: `rotate(${a} ${tx} ${ty})` });
  return [
    ...arrows.flatMap(([from, to, when]) => (to > from
      ? [shape('path', { d: `M${x(from) + R} ${MIDDLE}H${x(to) - R - 8}` }), head(x(to) - R - 1, MIDDLE, 0), shape('text', { x: (x(from) + x(to)) / 2, y: 17 }, when)]
      : [shape('path', { d: `M${x(from)} ${MIDDLE + R}C${x(from) - 20} ${MIDDLE + R + 40} ${x(to) + 20} ${MIDDLE + R + 40} ${x(to) + 2} ${MIDDLE + R + 7}` }), head(x(to) - 1, MIDDLE + R + 1, -106), shape('text', { x: (x(from) + x(to)) / 2, y: MIDDLE + R + 16 }, when)])),
    ...states.map((_, i) => shape('circle', { cx: x(i), cy: MIDDLE, r: R })),
    ...states.map((name, i) => shape('text', { x: x(i), y: MIDDLE + 6, class: 'state' }, name)),
  ];
}

const NEWLINE = 10, SEEN = 6; // bytes of a message that there's room to show
/** A byte as a letter, if it is one. */
export const letterOf = (byte: number) => (byte === NEWLINE ? '\u21b5' : byte >= 32 && byte < 127 ? String.fromCharCode(byte) : '\u00b7');

/** What was heard, cut up into messages at each ~. The last one only counts once nothing more has come for a while. */
export function messagesIn({ heard, now }: Pick<Chip, 'heard' | 'now'>): { bytes: number[]; over: boolean }[] {
  const all: { bytes: number[]; over: boolean }[] = [];
  for (const { byte } of heard) {
    if (byte === 0x7e || !all.length) { if (all.length) all.at(-1)!.over = true; all.push({ bytes: [], over: false }); }
    all.at(-1)!.bytes.push(byte);
  }
  if (all.length && now - heard.at(-1)!.at > 5000) all.at(-1)!.over = true;
  return all;
}
/** Whether the check at the end of a message is what the rest of it adds up to. */
export function verdict(bytes: number[]): string {
  if (bytes.length < 3) return 'Most of it is missing.';
  const sum = bytes.slice(1, -1).reduce((a, b) => a + b, 0) & 0xff, says = bytes.at(-1)!;
  return `It adds up to ${hex(sum)}, and the check says ${hex(says)}.`;
}

const COLUMNS = 300, HIGH = 26, LEAST = 5; // the timeline's drawing, and the lowest a bar is, so that the shortest turn can still be seen
/** When a job had the chip. Each column is as tall as the part of that moment that the job was running for. */
export function turnsOf({ turns, now }: Pick<Chip, 'turns' | 'now'>, name: string, core: number, seconds: number): { bars: string; share: number } {
  const span = seconds * 1e6, from = now - span, each = span / COLUMNS, had = new Array<number>(COLUMNS).fill(0), mine = turns.filter(t => t.core === core);
  let all = 0;
  mine.forEach((t, i) => {
    const began = Math.max(from, t.at) - from, ended = (mine[i + 1]?.at ?? now) - from;
    if (t.name !== name || ended <= began) return;
    all += ended - began;
    for (let x = Math.floor(began / each); x < COLUMNS && x * each < ended; x++) had[x]! += Math.max(0, Math.min(ended, (x + 1) * each) - Math.max(began, x * each)) / each;
  });
  return { bars: had.map((part, x) => (part ? `M${x} ${HIGH}V${Math.round(HIGH - Math.max(LEAST, Math.min(1, part) * (HIGH - 2)))}h1V${HIGH}z` : '')).join(''), share: all / Math.min(span, now || 1) };
}

export function createFigures() {
  const letters = $('letters'), cells = $('cells'), chart = $('chart'), messageList = $('message-list'), flashList = $('flash-list');
  let messagesShown = '?', flashShown = '?', dots = -1; // ? is for not drawn yet
  /** The first place for bytes that the program has, and a mark wherever one of its numbers points into it. */
  function showLetters(chip: Chip) {
    const place = chip.bytes().sort((a, b) => b.values.length - a.values.length)[0], many = place?.values.length ?? 0;
    const marks = many > 1 ? chip.memory().filter(m => (m.type === 'int' || m.type === 'uint') && m.value >= 0 && m.value < many) : [];
    const says = !place ? 'There is nowhere for letters to wait.' : many === 1 ? `${place.name} has room for just one letter.` : `${place.name} has room for ${many} letters.${marks.map(m => ` ${m.name} is at ${m.value}.`).join('')}`;
    put($('letters-say'), says);
    letters.setAttribute('aria-label', says);
    while (cells.children.length > many) cells.lastElementChild!.remove();
    while (cells.children.length < many) cells.append(document.createElement('span'));
    place?.values.forEach((v, i) => {
      const cell = cells.children[i] as HTMLElement, at = marks.filter(m => m.value === i).map(m => m.name).join(' ');
      put(cell, v ? letterOf(v) : '');
      if ((cell.dataset.at ?? '') !== at) { cell.dataset.at = at; cell.classList.toggle('marked', !!at); }
    });
  }
  function showChart(g: Game) {
    const { drawn, total } = g.world.chart ?? { drawn: [], total: 0 };
    if (total === dots) return;
    dots = total;
    const from = 640 - drawn.length;
    chart.querySelector('path')!.setAttribute('d', drawn.map((v, i) => `${i ? 'L' : 'M'}${from + i} ${250 - Math.round(v * 0.95)}`).join(''));
    const steps = stepsIn(drawn);
    chart.setAttribute('aria-label', `The chart. ${!total ? 'Nothing has been drawn yet.' : Math.max(...drawn) - Math.min(...drawn) < 60 ? 'A line that hardly moves.' : steps ? `Waves, with ${steps === 1 ? 'a sudden step' : `${steps} sudden steps`} in them.` : 'Smooth waves, with no steps in them.'}`);
  }
  const row = (pieces: [string, string][], words: string) => {
    const el = document.createElement('li'), boxes = document.createElement('span'), says = document.createElement('small');
    boxes.append(...pieces.map(([text, kind]) => { const b = document.createElement('b'); b.textContent = text; b.className = kind; return b; }));
    says.textContent = words;
    el.append(boxes, says);
    return el;
  };
  function showMessages(g: Game) {
    const last = messagesIn(g.chip).slice(-3), key = last.map(m => `${m.bytes.join()} ${m.over}`).join('|');
    if (key === messagesShown) return;
    messagesShown = key;
    messageList.replaceChildren(...(last.length ? last.map(({ bytes, over }) => {
      const says = over && bytes[0] === 0x7e ? g.machine.message?.(bytes) : undefined, more = bytes.length - SEEN, extra = more > 0 ? `Then ${more} more, before the next ~.` : '';
      return row(bytes.slice(0, says ? undefined : SEEN).map(b => [hex(b), b === 0x7e ? 'start' : '']), says ?? (bytes[0] !== 0x7e ? 'Only noise so far.' : g.machine.adds && over ? verdict(bytes) : extra));
    }) : [row([], 'Nothing has been heard yet.')]));
  }
  function showFlash({ chip, loaded, machine }: Game) {
    const used = chip.flash(), names = new Map([...loaded.matchAll(/#define\s+(\w+)\s+(0x[\da-fA-F]+)/g)].map(m => [Number(m[2]), m[1]!])), says = used.map(s => machine.sector?.(s.bytes)), key = used.map((s, i) => `${s.at} ${s.erased} ${s.bytes.slice(0, 4).join()} ${says[i]}`).join('|');
    if (key === flashShown) return;
    flashShown = key;
    if (machine.sector) { flashList.replaceChildren(row([['0x0', 'start']], 'This program. It always goes first.'), ...used.map((s, i) => row([[names.get(s.at) ?? hex(s.at), 'start']], says[i]!))); return; }
    flashList.replaceChildren(...(used.length ? used.map(s => row([[names.get(s.at) ?? hex(s.at), 'start'], ...[...s.bytes.slice(0, 4)].map((b): [string, string] => [hex(b), b === 0xff ? 'blank' : ''])], `${s.erased ? `Rubbed out ${s.erased === 1 ? 'once' : `${s.erased} times`}` : 'Never rubbed out'}.${s.bytes.slice(0, 256).every(b => b === 0xff) ? ' It is blank.' : ''}`)) : [row([], 'Nothing has been saved yet.')]));
  }

  const jobList = $('job-list');
  function showJobs({ chip, running, machine }: Game) {
    const jobs = chip.jobs();
    put($('jobs-say'), jobs.length ? 'Who has had the chip, and when' : 'The program does one thing at a time. If you give it several jobs, this shows whose turn it is.');
    while (jobList.children.length > jobs.length) jobList.lastElementChild!.remove();
    while (jobList.children.length < jobs.length) {
      const row = document.createElement('li'), svg = shape('svg', { viewBox: `0 0 ${COLUMNS} ${HIGH}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
      svg.append(shape('path', {}));
      row.append(document.createElement('b'), document.createElement('span'), svg);
      jobList.append(row);
    }
    jobs.forEach(({ name, core, is, on, until }, i) => {
      const [who, says, svg] = jobList.children[i]!.children as unknown as [HTMLElement, HTMLElement, SVGElement], { bars, share } = turnsOf(chip, name === 'core 0' ? 'main' : name, core, machine.seconds), lock = on ? chip.holder(on) : null;
      const stuck = !!lock?.owner, holds = chip.jobs().flatMap(j => (j.on && chip.holder(j.on).owner === name ? [chip.holder(j.on).name] : []));
      put(who, name);
      // while it runs these change far too fast to read, except for a wait that lasts
      put(says, `${holds.length ? `has ${holds[0]}, ` : ''}${stuck ? `waiting for ${lock.name}` : running ? `running for ${share > 0 && share < 0.01 ? 'under 1' : Math.round(share * 100)}% of the time` : is === 'waiting' ? `waiting for ${lock!.name}` : is === 'asleep' ? `asleep for ${Math.max(0, (until - chip.now) / 1000).toFixed(1)} ms more` : is}`);
      says.className = stuck ? 'stuck' : '';
      const path = svg.firstElementChild!;
      if (path.getAttribute('d') !== bars) path.setAttribute('d', bars);
    });
  }

  const plan = $('plan'), stack = $('stack'), bar = $('stack-bar'), who = $('stack-calls');
  let planned: Plan | undefined, held = '';
  function showPlan(p: Plan, chip: Chip) {
    if (planned !== p) plan.querySelector('svg')!.replaceChildren(...drawPlan(p));
    planned = p;
    const at = chip.memory().find(m => m.name === p.variable)?.value ?? -1, now = p.states[at];
    plan.querySelectorAll('circle').forEach((c, i) => c.classList.toggle('on', i === at));
    const says = `The plan. ${p.arrows.map(([from, to, when]) => `From ${p.states[from]} to ${p.states[to]} when ${when}.`).join(' ')} ${now ? `The program is at ${now} now.` : "The program hasn't started yet."}`;
    if (plan.getAttribute('aria-label') !== says) plan.setAttribute('aria-label', says);
  }
  function showStack(chip: Chip) {
    const calls = chip.calls(), key = `${calls.map(c => `${c.name} ${c.line}`).join()} ${chip.stopped?.crashed}`;
    if (key === held) return;
    held = key;
    const used = calls.reduce((n, c) => n + c.bytes, 0);
    put($('stack-says'), `${chip.stopped?.crashed ? 'Crash report. The stack held' : 'The stack is holding'} ${used} of ${STACK} bytes.`);
    stack.classList.toggle('crashed', !!chip.stopped?.crashed);
    bar.replaceChildren(...calls.map(({ bytes }) => { const piece = document.createElement('span'); piece.style.width = `${(bytes / STACK) * 100}%`; return piece; }));
    who.replaceChildren(...holding(calls).map(text => { const row = document.createElement('li'); row.textContent = text; return row; }));
  }

  const counter = $('counter'), bus = $('bus'), printout = $('printout'), printed = $('printed'), said = [...$('said').children] as HTMLElement[];
  let last: Message | undefined, chip: Game['chip'] | null = null;

  function showBus(messages: Message[]) {
    const pair = [messages.at(-2), messages.at(-1)];
    if (last === messages.at(-1)) return;
    last = messages.at(-1);
    said.forEach((row, i) => {
      const m = pair[i];
      row.hidden = !m;
      if (!m) return;
      const pieces = piecesOf(m), [scl, sda] = row.querySelectorAll('path'), lines = busLines(m), words = row.querySelector('p')!;
      scl!.setAttribute('d', lines.scl);
      sda!.setAttribute('d', lines.sda);
      words.replaceChildren(...pieces.map((piece, k) => { const el = document.createElement('span'); el.textContent = piece; el.className = k === 2 ? (m.answered ? 'yes' : 'no') : ''; return el; }));
    });
    put($('bus-quiet'), last ? '' : 'Nothing has been said yet.');
    bus.setAttribute('aria-label', `The bus. ${pair.flatMap(m => (m ? [`${piecesOf(m).join(', ')}.`] : [])).join(' ') || 'Nothing has been said yet.'}`);
  }

  return {
    live(g: Game) {
      const pin = outputsOf(g.machine).flatMap(p => p.pins).find(p => g.chip.counter(p)), count = pin === undefined ? null : g.chip.counter(pin);
      counter.hidden = !/\bpwm_/.test(g.loaded) || (!g.machine.brief?.broken && g.machine.parts.some(p => ['needle', 'motor', 'crane'].includes(p.kind))); // these already show how much of the time their pin is on
      if (g.chip !== chip) { dots = -1; messagesShown = flashShown = '?'; chip = g.chip; last = undefined; said.forEach(row => { row.hidden = true; }); put($('bus-quiet'), 'Nothing has been said yet.'); }
      const { shows } = g.machine;
      letters.hidden = shows !== 'letters';
      chart.hidden = shows !== 'chart';
      $('messages').hidden = shows !== 'messages';
      $('flash').hidden = shows !== 'flash';
      $('jobs').hidden = shows !== 'jobs';
      if (shows === 'letters') showLetters(g.chip);
      if (shows === 'chart') showChart(g);
      if (shows === 'messages') showMessages(g);
      if (shows === 'flash') showFlash(g);
      if (shows === 'jobs') showJobs(g);
      plan.hidden = !g.machine.plan;
      stack.hidden = !g.machine.stack;
      if (g.machine.plan) showPlan(g.machine.plan, g.chip);
      if (g.machine.stack) showStack(g.chip);
      printout.hidden = !g.machine.parts.some(p => p.kind === 'printer');
      bus.hidden = !/\bi2c_/.test(g.loaded) || !printout.hidden; // there isn't room for both, and the paper says more
      if (!counter.hidden) {
        const { wrap, level, on } = count ?? { wrap: 0, level: 0, on: false }, lines = counterLines({ wrap, level: on ? level : 0 }), share = Math.round(Math.min(1, level / (wrap + 1)) * 100);
        const says = !count ? 'No pin has been given to the counter yet.' : !on ? "The counter isn't running." : `It counts from 0 to ${wrap}, and the level is ${level}. So pin ${pin} is on ${share === 100 ? 'all' : share === 0 ? 'none' : `for ${share}%`} of the time.`;
        put($('counter-says'), says);
        counter.setAttribute('aria-label', `The counter. ${says}`);
        draw('count-line', count && on ? lines.count : `M0 ${LOW}H${WIDE}`);
        draw('level-line', count ? lines.level : '');
        draw('pin-line', lines.pin);
        counter.classList.toggle('over', !!count && on && level > wrap + 1);
      }
      if (!bus.hidden && g.chip.messages.length) showBus(g.chip.messages);
      if (!printout.hidden) {
        const text = g.world.printer?.text(g.chip.now) ?? '', lines = text.split('\n').slice(shows === 'jobs' ? -5 : -7).join('\n') || 'Nothing on it yet.';
        if (printed.textContent !== lines) { printed.textContent = lines; printed.classList.toggle('blank', !text); }
      }
    },
  };
}
