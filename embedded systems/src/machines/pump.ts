// The oil pump: it waits for an echo that sometimes never comes, with the pump left on.
import { createChip } from '../chip/chip';
import type { Program } from '../chip/compile';
import type { Machine } from '../game/game';
import { ASK, ECHO, MOTOR, tank } from './machinery';
import { asFound, early, ending, mend, MS, PICK, TOO_MANY, whatIf } from './shared';

const program = `#include "pico/stdlib.h"

#define PING 12  // asks the gauge
#define ECHO 13  // and it answers
#define PUMP 15

void set_up() {
  gpio_init(PING);
  gpio_set_dir(PING, GPIO_OUT);
  gpio_init(ECHO);
  gpio_init(PUMP);
  gpio_set_dir(PUMP, GPIO_OUT);
}

// how far down the oil is, in cm
int measure() {
  gpio_put(PING, 1);
  sleep_us(10);
  gpio_put(PING, 0);
  while (!gpio_get(ECHO)) { }
  uint32_t from = time_us_32();
  while (gpio_get(ECHO)) { }
  return (time_us_32() - from) / 58;
}

int main() {
  set_up();
  while (true) {
    int down = measure();
    if (down > 30) gpio_put(PUMP, 1);
    if (down < 10) gpio_put(PUMP, 0);
    sleep_ms(100);
  }
}`;
const WAITING = 20; // the line that waits for the echo to begin
const guarded = (ms: number) => program.replace('stdlib.h"', 'stdlib.h"\n#include "hardware/watchdog.h"').replace('(PUMP, GPIO_OUT);\n', `$&  watchdog_enable(${ms}, true);\n`).replace('int down = measure();', 'watchdog_update();\n    $&');

const LOW = 0.2, FILLING = 0.7;
/** Runs it against a tank for a while. Says whether it spilt, whether it ran dry, and how often the watchdog had to step in. */
function keep(program: Program, seconds: number, goesQuiet?: number) {
  const oil = tank(), chip = createChip(program, oil), pumping = () => chip.level(MOTOR) > 0;
  let least = 1, most = 0;
  const wrong = () => oil.trouble > 0 || least < LOW || chip.edges.length > TOO_MANY; // there's no more to learn after that
  const go = (ms: number, until = () => false) => {
    for (let left = ms; left > 0 && !until() && !wrong(); left -= 20) {
      chip.run(20 * MS);
      least = Math.min(least, oil.place);
      most = Math.max(most, oil.place);
    }
  };
  if (goesQuiet !== undefined) {
    go(20_000, () => pumping() && oil.place > FILLING); // just as it's filling up
    oil.foam = true;
    go(goesQuiet);
    oil.foam = false;
  }
  go(seconds * 1000);
  if (oil.trouble && chip.guarded && !chip.restarts) chip.run(9000 * MS); // is the watchdog late, or never coming?
  return { spilt: oil.trouble > 0, dry: least < LOW, moved: most > 0.62, restarts: chip.restarts, chatters: chip.edges.length > TOO_MANY };
}

export const pump: Machine = {
  id: 'pump',
  name: 'oil pump',
  note: "Nine days in ten it's as good as gold. Then it freezes, switched on, and I'm up to my ankles in lamp oil.",
  program,
  parts: [
    {
      kind: 'gauge', name: 'Gauge', pins: [ASK, ECHO], states: ['clear', 'under foam'], verb: 'Put foam on its gauge',
      graph: { full: 1.15, wants: 1, says: 'The oil in the tank' },
    },
    {
      kind: 'pump', name: 'Pump', pins: [MOTOR],
      tells(chip, { place = 0, trouble = 0 }) {
        const on = chip.level(MOTOR) > 0;
        return [`${on ? 'Pump: on' : 'Pump: off'}, ${trouble > 0 ? 'oil on the floor' : `tank ${Math.round(place * 100)}% full`}`, on];
      },
    },
  ],
  world: () => tank(fill => fill % 3 === 1),
  canStop: true,
  seconds: 10,
  whatIf: ['restless'],
  trial(got) {
    const plain = keep(got, 15);
    if (plain.chatters) return 'chatters';
    if (plain.restarts > 3) return 'restless';
    if (plain.spilt) return 'floods';
    if (plain.dry) return plain.moved ? 'short' : 'dry';
    const once = keep(got, 11, 90);
    if (once.spilt) return once.restarts ? 'slow dog' : 'spills';
    if (once.dry) return 'gives up';
    const long = keep(got, 6, 5000);
    return long.spilt ? 'blind' : long.dry ? 'gives up' : 'works';
  },
  instead: trial => ({
    restless: "Now the watchdog keeps starting the chip again, even when there's nothing wrong.",
    chatters: 'Now it switches the pump on and off thousands of times a second. No pump could stand that.',
    floods: "Now it pumps until the tank overflows, even on a good day.",
    short: "Now the pump comes on, but it doesn't keep the tank from running low.",
    dry: 'Now the pump never comes on, and the tank runs dry.',
    spills: 'It still freezes with the pump on when an echo goes missing, and the tank still overflows.',
    'slow dog': "Nearly. The watchdog does start the chip again, but by then there's oil on the floor.",
    'gives up': "Nearly. It doesn't spill, but once an echo has gone missing it never gets going again.",
    blind: 'Nearly. It gets over one missing echo. But if the gauge stays quiet for a few seconds, it goes on pumping without knowing how full the tank is.',
  })[trial] ?? '',
  notice: g => (asFound(g) ? [...((g.world.trouble ?? 0) > 0 ? ['watched'] : []), ...(!g.running && g.world.lost && g.chip.line === WAITING ? ['found'] : [])] : []),
  manual: {
    about: 'A watchdog is a timer inside the chip that expects to hear from your program. If it hears nothing for too long, it starts the chip again, and every pin lets go.',
    entries: [
      ['#include "hardware/watchdog.h"', 'Goes at the top, with the other one.'],
      ['watchdog_enable(ms, true)', 'Switches it on, and says how long it should wait. It can wait 8388 ms at most.'],
      ['watchdog_update()', 'Tells it that all is well. It starts waiting from the beginning again.'],
      ['watchdog_caused_reboot()', "true if the watchdog is the reason that the program has just started, and not somebody switching it on."],
      ['The gauge', 'Send it a ping, and it answers with a pulse: 58 microseconds for each centimetre down to the oil. Now and then it misses the ping, and never answers. Foam does the same.'],
    ],
  },
  steps: [
    {
      id: 'watch',
      title: "It's fine, until it isn't",
      body: "The pump should come on when the oil is getting low, and go off before the tank is full. Press Run, and keep an eye on it. The strip draws how full the tank is, and the dashed line is the brim. You won't have to wait a week.",
      hints: ["It goes wrong while the tank is filling for the first time. You can also hold the gauge's label, to put some foam in its way.", 'Press Run, and wait about nine seconds.'],
      done: g => g.did.has('watched') || g.did.has('found'),
    },
    {
      id: 'find',
      title: "What's it doing?",
      body: "There's oil on the floor, and the pump is still on. The chip hasn't crashed: it's as busy as ever. Find out what it's so busy with.",
      hints: ["When it's gone wrong, press Pause and look at the program. Then press One line, more than once.", 'Run it until the tank overflows, then press Pause. The marked line is the one it can\'t get past.'],
      done: g => g.did.has('found'),
    },
    mend(
      'Waiting for ever',
      "Line 20 waits for the echo to begin. Nearly always it does. But when the gauge misses its cue there's no echo, so the chip goes round and round on that line, and never gets to the part that turns the pump off. You could limit how long that line waits. But there's always another way to get stuck that nobody thought of, so chips have a **watchdog**, which starts them again if they go quiet. When a chip starts, every pin lets go, and so the pump stops.",
      "Switch the watchdog on once, in set_up. Then tell it all is well once each time round the loop, and nowhere else.",
      'Under line 1, write #include "hardware/watchdog.h" At the end of set_up, write watchdog_enable(1000, true); As the first line inside while (true) in main, write watchdog_update(); Then press Load.',
      {
        spills: ["Is the watchdog switched on? And could the program still be feeding it while it's stuck?", 'Put watchdog_enable(1000, true); at the end of set_up, and watchdog_update(); just once, in the loop in main. If it goes inside the loop on line 20, the watchdog never finds out.'],
        'slow dog': ['How long does the tank take to overflow, once it has gone wrong?', 'Make it watchdog_enable(1000, true); so that it waits for one second.'],
        restless: ['How long does the loop in main take to go round? And when does the watchdog hear from it?', 'Put watchdog_update(); inside the loop in main, and give the watchdog longer than one time round: watchdog_enable(1000, true);'],
        blind: ["If you can't tell how full the tank is, what's the safe thing to do with the pump?", 'When you give up waiting, turn the pump off: gpio_put(PUMP, 0); Or let the watchdog do it.'],
        'gives up': ['What does the program do after it has stopped waiting?', 'It should go back to measuring, once every 100 ms, so that it notices when the gauge is back.'],
      },
    ),
    {
      id: 'works',
      title: "It still gets stuck, and it doesn't matter",
      body: g => `${/watchdog_enable/.test(g.loaded) ? "The gauge still misses a ping now and then. But within a second the pump is off, and the chip has started again as if nothing had happened. The line under the program says how often. In a real machine you'd want to know, so programs ask `watchdog_caused_reboot()` when they start, and make a note." : "The gauge still misses a ping now and then, and your program stops waiting for it. That's the best cure for a fault you know about. For the ones you don't, there's the **watchdog**, which starts the chip again if it goes quiet. It's in the manual."} Nearly everything that has to run for years without anyone looking has one.`,
      hints: ["Hold the gauge's label for a few seconds, and watch the pump.", PICK],
      choices: [{ label: "What if the watchdog's in a hurry?", did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: "A second is a long time to leave a pump running. Say the watchdog only waits 50 ms. What will happen?",
      hint: 'How long does the program take to go round its loop once, when all is well?',
      right: 'It restarts over and over', wrong: ['It catches a freeze sooner', 'Nothing, unless it freezes'],
      how: 'Make the watchdog wait 50 ms, press Load, and read the line under the program.',
      howHints: ["It's the first number in the brackets of watchdog_enable.", 'Press Write it for me, then Load. Give it a couple of seconds.'],
      sheet: guarded(50),
      seen: g => g.trial === 'restless' && g.chip.restarts >= 5,
      answer: 'It starts again, and again, and again',
      because: "The loop sleeps for 100 ms, so 50 ms after it started the watchdog has heard nothing, and thinks the worst. The chip never once gets to the end of its loop. A watchdog has to wait longer than your program's longest honest pause, and less time than it takes for something to go badly wrong. Here, that's more than 100 ms, and less than a couple of seconds.",
    }),
    ending('The floor is dry'),
  ],
  early: early('It never spills a drop, even when the gauge goes quiet'),
  back: {
    after: 'winter',
    note: "The dog kept biting, so the relief keeper feeds it more often. Good-hearted, that one. I'm up to my ankles again.",
    program: guarded(1000).replace('while (!gpio_get(ECHO)) { }', 'while (!gpio_get(ECHO)) {\n    watchdog_update();  // good dog\n  }'),
    hints: [
      "What is the watchdog there to notice? Who's feeding it when that happens?",
      "Take watchdog_update(); out of the loop that waits for the echo, so that it says while (!gpio_get(ECHO)) { } again. The one in main is the only one it needs. Then press Load.",
    ],
    was: "The watchdog was there, it was switched on, it was being fed, and it did nothing at all. It was being fed by the very loop that gets stuck. A watchdog that's asked whether the chip is **running** will always say yes. It should be asked whether the **work** is getting done. So feed it in one place, that the program only gets to when all is well. The lens controller has to get itself out of trouble too.",
  },
};
