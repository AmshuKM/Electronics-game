// The three benches as one view, so that the stage never needs to know which is on show.
import type { View } from '../../../src/scene/camera';
import { WHOLE } from '../../../src/scene/zoom';
import type { Plan } from '../power/plan';
import type { Run } from '../wafer/job';
import { createPowerView, type PowerView } from './powerView';
import { createTileView, type TileView } from './tileView';
import { createWaferView, type WaferView } from './waferView';

export interface BenchView extends TileView {
  showRun(run: Run): void;
  /** The column of the slice that's here, or null. */
  columnAt(x: number, y: number): number | null;
  showPlan(plan: Plan): void;
  /** The gate, corner or stall that's here, or null. */
  placeAt(x: number, y: number): number | null;
}

export function createBenchView(calm: boolean): BenchView {
  const tile = createTileView(calm);
  let wafer: WaferView | null = null, power: PowerView | null = null, now: View = tile, zoom = WHOLE;
  return {
    ...tile,
    get scene() { return now.scene; }, get camera() { return now.camera; },
    point: free => now.point(free), tick: dt => now.tick(dt),
    show(game, cursor) { now = tile; tile.show(game, cursor); },
    showRun(run) {
      wafer ??= createWaferView(calm); // most visits need only one of them
      now = wafer;
      wafer.zoom(zoom);
      wafer.show(run);
    },
    showPlan(plan) {
      power ??= createPowerView(calm);
      now = power;
      power.zoom(zoom);
      power.show(plan);
    },
    zoom(to) { zoom = to; tile.zoom(to); wafer?.zoom(to); power?.zoom(to); },
    placeAt: (x, y) => power?.placeAt(x, y) ?? null,
    columnAt: (x, y) => wafer?.columnAt(x, y) ?? null,
  };
}
