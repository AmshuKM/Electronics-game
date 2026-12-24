# The living house

A small house full of broken gadgets. You learn electronics by opening them up, measuring, and bringing them back to life.

Stage 1 is the reading lamp: a circuit you can take apart, rewire and measure, with every reading worked out by a real circuit simulator.

## Run it

You need Node.js 22 or newer.

```
npm install
npm run dev      # play it at http://localhost:5173
npm test         # check the simulator, the mat's rules and the lamp's story
npm run build    # make the finished files in dist/
```

## Find your way around

- `src/sim` works out circuits. It knows nothing about gadgets or drawing.
- `src/mat` holds what sits where on the mat, and the fuse.
- `src/game` moves the story on. `src/gadgets` describes each gadget as data.
- `src/scene` draws the mat in 3D. `src/ui` is the card, tray, labels and sound.

## Read more

- [Course map](docs/course-map.md)
- [Living room design](docs/superpowers/specs/2026-12-25-living-room-design.md)
- [Stage 1 build plan](docs/superpowers/plans/2026-12-25-stage-1-reading-lamp.md)
