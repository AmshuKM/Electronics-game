// The harbour alarm: two tasks that each need the lamp and the horn, and reach for them in opposite orders.
import { createChip } from '../chip/chip';
import type { Game, Machine } from '../game/game';
import { asFound, BUTTON, early, ending, mend, MS, OUTPUT, PICK, stretches, TOO_MANY, whatIf } from './shared';

const HORN = OUTPUT, LAMP = 13;
const program = `#include "pico/stdlib.h"
#include "FreeRTOS.h"
#include "task.h"
#include "semphr.h"

#define LAMP 13
#define BUTTON 14
#define HORN 15

SemaphoreHandle_t lamp;
SemaphoreHandle_t horn;

void set_up() {
  gpio_init(LAMP);
  gpio_set_dir(LAMP, GPIO_OUT);
  gpio_init(HORN);
  gpio_set_dir(HORN, GPIO_OUT);
  gpio_init(BUTTON);
  gpio_pull_up(BUTTON);
  lamp = xSemaphoreCreateMutex();
  horn = xSemaphoreCreateMutex();
}

void wait_ms(int ms) {
  vTaskDelay(pdMS_TO_TICKS(ms));
}

// one long signal, every two seconds
void fog_task(void *unused) {
  while (true) {
    xSemaphoreTake(horn, portMAX_DELAY);
    gpio_put(HORN, 1);
    wait_ms(300);  // the horn wakes up
    xSemaphoreTake(lamp, portMAX_DELAY);
    gpio_put(LAMP, 1);
    wait_ms(400);
    gpio_put(LAMP, 0);
    gpio_put(HORN, 0);
    xSemaphoreGive(lamp);
    xSemaphoreGive(horn);
    wait_ms(1400);
  }
}

// three short ones, for a ship in need
void ship_task(void *unused) {
  while (true) {
    while (gpio_get(BUTTON)) wait_ms(5);
    xSemaphoreTake(lamp, portMAX_DELAY);
    gpio_put(LAMP, 1);
    wait_ms(300);  // the lamp warms up
    xSemaphoreTake(horn, portMAX_DELAY);
    for (int i = 0; i < 3; i++) {
      gpio_put(HORN, 1);
      wait_ms(100);
      gpio_put(HORN, 0);
      wait_ms(100);
    }
    gpio_put(LAMP, 0);
    xSemaphoreGive(horn);
    xSemaphoreGive(lamp);
  }
}

int main() {
  set_up();
  xTaskCreate(fog_task, "fog",
    256, NULL, 1, NULL);
  xTaskCreate(ship_task, "ship",
    256, NULL, 2, NULL);
  vTaskStartScheduler();
}`;

const [SHIP_TAKES, SHIP_OPENS] = ['    xSemaphoreTake(lamp, portMAX_DELAY);\n    gpio_put(LAMP, 1);\n    wait_ms(300);  // the lamp warms up\n    xSemaphoreTake(horn, portMAX_DELAY);\n', '    xSemaphoreTake(horn, portMAX_DELAY);\n    xSemaphoreTake(lamp, portMAX_DELAY);\n    gpio_put(LAMP, 1);\n    wait_ms(300);  // the lamp warms up\n'];
/** The same program with both tasks reaching for the horn first. */
export const ordered = program.replace(SHIP_TAKES, SHIP_OPENS);

const LATEST = 1500, PRESSES = 14; // milliseconds that a ship can wait for its alarm to start, and how many ships there are
/** Whoever is waiting for a lock that somebody has. */
const stuck = (chip: Pick<Game['chip'], 'jobs' | 'holder'>) => chip.jobs().filter(j => j.is === 'waiting' && j.until === Infinity && chip.holder(j.on!).owner);
/** Whether two tasks are waiting for each other, so that neither ever will go on. */
const isJammed = (g: Game) => stuck(g.chip).length > 1;

export const harbour: Machine = {
  id: 'harbour',
  name: 'harbour alarm',
  note: "One long one for fog, and three short ones for a ship in trouble. On quiet nights it never puts a foot wrong. On a busy night it stops dead, with the horn going, until somebody pulls the plug.",
  program,
  parts: [
    { kind: 'lamp', name: 'Lamp', pins: [LAMP] },
    { kind: 'button', name: 'Alarm', pins: [BUTTON] },
    { kind: 'horn', name: 'Horn', pins: [HORN] },
  ],
  canStop: true,
  shows: 'jobs',
  seconds: 5,
  whatIf: ['late'],
  trial(got) {
    const chip = createChip(got), pulses = () => stretches(chip, HORN).slice(0, -1).filter(s => s.level), shorts = () => pulses().filter(s => s.lasts < 300 * MS), pressed: number[] = [];
    /** Whether a signal was neither long nor short. */
    const broken = () => pulses().some(s => s.lasts < 550 * MS && Math.abs(s.lasts - 100 * MS) > 30 * MS);
    chip.run(900 * MS);
    for (let i = 0; i < PRESSES; i++) {
      chip.run((150 + (i * 370) % 2000) * MS); // so that each ship comes at another moment of the fog signal's round
      const before = shorts().length;
      pressed.push(chip.now);
      chip.hold(BUTTON, true);
      chip.run(120 * MS);
      chip.hold(BUTTON, false);
      if (chip.edges.length > TOO_MANY) return 'missed';
      for (let ms = 0; ms < 5500 && chip.edges.length <= TOO_MANY && shorts().length < before + 3 && !chip.stopped; ms += 50) chip.run(50 * MS);
      if (chip.stopped?.crashed) return 'crashes';
      if (shorts().length < before + 3) return stuck(chip).length ? 'jams' : broken() || shorts().length > before ? 'cut' : pulses().length ? 'missed' : 'silent';
    }
    chip.run(4500 * MS);
    const all = pulses(), short = shorts(), lit = stretches(chip, LAMP).filter(s => s.level), isLit = (at: number) => lit.some(s => s.from <= at && s.from + s.lasts > at);
    if (all.filter(s => s.lasts > 550 * MS).length < chip.now / MS / 7000) return stuck(chip).length ? 'jams' : 'no fog';
    if (broken() || !all.every(s => isLit(s.from + Math.min(s.lasts / 2, 400 * MS))) || short.length > PRESSES * 3) return 'cut';
    return pressed.every((at, i) => short[i * 3]!.from - at < LATEST * MS) ? 'works' : 'late';
  },
  instead: trial => ({
    jams: 'It still locks up when the two signals meet at a bad moment.',
    cut: 'Nothing locks up now, but the two signals get into each other. One is cut short, or loses its lamp.',
    missed: 'Now there are ships in trouble that never get their three short ones.',
    'no fog': 'Now the fog signal hardly ever comes.',
    late: 'Now a ship in trouble can wait a long time for its signal.',
    silent: 'Now the horn never sounds.',
    crashes: 'Now the chip crashes.',
  })[trial] ?? '',
  notice: g => (asFound(g) && isJammed(g) ? ['watched', ...(g.trail.length ? ['found'] : [])] : []),
  manual: {
    about: "When two tasks need the same thing, a lock lets one of them have it at a time. FreeRTOS calls it a mutex. Whoever wants it while it's taken waits, and lets the others have the chip.",
    entries: [
      ['SemaphoreHandle_t horn;', 'A lock. xSemaphoreCreateMutex() makes one.'],
      ['xSemaphoreTake(horn, portMAX_DELAY)', 'Takes the lock, and waits as long as it has to.'],
      ['xSemaphoreTake(horn, pdMS_TO_TICKS(50))', 'Waits 50 ms at most. It gives pdTRUE if it got the lock, and pdFALSE if it gave up.'],
      ['xSemaphoreGive(horn);', 'Gives it back. Only the task that took it can.'],
      ['Priority', 'The ship task is more important, so it goes first whenever both are ready. But it can\'t take a lock away from anybody.'],
    ],
  },
  steps: [
    {
      id: 'watch',
      title: 'Only on busy nights',
      body: 'Every two seconds there is a long signal, for fog. Press the button, and there should be three short ones, for a ship in trouble. Both use the horn and the lamp. Press Run, and make it a busy night.',
      hints: ["It works most of the time. It depends on when you press.", 'Press the button just as the horn starts its long signal. If nothing goes wrong, try again on the next one.'],
      done: g => g.did.has('watched'),
    },
    {
      id: 'find',
      title: "It's not crashed. It's waiting.",
      body: "The chip is fine. Nothing has gone wrong on any line. And yet nothing will ever happen again, however long you wait. Who's waiting, and what for?",
      hints: ['The timeline under the program says what each task has, and what it wants.', "While it's locked up, press One line."],
      done: g => g.did.has('found'),
    },
    mend(
      'After you. No, after you.',
      "The fog task has the horn and wants the lamp. The ship task has the lamp and wants the horn. Each will give up what it has as soon as it gets the other, and neither ever will. It's called a **deadlock**. It takes two locks, and two tasks that reach for them in opposite orders. If everybody reaches for the same one first, it can't happen: whoever gets that one will get the other as well.",
      'In what order does each task take its two locks? What if both took the horn first?',
      'In ship_task, take the horn before the lamp: move the line xSemaphoreTake(horn, portMAX_DELAY); up, so that it comes before xSemaphoreTake(lamp, portMAX_DELAY);',
      {
        jams: ['Look at every place where a task takes a second lock while it holds a first. Is it the same order each time?', 'Both tasks have to take the horn first, and then the lamp. The order that they give them back in makes no difference.'],
        cut: ['Are there still locks round everything that each signal does?', 'Keep both locks, and hold them until the signal is over. Only the order needs to change.'],
        late: ['Is a lock being held while there is nothing to do with it?', 'Give both locks back before the long wait between one signal and the next.'],
      },
    ),
    {
      id: 'works',
      title: 'One at a time, please',
      body: g => `${/Create[A-Za-z]*\(\)[\s\S]*Create[A-Za-z]*\(\)/.test(g.loaded) ? 'Now whoever has the first lock knows that nobody is sitting on the second. The other one waits with empty hands, and that never holds anybody up.' : "With only one lock, there's nothing to take in the wrong order. That's often the best answer. The other way is for every task to take its locks in the same order."} Nothing on any line told you about this. You had to look at both tasks at once, and think about the worst moment for them to meet.`,
      hints: ['Try it at the worst moments. Press just as the long signal begins, and just before it.', PICK],
      choices: [{ label: 'What if the fog signal is longer?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: "The ship task has a higher priority than the fog task. Say the fog signal lasts three seconds. A ship is in trouble just as it begins. When does the ship get its signal?",
      hint: 'What does the ship task need, and who has it?',
      right: 'After the fog signal', wrong: ["At once, it's more important", 'Never'],
      how: 'Make the fog signal longer: change its wait_ms(400) to wait_ms(3000), and press Load. Then press the button early in the long signal.',
      howHints: ["It's the second wait in fog_task.", 'Press Write it for me, then Load. Press the button as soon as the horn starts.'],
      sheet: ordered.replace('wait_ms(400)', 'wait_ms(3000)'),
      seen: g => g.trial === 'late' && g.presses > 0 && g.chip.jobs().some(j => j.name === 'ship' && j.is === 'waiting' && !!g.chip.holder(j.on!).owner),
      answer: 'It has to wait',
      because: "Being important gets you the chip. It doesn't get you a lock that somebody else is holding. So the most important task can be held up by the least important one, for as long as that one likes. Hold a lock for as short a time as you can, and never through a long wait if there's any way round it. In 1997 a spacecraft on Mars kept restarting because of a lock like this. They mended it from Earth.",
    }),
    ending('Nobody is waiting for ever', "You found it by asking what each task had, and what it wanted. When something locks up, that's the question to ask."),
  ],
  early: early('The two signals never get in each other\'s way'),
  back: {
    after: 'remote',
    note: "Fog hands the horn over sooner now, so that nobody's kept waiting. A ship asked for help last night, and only got two of its three short ones.",
    program: ordered.replace('    wait_ms(300);  // the horn wakes up\n', '$&    xSemaphoreGive(horn);  // all yours\n').replace('    xSemaphoreGive(lamp);\n    xSemaphoreGive(horn);\n    wait_ms(1400);', '    xSemaphoreGive(lamp);\n    wait_ms(1400);'),
    hints: [
      'When does the fog task give back the lock for the horn? Has the horn stopped by then?',
      "In fog_task, move xSemaphoreGive(horn); down to just before wait_ms(1400); so that it keeps the lock until the horn has stopped. Then press Load.",
    ],
    was: "The lock is for the horn, and the horn was still sounding when the fog task gave the lock back. So the ship task took it, quite properly, and its three short ones began in the middle of a long one. A lock doesn't stop anybody by itself. It's a promise, and it only works if everybody keeps it until they've **finished**. And on a quiet night you'd never know, which makes it hard to catch. The fog detector has that trouble too.",
  },
};
