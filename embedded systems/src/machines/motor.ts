// The lamp motor: it measures how fast the lens is turning, and never does anything about it.
import { createChip } from '../chip/chip';
import type { Machine } from '../game/game';
import { MOTOR, TICKS, turntable, WANTED } from './machinery';
import { asFound, early, ending, mend, MS, PICK, whatIf } from './shared';

const program = `#include "pico/stdlib.h"
#include "hardware/pwm.h"

#define TICKS 13
#define MOTOR 15
#define WANTED 20  // ticks in 100 ms

volatile int ticks = 0;

void tick(uint pin, uint32_t events) {
  ticks++;
}

void set_up() {
  gpio_init(TICKS);
  gpio_pull_up(TICKS);
  gpio_set_irq_enabled_with_callback(
    TICKS, GPIO_IRQ_EDGE_FALL,
    true, &tick);

  gpio_set_function(
    MOTOR, GPIO_FUNC_PWM);
  uint slice =
    pwm_gpio_to_slice_num(MOTOR);
  pwm_set_wrap(slice, 999);
  pwm_set_enabled(slice, true);
}

int main() {
  set_up();
  int power = 500;  // right when calm
  while (true) {
    ticks = 0;
    sleep_ms(100);
    int speed = ticks;
    pwm_set_gpio_level(MOTOR, power);
  }
}`;
const HARD = program.replace('int speed = ticks;', `$&
    power += (WANTED - speed) * 100;
    if (power < 0) power = 0;
    if (power > 999) power = 999;`);
const SWINGS = 0.15; // of the right speed: more than this and it's hunting

export const motor: Machine = {
  id: 'motor',
  name: 'lamp motor',
  note: "Ships know us by how long we take to come round. When the wind gets up it drags on the lens, and they start to wonder if we're somebody else.",
  program,
  parts: [
    {
      kind: 'lens', name: 'Lens', pins: [TICKS], states: ['calm', 'in a gale'], verb: 'Blow on the lens',
      graph: { full: 1.6, wants: 1, says: 'The speed of the lens' },
    },
    { kind: 'motor', name: 'Motor', pins: [MOTOR] },
  ],
  world: turntable,
  canStop: true,
  through: true,
  seconds: 8,
  whatIf: ['hunts'],
  trial(got) {
    const lens = turntable(), chip = createChip(got, lens);
    /** Lets it turn for a while, and gives back its speed in each of the last stretches, where 1 is right. */
    const turn = (settles: number, stretches: number) => {
      chip.run(settles * MS);
      return Array.from({ length: stretches }, () => { chip.run(50 * MS); return lens.speed / WANTED; });
    };
    const mean = (n: number[]) => n.reduce((a, b) => a + b, 0) / n.length, swing = (n: number[]) => Math.max(...n) - Math.min(...n);
    const calm = turn(5000, 30);
    if (mean(calm) < 0.05) return 'still';
    if (swing(calm) > SWINGS) return 'hunts';
    if (mean(calm) > 1.5) return 'races';
    if (Math.abs(mean(calm) - 1) > 0.08) return 'wrong';
    lens.wind = 1;
    const soon = turn(4000, 20), gale = turn(500, 30);
    if (swing(gale) > SWINGS) return 'hunts';
    if (mean(gale) < 0.05) return 'gives up';
    if (mean(gale) < 0.65) return 'slows';
    if (mean(gale) < 0.93) return mean(gale) - mean(soon) > 0.015 ? 'late' : 'droops';
    lens.wind = 0;
    const after = turn(5000, 30);
    if (mean(gale) > 1.07 || Math.abs(mean(after) - 1) > 0.08) return 'races';
    return swing(after) > SWINGS ? 'hunts' : 'works';
  },
  instead: trial => ({
    still: "Now the lens doesn't turn at all.",
    races: 'Now it runs away with itself, and the lens turns much too fast.',
    wrong: "Now the lens turns at the wrong speed, even when it's calm.",
    slows: 'It still slows right down in the wind.',
    'gives up': 'Now the wind stops the lens altogether.',
    droops: "Better. It fights back when the wind blows, but it settles for a speed that's still too slow.",
    late: 'Better. It fights back when the wind blows, but it takes far too long about it.',
    hunts: 'Now it never settles. It goes too fast, then too slow, then too fast again.',
  })[trial] ?? '',
  notice: g => {
    const speed = g.chip.memory().find(m => m.name === 'speed')?.value ?? 20, slow = (g.world.speed ?? WANTED) < WANTED * 0.88;
    return asFound(g) && slow && g.chip.now > 2500 * MS ? [...(g.held ? ['watched'] : []), ...(!g.running && speed <= 17 ? ['found'] : [])] : []; // by 2.5 seconds it's up to speed, so only the wind can have done it
  },
  manual: {
    about: 'Keeping something steady: measure it, compare it with what you want, and correct.',
    entries: [
      ['on the turntable', 'A wheel with slots in it opens and shuts a switch 400 times for each turn. Each tick is an interrupt, and tick counts them.'],
      ['pwm_set_gpio_level(MOTOR, power)', "How hard the motor pulls, from 0 to 999. There are no minus numbers here: anything below 0 comes out as a huge one."],
      ['WANTED - speed', "How far out it is. More than 0 when it's too slow, less than 0 when it's too fast."],
      ['power += error', 'Turns the power up a little when the error is more than 0, and down when it is less.'],
    ],
  },
  steps: [
    {
      id: 'watch',
      title: 'The wind slows it down',
      body: "This motor turns the lens that sweeps the light round. The strip draws the speed of the lens, and the dashed line is where it should be. Press Run, let it settle, then hold the lens to let the wind blow on it.",
      hints: ["The lens has a label on the mat. Holding that down is the same as a gale.", 'Press Run and wait two seconds. Then hold the Lens label down for two seconds more.'],
      done: g => g.did.has('watched') || g.did.has('found'),
    },
    {
      id: 'find',
      title: 'Does it know?',
      body: "The chip can feel the lens turning: there's a tick for every slot that goes by. So does it know that it's slowed down? And if it does, what does it do about it?",
      hints: ['Two of the boxes under the program matter here: speed and power. What does each one do when the wind blows?', "With the program running, hold the Lens label for two seconds. Let go, and press Pause straight away. Then press One line until the speed box shows up. Is it 20? And has power changed?"],
      done: g => g.did.has('found'),
    },
    mend(
      'It knows, and does nothing',
      "`speed` drops, and `power` stays at 500. That's a guess that somebody made on a calm day, and no guess is right in every wind. So don't guess. The program already knows the speed it wants and the speed it's got. The difference between them is called the **error**. Each time round, use it to correct the power a little.",
      'After line 35, change power: up if speed is less than WANTED, and down if it is more.',
      'After line 35, add power += (WANTED - speed) * 4; Then press Load, and hold the lens again.',
      {
        droops: ['Once it settles, what is the error? And what is that doing to the power?', 'Add to the power, and keep what you added: power += (WANTED - speed) * 4; That way it goes on correcting until there is nothing left to correct.'],
        late: ['How much does the power change each time round? It has to climb by about 200.', 'Correct by more when the error is bigger: power += (WANTED - speed) * 4;'],
        hunts: ["The lens is heavy, so it takes a while to do as it's told. How far does the power move in that time?", 'Correct more gently: power += (WANTED - speed) * 4;'],
        races: ["When it's too fast, does the power go down? And what if it goes down past 0? The counter has no minus numbers, so it takes that as a huge one.", 'Correct gently, and the right way round: power += (WANTED - speed) * 4;'],
      },
    ),
    {
      id: 'works',
      title: 'Blow all you like',
      body: "Measure, compare, correct, and round again. That's **feedback**, and it's how ovens, drones and cruise control work. The program knows nothing about wind. It only knows that it's too slow, and that's enough to put right a stiff gear or a flat battery too.",
      hints: ['Watch power as you hold the lens. What does it climb to?', PICK],
      choices: [{ label: 'What if it corrects much harder?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: 'It takes a second or two to get over a gust. Say you make each correction 25 times as big. What will the lens do?',
      hint: "The lens is heavy. When the power goes up, how soon does the speed follow?",
      right: 'Speed up, slow down, for ever', wrong: ['Get over a gust 25 times faster', 'Turn 25 times too fast'],
      how: "Multiply the error by 100, and keep the power between 0 and 999. Press Load, and watch the graph. There's no need for any wind.",
      howHints: ["It's the number at the end of the line you added. A power below 0 would come out as a huge one.", 'Press Write it for me, then Load. Watch it for five seconds.'],
      sheet: HARD,
      seen: g => g.trial === 'hunts' && g.running && g.chip.now > 4000 * MS,
      answer: 'It never settles',
      because: "By the time the lens has sped up, the power has gone much too far. So it corrects the other way, and goes too far again. Engineers call that **hunting**. A correction has to be gentle enough for the thing you're moving to keep up. Finding how gentle is called **tuning**, and you've just done it.",
    }),
    ending('The light comes round on time'),
  ],
  early: early('The lens keeps its speed, whatever the wind does'),
};
