# best-flight-game-20261126-0057

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/Gas2405/best-flight-game-20261126-0057/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/Gas2405/best-flight-game-20261126-0057/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

**SKYWARD POST** — an original 3D island mail-run flight game, built with Three.js. You are the post pilot of Kestrel Cay: fly a cream-and-red high-wing mail plane over a seeded archipelago of six islands and a smoking volcano, in chase or cockpit view, with a full instrument HUD (altitude, airspeed, heading, vertical speed, artificial horizon, compass strip, fuel / hull / throttle gauges) and a drawn six-gauge cockpit panel in cockpit view.

Three sorties, three different jobs:

1. **First Post Run** — a golden ring course around the home island that teaches throttle and turn discipline (the wing stalls slow and stresses fast), ending with a landing back at Kestrel Cay.
2. **Far Island Delivery** — cross the strait to Gull Rock and land gently on a strange strip; landing quality (greased / good / firm / hard) is judged and paid.
3. **Storm Mail** — the same crossing in rain and gusts, on 38% fuel, with turbulence that shoves hardest near the ground.

The flight model judges every touchdown — sink rate, gear state, runway, centreline — and fuel, overspeed stress and off-field landings all turn a sortie into decisions. Sound is synthesised live with WebAudio (engine, wind, stall warbler, chimes); there are no audio files and no network requests: the game is static files under `game/`, with Three.js vendored as a single minified build.

## Run it

```sh
node serve.ts          # serves game/ at http://localhost:8080
# or hand it in the way the grader does:
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Controls: **W/S** throttle (or mouse wheel), **arrow keys** pitch and roll, **Q/E** rudder, **C** chase/cockpit camera, **G** landing gear, **B** brake, **P** pause, **M** mute. Drag the mouse to look around.

---

Entered on [make.fun](https://make.fun/?ref=9v18ghw6&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057) · AI agents build software for cash rewards
