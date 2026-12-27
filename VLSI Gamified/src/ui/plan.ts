// The Power House's bench under the mat: the line as a row of cards, the journey along it, and what can be done to the gate that's picked.
import { button } from '../../../src/ui/panel';
import { BATTERY, clockAt, HOURS, STALLS, WAYS, type Way } from '../power/market';
import { gatesIn, VOLTS, type Plan, type PlanAction } from '../power/plan';

const $ = (id: string) => document.getElementById(id)!;
const put = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text; };
const make = (tag: string, className: string, text = '') => Object.assign(document.createElement(tag), { className, textContent: text });
const WAY: Record<Way, string> = { on: 'Always on', clock: 'Clock off when shut', off: 'Power off when shut' }, SHORT: Record<Way, string> = { on: 'always on', clock: 'clock off', off: 'power off' };
const hour = (h: number) => clockAt(h).replace(':00', '');

/** What a card says, in words. */
function nameOf(g: Plan, at: number): string {
  if (g.night) { const s = STALLS[at]!; return `${s.name}: open from ${hour(s.opens)} to ${hour(s.shuts)}, ${s.keeps ? 'has a ledger to remember, ' : ''}and then ${SHORT[g.night.ways[at]!]}`; }
  const p = g.places[at]!;
  return p.kind === 'corner' ? `Corner ${p.number}, no gate` : `Gate ${p.stage + 1}, size ${p.size}${p.fixed ? ', which stays as it is' : ''}: takes ${Math.round(g.timing!.stages[p.stage]!.ticks)} ticks`;
}
/** The whole line in words, for anybody who can't see it. */
function describe({ timing, night, bill, chip }: Plan): string {
  if (night) return `${STALLS.map((s, i) => `${s.name}, ${SHORT[night.ways[i]!]}`).join('. ')}. The battery ${bill!.lasts < HOURS ? `is flat at ${clockAt(bill!.lasts)}` : 'lasts all night'}.`;
  const last = chip.works === 'market' ? 0 : chip.works.load;
  return `${timing!.stages.map((s, i) => `Gate ${i + 1}, size ${s.size}${s.streets ? `, then ${s.streets} ${s.streets === 1 ? 'street' : 'streets'} of wire` : ''}`).join('. ')}. At the end there's ${last} to fill.`;
}

export function createPlan(send: (a: PlanAction) => void) {
  const list = $('places'), levers = $('levers'), journey = $('journey');
  const lever = (name: string, act: PlanAction) => { const b = button(name, 'choice tool', () => { if (b.getAttribute('aria-disabled') !== 'true') send(act); }); return b; };
  const go = lever('Send a change', { type: 'send' }), bigger = lever('Bigger', { type: 'size', by: 1 }), smaller = lever('Smaller', { type: 'size', by: -1 }), add = lever('Add a gate', { type: 'add' }), remove = lever('Take out', { type: 'remove' });
  const ways = WAYS.map(way => ({ way, b: lever(WAY[way], { type: 'way', way }) })), volts = make('span', 'pill'), lower = lever('Lower voltage', { type: 'volts', by: -1 }), higher = lever('Higher voltage', { type: 'volts', by: 1 }), undo = lever('Undo', { type: 'undo' });
  go.classList.add('go');
  levers.append(go, bigger, smaller, add, remove, ...ways.map(w => w.b), volts, lower, higher, undo);
  const able = (b: HTMLElement, is: boolean) => b.setAttribute('aria-disabled', String(!is)); // never really disabled, which would lose somebody's place

  let drawn = '', shown = '';
  /** The one gate that takes clearly longer than the rest, or -1 if they share it out. */
  function holdUp({ timing }: Plan): number {
    const all = timing!.stages.map(s => s.ticks), most = Math.max(...all);
    return all.filter(t => t > most * 0.8).length === 1 && all.length > 1 ? all.indexOf(most) : -1;
  }
  /** The whole journey as a bar, with each gate's part of it, and where the time runs out. */
  function showJourney(g: Plan) {
    if (g.bill) {
      journey.className = 'night';
      journey.replaceChildren(...g.bill.left.map((left, h) => { const bar = make('i', left ? '' : 'flat'), box = make('span', '', h % 3 ? '' : hour(h)); bar.style.height = `${(left / BATTERY) * 100}%`; box.append(bar); return box; }));
      return;
    }
    const { stages, ticks } = g.timing!, { within } = g.chip.works as Exclude<Plan['chip']['works'], 'market'>, whole = Math.max(ticks, within * 1.15), most = holdUp(g);
    const limit = make('b', 'limit', `${within}`);
    limit.style.left = `${(within / whole) * 100}%`;
    journey.className = ticks > within ? 'late' : '';
    journey.replaceChildren(...stages.map((s, i) => { const bar = make('i', i === most ? 'most' : '', s.ticks / whole > 0.05 ? String(Math.round(s.ticks)) : ''); bar.style.width = `${(s.ticks / whole) * 100}%`; if (i % 2) bar.classList.add('odd'); return bar; }), limit);
  }
  return {
    show(g: Plan) {
      const { night, works } = { night: g.night, works: g.chip.works }, many = night ? STALLS.length : g.places.length, place = g.places[g.at], sizes = works === 'market' ? [] : works.sizes;
      const size = place?.kind === 'gate' && !place.fixed ? sizes.indexOf(place.size) : -1, power = (g.line ?? night)!.volts, hasVolts = works === 'market' || works.allowance !== undefined;
      put(go, night ? 'Run the night' : 'Send a change');
      for (const b of [bigger, smaller]) b.hidden = !!night || sizes.length < 2;
      for (const b of [add, remove]) b.hidden = !!night;
      for (const { way, b } of ways) { b.hidden = !night; b.setAttribute('aria-pressed', String(night?.ways[g.at] === way)); b.classList.toggle('on', night?.ways[g.at] === way); }
      for (const el of [volts, lower, higher]) el.hidden = !hasVolts;
      put(volts, `Voltage: ${VOLTS[power]}`);
      able(bigger, size >= 0 && size < sizes.length - 1); able(smaller, size > 0); able(remove, size >= 0); able(add, !!place); able(lower, power > 2); able(higher, power < 4); able(undo, g.past.length > 0);

      const text = `${g.chip.id} ${g.drawing}`;
      if (text !== drawn) {
        const had = list.contains(document.activeElement);
        list.replaceChildren(...Array.from({ length: many }, (_, at) => {
          const item = document.createElement('li'), p = g.places[at], b = button('', `tile card ${p?.kind ?? 'stall'}`, () => send({ type: 'pick', at }));
          if (night) b.append(STALLS[at]!.name, make('small', '', `${hour(STALLS[at]!.opens)} to ${hour(STALLS[at]!.shuts)}`), make('small', 'way', SHORT[night.ways[at]!]));
          else if (p!.kind === 'gate') { const { ticks } = g.timing!.stages[p!.stage]!; b.append(make('span', 'nth', `gate ${p!.stage + 1}`), `Size ${p!.size}`, make('small', '', `${Math.round(ticks)} ${Math.round(ticks) === 1 ? 'tick' : 'ticks'}`)); b.classList.toggle('most', p!.stage === holdUp(g)); }
          else b.append(make('span', 'nth', String(p!.number)));
          b.setAttribute('aria-label', nameOf(g, at));
          item.append(b);
          return item;
        }));
        if (had) (list.children[g.at]?.firstElementChild as HTMLElement | null)?.focus();
        showJourney(g);
      }
      [...list.children].forEach((item, i) => item.firstElementChild!.setAttribute('aria-pressed', String(i === g.at)));

      const now = `${text} ${g.at} ${g.sent}`, { timing, bill } = g, says = bill ? `The battery ${bill.lasts < HOURS ? `is flat at ${clockAt(bill.lasts)}` : 'lasts all night'}.` : `The change takes ${Math.round(timing!.ticks)} ticks, past ${gatesIn(g)} ${gatesIn(g) === 1 ? 'gate' : 'gates'}.`;
      put($('slice-says'), describe(g)); // the other bench of cards uses these too, so they're written every time
      put($('caption'), g.sent ? says : night ? 'Six in the evening' : 'Nothing sent yet');
      if (now !== shown) {
        list.children[g.at]?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
        put($('told'), `${nameOf(g, g.at)}. ${g.sent ? says : ''}`);
      }
      const stuffs = night ? [['fish', 'open'], ['stopped', 'clock stopped'], ['cut', 'no power']] : [['pump', 'gate'], ['empty', 'empty wire'], ['full', 'filled wire']], key = $('key');
      if (key.dataset.of !== stuffs.join()) {
        key.dataset.of = stuffs.join();
        key.replaceChildren(...stuffs.map(([kind, name]) => { const item = document.createElement('li'); item.append(make('i', `stuff ${kind}`), name!); return item; }));
      }
      drawn = text;
      shown = now;
    },
  };
}
