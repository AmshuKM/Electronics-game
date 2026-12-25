# The sleeping lighthouse

A lighthouse full of machines whose programs are wrong. You learn embedded systems by running those programs one line at a time, seeing what the chip really does, and mending them in real C.

The course has seven floors, from a first line of code to updates, security and testing. All seven are [mapped](docs/course-map.md). Three are built, and the lighthouse runs the programs you write.

- **The boathouse:** a door lantern, a doorbell, a slipway light and a foghorn, each with its own fault, then a mooring light that's yours to design.
- **The clock room:** a tide board, a harbour signal, a striking clock and a visitor counter, then an egg timer to design. This floor goes inside the chip, to its registers, timer and interrupts.
- **The weather room:** a reading light, a thermometer, a weather log and a wind gauge, then a weather station to design. Here the chip dims, measures, prints and talks to a sensor.

## Run it

It shares one install with the living house, so run these in the folder above this one. You need Node.js 22 or newer.

```
npm install
npm run lighthouse   # play it at http://localhost:5174
npm test             # check both games
npm run build        # make the finished files in embedded systems/dist/
```

## Find your way around

- `src/chip` reads C and runs it on a pretend chip, with its own pins and clock. `world.ts` is what's wired to it, such as a printer or a sensor. None of it knows anything about lighthouses or lessons.
- `src/machines` describes each machine as data: its program, its story, and a trial that says what any program does with it.
- `src/game` moves the story on. `src/save` keeps progress in the browser.
- `src/scene` draws the lighthouse and the mat in 3D. `src/ui` is the card, the program, the strip and the labels.
- The stage, paint, card styling, storage and sound come from the living house, in `../src`.

## Add a machine

Write one file like `src/machines/lantern.ts`, add it to its floor in `src/machines/lighthouse.ts`, and give it a place in the scene: `src/scene/towerView.ts` for the boathouse, or the file named after its room. Its trial runs a learner's program on a chip of its own and gives back "works", or a word for what it does instead. That's how any repair that works gets counted.

`src/machines/mooring.ts`, `egg.ts` and `station.ts` show the other kind: a design brief, where nothing is broken. Each has a `brief` that picks the card and fills in the checklist.

## Read more

- [Course map](docs/course-map.md)
- [Boathouse design](docs/superpowers/specs/2026-12-25-boathouse-design.md)
- [Clock room design](docs/superpowers/specs/2026-12-25-clock-room-design.md)
- [Weather room design](docs/superpowers/specs/2026-12-25-weather-room-design.md)
- [Boathouse build plan](docs/superpowers/plans/2026-12-25-boathouse.md)
