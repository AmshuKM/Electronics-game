// @vitest-environment happy-dom
import { beforeEach, expect, test } from 'vitest';
import page from '../../index.html?raw';
import { lamp } from '../gadgets/lamp';
import { start } from '../game/game';
import { emptySave, pack, type Save } from '../save/record';
import { openStore } from '../save/store';
import type { RoomState } from '../scene/roomView';
import type { Zoom } from '../scene/zoom';
import type { HouseStage } from '../scene/stage';
import { createApp } from './app';

let room: RoomState, at: string, stored: string | null, refuse: boolean, clock: number, zoom: Zoom;
const stage: HouseStage = {
  mat: { show() {}, live() {}, zoom(to) { zoom = to; }, box: () => ({ x: 0, y: 0, width: 400, height: 300 }), where: () => ({ x: 0, y: 0 }), wireAt: () => null, pick: () => ({ meter: true }) },
  room: { show({ mended: _, ...rest }) { room = rest; }, where: () => ({ x: 0, y: 0 }), pick: () => 'torch' },
  moving: false, go(to) { at = to; }, frame() {}, onFrame() {}, async enter() {},
};
const storage = { getItem: () => stored, setItem(_: string, to: string) { if (refuse) throw new Error('full'); stored = to; } } as unknown as Storage;
const saved = () => openStore(storage).load() as Save;

const $ = (id: string) => document.getElementById(id)!;
const nameOf = (b: Element) => b.getAttribute('aria-label') ?? b.textContent!.trim();
const find = (name: string) => [...document.querySelectorAll('button')].find(b => !b.closest('[hidden]') && (!b.closest('dialog') || b.closest('dialog')!.open) && nameOf(b).startsWith(name));
const hit = (...names: string[]) => {
  for (const name of names) {
    const b = find(name);
    if (!b) throw new Error(`no button called ${name}`);
    b.focus();
    b.click();
  }
};
const focused = () => nameOf(document.activeElement!);
const title = () => $('title').textContent, message = () => $('message').textContent;
const load = () => {
  document.body.innerHTML = page.slice(page.indexOf('<body>') + 6, page.indexOf('</body>')).replace(/<script.*<\/script>/, '');
  return createApp(stage, { on: true, play() {} }, openStore(storage), () => ++clock);
};

beforeEach(() => { stored = null; refuse = false; clock = 0; load(); });

// the lamp's mat, as in stage 1

test('"Stuck?" leaves the part in hand', () => {
  hit('Open the reading lamp', 'New wire', 'Post B', 'Stuck?');
  expect($('holding').hidden).toBe(false);
  expect(document.querySelector('.post.first')).not.toBeNull();
  expect(message()).toBe('The switch is the red rocker at the top.');
});

test('a new card is announced, including when the lamp lights', () => {
  hit('Open the reading lamp', 'Switch: off');
  expect($('announce').textContent).toContain('where does the push stop?');
  hit('Post A', 'Post B', 'Post C', 'Post D', 'Wire from B to C', 'Switch: on', 'New wire', 'Snapped wire', 'Switch: off');
  expect($('announce').textContent).toContain('Let there be lamp');
});

test('focus follows the part when its button goes', () => {
  hit('Open the reading lamp', 'New wire', 'Wire, from Post B');
  expect(focused()).toMatch(/^Wire, from Post B to Post C/);
  hit('Bulb', 'Lift off');
  expect(focused()).toBe('Post C');
  hit('Put in the tray');
  expect(focused()).toBe('Old bulb');
  hit('6 V pack, from', 'Turn round');
  expect(focused()).toMatch(/^6 V pack, from/);
});

test('focus returns to the tray after putting a part back', () => {
  hit('Open the reading lamp', 'New wire', 'Put in the tray');
  expect(focused()).toBe('New wire');
});

test('focus goes to the card once the fuse is mended', () => {
  hit('Open the reading lamp', 'New wire', 'Post, row 2, column 1', 'Post, row 3, column 1');
  hit('Wire, from Post, row 2, column 1 to Post, row 3', 'Lift off', 'Press the fuse');
  expect(document.activeElement).toBe($('title'));
});

// the room, and moving between the two

test('mending the lamp and going back shows it working in the room', () => {
  expect(room).toEqual({ on: [], next: 'lamp' });
  hit('Open the reading lamp'); expect(at).toBe('mat');
  hit('New wire', 'Wire, from Post B', 'Switch: off', 'Back to the room');
  expect(at).toBe('room'); expect(title()).toBe('One thing works again');
  expect(room).toEqual({ on: ['lamp'], next: 'lights' }); expect(saved().gadgets.lamp!.fixed).toBe(true);
});

test('a mended lamp can be switched off and on from the room, and that is kept', () => {
  hit('Open the reading lamp', 'New wire', 'Wire, from Post B', 'Switch: off', 'Back to the room', 'Reading lamp');
  expect(title()).toBe('The reading lamp works');
  hit('Turn it off'); expect(room.on).toEqual([]); expect(focused()).toBe('Turn it on');
  load(); expect(room).toEqual({ on: [], next: 'lights' });
});

test('taking a mended lamp apart again leaves it mended in the room', () => {
  hit('Open the reading lamp', 'New wire', 'Wire, from Post B', 'Switch: off', 'Bulb', 'Lift off', 'Back to the room');
  expect(room).toEqual({ on: ['lamp'], next: 'lights' });
});

test('a half-finished lamp opens as it was, and a part that was in hand is in the tray', () => {
  hit('Open the reading lamp', 'Switch: off', 'Bulb', 'Lift off');
  expect($('holding').hidden).toBe(false);
  load(); hit('Open the reading lamp');
  expect(title()).toBe('Nothing. So where does the push stop?'); expect($('holding').hidden).toBe(true);
  expect(find('Switch: on')).toBeDefined(); expect(find('Bulb, from')).toBeUndefined(); expect(find('Old bulb')).toBeDefined();
});

test('"Reset" on one gadget leaves the other alone', () => {
  hit('Fairy lights', 'Open them', 'Switch: off', 'Back to the room', 'Open the reading lamp', 'Switch: off');
  expect(saved().gadgets.lamp!.step).toBe('measure');
  hit('Reset');
  expect(saved().gadgets.lamp!.step).toBe('try'); expect(saved().gadgets.lights!.step).toBe('measure');
});

test('"Start over" asks first, then clears the whole house but not the sound setting', () => {
  hit('Sound on', 'Open the reading lamp', 'New wire', 'Wire, from Post B', 'Switch: off', 'Back to the room', 'Start over');
  hit('Keep my progress'); expect(saved().gadgets.lamp!.fixed).toBe(true); expect(room.on).toEqual(['lamp']);
  hit('Start over'); expect(saved().gadgets.lamp!.fixed).toBe(true); // nothing until it's confirmed
  $('start-over').querySelectorAll('button')[1]!.click();
  expect(saved()).toEqual({ ...emptySave, sound: false, run: expect.any(Number) }); expect(saved().run).toBeGreaterThan(0);
  expect(room).toEqual({ on: [], next: 'lamp' }); expect(title()).toBe("The reading lamp won't turn on");
});

test('a browser that will not save says so once', () => {
  refuse = true;
  hit('Open the reading lamp', 'Switch: off');
  expect(message()).toContain("This browser won't save your progress");
  hit('Switch: on'); expect(message()).not.toContain("won't save");
  hit('New wire', 'Wire, from Post B', 'Switch: off', 'Back to the room');
  expect(room.on).toEqual(['lamp']); expect(message()).toBe(''); // and the game carries on
});

test('"Test it" puts a lifted part on the meter, but only where the meter does that', () => {
  hit('Open the reading lamp', 'Bulb', 'Lift off'); expect(find('Test it')).toBeUndefined();
  hit('Back to the room', 'Fairy lights', 'Open them', 'Bulb 6', 'Lift off bulb 6', 'Test it');
  expect(message()).toContain('No path'); expect($('holding').hidden).toBe(false);
  hit('Put in the tray', 'New bulb', 'Test it'); expect(message()).toContain('15 ohms');
  hit('Old bulb 6', 'Test it'); expect(message()).toContain('No path');
});

test('tapping the meter itself tests what is in hand', () => {
  const app = load();
  hit('Fairy lights', 'Open them', 'Bulb 6', 'Lift off');
  app.click(0, 0); expect(message()).toContain('No path');
  hit('Put in the tray'); app.click(0, 0); expect(message()).toContain('Lift a part off the mat');
});

test('focus goes to the card when moving between room and mat', () => {
  hit('Open the reading lamp'); expect(document.activeElement).toBe($('title')); expect(title()).toBe('Three parts and some wire');
  hit('Back to the room'); expect(document.activeElement).toBe($('title'));
});

test('the card can take you back to the room', () => {
  hit('Open the reading lamp', 'New wire', 'Wire, from Post B', 'Switch: off', 'Carry on', 'What if I change', 'Half as bright', '3 V pack', '6 V pack, from', 'Finish');
  $('choices').querySelector('button')!.click();
  expect(at).toBe('room'); expect(title()).toBe('One thing works again');
});

test('each gadget shows only its own numbers', () => {
  hit('Open the reading lamp'); expect($('watts').closest('[hidden]')).toBeNull();
  hit('Back to the room', 'Fairy lights', 'Open them'); expect($('watts').closest('[hidden]')).not.toBeNull(); expect($('amps').closest('[hidden]')).toBeNull();
});

test('the leads are marked with signs, and the bulb between them shows its reading', () => {
  hit('Fairy lights', 'Open them', 'Switch: off', 'Post, row 3, column 2');
  expect(find('Post, row 3, column 2')!.textContent).toBe('+'); expect(focused()).toBe('Post, row 3, column 2, red lead');
  hit('Post, row 3, column 3');
  expect(find('Post, row 3, column 3')!.textContent).toBe('\u2212'); expect(focused()).toBe('Post, row 3, column 3, black lead');
  expect(find('Bulb 6')!.textContent).toBe('Bulb 6: 6.0 V'); expect(nameOf(find('Bulb 6')!)).toContain('6.0 V');
});

test('tapping something in the room itself picks it', () => {
  const app = load();
  app.click(0, 0); expect(title()).toBe('The torch'); expect(find('Open it')).toBeDefined();
  hit('Toy train'); expect(title()).toBe('The toy train'); expect(find('Open it')).toBeDefined();
});

test('nothing from the mat can be reached from the room, or the other way round', () => {
  expect(find('Post')).toBeUndefined(); expect(find('New wire')).toBeUndefined(); expect(find('Reset')).toBeUndefined(); expect(find('Stuck?')).toBeUndefined();
  hit('Open the reading lamp');
  expect(find('Fairy lights')).toBeUndefined(); expect(find('Start over')).toBeUndefined(); expect(find('About and privacy')).toBeUndefined();
});

test('both can be mended in either order', () => {
  hit('Fairy lights', 'Open them', 'New bulb', 'Bulb 6', 'Switch: off', 'Back to the room');
  expect(room).toEqual({ on: ['lights'], next: 'lamp' });
  hit('Open the reading lamp', 'New wire', 'Wire, from Post B', 'Switch: off', 'Back to the room');
  expect(room.next).toBe('torch'); expect(title()).toBe('Two things work again');
});

test('the mat flips over to look at, and only on gadgets that flip', () => {
  hit('Open the reading lamp'); expect(find('Flip')).toBeUndefined();
  hit('Back to the room', 'Fairy lights', 'Open them', 'Flip');
  expect(focused()).toBe('Flip back'); expect($('back-of-mat').hidden).toBe(false);
  expect($('back-of-mat').querySelectorAll('[data-id]')).toHaveLength(16);
  expect(find('Bulb 5')).toBeUndefined(); expect(find('Post')).toBeUndefined(); expect($('shelf').inert).toBe(true);
  hit('Flip back');
  expect($('back-of-mat').hidden).toBe(true); expect(find('Bulb 5')).toBeDefined(); expect($('shelf').inert).toBe(false);
});

test('the back keeps up when the circuit changes, and taps on the mat do nothing while it is up', () => {
  const app = load();
  hit('Fairy lights', 'Open them', 'New bulb', 'Bulb 6', 'Switch: off', 'Carry on', 'What about', "They'd get dimmer", 'Flip', 'Hang the third string');
  expect($('back-of-mat').querySelectorAll('[data-id]')).toHaveLength(22); expect(title()).toBe("They don't change");
  app.click(0, 0); expect(message()).toBe('');
  hit('Back to the room', 'Fairy lights', 'Open them again');
  expect($('back-of-mat').hidden).toBe(true); expect(find('Flip')!.textContent).toBe('Flip');
});

// two tabs, and keyboard focus, from the stage 2 review



test('switching something off in an old tab keeps the newer mat', () => {
  hit('Open the reading lamp', 'New wire', 'Wire, from Post B', 'Switch: off', 'Back to the room', 'Reading lamp');
  // another tab carries on with the same lamp
  const other = { ...saved(), gadgets: { lamp: { ...saved().gadgets.lamp!, step: 'end', changed: 1000 } } };
  openStore(storage).write(other);
  hit('Turn it off');
  expect(saved().gadgets.lamp).toMatchObject({ step: 'end', on: false, fixed: true });
});

test('starting over in one tab is not undone by a mat left open in another', () => {
  hit('Open the reading lamp', 'New wire', 'Wire, from Post B', 'Switch: off', 'Carry on'); expect(saved().gadgets.lamp!.fixed).toBe(true);
  openStore(storage).write({ ...emptySave, run: 5000 }); // confirmed in another tab
  hit('Switch: on');
  expect(title()).toBe('Three parts and some wire'); expect(message()).toContain('started over in another tab');
  hit('Switch: off'); expect(saved()).toMatchObject({ run: 5000, gadgets: { lamp: { fixed: false, step: 'measure' } } });
});

test('Escape puts a part down without losing the place', () => {
  const app = load();
  hit('Fairy lights', 'Open them', 'Bulb 6', 'Lift off', 'Test it');
  app.escape(); expect($('holding').hidden).toBe(true); expect(focused()).toBe('Old bulb 6');
});

test('lifting a wire from beside a bulb leaves focus somewhere that can be seen', () => {
  hit('Fairy lights', 'Open them', 'New wire', 'Post, row 3, column 3', 'Post, row 3, column 4');
  hit('Wire, from Post, row 3, column 3', 'Lift off');
  expect(focused()).toBe('Post, row 3, column 3'); // bulb 7's own label is hidden while a wire is in hand
});

// small faults left from the stage 2 review

const confirmStartOver = () => { hit('Start over'); $('start-over').querySelectorAll('button')[1]!.click(); };

test('progress from a newer version of the game is explained, and never said to be cleared', () => {
  stored = '{"version":7}'; load();
  expect(message()).toContain('newer version of the game');
  hit('Open the reading lamp', 'Switch: off'); expect(message()).not.toContain("browser won't save");
  hit('Back to the room'); confirmStartOver();
  expect(message()).toContain("couldn't be cleared"); expect(stored).toBe('{"version":7}');
});

test('if the browser will not clear saved progress, "Start over" says so', () => {
  hit('Open the reading lamp', 'New wire', 'Wire, from Post B', 'Switch: off', 'Back to the room');
  refuse = true; confirmStartOver();
  expect(message()).toContain("couldn't be cleared");
  refuse = false; confirmStartOver();
  expect(message()).toBe(''); expect(saved().gadgets).toEqual({});
});

test('a saved time that is impossibly late does not lose the gadget on the next save', () => {
  hit('Open the reading lamp', 'New wire', 'Wire, from Post B', 'Switch: off', 'Back to the room');
  stored = JSON.stringify({ ...saved(), run: Number.MAX_SAFE_INTEGER, gadgets: { lamp: { ...saved().gadgets.lamp!, changed: Number.MAX_SAFE_INTEGER } } });
  load(); hit('Reading lamp', 'Turn it off');
  expect(saved().gadgets.lamp).toMatchObject({ fixed: true, on: false });
});

test('pressing the fuse turns the mat back over, since the fuse is on the front', () => {
  hit('Fairy lights', 'Open them', 'New wire', 'Post, row 1, column 2', 'Post, row 1, column 3', 'Flip', 'Press the fuse');
  expect($('back-of-mat').hidden).toBe(true); expect(message()).toContain('It popped again');
});

// the torch

const mendTorch = () => {
  hit('Torch', 'Open it', '68 ohm resistor, from', 'Lift off', 'Put in the tray');
  document.querySelector<HTMLElement>('[data-id="r68"]')!.click();
  hit('Post, row 1, column 3', 'Post, row 1, column 4', 'New LED', 'LED, plus side first, from', 'Switch: off');
};

test('mending the torch turns it on in the room, where it can be switched off and on', () => {
  mendTorch(); expect(title()).toBe('That fixed it. How did you know?');
  hit('Back to the room'); expect(room).toEqual({ on: ['torch'], next: 'lamp' }); expect(saved().gadgets.torch!.fixed).toBe(true);
  hit('Torch'); expect(title()).toBe('The torch works');
  hit('Turn it off'); expect(room.on).toEqual([]); hit('Turn it on'); expect(room.on).toEqual(['torch']);
});

test('"Read current" lets the meter take the place of a wire, on the torch only', () => {
  mendTorch();
  hit('Wire, from Post, row 3, column 4', 'Read current');
  expect(message()).toBe("20 mA through this wire. It's the same all the way round the loop.");
  expect(nameOf(document.activeElement!)).toBe('Wire: 20 mA, from Post, row 3, column 4 to Post, row 3, column 3'); expect(document.activeElement!.parentElement!.classList.contains('spanned')).toBe(true);
  hit('LED, plus side first, from'); expect(find('Read current')).toBeUndefined(); // only a wire can be stood in for
  hit('Back to the room', 'Reading lamp', 'Open it', 'Wire, from'); expect(find('Lift off')).toBeDefined(); expect(find('Read current')).toBeUndefined();
  hit('Back to the room', 'Fairy lights', 'Open them', 'Wire, from'); expect(find('Lift off')).toBeDefined(); expect(find('Read current')).toBeUndefined();
});

test('the torch has no numbers along the top', () => {
  hit('Torch', 'Open it');
  for (const id of ['volts', 'amps', 'watts']) expect($(id).closest('[hidden]'), id).not.toBeNull();
});

test('an LED keeps its capitals in the tray and on its buttons', () => {
  hit('Torch', 'Open it', 'LED, plus side first, from'); expect(find('Lift off LED')).toBeDefined();
  hit('Lift off LED'); expect(find('Old LED')).toBeDefined();
});

test('a tab left open while a newer version of the game saves says so, and leaves that progress alone', () => {
  hit('Torch', 'Open it');
  stored = '{"version":7,"rooms":7}'; // another tab, running a newer game
  hit('Switch: off'); expect(message()).toContain('newer version of the game'); expect(message()).not.toContain("won't save");
  expect(stored).toBe('{"version":7,"rooms":7}');
});

// zooming the mat, from the stage 3 play on a phone

test('buttons zoom the mat in and out, and back to the full view, by keyboard too', () => {
  hit('Torch', 'Open it'); expect(find('Full view')).toBeUndefined(); expect(find('Zoom out')).toBeUndefined();
  hit('Zoom in'); expect(zoom.by).toBeGreaterThan(1.3); expect(document.body.classList.contains('zoomed')).toBe(true); expect(focused()).toBe('Zoom in');
  for (let i = 0; i < 6; i++) hit('Zoom in');
  expect(zoom.by).toBe(3); expect(find('Zoom in')!.getAttribute('aria-disabled')).toBe('true');
  hit('Zoom out'); expect(zoom.by).toBeLessThan(3); expect(find('Zoom in')!.getAttribute('aria-disabled')).toBe('false');
  hit('Full view'); expect(zoom).toEqual({ by: 1, x: 0.5, y: 0.5 }); expect(focused()).toBe('Zoom in'); // the button they pressed has gone
  expect(find('Full view')).toBeUndefined(); expect(document.body.classList.contains('zoomed')).toBe(false);
});

test('changing a part or getting a new card keeps the zoom; leaving, opening and flipping start from the full view', () => {
  hit('Torch', 'Open it', 'Zoom in'); const { by } = zoom;
  hit('Switch: off', 'New LED', 'LED, plus side first, from'); expect(title()).toBe('That one died too'); expect(zoom.by).toBe(by);
  hit('Flip'); expect(zoom.by).toBe(1); hit('Zoom in'); expect($('back-of-mat').style.getPropertyValue('--zoom')).toContain('scale(1.5');
  hit('Flip back'); expect(zoom.by).toBe(1);
  hit('Zoom in', 'Back to the room'); expect(zoom.by).toBe(1); expect(find('Zoom in')).toBeUndefined();
  hit('Reading lamp', 'Open it'); expect(zoom.by).toBe(1);
});

// the train: a slider for the trimmer, and two meters

const slider = () => $('slide') as HTMLInputElement, tile = (id: string) => document.querySelector<HTMLElement>(`#tray [data-id="${id}"]`)!;
/** What the browser does as a finger moves the slider, and as it lets go. */
const slideTo = (ohms: number) => { slider().value = String(ohms); slider().dispatchEvent(new Event('input', { bubbles: true })); }, letGo = () => slider().dispatchEvent(new Event('change', { bubbles: true }));
const turnTo = (ohms: number) => { slideTo(ohms); letGo(); };
const GAUGE = ['Post, row 3, column 5', 'Post, row 4, column 5'];
/** Everything but the trimmer: a new resistor in, switched on, the meter across the gauge, and the slider open. */
const nearlyMended = () => {
  hit('Toy train', 'Open it', 'Switch: off', '6800 ohm resistor, from', 'Lift off', 'Test it', 'Put in the tray');
  tile('r6800').click(); hit('Post, row 2, column 3', 'Post, row 3, column 3', ...GAUGE, 'Trimmer');
};

test('tapping the trimmer opens its slider in the tray\'s place, and closing it goes back to its label', () => {
  const app = load(), closed = () => { expect($('turning').hidden).toBe(true); expect($('tray').style.visibility).toBe(''); expect(focused()).toMatch(/^Trimmer, from/); };
  hit('Toy train', 'Open it', 'Trimmer');
  expect($('turning').hidden).toBe(false); expect(document.activeElement).toBe(slider()); expect(slider().value).toBe('1000'); expect($('tray').style.visibility).toBe('hidden');
  expect(find('Turn round')).toBeUndefined(); expect($('turned').textContent).toBe('Gauge: empty.');
  app.escape(); closed();
  hit('Trimmer'); expect(document.activeElement).toBe(slider()); hit('Done'); closed();
  hit('Trimmer', 'Trimmer'); closed();
});

test('while the slider is held, the gauge and the meter follow, and nothing else changes or is saved', () => {
  nearlyMended();
  expect(title()).toBe('Set it to full'); expect($('turned').textContent).toBe('Gauge: nearly full. Meter: 2.6 V.');
  const before = [title(), $('body').textContent, message(), stored, $('choices').innerHTML];
  slideTo(3300); expect($('turned').textContent).toBe('Gauge: full. Meter: 3.0 V.'); expect(slider().getAttribute('aria-valuetext')).toBe('66 percent round. Gauge: full. Meter: 3.0 V.');
  slideTo(5000); expect($('turned').textContent).toBe('Gauge: full. Meter: 3.2 V.'); expect(slider().getAttribute('aria-valuetext')).toMatch(/^100 percent round/);
  expect([title(), $('body').textContent, message(), stored, $('choices').innerHTML]).toEqual(before);
  letGo();
});

test('sliding through full does not mend the train, and letting go there does', () => {
  nearlyMended();
  slideTo(3300); slideTo(5000); letGo();
  expect(title()).toBe('More than full'); expect(saved().gadgets.train!.fixed).toBe(false);
  turnTo(3300); expect(title()).toBe('Now full means full'); expect(saved().gadgets.train!.fixed).toBe(true); expect($('turning').hidden).toBe(false); // still open, to go on playing with
});

test('the card never gets shorter while the slider is open, or the slider would move away from the thumb on a phone', () => {
  Object.defineProperty($('card'), 'offsetHeight', { value: 240 });
  nearlyMended(); expect($('card').style.minHeight).toBe('240px');
  turnTo(5000); expect(title()).toBe('More than full'); expect($('card').style.minHeight).toBe('240px');
  hit('Done'); expect($('card').style.minHeight).toBe('');
});

test('an arrow key counts as let go when it comes up, so holding one down does not stop at full', () => {
  nearlyMended();
  const key = (type: string) => slider().dispatchEvent(new KeyboardEvent(type, { key: 'ArrowRight', bubbles: true }));
  for (const ohms of [2700, 2800, 2900]) { key('keydown'); turnTo(ohms); } // browsers send "change" at every step of a held key
  expect(title()).toBe('Set it to full'); key('keyup'); expect(title()).toBe('Now full means full');
});

test('leaving the slider or the window counts as letting go', () => {
  for (const leave of [() => slider().dispatchEvent(new Event('blur')), () => window.dispatchEvent(new Event('blur')), () => slider().dispatchEvent(new Event('pointercancel'))]) {
    stored = null; load(); nearlyMended(); slideTo(3300); expect(saved().gadgets.train!.fixed).toBe(false);
    leave(); expect(saved().gadgets.train!.fixed).toBe(true);
  }
});

test('the trimmer can be lifted off from beside its slider', () => {
  hit('Toy train', 'Open it', 'Trimmer', 'Lift off');
  expect($('turning').hidden).toBe(true); expect($('held').textContent).toContain('Trimmer'); expect(focused()).toBe('Post, row 3, column 3');
  hit('Test it'); expect(message()).toContain("1000 ohms, the way it's turned now");
});

test("Grandad's meter waits until the story brings it out, and then the two swap places", () => {
  nearlyMended(); turnTo(3300); hit('Done');
  expect(tile('meter')).toBeNull();
  hit("What would Grandad's old meter say?"); expect(tile('meter').textContent).toBe("Grandad's meter"); expect($('tray').firstElementChild).toBe(tile('meter'));
  hit('Less', "Swap to Grandad's meter"); expect(tile('meter').textContent).toBe('Modern meter'); expect(focused()).toBe('Swap to modern meter');
  hit(...GAUGE); expect(message()).toBe("Grandad's meter says 2.0 V, and the gauge has dropped too."); expect(title()).toBe('Less. You called it.');
  expect(find('Gauge')!.textContent).toContain('2.0 V');
  hit('Swap to modern meter'); expect(tile('meter').textContent).toBe("Grandad's meter");
  hit('Back to the room', 'Torch', 'Open it'); expect(tile('meter')).toBeNull();
});

test('mending the train turns it on in the room, where it can be switched off and on', () => {
  nearlyMended(); turnTo(3300);
  hit('Back to the room'); expect(room).toEqual({ on: ['train'], next: 'lamp' });
  hit('Toy train'); expect(title()).toBe('The toy train works');
  hit('Turn it off'); expect(room.on).toEqual([]); hit('Turn it on'); expect(room.on).toEqual(['train']);
});

test('going back to the room with the slider still open closes it, and the room\'s card is its own size', () => {
  Object.defineProperty($('card'), 'offsetHeight', { value: 300 });
  nearlyMended(); turnTo(3300); expect($('turning').hidden).toBe(false);
  hit('Back to the room'); expect($('card').style.minHeight).toBe(''); expect($('turning').hidden).toBe(true); expect($('tray').style.visibility).toBe('');
});

test('Reset or Back with a finger still on the slider neither spoils the fresh mat nor loses the place', () => {
  const ohms = () => { const p = saved().gadgets.train!.placed.find(p => p.part.kind === 'trimmer')!.part; return 'ohms' in p && p.ohms; };
  nearlyMended(); slideTo(5000); find('Reset')!.click(); letGo(); // a tapped button takes no focus on an iPhone, so nothing else says it's over
  expect(ohms()).toBe(1000);
  hit('Trimmer'); slideTo(2500); find('Back to the room')!.click(); letGo(); expect(ohms()).toBe(2500);
});

// the book light: a mat that starts empty

const at_ = ([row, col]: number[]) => `Post, row ${row! + 1}, column ${col! + 1}`;
/** Takes a part from the tray and taps two posts, as anyone would. */
const lay = (id: string, a: number[], b: number[]) => { tile(id).click(); hit(at_(a), at_(b)); };
/** Three LEDs with 100 ohms each on the small pack, switched off. */
const three = () => {
  hit('Book light', 'Open it');
  lay('small', [1, 0], [2, 0]); lay('wire', [1, 0], [0, 0]); lay('switch', [0, 0], [0, 1]); lay('wire', [2, 1], [2, 0]);
  for (const c of [1, 2, 3]) { if (c > 1) { lay('wire', [0, c - 1], [0, c]); lay('wire', [2, c], [2, c - 1]); } lay('r100', [0, c], [1, c]); lay('led', [1, c], [2, c]); }
};

test('making the book light puts it in the room, where it can be switched off and on', () => {
  three(); expect(title()).toBe('Switch it on and see'); expect(saved().gadgets.book!.fixed).toBe(false);
  hit('Switch: off'); expect(title()).toBe('Good night, and good light'); expect(saved().gadgets.book!.fixed).toBe(true);
  hit('Back to the room'); expect(room).toEqual({ on: ['book'], made: true, next: 'lamp' }); expect(title()).toBe('The book light works');
  hit('Book light'); hit('Turn it off'); expect(room).toEqual({ on: [], made: true, next: 'lamp' }); hit('Turn it on'); expect(room.on).toEqual(['book']);
});
test('the book light is never called broken, or mended', () => {
  const mended = { ...pack(start(lamp), 1), fixed: true, on: true };
  stored = JSON.stringify({ ...emptySave, gadgets: { lamp: mended, lights: mended, torch: mended, train: mended } }); load();
  expect(nameOf(find('Book light')!)).toBe('Book light, not made yet, best to make next'); stored = null; load();
  expect(nameOf(find('Book light')!)).toBe('Book light, not made yet'); three(); hit('Switch: off', 'Back to the room');
  expect(nameOf(find('Book light')!)).toBe('Book light, made and on'); expect(nameOf(find('Reading lamp')!)).toBe('Reading lamp, broken, best to mend next'); hit('Book light', 'Turn it off'); expect(nameOf(find('Book light')!)).toBe('Book light, made and off');
});

const bar = (id: string) => $('bars').querySelector<HTMLButtonElement>(`[data-bar="${id}"]`)!;

test('the bars are on the book light and nowhere else, and pressing one says it in full', () => {
  hit('Torch', 'Open it'); expect($('bars').hidden).toBe(true); hit('Back to the room'); expect($('bars').hidden).toBe(true);
  three(); expect($('bars').hidden).toBe(false); expect(bar('light').textContent).toContain('off');
  hit('Switch: off'); expect(bar('light').className).toContain('pass'); expect(bar('light').textContent).toContain('43');
  bar('light').click(); expect(message()).toBe('Light on the page: 43 milliamps. It needs 40.'); expect(nameOf(bar('light'))).toBe('Light on the page: 43 milliamps. It needs 40.');
});
test('bars that change are read out, and ones that stay as they were are not', () => {
  three(); expect($('told').textContent).toBe(''); // the last part changed none of them
  hit('Switch: off'); expect($('told').textContent).toBe('Light on the page: 43 milliamps. It needs 40. Nights it lasts: 30. It needs 30. Nothing cooking: the hottest LED gets 14 milliamps, and 30 is the most.');
  hit('Zoom in'); hit('Back to the room', 'Book light', 'Open it again'); expect($('told').textContent).toBe(''); // opening it isn't a change
});
test('"Clear" empties the mat, and "Undo" brings every part back', () => {
  hit('Open the reading lamp'); expect($('again').textContent).toBe('Reset'); hit('Back to the room');
  three(); const parts = () => document.querySelectorAll('#tags .part').length, was = parts(); expect($('again').textContent).toBe('Clear'); expect(find('Undo')).toBeUndefined();
  hit('Clear'); expect(parts()).toBe(0); expect(title()).toBe('An empty mat'); expect(saved().gadgets.book!.placed).toEqual([]);
  hit('Undo'); expect(parts()).toBe(was); expect(title()).toBe('Switch it on and see'); expect(find('Undo')).toBeUndefined(); expect(document.activeElement).toBe($('title')); expect(saved().gadgets.book!.placed).toHaveLength(was);
});
test('lifting the only part off offers no Undo, since it is still in hand', () => {
  hit('Book light', 'Open it'); lay('led', [0, 0], [0, 1]); hit('LED 1', 'Lift off LED 1'); expect(find('Undo')).toBeUndefined(); expect($('held').textContent).toContain('LED 1');
});
test('the banner says how to put down what is in hand', () => {
  hit('Book light', 'Open it'); const held = (id: string) => { tile(id).click(); return $('held').textContent; };
  expect(held('small')).toBe('Small pack: tap two posts next to each other, plus side first'); expect(held('switch')).toBe('Switch: tap two posts next to each other'); expect(held('wire')).toBe('Wire: tap any two posts');
  lay('led', [0, 0], [0, 1]); expect(held('led')).toBe('LED: tap two posts next to each other, plus side first, or tap a part to swap');
  lay('small', [1, 0], [2, 0]); expect(held('big')).toBe('Bigger pack: tap the pack on the mat to swap them'); hit('Post, row 1, column 4'); expect(message()).toContain('One set of batteries at a time'); expect($('holding').hidden).toBe(false);
  hit('Small pack, from'); expect(find('Bigger pack, from')).toBeDefined();
});

test('"Build it for real" opens the building page, and closing it comes back to the same button and the same mat', () => {
  const app = load(); three(); hit('Switch: off'); const was = stored, parts = document.querySelectorAll('#tags .part').length;
  for (const close of [() => window.dispatchEvent(new PopStateEvent('popstate')), () => app.escape()]) {
    hit('Build it for real'); expect($('guide').hidden).toBe(false); expect($('guide').textContent).toContain('three AAA batteries');
    close(); expect($('guide').hidden).toBe(true); expect(focused()).toBe('Build it for real'); expect(document.querySelectorAll('#tags .part').length).toBe(parts); expect(stored).toBe(was);
  }
});
test('the building page is for the light on the mat now, not one that passed before', () => {
  three(); hit('Switch: off', 'LED 3', 'Lift off LED 3'); expect(title()).toBe('Not enough to read by yet'); expect(find('Build it for real')).toBeUndefined();
});
/** An imported style sheet comes empty in a test, so it's read from its file. */
const css = (globalThis as unknown as { process: { getBuiltinModule(id: 'fs'): { readFileSync(file: string, as: 'utf8'): string } } }).process.getBuiltinModule('fs').readFileSync('src/style.css', 'utf8');
test('on a phone, the style that hides the tray behind a part in hand is one that the page can match', () => {
  document.body.innerHTML = page.slice(page.indexOf('<body>') + 6, page.indexOf('</body>')).replace(/<script.*<\/script>/, ''); const rule = /^\s*(#holding:not\(\[hidden\]\)[^{]*#tray) \{([^}]*)\}/m.exec(css)!;
  expect(document.querySelector(rule[1]!)).toBeNull(); document.getElementById('holding')!.hidden = false; expect(document.querySelector(rule[1]!)).toBe(document.getElementById('tray')); expect(rule[2]).toMatch(/opacity: 0;.*pointer-events: none;/); // unseen, it would still lie over the banner's buttons
});
test("in a room the card's buttons stay in view while its words scroll, and on a mat they scroll with them", () => {
  const rule = /^(body\[data-room\][^{]*#choices) \{([^}]*)\}/m.exec(css)!, choices = () => document.getElementById('choices')!; expect(rule[2]).toMatch(/position: sticky; bottom: -20px; margin: 0 -12px -20px; padding: 0 12px 20px;/); /* the three go together, or the buttons move on a card that fits */ expect(rule[2]).toMatch(/background: var\(--paper\)/);
  document.body.innerHTML = page.slice(page.indexOf('<body>') + 6, page.indexOf('</body>')).replace(/<script.*<\/script>/, ''); createApp(stage, { on: true, play() {} }, openStore({ getItem: () => null, setItem() {} } as unknown as Storage), () => ++clock);
  expect(choices().matches(rule[1]!)).toBe(true); [...document.querySelectorAll('button')].find(b => b.textContent === 'Open the reading lamp')!.click(); expect(document.getElementById('back')!.hidden).toBe(false); expect(choices().matches(rule[1]!)).toBe(false);
});
