// How the parts that only go on a mat with rails are drawn: small pictures for the tray, and symbols for the back of the mat.
import { showFarads } from '../gadgets/parts';
import { isBlown, legsOf, type Part } from '../mat/board';
import { hasPlus } from '../mat/rails';
import type { Pen, Symbols } from './schematic';

const CHIPS = { timer: 'Timer', comparator: 'Comparator', 'op-amp': 'Op-amp' }, SHORT = { timer: '555', comparator: 'comp', 'op-amp': 'op-amp' }, SENSORS = { light: 'Light sensor', warmth: 'Warmth sensor', weight: 'Beam' };
const LETTERS = 'font-family="Atkinson Hyperlegible, system-ui, sans-serif" font-weight="700" text-anchor="middle"';

function icon(part: Part, ink: string): string {
  switch (part.kind) {
    case 'capacitor': return part.farads > 1e-6 ? `<g ${ink}><path d="M25 38v13M37 38v13" fill="none" stroke="#9aa3a6" stroke-width="3"/><path d="M18 8q0-4 13-4t13 4v28q0 4-13 4t-13-4z" fill="${part.leak ? '#5f7f9e' : '#2a5f9e'}"/><path d="M36 5q8 1 8 3v28q0 2-8 3z" fill="#f0dcb4"/><path d="M40 18v8" stroke-width="2.6"/>${part.leak ? '<path d="M31 27q-6 8 0 9 6-1 0-9z" fill="#cfe3ea" stroke-width="1.8"/>' : ''}</g>`
      : `<g ${ink}><path d="M25 32v19M37 32v19" fill="none" stroke="#9aa3a6" stroke-width="3"/><circle cx="31" cy="20" r="15" fill="#e9b02e"/></g>`;
    case 'transistor': return `<g ${ink}><path d="M22 32v18M31 32v18M40 32v18" fill="none" stroke="#9aa3a6" stroke-width="3"/><path d="M15 34V20Q16 5 31 5t16 15v14z" fill="#22282b"/><path d="M15 27h32" stroke="#5b676b" stroke-width="1.6"/></g>`;
    case 'diode': return `<path d="M3 27h56" stroke="#9aa3a6" stroke-width="3" stroke-linecap="round"/><g ${ink}><path d="M15 18h32v18H15z" fill="#22282b"/><path d="M38 18h5v18h-5z" fill="#c9ced0"/></g>`;
    case 'chip': return `<g ${ink}><path d="M12 14V7M24 14V7M37 14V7M49 14V7M12 40v7M24 40v7M37 40v7M49 40v7" stroke="#9aa3a6" stroke-width="4"/><path d="M5 13h52v28H5z" fill="#22282b"/><path d="M5 22q7 0 7 5t-7 5" fill="#0d1112"/></g><text x="34" y="32" font-size="12" fill="#f0ead8" ${LETTERS}>${SHORT[part.type]}</text>`;
    case 'button': return `<g ${ink}><path d="M9 31q0-4 4-4h36q4 0 4 4v14q0 4-4 4H13q-4 0-4-4z" fill="#f0dcb4"/><path d="M19 27v-9q0-4 12-4t12 4v9z" fill="#d63f2b"/></g>`;
    case 'door': return `<g ${ink}><path d="M8 32h46v14H8z" fill="#f0dcb4"/><path d="M8 26L51 9l3 9-43 14z" fill="#8a5a34"/></g>`;
    case 'sounder': return part.sound === 'chime' ? `<g ${ink}><path d="M8 8h46" stroke="#8a5a34" stroke-width="5"/><path d="M14 11h7v36h-7zM28 11h7v30h-7zM42 11h7v24h-7z" fill="#d9a441"/></g>` : `<g ${ink}><circle cx="27" cy="28" r="20" fill="#22282b"/><circle cx="27" cy="28" r="5" fill="#f0dcb4"/><path d="M51 18q6 10 0 20" fill="none"/></g>`;
    case 'sensor': return part.of === 'light' ? `<g ${ink}><circle cx="31" cy="24" r="18" fill="#f0dcb4"/><path d="M20 16h20v6H22v6h18v6H20" fill="none" stroke="#d63f2b" stroke-width="3"/><path d="M25 42v9M37 42v9" stroke="#9aa3a6" stroke-width="3"/></g>`
      : part.of === 'warmth' ? `<g ${ink}><path d="M27 30l-5 21M35 30l5 21" stroke="#9aa3a6" stroke-width="3"/><ellipse cx="31" cy="20" rx="14" ry="15" fill="#6b4a40"/><path d="M27 13q4-4 8 0" fill="none" stroke="#e8a48e"/></g>`
        : `<g ${ink}><path d="M4 34h54v8H4z" fill="#c9ced0"/><path d="M34 34q0-3 10-3t10 3z" fill="#d9a441"/><path d="M36 31q-3-14 4-17l-1-5h10l-1 5q7 3 4 17z" fill="#d9c7a0"/></g>`;
    default: return '';
  }
}

function symbol(p: Parameters<Symbols['symbol']>[0], { at, to, line, path, legs, text, beside }: Pen): string {
  const { part } = p, box = () => legs(22) + path(`${line(to(-22, -9), to(22, -9), to(22, 9), to(-22, 9))}Z`, 'box'), ends = [to(-20), to(20)] as const;
  const contacts = () => ends.map(([x, y]) => `<circle class="contact" cx="${x}" cy="${y}" r="6"/>`).join(''), small = (words: string, x: number, y: number) => `<text class="small" x="${x}" y="${y}">${words}</text>`;
  switch (part.kind) {
    case 'capacitor': return legs(6) + path(line(to(-6, -17), to(-6, 17)) + line(to(6, -17), to(6, 17)), 'bar') + (hasPlus(part) ? text('+', -22, beside(-16)) : '') + text(showFarads(part.farads), 0, beside(56));
    case 'diode': return legs(14) + path(`${line(to(-14, -15), to(14), to(-14, 15))}Z`, 'arrow') + path(line(to(14, -15), to(14, 15)), 'bar');
    case 'button': return legs(20) + path(line(to(-22, beside(-13)), to(22, beside(-13))) + line(to(0, beside(-13)), to(0, beside(-27)))) + contacts();
    case 'door': return legs(20) + path(line(ends[0], part.open ? to(14, beside(-20)) : ends[1]), 'lever') + contacts() + text('door', 0, beside(40));
    case 'sounder': { const [[x1, y1], [x2, y2]] = [to(-18), to(18)]; return legs(18) + path(`${line([x1, y1])}A18 18 0 0 1 ${x2} ${y2}Z`, 'box') + text(part.sound, 0, beside(part.sound === 'chime' ? 46 : 50)); }
    case 'sensor': {
      const light = part.of === 'light' ? [-12, 4].map(k => path(line(to(k - 10, beside(-36)), to(k, beside(-14))) + line(to(k - 7, beside(-19)), to(k, beside(-14)), to(k, beside(-23))), 'light')).join('') : '';
      return box() + light + text({ light: 'light', warmth: 'warmth', weight: 'weight' }[part.of], 0, beside(52));
    }
    case 'transistor': { // a circle beside the middle post: a bar that its middle leg reaches, and the other two leaving it. The arrow is the way current goes out
      const [load, middle, third] = legsOf(p) as [string, string, string], [bx, by] = at(middle, load), [cx, cy] = at(load, middle), [ex, ey] = at(third, middle), long = Math.hypot(ex - cx, ey - cy), dx = (ex - cx) / long, dy = (ey - cy) / long;
      const from = (along: number, off: number): [number, number] => [bx + dx * along + Math.abs(dy) * off, by + dy * along - Math.abs(dx) * off], [mx, my] = from(0, 22), tip = from(17, 28);
      return `<circle cx="${mx}" cy="${my}" r="25"/>` + path(line([bx, by], from(0, 14))) + path(line(from(-13, 14), from(13, 14)), 'bar') + path(line(from(-6, 14), from(-20, 31), [cx, cy])) + path(line(from(6, 14), from(20, 31), [ex, ey])) + path(`${line(tip, from(9, 27), from(15, 18))}Z`, 'arrow');
    }
    case 'chip': {
      const all = legsOf(p).map(l => at(l)), [x1, y1] = all[0]!, [x4] = all[3]!, [, y8] = all[7]!, high = y8 + 20, low = y1 - 20;
      return path(all.map(([x, y], i) => line([x, y], [x, i < 4 ? low : high])).join('')) + path(`M${x1 - 26} ${high}H${x4 + 26}V${low}H${x1 - 26}Z`, 'box') + all.map(([x], i) => small(String(i + 1), x, i < 4 ? low - 5 : high + 15)).join('') + small(CHIPS[part.type].toLowerCase(), (x1 + x4) / 2, (low + high) / 2 + 5);
    }
    default: return '';
  }
}

export const symbols: Symbols = {
  icon, symbol,
  lead: ink => `<g ${ink}><path d="M8 48q-3-20 12-22t14 8 10 6" fill="none" stroke-width="8"/><path d="M8 48q-3-20 12-22t14 8 10 6" fill="none" stroke="#2a6fbf" stroke-width="4"/><path d="M40 36l9-9 7 7-9 9z" fill="#2a6fbf"/><path d="M53 30l5-14" stroke-width="3.2"/></g>`,
  name(part) {
    switch (part.kind) {
      case 'capacitor': return `${showFarads(part.farads)} capacitor${isBlown(part) ? ', burst' : ''}${hasPlus(part) ? ', plus side first' : ''}`;
      case 'diode': return 'Diode, plus side first';
      case 'button': return `Push button, ${part.down ? 'pressed' : 'not pressed'}`;
      case 'door': return `Door switch, ${part.open ? 'open' : 'closed'}`;
      case 'chip': return `${CHIPS[part.type]} chip`;
      case 'sensor': return SENSORS[part.of];
      default: return part.name;
    }
  },
};
