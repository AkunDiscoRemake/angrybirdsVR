# Angry Birds 2 — WebXR VR Remake

A complete, playable 3D VR remake of the **modern** Angry Birds 2, built for the browser with
Three.js + cannon-es and WebXR. No build step, no backend, no accounts — it runs straight off
GitHub Pages.

**Play it:** open `index.html` through any static host (GitHub Pages works out of the box), then
press **ENTER VR** with a headset connected, or just play with mouse and keyboard on desktop.

---

## What's in it

| | |
|---|---|
| **Birds** | Red, Chuck, Bomb, The Blues, Silver, Matilda, Terence — each with its own model, animation set, stats and a real special ability |
| **Abilities** | Force push, Speed Dash, Detonate, Split into three, Dive Bomb, Egg Drop — all triggered mid-flight |
| **Pigs** | Piglet, Small, Medium, Large, Foreman, King — reactive faces, oinks, alert/cheer/hurt states |
| **Worlds** | 6 themed worlds: Pig City, Sky Islands, Jungle, Frozen Mountain, Pig Fortress, Magic Realm |
| **Levels** | 18 levels / 42 stages, each hand-authored with unique layouts, star thresholds and bird loadouts |
| **Materials** | Wood, stone, glass, ice, metal, crates and TNT — with real destruction, debris, dust and chain explosions |
| **Progression** | 3-star rating, best-score tracking, world/bird unlocks, level select, replay |
| **UI** | Main menu, world select, level select, bird cards, settings, how-to-play, pause, stage clear, level clear, failure — all in-world 3D panels plus a body-locked HUD |

## VR controls (Oculus Go / 3DoF first)

| Action | Controller | Desktop |
|---|---|---|
| Point / aim | Aim the controller ray | Mouse |
| Grab the pouch | Trigger / touchpad press | Left mouse down |
| Charge & pull | Hold | Hold |
| Fire | Release | Release |
| Special ability | Trigger again while in flight | Right mouse / `E` |
| Swap bird | Touchpad press on a queued bird | `Q` |
| Turn | Touchpad left/right | `A` / `D`, or drag right mouse |
| Move forward/back | Touchpad up/down | `W` / `S` |
| Menus | Point + trigger | Click |
| Recalibrate floor | Settings → Recalibrate | `R` |

The game is built for a **3DoF controller**: no hand tracking, no Quest-only APIs, no
`local-floor` requirement (the reference space is `local` with an auto-calibrated head offset, so
it also works seated on a Go). If no controller is connected it falls back to **gaze + dwell**
selection.

## Performance

Targets Snapdragon 821 / Adreno 530 at 60 FPS:

* every prop class is merged into a **single draw call** with vertex colours and one shared toon material
* procedural canvas textures — zero image downloads, tiny memory footprint
* limited realtime shadows, no post-processing, capped particles (700) and debris (46)
* quality tiers (low/medium/high/ultra) plus an **auto-quality** governor that drops a tier if FPS sags
* lightweight rigid-body physics with sleeping bodies and impact-driven damage

## Running it

```bash
# any static server works
python3 -m http.server 8080
# → http://localhost:8080
```

WebXR requires a secure context (`https://` or `localhost`). Desktop mode works anywhere.

## Project layout

```
index.html            DOM shell (canvas, loading, HUD, VR button, perf readout)
css/main.css          2D chrome
vendor/               three r162 + cannon-es 0.20 (vendored — no CDN, no import maps)
js/core/              Config, Util, Textures, Audio, Save, Materials, Physics, Renderer, Input
js/characters/        Birds, Pigs (models, controllers, animations, menu icons)
js/world/             Blocks, Slingshot, Scenery (themes, terrain, props, ambience)
js/gameplay/          Bird, Stage, Trajectory, Scoring, Effects, Xr (locomotion)
js/ui/                UI3D (panels, buttons, painters), Screens (every menu + HUD)
js/levels/            Builder (authoring DSL), Data (6 worlds / 18 levels / 42 stages)
js/game/App.js        game shell: boot, settings, level flow, frame loop
js/main.js            entry point
tools/validate.mjs    offline build check (syntax, ES2017 compat, every stage built)
tools/play.mjs        headless autoplay: a bot plays all 42 stages
```

## Validation

Two offline tools run in plain Node — no browser, no GPU:

```bash
node tools/validate.mjs   # syntax sweep, Oculus Go ES2017 compat scan, builds all 42 stages
node tools/play.mjs       # a ballistic bot plays every stage and asserts it resolves cleanly
```

`validate.mjs` currently reports **0 problems / 0 warnings** across 42 stages, 2062 blocks and
275 pigs. `play.mjs` clears 19 of 42 stages with a crude aim-at-the-biggest-cluster bot, which is
the sanity check that the physics, damage, scoring, star and win/lose paths all really work.

## Notes

* Save data lives in `localStorage` (`ab2vr_save_v1`) with an in-memory fallback.
* `.nojekyll` is present so GitHub Pages serves `vendor/` untouched.
* All art is generated procedurally at runtime — there are no third-party assets in this repo.
