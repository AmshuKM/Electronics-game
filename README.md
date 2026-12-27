# The living house

A small house full of broken gadgets. You learn electronics by opening them up, measuring, and bringing them back to life.

**Play it:** https://amshukm.github.io/Electronics-game/

The living room, the hallway and the kitchen are built. Stage 1 is the reading lamp: a circuit you can take apart, rewire and measure, with every reading worked out by a real circuit simulator. Stage 2 is the living room around it: the lamp, the fairy lights, the torch and the toy train can all be mended and come alive in the room, the mat flips over to show the circuit in symbols, and progress is kept in the browser. Through the door is the hallway at night: a night light, a doorbell, a stair light and a door alarm to mend, and a porch light to build from a note that says only what it has to do. Beyond that is the kitchen, just before dawn: a desk fan, a hand mixer, a fridge alarm and a kitchen scale that come with only a complaint, a notebook and hints for whoever asks, and a cooker fan to design. The music room after it isn't built yet.

## Run it

You need Node.js 22 or newer.

```
npm install
npm run dev      # play it at http://localhost:5173
npm test         # check the simulator, the mat's rules, both stories and saving
npm run build    # make the finished files in dist/
```

## The try-out mat

The mats after the living room are bigger and have a clock: chips, capacitors and sensors. Put `#try` at the end of the address for a mat with nothing to mend, as in `http://localhost:5173/#try`. Its "Speed test" says how fast your device works it out.

## The sleeping lighthouse

A second course lives in [`embedded systems`](embedded%20systems/README.md): a lighthouse whose machines have the wrong programs in them. It shares this one's look, its install and some of its code. Play it with `npm run lighthouse`.

## The silent city

A third course lives in [`VLSI Gamified`](VLSI%20Gamified/README.md): a city worked by chips that were drawn wrong. It teaches how computer chips are designed, and it shares the look, the install and some of the code too. Play it with `npm run city`.

## Find your way around

- `src/sim` works out circuits. It knows nothing about gadgets or drawing. `solve.ts` is the living room's, for circuits that hold still. `live.ts` runs through time.
- `src/mat` holds what sits where on the mat, and the fuse.
- `src/game` moves the story on. `src/gadgets` describes each gadget as data.
- `src/bench` runs a mat that has a clock: it joins the simulator, the graph paper and the game's story, and tries things out on an imagined copy.
- `src/rooms` describes each room, and fetches only the one that's opened.
- `src/save` keeps progress in the browser: what's in the record, checking it when it's read back, and combining two copies, such as two open tabs.
- `src/scene` draws the room and the mat in 3D. `src/ui` is the card, tray, labels, schematic and sound.

## Read more

- [Course map](docs/course-map.md)
- [Living room design](docs/superpowers/specs/2026-12-25-living-room-design.md)
- [Hallway and kitchen design](docs/superpowers/specs/2026-12-26-hallway-and-kitchen-design.md), and the plans for its [first](docs/superpowers/plans/2026-12-26-rooms-step-1-simulator-and-mat.md), [second](docs/superpowers/plans/2026-12-26-rooms-step-2-hallway.md) and [third](docs/superpowers/plans/2026-12-27-rooms-step-3-kitchen.md) steps
- [Stage 1 build plan](docs/superpowers/plans/2026-12-25-stage-1-reading-lamp.md)
- [Stage 2 build plan](docs/superpowers/plans/2026-12-25-stage-2-living-room.md)
