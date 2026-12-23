# APEX Formula Motorsport

A pixel-art 3D racing game for the browser, in the spirit of 1990s arcade racers. Cars, circuits, weather, sound and music are all made in code. No build step or npm install is required; Three.js is bundled in `vendor/`. Node.js 20+ is recommended.

## Run

```sh
npm start
```

Open **http://localhost:5173**. Run the simulation checks with `npm test`.

## Included

- **Track studio:** drag nodes and curve handles, raise hills, choose kerbs, place scenery, pick a landscape, start from templates, and see problems marked on the map as you draw. Zoom, pan, undo, a live 3D flight, and share codes to swap circuits with friends. Four fictional circuits are included, from green hills to a neon city at night.
- **Garage:** individual primary, secondary, accent and wheel colors, nine patterns, four paint finishes and numbers for every car. Rotate the 3D preview and export its colored OBJ/MTL geometry.
- **Pit stops:** cars drive through a real pit lane with a speed limiter, team garages and a crew. Press the gas while the marker is in the green zone for a faster stop.
- **Boost and rewind:** a battery gives extra power and recharges when you brake or follow a rival. Three rewinds per race undo a mistake; the lap then does not count as a record.
- **Race engineer:** short radio messages about gaps, tires, weather and pit calls, plus sector colors and a live gap to your best lap.
- **Performance:** tune maximum speed, aerodynamic grip/drag, braking and suspension. Each car has its own performance settings and livery.
- **Grand Prix:** player plus nine AI drivers, five fictional constructors, configurable laps and AI difficulty, position leaderboard and third-person HUD.
- **Free practice / time trial:** unlimited laps, automatic best-lap recording, and an interpolated ghost of the best saved trajectory and heading. Recovery invalidates the current lap; editing circuit geometry or width clears its old record.
- **Runoff and barriers:** swept collision probes cover the wheels and wings, even with damage disabled. Gravel reduces grip and speed, retains lateral slip and increases tire wear; the HUD displays the current surface.
- **Conditions:** clear, overcast, light rain and heavy rain; soft, medium, hard, intermediate and wet tires with different grip and wear.
- **Strategy:** fuel mass and consumption, planned and requested pit stops, compound changes, refueling and repairs.
- **Championship:** multiple saved seasons with up to 24 custom rounds each, per-round laps, fuel, tires and fixed weather forecasts, randomized forecasts, multiple pit stops and saved driver points.
- **Progression:** experience, levels, unlockable liveries, and one daily challenge that is the same for every player (UTC date).
- **Sound:** engine, rivals, tires, wind, rain, crowd and impacts, all synthesized in `src/audio.js`, and two original chiptune tracks in `src/music.js`. M mutes.
- **First race:** new players start with one click and learn the controls while driving.
- **Persistence:** automatic browser-local saves plus JSON export/import.

## Controls

| Control | Action |
| --- | --- |
| W / Up | Throttle |
| S / Down | Brake, then reverse when stopped |
| Space | Brake without reversing |
| A / D or Left / Right | Steer the car directly |
| Shift / E | Boost (hold) |
| F | Rewind time (three per race) |
| B | Request a pit stop at the end of this lap |
| R | Recover with a five-second time penalty and immediate driving |
| C | Change camera: chase, far chase, roll hoop, nose, TV |
| Q | Look back (hold) |
| M | Sound on or off |
| Escape | Pause and edit AI difficulty or the next pit service |

Gamepads work for either player: triggers for throttle and brake, left stick to steer, right bumper boost, D-pad up rewind, left bumper look back, Y camera, B pit, View reset, Menu pause. Touch screens get a steering pad and pedals. Settings has automatic acceleration, volume, music, pixel size and detail. Planned stops apply to Grand Prix and championship races only, once for each specified lap from lap 2 onward; the car turns in at the end of the lap before it. Practice and time trial have manual pit requests only. The HUD shows the next planned pit lap or NO PLANNED STOP. Tires, repairs and fuel are serviced in the team's pit box.

## Scope

This is an arcade prototype, not a Codemasters-equivalent physics simulation. The player controls world-space heading, throttle and brake; steering does not follow the track automatically. Physics runs in small substeps. Damage models front wing, engine and suspension performance and terminal retirement; severe damage removes the front wing visually. There is no soft-body deformation, detached debris, licensed content or online multiplayer. Forecasts are fixed for each race. AI cars still racing are classified by progress when the player finishes. Best laps are not separated by weather or setup.

The renderer uses Three.js (WebGL 2). The scene is drawn at a low resolution, then `src/pixels.js` adds dark outlines, limits the colors with an ordered dither and scales it up with hard pixels. Shadows, wet-road reflections, spray, rain, skid marks, sparks and an animated crowd remain. Every texture is painted in code, so there are no image assets. Pixel size is Chunky, Classic or Fine. Detail is Automatic, Low, Medium or High; Automatic lowers itself when frames are slow. Add `?quality=high` to the address to force a level. The car model is defined in `src/car-model.js` in meters, with Y up and +Z forward. Saved data lives under `apex-formula-v1` in browser local storage. Keep exported OBJ and MTL files in the same directory. A ready-to-use default model is also included in `assets/apex-v26.obj` and `assets/apex-v26.mtl`; regenerate it with `node scripts/export-model.mjs`.

## Files

- `src/core.js` — circuit interpolation, series definitions, tires and defaults
- `src/race.js` — race flow: laps, pits, penalties, results
- `src/car-physics.js`, `src/handling.js` — the one car model used by players and AI
- `src/ai.js`, `src/traffic.js` — AI drivers, car contact and AI pit decisions
- `src/racing-line.js`, `src/puddles.js` — racing line, braking guide and standing water
- `src/world.js` — runoff geometry, swept barriers and ghost interpolation
- `src/scene.js` — race renderer; `src/circuit-scene.js`, `src/environment.js`, `src/effects.js`, `src/cameras.js`, `src/quality.js`, `src/textures.js` — its parts
- `src/car-model.js` — car geometry, liveries and OBJ export
- `src/people.js`, `src/trees.js`, `src/terrain.js`, `src/scenery.js` — crowd, pit crew, podium, vegetation, hills and object placement
- `src/track-studio.js`, `src/track-editor.js` — track builder screen; validation, templates and share codes
- `src/pit-lane.js`, `src/rewind.js`, `src/radio.js`, `src/timing.js` — pit lane and stops, rewind, race engineer, sector times
- `src/pixels.js`, `src/music.js` — pixel-art post-processing, chiptune music
- `src/audio.js`, `src/input.js`, `src/coach.js`, `src/progress.js`, `src/platform.js`, `src/ui.js` — sound, touch and gamepad, first-race lesson, progression, CrazyGames SDK, markup helpers
- `scripts/build-crazygames.mjs` — builds the CrazyGames upload
- `store/` — CrazyGames upload: game zip, covers, preview videos and the upload guide
- `src/render.js` — garage view and circuit maps
- `src/app.js` — screens, input, persistence and orchestration
- `scripts/three-entry.js` — what `vendor/three.js` contains and how to rebuild it

## CrazyGames build

```sh
npm run build:crazygames
```

This writes `dist/apex-formula-crazygames.zip`. A copy of the current build is in `store/`, next to `store/UPLOAD-GUIDE.md`. The build adds the CrazyGames SDK tag to `index.html`. The normal site never loads that SDK. Ads are requested only between races, and rewarded ads only when the player asks for double XP. The game keeps working when the SDK is blocked.

## Verification

`npm test` runs 86 regression checks in parallel, including a complete two-lap race, AI finishes on every preset in clear/heavy-rain conditions, high-speed collisions around both walls, gravel effects, tire/fuel/pit behavior, retirement, and ghost/recovery handling.

Open `http://localhost:5173/tests/browser.html` and choose **Run UI checks** for 73 repeatable browser integration checks, including keyboard driving, custom tracks, all ten car setups, model export, season strategies, ghosts, and backup/import. They use the isolated `apex-formula-test` save, preserving your normal paddock. The same page provides visual scene checks by circuit, sector, weather, and ghost visibility. Custom self-intersecting circuits remain unsupported; keep the racing corridor clear of itself.

## Driving assists and AI

Braking overrides held throttle. Hold S / Down to brake to a stop and then reverse (up to 29 km/h). W stops reverse motion before accelerating forward; Space brakes without reversing. Steering input ramps in and recenters smoothly. A healthy car can accelerate past 50 km/h on gravel from rest; steering at speed induces oversteer and sliding. R services and recenters the car immediately, adds five seconds, and invalidates the current lap.

A dynamic racing line appears in every driving mode: green to accelerate, yellow to lift, red to brake. The path smooths corner apexes and exits within the available road width; speed guidance uses actual steering authority, braking distance, tire grip, wear, weather and component damage. AI difficulty spans 0 (easy) to 100 (hard), available in Grand Prix setup, championship strategy, and the race pause menu; changes save for later sessions.

### Component damage

The HUD car diagram colors the front wing, rear wing, chassis, engine and suspension separately: green (intact), yellow (under 25%), dark yellow (25–49%), orange (50–74%), red (75%+). Percentages indicate damage, not remaining health. Front impacts damage the front wing; rear impacts damage the rear wing and engine; side impacts damage suspension. Impact speed controls severity. Wing damage reduces turning grip, suspension damage reduces steering response, and engine/chassis damage reduces top speed. Repairs and recovery update the diagram immediately.

## Local split screen

In **Grand Prix → Players / screen layout**, select **Two players · side by side** or **Two players · top and bottom**. Two humans share the track with eight AI rivals. Each viewport has its own chase camera, racing line, speed, position, lap timing, damage, tire/fuel display and minimap.

| Action | Player 1 | Player 2 |
| --- | --- | --- |
| Accelerate | W | Up arrow |
| Brake, then reverse | S | Down arrow |
| Steer | A / D | Left / Right arrows |
| Brake only | Space | Enter |
| Boost | E | . |
| Request pit stop | B | P |
| Recover (+5 seconds) | R | Backspace |
| Pause both players | Escape | Escape |

The split-screen pause menu has individually labeled tire/refuel settings and no pit-request button: request service using the assigned key while driving. Screen orientation can also be changed while paused. Reset penalties apply only to the player resetting; one player finishing or retiring does not end the other's race. Results show both players. Split-screen lap bests are session-only and do not replace saved solo ghosts. Single-player bindings and its pause menu remain available when **One player** is selected. Championships, practice and time trial remain single-player.

## Scenery, builder and AI update (2026-09-16)

- Scenery placement checks every section of the circuit, including an object's full footprint. Trees, tents and grandstands stay outside roads and runoff, including on Costa Azure.
- Track Studio inserts nodes along the rendered curve, restores canceled drags, and avoids empty undo entries. Saving rejects crossing tracks, duplicate neighbors and sections too close for their roads and barriers.
- Car contacts use oriented body shapes and relative impact speed. Contact forces follow the collision direction with gradual overlap correction; AI overtaking holds a lane briefly and slows behind nearby traffic.
- AI requests extra service for worn tires, significant component damage or low fuel. Tire choice follows weather and remaining race distance; repairs and refueling support longer races. Same-lap repeat stops remain blocked.
- Validation includes scenery clearance across all presets and widths, builder editing and persistence, contact behavior, and a ten-lap AI race with an unplanned tire stop.

## Driving, AI and graphics rebuild (2026-12-23)

- **Rain:** every tire is slower in light rain than in the dry, and slower again in heavy rain. Before, full wets in heavy rain out-gripped dry softs. Standing water causes aquaplaning; intermediates suit light rain and wets suit heavy rain.
- **Physics:** grip grows with speed through downforce, braking and cornering share the same tire grip, cars slide and recover, slipstreaming adds speed, and walls redirect a car along them. A struck car is no longer launched forward.
- **AI:** drivers use the same physics as the player, follow the racing line, brake for corners, overtake, defend, leave room, and make occasional mistakes. Each has a personality in `src/ai.js`.
- **Maps:** the minimap and track studio now show circuits the way they drive. They used to be mirrored. Saved circuits drive exactly as before.
- **Lap records** set under the old physics are cleared once, because they are not comparable (`physics` in the save).

## Hills, sound, interface and track studio (2026-12-23)

- **Point format:** `[x, z, height m, handle x, handle z, kerb mode]`. Everything after `z` is optional, so older circuits still load.
- **Hills** affect speed, grip over crests, cameras and scenery. Lap records were cleared again (`physics: 3`).
- **Fonts** are bundled in `fonts/` (SIL Open Font License) instead of loading from Google.

## Retro rebuild (2026-12-23)

- The look changed to pixel-art 3D with a new interface, fonts, car, circuits, crowd and pit lane.
- The halo camera was removed. Saves that used it switch to the chase camera.
- Added Neon Bay Street Circuit, boost, rewind, race engineer, sector times, the pit timing game and music.
- Costa Azure and Alpine start lines moved to the middle of the straight. Saved circuits that were not edited follow along.
- Lap records were cleared again because boost changes lap times (`physics: 4`).
