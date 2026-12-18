# NEON BREACH

An on-rails arcade shooter for the browser where **your phone is the gun**. Four operations, four neon palettes, a world that assembles itself out of floating polygons ahead of you and breaks apart behind you, and enemies that shatter into glowing shards.

**Play:** https://yasserbahaa98.github.io/Neon-Breach/ (laptop or desktop browser; pair an iPhone as the gun, or use the mouse)

Everything is made in code: geometry, shaders, sound effects and music. No asset files, no installs, $0 hosting.

## Pair your phone

1. Open the game on the laptop and click **CLICK TO START**, then **PAIR PHONE**.
2. Scan the QR code with the iPhone camera and open the link in **Safari**.
3. Tap **Tap to start** and **Allow** motion access.
4. Hold the phone sideways with the buttons under your thumbs, point it at the middle of the screen and press **RECENTER**.

The phone talks to the game over WebRTC (same Wi-Fi: lowest lag) or a relay through the Wii-Phone server when it can't connect directly. The pairing screen shows which one you're on.

Hold it whichever way feels natural: upright like a camera viewfinder or flat like a remote. Aiming follows the turn of the phone, not the way it's gripped. In the menus the phone is a pointer too: aim at a button and press FIRE.

**iPhone tips:** keep Safari in front (locking the phone drops the connection; it rejoins when you come back), turn off Low Power Mode, and turn on Portrait Orientation Lock for the steadiest controller. Buzz on fire and hit needs iOS 18 or later.

## Controls

| | Phone | Mouse and keyboard |
|---|---|---|
| Aim | Turn the phone | Move the mouse |
| Fire | FIRE (hold for the Arc Repeater) | Left click or Space |
| Reload | Flick the phone down, RELOAD, or fire off-screen | Right click or R |
| Lean (dodge shots) | Tilt the phone left/right, or the LEAN buttons | A / D (or the arrow keys) |
| Swap weapon | SWAP | Q, Tab or the mouse wheel |
| Pause | PAUSE | Esc or P |
| Recenter | RECENTER (aim at the screen centre first) | — |

Enemy shots are slow glowing orbs with a pulsing ring: shoot them down, or lean out of their path. A close lean-dodge scores a DODGE bonus.

## The game

- **Operations:** 01 Skyline Run (rain-soaked rooftop chase, gunship boss), 02 Dust Devil (canyon train heist at dusk, armoured locomotive), 03 Lucky Deep (sunken retro-future casino, the Croupier), 04 Ascension (orbital elevator climb, the Warden). Each unlocks when you clear the one before.
- **Enemies:** grunts, armoured heavies (shoot the head; body armour sparks), dodgers that sidestep when you aim at them, kamikaze drones, plus a multi-phase boss per operation. They rappel in, burst through walls, drop, run in, rise from below, fly in, or assemble out of polygons.
- **Weapons:** VOLT-9 pistol (never runs dry), BREACHER shotgun, and the ARC REPEATER, unlocked by clearing Dust Devil. Shoot ammo crates and repair cells to collect them; shoot red barrels to blow up everything near them.
- **Scoring:** headshots double, kills inside 3 seconds build a combo with rising multipliers (HOT ×1.5 up to NEON GOD ×5), multi-kills and dodges score bonuses, taking a hit drops the combo. Each run gets a grade (S to D) from score against par, accuracy and damage taken. Top 5 per operation are kept on this device.
- **Feel:** hit-scan shots with tracers and muzzle flash, impact sparks, hit-stop on kills, slow-mo on headshots and multi-kills, trauma-based screen shake, layered procedural gun sounds, procedural synthwave per operation.
- **Settings:** aim sensitivity and smoothing, aim assist (phone), tilt-to-lean, volumes, screen shake, graphics quality (auto drops quality if the frame rate falls), recenter.

## Run it locally

```sh
git clone --recursive https://github.com/YasserBahaa98/Neon-Breach.git
cd Neon-Breach
npm install
npm run dev              # the game, http://localhost:5180
npm run dev:controller   # the phone page, http://localhost:5174 (for local pairing tests)
npm test                 # aim maths and scoring
npm run build            # game + controller page into dist/
```

The `wii-phone` folder is a git submodule of [Wii-Phone](https://github.com/YasserBahaa98/Wii-Phone): the controller package (`remote-core`, `remote-three`) and the phone page, which the build bundles into `dist/controller/` so it is served next to the game. The phone connects through the Wii-Phone Worker; set `VITE_SERVER` (and `VITE_CONTROLLER`) at build time to point somewhere else.

Local pairing needs HTTPS on the phone (motion sensors), so test with a real iPhone on the deployed site. On a laptop, the QR card is also a link: click it to open a controller tab (buttons only, no gyro).

Test hooks: `?level=N` starts operation N (0-3) straight away, `?unlock` opens every operation, `?fps` shows the frame rate, `?autoplay` lets a bot play (used for end-to-end checks).

## Deploy

Every push to `main` runs `.github/workflows/deploy.yml`: install, test, build, and publish `dist/` to GitHub Pages. Pull requests build and test only. Pages must be set to **GitHub Actions** as the source (Settings → Pages).

## Code map

```
src/main.ts            screens, transitions, title flythrough, the loop
src/game/session.ts    one level run: rail, script, shooting, game feel
src/game/enemies.ts    enemy types, entries, AI, hit tests; props
src/game/boss.ts       the four bosses and their phases
src/game/orbs.ts       enemy shots (dodge or shoot down)
src/game/weapons.ts    ammo, reloads, swapping, first-person gun
src/game/fx.ts         shards, sparks, tracers, flashes, score popups
src/input/controls.ts  phone + mouse/keyboard; aim.ts is the gyro maths
src/world/neon.ts      the assembling-polygon neon material and geometry builder
src/levels/*.ts        palette, rail, scenery and encounter script per operation
src/audio/*.ts         procedural sound effects and music
src/config.ts          every gameplay number
```
