# The sleeping lighthouse

A lighthouse full of machines whose programs are wrong. You learn embedded systems by running those programs one line at a time, seeing what the chip really does, and mending them in real C.

The course has seven floors, from a first line of code to updates, security and testing. All seven are [mapped](docs/course-map.md) and built, and the lighthouse runs the programs you write.

- **The boathouse:** a door lantern, a doorbell, a slipway light and a foghorn, each with its own fault, then a mooring light that's yours to design.
- **The clock room:** a tide board, a harbour signal, a striking clock and a visitor counter, then an egg timer to design. This floor goes inside the chip, to its registers, timer and interrupts.
- **The weather room:** a reading light, a thermometer, a weather log and a wind gauge, then a weather station to design. Here the chip dims, measures, prints and talks to a sensor.
- **The engine room:** a boat winch, a lamp motor, an oil pump and a supply crane, then a lifeboat hoist to design. These machines move things that push back, and parts of them can be broken on purpose.
- **The radio room:** a ship's radio, a chart recorder, a buoy link and a logbook, then a pair of buoys to design. Here things arrive whether the chip is ready or not, some of them are wrong, and the power can go at any moment.
- **The watch room:** a watch desk, a ship counter, a harbour alarm and a storm beacon, then a winter buoy to design. Here one chip has several jobs at once, on two cores, and a battery that has to last.
- **The lamp room:** a lens controller, a remote switch, a fog detector and the great lamp, then a machine of your own. These have to look after themselves: they take new programs by radio, tell their keeper from a stranger, and get tested. A page says how to build your own machine with a real Pico.

**Play it:** https://amshukm.github.io/Embedded-game/

## Run it

It shares one install with the living house, so run these in the folder above this one. You need Node.js 22 or newer.

```
npm install
npm run lighthouse   # play it at http://localhost:5174
npm test             # check both games
npm run build        # make the finished files in embedded systems/dist/
```

## Find your way around

- `src/chip` reads C and runs it on a pretend chip, with its own pins and clock. `port.ts` is its serial port, `flash.ts` its flash, and `jobs.ts` decides which task runs, and who waits for which lock. `image.ts` is a program that waits in the flash, and `seal.ts` makes and checks seals. `world.ts` is what's wired to it, such as a printer or a sensor, and says how things outside can push on its pins. None of it knows anything about lighthouses or lessons.
- `src/machines` describes each machine as data: its program, its story, and a trial that says what any program does with it. `weather.ts`, `machinery.ts`, `airwaves.ts`, `watch.ts` and `gallery.ts` are the world outside: the wind, a boat on a rope, ships on the radio, a second chip, a battery, a stranger.
- `src/game` moves the story on. `src/save` keeps progress in the browser.
- `src/scene` draws the lighthouse and the mat in 3D. `src/ui` is the card, the program, the strip and the labels, and the page about building one for real.
- The stage, paint, card styling, storage and sound come from the living house, in `../src`.

## Publish it

Pushing to `main` in the Embedded-game repository checks the lighthouse, builds it and puts it on the website. [`lighthouse.yml`](../.github/workflows/lighthouse.yml) says how. If a check fails, the website stays as it was.

## Add a machine

Write one file like `src/machines/lantern.ts`, add it to its floor in `src/machines/lighthouse.ts`, and give it a place in the scene: `src/scene/towerView.ts` for the boathouse, or the file named after its room. Its trial runs a learner's program on a chip of its own and gives back "works", or a word for what it does instead. That's how any repair that works gets counted.

`src/machines/mooring.ts`, `egg.ts`, `station.ts`, `hoist.ts`, `buoys.ts`, `winter.ts` and `own.ts` show the other kind: a design brief, where nothing is broken. Each has a `brief` that picks the card and fills in the checklist. `great.ts` has a list too, though it's broken.

Twelve machines go wrong again later on. What went wrong the second time is under `back` in the machine's own file, and `src/machines/relief.ts` makes a machine of it.

## Read more

- [Course map](docs/course-map.md)
- [Watching a beginner play](docs/playtest.md)
- [Boathouse design](docs/superpowers/specs/2026-12-25-boathouse-design.md)
- [Clock room design](docs/superpowers/specs/2026-12-25-clock-room-design.md)
- [Weather room design](docs/superpowers/specs/2026-12-25-weather-room-design.md)
- [Engine room design](docs/superpowers/specs/2026-12-25-engine-room-design.md)
- [Radio room design](docs/superpowers/specs/2026-12-26-radio-room-design.md)
- [Watch room design](docs/superpowers/specs/2026-12-26-watch-room-design.md)
- [Lamp room design](docs/superpowers/specs/2026-12-26-lamp-room-design.md)
- [Returning faults design](docs/superpowers/specs/2026-12-26-returning-faults-design.md)
- [Boathouse build plan](docs/superpowers/plans/2026-12-25-boathouse.md)
