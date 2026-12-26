import { expect, test } from 'vitest';
import type { Gadget } from '../game/game';
import { doorAlarm } from './alarm';
import { cookerFan } from './cooker';
import { deskFan } from './deskfan';
import { doorbell } from './doorbell';
import { fridgeAlarm } from './fridge';
import { handMixer } from './mixer';
import { nightLight } from './nightlight';
import { porchLight } from './porch';
import { kitchenScale } from './scale';
import { stairLight } from './stairlight';

const RAILED: Gadget[] = [nightLight, doorbell, stairLight, doorAlarm, porchLight, deskFan, handMixer, fridgeAlarm, kitchenScale, cookerFan];

test.each(RAILED.map(g => [g.name, g] as const))("every resistor and capacitor of the %s is called by its real size, on the mat and in the tray", (_, g) => {
  for (const part of [...g.start.map(p => p.part), ...g.spares.map(s => s.make())]) {
    const size = part.kind === 'resistor' ? part.ohms : part.kind === 'capacitor' ? part.farads * 1e6 : null; if (size === null) continue;
    expect(Number(/[\d.,]+/.exec(part.name)![0].replace(/,/g, '')) / size, `${part.id}: ${part.name}`).toBeCloseTo(1, 6);
  }
});
