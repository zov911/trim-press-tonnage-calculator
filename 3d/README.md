# Stamping press in 3D

Four interactive three.js models that sit next to the Trim Press Tonnage Calculator.

| Page | What it shows |
|---|---|
| [`index.html`](index.html) | Overview and entry point |
| [`anatomy.html`](anatomy.html) | **Model 1 · with descriptions.** Straight-side mechanical press, 17 labelled parts, click for details, x-ray, section cut, explode, "Follow the power" tour, live stroke phases, per-part actions (take out, isolate, clutch off, light-curtain stop, inch, roll the bolster out for a die change) |
| [`physics.html`](physics.html) | **Model 2 · mechanism and physics.** Live blanking sim: slider-crank, tonnage curve vs cutting force, flywheel slowdown and motor recovery, stall on bottom, frame stretch and snap-through, strip feed, blanks falling down a chute into a bin |
| [`assembly.html`](assembly.html) | **Model 3 · assembly and disassembly.** Blanking die set in an 8-step die-maker's sequence, step forward/back, "stroke the die", remove / isolate / turn any single part |
| [`line.html`](line.html) | **Model 4 · production line.** Decoiler, 7-roll straightener, loop with sensor control, servo roll feeder with pilot release, the press with a 4-station progressive die (pierce pilots, form dome, pierce hole, blank), parts chute and conveyor, scrap chopper. Every machine has its own buttons |

Deep links: `anatomy.html?explode=0.7&xray=1&cut=1`, `assembly.html?explode=1`, `physics.html#mat=dp980&thick=3&d1=150` (same keys as the calculator; the physics page links back to the calculator with the job filled in).

## Run locally

ES modules need `http://`, so serve the repo root:

```
node 3d/tools/serve.mjs 8840
```

Then open http://127.0.0.1:8840/3d/. On GitHub Pages it works as is. three.js r169 loads from jsDelivr through an import map; there is no build step.

## Test the physics

```
node --test 3d/test/physics.test.mjs
```

`lib/physics.js` is plain JavaScript with no three.js, so the numbers the pages show are covered by unit tests: slider-crank kinematics and its derivative, the tonnage curve (rated below the rating point, constant torque above it), the blanking force curve and work, and flywheel energy.

## Files

| File | Role |
|---|---|
| `lib/physics.js` | Kinematics, tonnage curve, blanking force and work, job check, flywheel and motor |
| `lib/press-model.js` | Procedural press (parts as groups, inner pivots for motion, `pose(theta)`) |
| `lib/die-set.js` | Procedural blanking die set with a spring stripper (`poseStripper(gap)`) |
| `lib/progressive-die.js` | Four-station progressive die for the line model |
| `lib/explode.js` | Exploder, Labels, Xray, Section, Picker. Adapted from [open-3d-skills](https://github.com/Moh4696/open-3d-skills) `exploded-view` (MIT, © 2026 exploraX) with fixes and additions listed in its header |
| `lib/stage.js` | Renderer, lights, shadow floor, camera fit and flights (with direction), `advance(secs)` for frame-exact stepping, materials, geometry helpers |
| `css/viz.css` | Shared look, matched to the calculator |
| `RESEARCH.ru.md` | Topic research and design notes (Russian) |

Teaching models with illustrative dimensions. Use certified material data and your press builder's curves for real jobs.
