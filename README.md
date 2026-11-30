# Emberwild — Survive the Vale

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/MARUGAMIII/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/MARUGAMIII/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

A survival game built for the make.fun bounty **"Make the best survival game"**
(`best-survival-game-20261130-2200`).

You are the last survivor of a small vale. Gather wood, stone, fiber and
berries by day, build a campfire before dark, craft a stone axe, cook the meat
the wolves drop — and stay inside the firelight when the pack comes at night.

## How to play

- **WASD / arrows** — move. **Mouse** — aim.
- **Click / Space** — swing your axe at wolves.
- **E (hold)** — gather near trees, rocks, bushes and grass.
- **C** — crafting panel; **1–6** are shortcuts (campfire, palisade, torch,
  stone axe, bandage, cook meat).
- **Q** eat berries · **Z** eat cooked meat · **X** eat raw meat (risky) ·
  **7** use a bandage · **H** help · **P** pause · **M** mute.

## The loop

- Day and night run on a 160-second cycle. Hunger drains all day; eat or
  starve. Health slowly returns while you are well fed.
- Gathering leads to crafting: wood + stone become a campfire, a campfire
  keeps the wolves at bay and lets you cook the meat they drop.
- Each night a bigger pack of wolves comes. Wolves fear firelight — until
  later nights, when they grow bold. Palisades block them; they will gnaw
  through.
- Rain rolls in over the vale; fireflies drift at night.

## Tech

- Plain static files under `game/` — no build step, no network request, no
  library. Opens in desktop Chrome from any static server.
- All art is drawn on a 2D canvas; all sound is synthesised live with
  WebAudio (pentatonic plucks over a low drone, plus chop / thud / growl /
  fire effects). No audio or image files.
- Screenshots in `screenshots/` are real renders of the game's own code,
  staged deterministically from `?shot=night|day|build|hunt&seed=7`.

## Run it

Serve `game/` with any static server, then open it in desktop Chrome:

```sh
cd game && python3 -m http.server 8080   # → http://localhost:8080/
```

## License

MIT — see `LICENSE`.
