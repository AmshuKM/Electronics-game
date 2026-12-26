// The remote switch: every message is sealed, and nobody looks at the seal.
import { createChip } from '../chip/chip';
import type { Choice, Game, Machine } from '../game/game';
import { HEARS } from './airwaves';
import { doorstep, KEY, LIGHT, type Caller } from './gallery';
import { asFound, early, ending, mend, MS, PICK, whatIf } from './shared';

const program = `#include "pico/stdlib.h"

#define RADIO 9
#define LIGHT 15

// a ~, a number (two bytes), an order,
// and the seal (four bytes)
uint8_t message[8];

void set_up() {
  gpio_init(LIGHT);
  gpio_set_dir(LIGHT, GPIO_OUT);
  uart_init(uart1, 9600);
  gpio_set_function(
    RADIO, GPIO_FUNC_UART);
}

// waits for a whole message
void listen() {
  while (uart_getc(uart1) != '~') { }
  message[0] = '~';
  for (int i = 1; i < 8; i++) {
    message[i] = uart_getc(uart1);
  }
}

int main() {
  set_up();
  while (true) {
    listen();
    if (message[3] == '1') {
      gpio_put(LIGHT, 1);
    }
    if (message[3] == '0') {
      gpio_put(LIGHT, 0);
    }
  }
}`;
const OBEYS = [31, 32, 34, 35]; // the lines that do as they're told
const bytes = KEY.map(b => `0x${b.toString(16).toUpperCase().padStart(2, '0')}`);
export const SEAL = `#include "mbedtls/md.h"

// only the remote and this chip know it
const uint8_t KEY[] = {
  ${bytes.slice(0, 6).join(', ')},
  ${bytes.slice(6, 12).join(', ')},
  ${bytes.slice(12).join(', ')} };
uint8_t seal[32];

// whether it was sealed with that key
bool is_sealed() {
  mbedtls_md_hmac(
    mbedtls_md_info_from_type(
      MBEDTLS_MD_SHA256),
    KEY, 16, message, 4, seal);
  for (int i = 0; i < 4; i++) {
    if (message[4 + i] != seal[i]) {
      return false;
    }
  }
  return true;
}`;
export const GUARDED: [string, string][] = [
  ['int main() {', `${SEAL}\n\nint main() {`], ['  while (true) {\n    listen();\n', '  int last = 0;\n  while (true) {\n    listen();\n    if (!is_sealed()) continue;\n    int number =\n      message[1] << 8 | message[2];\n    if (number <= last) continue;\n    last = number;\n'],
];

const PLUG: Choice = { label: 'Pull the plug', breaks: { part: 'plug', says: 'The plug is out, and everything the chip was only remembering has gone.', mend: 'Plug it back in' } };
const fooled = (g: Game) => (g.world.trouble ?? 0) > 0;

export const remote: Machine = {
  id: 'remote',
  name: 'remote switch',
  note: "I can turn the jetty light on from my bed. It turns out that somebody else can, too. They like to do it at three in the morning.",
  program,
  parts: [
    { kind: 'remote', name: 'Remote', pins: [], states: ['up', 'pressed'], verb: 'Press the remote' },
    { kind: 'radio', name: 'Radio', pins: [HEARS], tells: (_, { onAir, from }) => [`Radio: ${onAir ? from : 'quiet'}`, !!onAir] },
    { kind: 'lamp', name: 'Jetty light', pins: [LIGHT] },
  ],
  world: () => doorstep(),
  canStop: true,
  shows: 'messages',
  message: ([, high = 0, low = 0, order, ...seal]) => `Number ${high * 256 + low} says ${order === 0x31 ? 'on' : order === 0x30 ? 'off' : 'something odd'}. Its seal is ${seal.map(b => b.toString(16).toUpperCase().padStart(2, '0')).join(' ')}.`,
  seconds: 8,
  whatIf: [],
  trial(got) {
    const world = doorstep(false), chip = createChip(got, world);
    /** Lets somebody send a message, and gives back what the light is doing afterwards. */
    const say = (who: Caller, order?: '1' | '0') => { world.send(who, order?.charCodeAt(0)); chip.run(50 * MS); return chip.level(LIGHT); };
    chip.run(50 * MS);
    if (say('keeper') !== 1 || say('keeper') !== 0 || say('keeper') !== 1 || say('keeper') !== 0) return chip.stopped?.crashed ? 'crashes' : 'deaf';
    for (const order of ['1', '0'] as const) {
      const right = +(order === '0');
      if (say('forger', order) !== right || say('forger', order) !== right) return 'anyone';
      if (say('recorder', order) !== right) return 'copies';
      if (say('keeper') !== 1 - right) return 'locked out';
    }
    for (let i = 0; i < 3; i++) say('lost'); // the light was off, so it still is, and the next message says so
    if (say('keeper') !== 0 || say('keeper') !== 1) return 'falls behind';
    if (say('recorder', '0') !== 1 || say('forger', '0') !== 1) return 'copies';
    return chip.stopped?.crashed ? 'crashes' : 'works';
  },
  instead: trial => ({
    anyone: 'It still does whatever a stranger says, as long as they say it the right way.',
    copies: "Now nobody can make up a message of their own. But the stranger has recorded one of the keeper's, and plays it back.",
    'locked out': 'A stranger can lock the keeper out now. One made-up message with a high number, and it takes no notice of the keeper ever again.',
    'falls behind': "Nearly. But when one of the keeper's messages gets lost on the way, it takes no notice of any that come after.",
    deaf: "Now it doesn't do what the keeper says, either.",
    crashes: 'Now the chip crashes.',
  })[trial] ?? '',
  notice: g => (asFound(g) ? [...(fooled(g) ? ['watched'] : []), ...(g.world.from === 'a stranger' && OBEYS.some(line => g.trail.includes(line)) ? ['found'] : [])] : []),
  manual: {
    about: "Each message has a number and a seal. The remote counts up by one for each message it sends. It works the seal out from the message and a secret key, and nobody could do that without the key.",
    entries: [
      ['~', 'The first byte of every message.'],
      ['message[1], message[2]', "The message's number, the big half first."],
      ['message[3]', "The order: '1' for on, and '0' for off."],
      ['message[4] to message[7]', 'The first four bytes of the seal. A stranger who guesses has one chance in four billion.'],
      ['mbedtls_md_hmac(…)', 'Works out the seal for some bytes and a key. It comes with the Pico\'s kit, and people have been trying to break it for a long time. Never invent one of your own.'],
      ['KEY', "Here it's on the sheet, for all to see. A real one is different for every box, and never goes anywhere that a stranger might read it."],
      ['continue;', 'Goes straight on to the next time round the loop.'],
    ],
  },
  steps: [
    {
      id: 'watch',
      title: "It's three in the morning",
      body: "Press Run, and press the keeper's remote a few times. The jetty light should go on and off. Then leave it alone for a while, and watch it.",
      hints: ['The label on the radio says who is talking.', "Press Run, then the Remote label. Then wait about six seconds."],
      done: g => g.did.has('watched') || g.did.has('found'),
    },
    {
      id: 'find',
      title: 'Why does it listen to them?',
      body: "The messages are drawn under the program, just as they came. Compare the keeper's with the stranger's. What's different? And which of those bytes does the program ever look at?",
      hints: ['The manual says what each byte is for. Go through a message one line at a time, and see which ones are used.', `Put the cursor on line ${OBEYS[0]} and press Stop here. It stops there after each message. When the radio says it was the stranger, press One line a few times, and see what the program looks at.`],
      done: g => g.did.has('found'),
    },
    {
      ...mend(
        'It never asks who is there',
        "Anybody with a radio can say \"on\". A sum at the end wouldn't help, as it did for the buoy, because a stranger can add up too. What they can't do is **seal** it. The remote has been doing that all along, with a **key** that only it and this chip know. Change one bit of the message, and the seal is a different one. All the switch has to do is work it out as well, and compare.",
        "Work out the seal, and take no notice of a message that hasn't got the right one.",
        'Press Give me a way to check. Then, after listen(); write if (!is_sealed()) continue; and press Load.',
        {
          anyone: ['Is the seal looked at before the order is?', 'Just after listen(); write if (!is_sealed()) continue;'],
          copies: [
            "What's different about a message that's being sent for the second time? The remote thought of that.",
            'Before the loop, write int last = 0; After the check of the seal, write int number = message[1] << 8 | message[2]; if (number <= last) continue; last = number;',
            "It's not a forgery. It's old.",
            "The seal on it is a good one, because the keeper made it. The stranger just recorded it, and played it back. They don't even need to know what it says. So a seal isn't enough. The switch has to know that a message is **new**. That's what the number is for: it goes up by one each time, and the seal covers it, so nobody can change it.",
          ],
          'locked out': ['Whose number is it remembering?', 'Check the seal first, and only then look at the number. Move last = number; below both checks.'],
          'falls behind': ['Does the number have to be exactly one more than the last?', 'Any bigger number will do: if (number <= last) continue; last = number; And use both bytes: message[1] << 8 | message[2]'],
          deaf: ['Which messages is it turning away?', 'KEY is 16 bytes, and the seal covers the first 4 bytes of the message. Remember only the numbers of messages with a good seal.'],
        },
      ),
      choices: [{ label: 'Give me a way to check', adds: SEAL }],
    },
    {
      id: 'works',
      title: 'Good night',
      body: "The stranger can still shout, and nobody listens. But don't stop there. Ask what they could do next. They could make so much noise that the keeper can't be heard. They could steal the remote, or open this box and read the key. You can't stop everything. So ask who would want to, what it would cost them, and what you'd lose. For a light on a jetty, this will do.",
      hints: ['Watch the messages for a while. Can you tell which are made up, and which are recorded?', PICK],
      choices: [{ label: 'What if the power goes?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: 'The stranger is still out there, with one of your old messages on tape. Now the power goes, just for a moment. What happens when it comes back?',
      hint: 'Where does the program keep the last number?',
      right: 'The old tape works again', wrong: ['Nothing changes', 'The keeper is locked out'],
      how: "Press the keeper's remote twice, so there's something to record. Pull the plug, and put it back. Then wait and see.",
      howHints: ['The stranger tries something every three seconds.', "Press the Remote label twice. Press Pull the plug, then Plug it back in. Wait about seven seconds."],
      sheet: GUARDED.reduce((s, [a, b]) => s.replace(a, b), program),
      choices: [PLUG],
      seen: g => g.chip.powered && g.chip.outages > 0 && fooled(g),
      answer: 'The old tape works',
      because: "The last number was only in its memory, so the switch has forgotten which messages it has heard. The stranger might even have cut the power on purpose. The cure is the logbook's: save the number in the flash. There's one more weak spot. The key is in every box that checks it. There are seals with **two keys**, one that can only make them and one that can only check them, and then it doesn't matter who reads the second. That's how updates are signed. Without that, a stranger could send your lens a program of their own.",
    }),
    ending('Only the keeper can wake you', "You found it by comparing what was sent with what was looked at. To go on and find the tape, you had to think like the stranger."),
  ],
  early: early("It does as the keeper says, and nobody else"),
};
