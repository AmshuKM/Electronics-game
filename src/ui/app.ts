// Joins the game, the hands, the mat and the panel. Every tap and button comes through here.
import { lamp } from '../gadgets/lamp';
import { play, start, type Action } from '../game/game';
import type { Rect } from '../scene/camera';
import type { Spot } from '../scene/matView';
import type { Stage } from '../scene/stage';
import { emptyHands, handsAfter, pickUp, tapPart, tapPost } from './hands';
import { createPanel } from './panel';
import type { createSound } from './sound';
import { createTags } from './tags';

export interface App { tap(spot: Spot): void; escape(): void; free(): Rect }

export function createApp(stage: Stage, sound: ReturnType<typeof createSound>): App {
  let game = start(lamp), hands = emptyHands, said: string | null = null;

  const send = (action: Action) => {
    game = play(game, action);
    hands = handsAfter(hands, action, game);
    said = null;
    if (game.event) sound.play(game.event);
    show();
  };
  const tap = (spot: Spot) => {
    if ('fuse' in spot) {
      if (game.board.fuse === 'popped') send({ type: 'reset-fuse' });
      return;
    }
    if ('meter' in spot) return;
    const t = 'post' in spot ? tapPost(game, hands, spot.post) : tapPart(game, hands, spot.part);
    if (t.action) return send(t.action);
    hands = t.hands;
    said = t.say;
    show();
  };
  const hold = (part: Parameters<typeof pickUp>[1] | null) => {
    hands = part ? pickUp(hands, part) : emptyHands;
    said = null;
    show();
  };

  const panel = createPanel(send, hold), tags = createTags(stage, tap, send);
  function show() {
    stage.mat.show(game);
    panel.show(game, hands, said);
    tags.show(game, hands);
    document.documentElement.style.setProperty('--warmth', lamp.warmth(game).toFixed(3));
  }
  show();
  return { tap, escape: () => hold(null), free: panel.free };
}
