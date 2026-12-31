# Get Wrecked

A 3D, cartoon‑styled wrecking‑ball betting game that runs in the browser on desktop and mobile, installable as a PWA.

Drive a crane truck through an endless procedurally generated city and swing the ball into things. **Every object you wreck is its own bet**: the result is drawn the instant the ball connects, and the physics, rubble, coins and big‑win cinematics dramatise that result.

> This build uses **demo credits only**. There is no deposit, withdrawal or real‑money value anywhere. See "Taking it to real money" below.

## Run it

```bash
npm install
npm run dev      # local dev server
npm run build    # production build in dist/ (includes service worker + manifest)
npm run preview  # serve the production build
npm test         # verify every paytable returns exactly the target RTP
```

`dist/` is fully static (relative paths), so it can be dropped on any static host. Serve it over HTTPS for the PWA install prompt and offline support.

## Controls

| | Move | Swing the ball |
|---|---|---|
| Keyboard | `WASD` / arrows, aligned to the roads (`W` = up‑right, `D` = down‑right) | hold `Q` / `E` (or `J` / `L`) |
| Touch | drag anywhere (floating joystick) | hold the ⟲ / ⟳ buttons |
| Controller | left stick | right stick, bumpers or triggers |

Buildings need a real wallop (ball speed), street furniture breaks on any decent hit.

## How the betting works

- `src/bet/paytables.js` – the five risk tiers. Each is a list of `[multiplier, probability]`; **every tier returns exactly 96 %** (`TARGET_RTP`). Tiers only differ in volatility.
- `src/bet/engine.js` – the only place a result is decided (`settle()`), using the platform CSPRNG with rejection sampling.
- Colour = risk tier, size = stake:

| Tier | What it is | Hit rate | Top prize |
|---|---|---|---|
| Street | benches, lampposts, trees, cars… | 73.4 % | 10× |
| Green | green buildings | 84.6 % | 5× |
| Blue | blue buildings | 37.6 % | 50× |
| Purple | purple buildings (glowing) | 15.1 % | 250× |
| Gold | district landmarks (light beam) | 7.0 % | 1000× |

Stake = base bet × size (street ×0.2–0.4, small ×1, medium ×2, large ×5, landmark ×10). The in‑game ⓘ panel shows the full tables to the player.

`npm test` checks the RTP of every tier analytically (must equal the target exactly), simulates millions of bets through the real engine, and checks that every stake × multiplier combination settles to whole cents.

## Scrap, achievements and the shop

Scrap is a second currency with no cash value, earned from wrecking and from achievements (`src/meta/achievements.js`). It buys ball skins, truck paint, ball trails and new districts (`src/meta/shop.js`). Nothing bought with Scrap is read by the bet engine, so it cannot affect stakes, odds or payouts.

## Project layout

```
src/
  main.js            game loop, camera, bet → presentation flow, cinematics
  truck.js           crane truck, turret, chain and wrecking‑ball physics
  physics.js         Rapier world + collision groups
  debris.js          physically simulated rubble (instanced)
  fx.js              particles, coins, shockwaves, floaters, screen shake
  audio.js           fully synthesised sound (no audio assets)
  input.js           keyboard / touch / gamepad
  save.js            localStorage persistence
  bet/               paytables + bet engine
  meta/              achievements + shop catalogue
  world/             districts, procedural block generator, building/prop/landmark builders
  ui/                HUD, menu, panels, styles
scripts/rtp-check.mjs
```

The city streams in 48 m blocks around the player. Each block is one merged, vertex‑coloured mesh (one draw call); wreckable objects remember their vertex range so they can be erased and replaced by physics debris. Wrecked objects are rebuilt after a couple of minutes once their block reloads.

## Taking it to real money

The client is structured so this is a contained change, but it is not something to switch on casually:

1. Replace `settle()` in `src/bet/engine.js` with a call to a server that owns the wallet and a certified RNG – a result decided in the browser can be tampered with.
2. Keep the wallet server‑side; `save.balance` becomes a display cache.
3. Real‑money gaming needs licensing, RNG/RTP certification, age and identity checks, responsible‑gambling tooling and jurisdiction controls.
