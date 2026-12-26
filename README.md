# The living house

A small house full of broken gadgets. You learn electronics by opening them up, measuring, and bringing them back to life.

Two stages are built. Stage 1 is the reading lamp: a circuit you can take apart, rewire and measure, with every reading worked out by a real circuit simulator. Stage 2 is the living room around it: the lamp and the fairy lights can both be mended and come alive in the room, the mat flips over to show the circuit in symbols, and progress is kept in the browser. The torch and the toy train are there to see, but can't be opened yet.

## Run it

You need Node.js 22 or newer.

```
npm install
npm run dev      # play it at http://localhost:5173
npm test         # check the simulator, the mat's rules, both stories and saving
npm run build    # make the finished files in dist/
```

## The sleeping lighthouse

A second course lives in [`embedded systems`](embedded%20systems/README.md): a lighthouse whose machines have the wrong programs in them. It shares this one's look, its install and some of its code. Play it with `npm run lighthouse`.

## Find your way around

- `src/sim` works out circuits. It knows nothing about gadgets or drawing.
- `src/mat` holds what sits where on the mat, and the fuse.
- `src/game` moves the story on. `src/gadgets` describes each gadget as data.
- `src/save` keeps progress in the browser: what's in the record, checking it when it's read back, and combining two copies, such as two open tabs.
- `src/scene` draws the room and the mat in 3D. `src/ui` is the card, tray, labels, schematic and sound.

## Read more

- [Course map](docs/course-map.md)
- [Living room design](docs/superpowers/specs/2026-12-25-living-room-design.md)
- [Stage 1 build plan](docs/superpowers/plans/2026-12-25-stage-1-reading-lamp.md)
- [Stage 2 build plan](docs/superpowers/plans/2026-12-25-stage-2-living-room.md)
