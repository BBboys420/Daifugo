---
name: verify-daifugo
description: Drive the Daifugo browser app the way a player does. Use when verifying entry, lobby, rules, a CPU match, mobile layout, or results.
---

# Verify Daifugo

This skill starts the real production server and plays through the app in Chromium. Do not drive an instance you did not start.

## Launch

```sh
npm run build
HOST=127.0.0.1 PORT=4180 DAIFUGO_CPU_MS=80 DAIFUGO_TURN_MS=20000 npm start
```

Ready when `curl -fsS http://127.0.0.1:4180/health` returns `{"ok":true,"protocol":2}`.

The helper below builds, starts, drives, and stops its own server:

```sh
node .cursor/skills/verify-daifugo/scripts/verify.mjs
```

Set `VERIFY_ARTIFACT_DIR` to choose the evidence directory. The default is `/opt/cursor/artifacts`.

## Doctor

```sh
curl -fsS http://127.0.0.1:4180/health
```

Require HTTP 200 and `"ok":true`. If the port is taken by another process, stop. Do not attach to a shared server.

## Drive

Use Playwright Chromium against `http://127.0.0.1:4180`.

Stable handles:

- Nickname field: label `ニックネーム`
- Create or join: `[data-testid=enter-room]`
- Start: `[data-testid=start-match]`
- Play: `[data-testid=play-cards]`
- Pass: `[data-testid=pass-turn]`
- Legal moves: `[data-testid=legal-moves] [data-cards]`
- Next game: `[data-testid=next-game]`

Read the feature files in `features/` before driving a path. Prefer those recipes over ad-hoc clicks.

## Evidence

Capture the action and the resulting screen.

- Entry and guide: `entry.png`, `guide.png`
- Lobby and rules: `lobby.png`
- Table on desktop and a 390px-wide phone: `table-desktop.png`, `table-mobile.png`
- Results: `results.png`
- Playthrough video: `playthrough.webm` or `playthrough.mp4`

Save proof under `VERIFY_ARTIFACT_DIR`. Cleanup must not delete that directory.

## Cleanup

Kill only the server PID started by this run. Do not `pkill node`. Leave evidence files in place.

## Helpers

`scripts/verify.mjs` is the runnable proof. It launches the built app, drives the mapped features, writes screenshots and a video, then stops the server.
