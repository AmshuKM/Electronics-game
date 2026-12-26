import { expect, test } from 'vitest';
import { start } from '../game/game';
import { emptySave, pack, type Save } from '../save/record';
import { roomCard, suggested, THINGS, type ThingId } from './house';

const house = (...fixed: ThingId[]): Save => ({
  ...emptySave, gadgets: Object.fromEntries(fixed.map(id => [id, { ...pack(start(THINGS.find(t => t.id === id)!.gadget), 1), fixed: true, on: true }])),
});
const labels = (save: Save, picked: ThingId | null) => roomCard(save, picked).buttons.map(b => b.label);

test('the first thing that is still broken is suggested, in order', () => {
  expect(suggested(emptySave)).toBe('lamp'); expect(suggested(house('lamp'))).toBe('lights');
  expect(suggested(house('lights'))).toBe('lamp'); expect(suggested(house('lamp', 'lights'))).toBe('torch');
  expect(suggested(house('lamp', 'lights', 'torch'))).toBe('train'); expect(suggested(house('lamp', 'lights', 'torch', 'train'))).toBe('book');
  expect(suggested(house('book'))).toBe('lamp'); expect(suggested(house('lamp', 'lights', 'torch', 'train', 'book'))).toBeNull();
});

test('first visit', () => {
  const card = roomCard(emptySave, null);
  expect(card.title).toBe("The reading lamp won't turn on"); expect(card.body).toContain('has stopped working');
  expect(card.buttons).toEqual([{ label: 'Open the reading lamp', does: 'open', thing: 'lamp' }]);
});

test('one mended: whichever it was, the other is next', () => {
  expect(roomCard(house('lamp'), null)).toMatchObject({ title: 'One thing works again', body: 'Next, the fairy lights.', buttons: [{ label: 'Open the fairy lights', thing: 'lights' }] });
  expect(roomCard(house('lights'), null)).toMatchObject({ title: 'One thing works again', body: 'Next, the reading lamp.', buttons: [{ label: 'Open the reading lamp', thing: 'lamp' }] });
});

test('two mended: whichever they were, the third is next', () => {
  expect(roomCard(house('lamp', 'lights'), null)).toMatchObject({ title: 'Two things work again', body: 'Next, the torch.', buttons: [{ label: 'Open the torch', does: 'open', thing: 'torch' }] });
  expect(roomCard(house('torch', 'lamp'), null)).toMatchObject({ title: 'Two things work again', body: 'Next, the fairy lights.' });
});

test('three mended: the last one is next', () => {
  expect(roomCard(house('lamp', 'lights', 'torch'), null)).toEqual({ title: 'Three things work again', body: 'Next, the toy train.', buttons: [{ label: 'Open the toy train', does: 'open', thing: 'train' }] });
  expect(roomCard(house('train', 'lights', 'torch'), null)).toMatchObject({ title: 'Three things work again', body: 'Next, the reading lamp.' });
});

test('all four mended: the book light is what is left, and it was never broken', () => {
  expect(roomCard(house('lamp', 'lights', 'torch', 'train'), null)).toEqual({
    title: 'Four things work again', body: "One thing left, and it isn't broken. Someone would like a light to read by.", buttons: [{ label: 'Open the book light', does: 'open', thing: 'book' }],
  });
});
test('the book light never works "again", so only mended things are counted', () => {
  expect(roomCard(house('book'), null)).toMatchObject({ title: 'The book light works', body: 'Next, the reading lamp.', buttons: [{ label: 'Open the reading lamp' }] });
  expect(roomCard(house('book', 'lamp', 'torch'), null)).toMatchObject({ title: 'Two things work again', body: 'Next, the fairy lights.' });
});
test('all five done finishes the room', () => {
  expect(roomCard(house('lamp', 'lights', 'torch', 'train', 'book'), null)).toEqual({ title: 'The living room is finished', body: 'Everything works, and the hallway door has opened a crack.', buttons: [{ label: 'Go through', does: 'go', thing: 'hallway' }] });
});
test('the book light shows its note, and says what is easier first', () => {
  const card = roomCard(emptySave, 'book');
  expect(card).toMatchObject({ title: 'The book light', body: "This one's easier after the reading lamp.", buttons: [{ label: 'Open it', does: 'open', thing: 'book' }] }); expect(card.note).toContain('lasts a month on one set of batteries');
  expect(roomCard(house('lamp', 'lights', 'torch', 'train'), 'book').body).toBe(''); expect(labels(house('book'), 'book')).toEqual(['Turn it off', 'Open it again']);
});

test('the torch shows its note, and says what is easier first', () => {
  const card = roomCard(emptySave, 'torch');
  expect(card).toMatchObject({ title: 'The torch', body: "This one's easier after the reading lamp.", buttons: [{ label: 'Open it', does: 'open', thing: 'torch' }] }); expect(card.note).toContain('about a second');
  expect(roomCard(house('lamp', 'lights'), 'torch').body).toBe('');
});

test('something broken shows its note, and what is easier first only when that is still broken', () => {
  const before = roomCard(emptySave, 'lights');
  expect(before).toMatchObject({ title: 'The fairy lights', body: "This one's easier after the reading lamp.", buttons: [{ label: 'Open them', does: 'open', thing: 'lights' }] });
  expect(before.note).toContain('went dark last winter');
  expect(roomCard(house('lamp'), 'lights').body).toBe('');
  expect(roomCard(emptySave, 'lamp')).toMatchObject({ title: 'The reading lamp', body: '', buttons: [{ label: 'Open it' }] });
});

test('something mended can be switched and opened again', () => {
  expect(roomCard(house('lamp'), 'lamp').title).toBe('The reading lamp works'); expect(labels(house('lamp'), 'lamp')).toEqual(['Turn it off', 'Open it again']);
  expect(roomCard(house('lights'), 'lights').title).toBe('The fairy lights work'); expect(labels(house('lights'), 'lights')).toEqual(['Turn them off', 'Open them again']);
  const off = house('lamp');
  off.gadgets.lamp!.on = false;
  expect(roomCard(off, 'lamp').buttons).toEqual([{ label: 'Turn it on', does: 'toggle', thing: 'lamp' }, { label: 'Open it again', does: 'open', thing: 'lamp' }]);
});

test('the train shows its note, and says what is easier first', () => {
  const card = roomCard(emptySave, 'train');
  expect(card).toMatchObject({ title: 'The toy train', body: "This one's easier after the reading lamp.", buttons: [{ label: 'Open it', does: 'open', thing: 'train' }] }); expect(card.note).toContain('stopped dead');
  expect(roomCard(house('lamp', 'lights', 'torch'), 'train').body).toBe('');
});
