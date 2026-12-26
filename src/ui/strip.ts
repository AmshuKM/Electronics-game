// The meter along the top of a mat with rails, with its strip of graph paper, and the two buttons that work the mat's clock.
import './strip.css';
import { paperShows, type Bench, type Shows } from '../bench/bench';
import type { PostId } from '../mat/board';
import type { Mark, Sheet } from '../bench/paper';
import { inVolts, showVolts } from '../game/game';
import { button } from './panel';

export type Strip = ReturnType<typeof createStrip>;
export interface StripDoes { pause(is: boolean): void; speed(to: number): void }

const INK = '#17302f', PEN = '#c93826', BLUE = '#2a5fa8', FAINT = '#17302f24', STEPS = 400;
const CLOSE = 0.5; // volts. With two lines that stay this near each other, the paper closes in on them
const SPEEDS = new Map([[1, 'real time'], [60, '60x faster'], [0.1, '10x slower'], [0.001, '1000x slower']]); // a plain x, since the lettering has no proper times sign
const EVERY = 0.12; // seconds between changes to the number, so it can be read
const STRUGGLES = 0.92, COPES = 0.98; // of the speed asked for

/** "7.0 seconds", "4.2 thousandths of a second" and "4.2 ms" */
const spell = (s: number, wide: number) => (wide >= 1 ? `${s.toFixed(wide > 100 ? 0 : 1)} seconds` : `${(s * 1000).toFixed(wide >= 0.1 ? 0 : 2)} thousandths of a second`);
const brief = (s: number, wide: number) => (wide >= 1 ? `${s.toFixed(wide > 100 ? 0 : 1)} s` : `${(s * 1000).toFixed(wide >= 0.1 ? 0 : 1)} ms`);
/** A round number of these to a grid line. */
const round = (n: number) => { const ten = 10 ** Math.floor(Math.log10(n)), by = n / ten; return ten * (by < 1.5 ? 1 : by < 3.5 ? 2 : by < 7.5 ? 5 : 10); };

export function createStrip({ pause, speed }: StripDoes) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.createElement('section'), paper = document.createElement('div'), canvas = document.createElement('canvas'), reads = document.createElement('output'), along = document.createElement('input'), told = document.createElement('p');
  root.id = 'strip';
  root.setAttribute('aria-label', 'Meter and clock');
  paper.className = 'paper';
  canvas.setAttribute('aria-hidden', 'true');
  reads.id = 'reads';
  const first = document.createElement('span'), other = document.createElement('span');
  other.className = 'blue';
  reads.append(first, other);
  reads.setAttribute('aria-live', 'off'); // it changes all the time. It's read out when someone asks
  Object.assign(along, { type: 'range', id: 'along', min: '0', max: String(STEPS), step: '1', value: String(STEPS) });
  along.setAttribute('aria-label', 'Read back along the paper');
  told.className = 'unseen';
  told.setAttribute('role', 'status');
  const stop = button('', 'chip clock', () => pause(!paused)), pace = button('', 'chip clock', () => { const all = speeds, i = all.indexOf(now); speed(all[(i + 1) % all.length]!); });
  stop.id = 'pause'; pace.id = 'speed';
  paper.append(canvas, reads, along);
  root.append(paper, stop, pace, told);
  document.getElementById('top')!.append(root);
  root.hidden = true;

  let paused = false, now = 1, speeds = [1], since = 1, drawn = 1, back: number | null = null, bench: Bench | null = null, struggling = false; // back: the moment being read back
  const wide = () => paperShows(now);
  const sheet = () => bench!.paper.sheet(wide(), calm), both = () => !!bench?.game.leads.blue && !!bench.game.leads.black && !!bench.game.leads.red;
  const aloud = (at: { volts: number; average: boolean }) => { const { text, unit } = inVolts(at.volts, bench!.game.gadget.fine); return `${text} ${unit}${at.average ? ' on average' : ''}`; };
  /** From the bottom of the paper to the top, in volts. near: it has closed in on two lines. */
  function scale(s: Sheet, t: Sheet | null, most: number): { low: number; high: number; near: boolean } {
    const all = t ? [...s.marks, ...t.marks] : [], least = Math.min(...all.map(m => m.low)), top = Math.max(...all.map(m => m.high));
    if (t && s.marks.length && t.marks.length && top - least <= CLOSE) return { low: Math.floor((least - 0.015) * 10) / 10, high: Math.ceil((top + 0.015) * 10) / 10, near: true };
    return { low: Math.min(0, s.low, t?.low ?? 0), high: Math.max(most, s.high, t?.high ?? 0), near: false };
  }
  function readBack() {
    if (!bench) return;
    const { from, to } = sheet();
    back = from + ((to - from) * Number(along.value)) / STEPS;
    const at = bench.paper.at(back);
    const too = both() ? bench.second.at(back) : null;
    along.setAttribute('aria-valuetext', at ? `${too ? `Red ${aloud(at)}, blue ${aloud(too)},` : aloud(at)} at ${spell(back, wide())}` : 'Nothing drawn here');
    refresh(true);
  }
  along.addEventListener('input', readBack);
  along.addEventListener('focus', () => { if (!bench || !along.matches(':focus-visible')) return; const { from, to } = sheet(); along.value = String(Math.min(STEPS, Math.floor(((bench.paper.seconds - from) / (to - from)) * STEPS))); readBack(); }); // from the end of the line, not from the empty paper after it
  const release = () => { back = null; along.value = String(STEPS); refresh(true); };
  along.addEventListener('blur', release);
  along.addEventListener('pointerup', () => setTimeout(() => { if (!along.matches(':focus-visible')) release(); }, 2500)); // long enough to read what a finger was covering
  along.addEventListener('pointerdown', e => { const { x, width } = along.getBoundingClientRect(); along.value = String(Math.round(((e.clientX - x) / width) * STEPS)); readBack(); });

  function draw() {
    const { clientWidth: w, clientHeight: h } = canvas, dense = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dense) || canvas.height !== Math.round(h * dense)) { canvas.width = Math.round(w * dense); canvas.height = Math.round(h * dense); }
    const g = canvas.getContext('2d');
    if (!g || !bench) return;
    const s = sheet(), t = both() ? bench.second.sheet(wide(), calm) : null, { game } = bench, { fine } = game.gadget, pack = game.board.placed.find(p => p.part.kind === 'pack')?.part, most = pack?.kind === 'pack' ? pack.volts : 6, lines = (game.gadget.dotted?.({ ...game, reading: bench.speed < 1 ? bench.now : bench.steady }) ?? []).filter(l => l.volts > 0), { low, high, near } = scale(s, t, most), folded = h < 60, foot = folded ? 5 : 17, pad = 6;
    const x = (t: number) => ((t - s.from) / (s.to - s.from)) * w, y = (v: number) => h - foot - ((v - low) / (high - low)) * (h - foot - pad);
    g.setTransform(dense, 0, 0, dense, 0, 0);
    g.clearRect(0, 0, w, h);
    g.lineWidth = 1;
    g.strokeStyle = FAINT;
    g.fillStyle = '#17302fb0';
    g.font = '13px "Atkinson Hyperlegible", system-ui, sans-serif';
    g.textAlign = 'center';
    const step = round((s.to - s.from) / 4), up = round((high - low) / 5);
    g.beginPath();
    for (let t = Math.ceil(s.from / step) * step; t <= s.to; t += step) { g.moveTo(x(t), 0); g.lineTo(x(t), h); if (!folded && x(t) > 14 && x(t) < w - 74) g.fillText(brief(t, s.to - s.from).replace('.0', ''), x(t), h - 4); }
    for (let v = Math.ceil(low / up) * up; v <= high + 1e-9; v += up) { g.moveTo(0, y(v)); g.lineTo(w, y(v)); }
    g.stroke();
    if (fine) { // how high and how low the paper goes
      const edge = (v: number) => `${Number(v.toFixed(near ? 1 : 0))} V`;
      g.textAlign = 'left'; g.font = '12px "Atkinson Hyperlegible", system-ui, sans-serif';
      g.fillText(edge(high), 4, 11); g.fillText(edge(low), 4, h - foot - 2);
    }
    if (low < -0.05) { g.strokeStyle = '#17302f70'; g.beginPath(); g.moveTo(0, y(0)); g.lineTo(w, y(0)); g.stroke(); }
    if (game.leads.red && game.leads.black) {
      g.strokeStyle = INK; g.fillStyle = INK; g.lineWidth = 2.2; g.setLineDash([2, 4.5]); g.lineCap = 'round'; g.textAlign = 'left';
      for (const l of near ? lines.filter(l => l.volts > low && l.volts < high) : lines) { g.beginPath(); g.moveTo(4, y(l.volts)); g.lineTo(w, y(l.volts)); g.stroke(); if (!folded) g.fillText(`${showVolts(l.volts)} V: ${l.says}`, 7, y(l.volts) - 5 > 11 ? y(l.volts) - 5 : y(l.volts) + 14); }
      g.setLineDash([]);
      g.lineJoin = 'round';
      const dot = (volts: number, end: Mark | undefined, colour: string) => { g.fillStyle = colour; g.beginPath(); g.arc(Math.min(w - 5, end ? x(end.to) : 5), y(Math.max(low, Math.min(high, volts))), 5, 0, 7); g.fill(); };
      // a wide stretch with ups and downs was drawn while the clock went faster. How they went isn't known any more, so it's a band from the lowest to the highest
      const band = (m: Mark) => x(m.to) - x(m.from) > 3 && y(m.low) - y(m.high) > 1;
      const trace = (marks: Mark[], colour: string) => {
        g.strokeStyle = colour; g.fillStyle = `${colour}38`; g.lineWidth = 2.6;
        for (const m of marks) if (band(m)) g.fillRect(x(m.from), y(m.high), x(m.to) - x(m.from), y(m.low) - y(m.high));
        g.beginPath();
        marks.forEach((m, i) => { if (!i) g.moveTo(Math.max(0, x(m.from)), y(m.last)); if (band(m)) { g.moveTo(x(m.to), y(m.last)); return; } if (y(m.low) - y(m.high) > 1) { g.lineTo(x(m.to), y(m.high)); g.lineTo(x(m.to), y(m.low)); } g.lineTo(x(m.to), y(m.last)); });
        g.stroke();
      };
      const { red, black, blue } = game.leads, volts = (meter: Shows, at: PostId) => (meter.average && /V$/.test(meter.unit) ? Number(meter.text) / (meter.unit === 'mV' ? 1000 : 1) : bench!.now?.volts(at, black!) ?? 0), second = bench.blue();
      trace(s.marks, PEN); dot(volts(bench.meter(), red), s.marks.at(-1), PEN);
      if (t && blue) { g.setLineDash([7, 5]); trace(t.marks, BLUE); g.setLineDash([]); if (second) dot(volts(second, blue), t.marks.at(-1), BLUE); }
      if (back !== null) { g.strokeStyle = INK; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x(back), 0); g.lineTo(x(back), h); g.stroke(); }
    }
  }
  const UNITS = { V: ' V', mV: ' mV', mA: ' mA', ohm: ' \u03a9', '': '' };
  function number() {
    if (!bench) return;
    const blue = back === null ? bench.blue() : null, too = back !== null && both() ? bench.second.at(back) : null, now = ({ text, unit, average }: Shows) => `${text}${UNITS[unit]}${average ? ' average' : ''}`;
    const at = back === null ? null : bench.paper.at(back), exactly = (volts: number) => { const { text, unit } = inVolts(volts, bench!.game.gadget.fine); return `${text} ${unit}`; };
    const words = back !== null ? (at ? `${exactly(at.volts)} at ${brief(back, wide())}` : 'nothing here') : now(bench.meter()), more = too ? exactly(too.volts) : blue ? now(blue) : '';
    if (first.textContent !== words) first.textContent = words;
    if (other.textContent !== more) other.textContent = more;
  }
  function refresh(all = false) {
    if (!bench) return;
    if (all || calm ? all || drawn >= 1 : true) { draw(); drawn = 0; }
    if (all || since >= EVERY) { number(); since = 0; }
  }
  function says() {
    const share = bench && struggling && !paused ? ` at ${Math.max(5, Math.round((bench.pace * 100) / 5) * 5)}% of that` : '', name = SPEEDS.get(now) ?? `${now}x`;
    const words = `<b>${name}</b>${share && `<small>only managing${share.replace(' at', '').replace(' of that', '')}</small>`}`;
    if (pace.innerHTML !== words) { pace.innerHTML = words; pace.setAttribute('aria-label', `Speed: ${name.replace('x', ' times')}${share && `, but only managing${share.replace(' at', '')}`}`); } // our own words only
  }

  return {
    /** Shows this bench, or none. Call it whenever the story moves. */
    show(to: Bench | null) {
      const opening = to && to !== bench;
      bench = to;
      root.hidden = !to;
      if (!to) return;
      if (opening) { back = null; struggling = false; }
      speeds = [1, ...(to.game.gadget.speeds ?? [])];
      now = to.speed;
      if (paused !== to.paused || !stop.textContent) { paused = to.paused; stop.innerHTML = paused ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM14 5h4v14h-4z"/></svg>'; stop.setAttribute('aria-label', paused ? 'Carry on' : 'Pause'); }
      along.disabled = !(to.game.leads.red && to.game.leads.black);
      says();
      refresh(true);
    },
    /** Moves it on by this many seconds on the wall. */
    tick(passed: number) {
      if (!bench) return;
      since += passed; drawn += passed;
      const was = struggling;
      if (bench.pace < STRUGGLES) struggling = true; else if (bench.pace > COPES) struggling = false;
      if (was !== struggling) told.textContent = struggling ? 'The mat\'s clock is running slower than it says.' : 'The mat\'s clock has caught up.'; // no reason given: it can be the sums or the drawing
      if (since >= EVERY) says();
      refresh();
    },
  };
}
