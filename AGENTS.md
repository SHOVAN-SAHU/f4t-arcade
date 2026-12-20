# AGENTS.md — `f4t-arcade` Technical Context for AI Coding Agents

Read this file in full before creating, modifying, debugging, or refactoring any game inside this repository.

## 1. Repository Identity & Hosting Constraints

* **Repository:** `SHOVAN-SAHU/f4t-arcade` (Public, GitHub Pages from `main` branch `/ (root)`).
* **Hosted Base URL:** `https://shovan-sahu.github.io/f4t-arcade/`
* **Reference Implementation:** `games/moto-rush-4-lane/` (**App Name:** `Moto Rush: 4 Lane`, **Endpoint:** `https://shovan-sahu.github.io/f4t-arcade/games/moto-rush-4-lane`).
* **Zero-Backend Mandate:** Every game must run 100% client-side in vanilla ES modules (HTML/CSS/JS) with **no build step, no external server, and no npm runtime dependencies**.
* **Self-Contained Isolation:** Each game lives in `games/<slug>/` with its own copy of `f4t-bridge.js`, `audio.js`, `state.js`, `styles/main.css`, `index.html`, and `icon.png`. **Never share runtime imports across `games/` folders or from `templates/`.**
* **Relative Paths Only:** Inside any game's `index.html` or JS, always reference local assets with relative paths (`./styles/main.css`, `./src/main.js`, `./assets/...`).
* **No Trailing Slash on Endpoint:** Free4Talk literally appends `/index.html` and `/icon.png` to the registered Endpoint URL. A trailing `/` causes double-slash URLs (`//assets/...`).
* **Store Asset Rules:**
  * `icon.png` MUST be a valid PNG at exact **`48 × 48` pixels**.
  * App Name max length: **20 characters**.
  * App Description max length: **150 characters**.
  * Third-party bundled fonts/libraries (if any) belong in `games/<slug>/assets/vendor/` alongside their original `.LICENSE` text. Do **not** add empty vendor license files when only native Canvas/CSS/Web Audio are used.

## 2. Directory Layout

```text
f4t-arcade/
├── .nojekyll                      # Ensures GitHub Pages serves static files directly
├── package.json                   # ES module config; `npm run dev` launches sandbox
├── index.html                     # Root landing page
├── README.md                      # Concise repo overview
├── HOW_TO_CREATE_A_GAME.md        # Beginner-friendly human guide
├── AGENTS.md                      # This file (AI coding agent context)
├── sandbox/                       # Local dual-origin Free4Talk simulator
│   ├── server.mjs                 # Apps origin :4173 | Host UI origin :4174
│   ├── index.html                 # Multi-player test harness (Add Guest, Leave, Minimize, UDP Loss)
│   └── external-app-client.html   # Mock profile iframe renderer
├── templates/starter/             # Copy to `games/<slug>/` to scaffold new games
│   ├── index.html
│   ├── icon.png
│   ├── styles/main.css
│   └── src/{f4t-bridge.js, audio.js, state.js, main.js}
└── games/moto-rush-4-lane/        # Production game
    ├── index.html
    ├── icon.png
    ├── styles/main.css
    └── src/{f4t-bridge.js, audio.js, state.js, engine.js, main.js}
```

## 3. Local Sandbox Testing Protocol

* Start with `npm run dev` from repo root.
* Always open `http://localhost:4174/?app=games/<slug>` (use `localhost`, **not** `127.0.0.1`, because `f4t-bridge.js` checks origin for dev mode).
* Sandbox tests to verify after changes:
  1. Solo play (1 `OWNER`, 0 guests).
  2. Multi-player queue (`+ Add Guest`), late-joiner live spectating & append-to-end queuing.
  3. Mid-turn disconnect (`Leave` button) and queue index recovery.
  4. `Minimize` toggle (`.is-minimized` layout & `audio.setHostMuted(true)`).
  5. `UDP Loss` slider (smooth spectating under packet loss).
* Syntax check before committing:

  ```bash
  node --check games/<slug>/src/state.js
  node --check games/<slug>/src/main.js
  ```

## 4. Free4Talk Protocol & Real-World Patterns

All multiplayer communication uses `src/f4t-bridge.js` over `window.postMessage`:

* **Events received:** `me` (`{ id, role }`), `participants` (`[{ id, role }]`), `displayMode` (`'NORMAL' | 'MINIMIZED'`), `ready`, and `message` (`{ from, data }`).
* **Methods:** `bridge.ready()`, `bridge.sendTcp(toIds, data)`, `bridge.sendUdp(toIds, data)`, `bridge.createProfileFrame(type, id, style)`.
* **Profile Rendering:** Never store or transmit raw usernames/avatars. Always pass the Free4Talk `id` to `bridge.createProfileFrame('name' | 'avatar', id, style)`.
* **Standalone Tab Behavior:** Outside an iframe, `ME`/`READY` never fire and `roleBadge` displays `—`. That is expected.

### Critical Production Patterns Implemented in `moto-rush-4-lane`

1. **Flexible Role Normalization (`normalizeRole` / `extractRole`):**
   * Roles are normalized case-insensitively (`OWNER`/`HOST` → `'OWNER'`, `GUEST`/`MEMBER`/`PARTICIPANT` → `'GUEST'`), and boolean flags `isOwner === true` / `isHost === true` are also recognized.
   * `normalizeParticipants()` deduplicates by `String(p.id)` and leaves missing roles as `null` (never defaulting to `'GUEST'`), so a sparse participant update never clobbers a known `OWNER`.
2. **Host Transfer / Promotion Reconciliation (`reconcileRole`):**
   * `isOwner()` prefers the explicit role inside `state.participants` for `state.me.id` (falling back to `state.me` only if absent).
   * `reconcileRole()` tracks `wasOwner` → `nowOwner`. If promoted mid-turn, it resets `lastDriverPacketTs = performance.now()` to prevent an immediate 12s AFK timeout.
3. **Resilient Guest `HELLO` Handshake (`maybeSendHello`):**
   * Tracks `hasSyncedFromOwner` and `lastHelloOwnerId`. If the `OWNER` changes (e.g., host transfer), it resets `hasSyncedFromOwner = false` and sends a fresh `HELLO` to `getOwnerParticipant().id`.
4. **Guarantee Self/Owner in Turn Queue (`syncQueueWithParticipants`):**
   * Builds `onlineKeys = new Set(state.participants.map((p) => String(p.id)))` and explicitly adds `String(state.me.id)` if present.
   * Appends `state.me.id` to `game.queue` if missing (guarantees host gets a turn even if `PARTICIPANT_LIST` omits self on startup).
   * `sortedLadder()` treats `id` as online if `Boolean(getParticipantById(id)) || sameId(id, state.me?.id)`.
5. **ID Normalization (`sameId`):**
   * Always compare IDs with `sameId(a, b)` (`a != null && b != null && String(a) === String(b)`) and check `!= null` / `!== ''` instead of truthiness.
6. **Sparse `me` Preservation (`normalizeMe`):**
   * If a subsequent `me` event omits a role for the same `id`, preserve the previously known `state.me.role`.
7. **Rejoin Persistence Uncertainty:**
   * `game.leaderboard` is keyed by `id` in the `OWNER`'s browser memory. If Free4Talk assigns a returning user a new `id`, they start as a new row; if the `OWNER` refreshes/leaves, the in-session ladder resets. Per-browser `localStorage` holds personal bests (always wrapped in `try/catch`).

## 5. Architecture Pattern: `OWNER`-Authoritative Turn-Based Game

### State Model (`src/state.js`)

* `state`: `{ me, participants, displayMode, ready }`
* `game` (broadcast as `publicSnapshot()`):
  * `phase`: `'LOBBY' | 'READY_WAIT' | 'COUNTDOWN' | 'RUNNING' | 'TURN_RESULT' | 'SEASON_SUMMARY'`
  * `difficulty`, `maxSeconds` (`0` = Endless)
  * `season`, `round`, `turnToken`, `seed`
  * `queue` (ordered IDs; append new joiners to the end; filter departed IDs without shuffling existing order)
  * `queueIndex`, `driverId`
  * `leaderboard`: `{ [id]: { best, last, runs, nearMisses, maxSpeedKmh } }`
  * `lastResult`: `{ driverId, score, maxSpeedKmh, nearMisses, reason, best, isNewBest, isNewSeasonHigh }`

### Required Helper Functions in `src/state.js`

* `normalizeRole(role)` — maps `'OWNER'|'HOST'` → `'OWNER'`, `'GUEST'|'MEMBER'|'PARTICIPANT'` → `'GUEST'`, else `null`.
* `extractRole(entity)` — checks `normalizeRole(entity?.role)`, then `entity?.isOwner === true || entity?.isHost === true`.
* `sameId(a, b)` — `a != null && b != null && String(a) === String(b)`.
* `getParticipantById(id)` — searches `state.participants` using `sameId`.
* `getOwnerParticipant()` — finds first participant with `extractRole(p) === 'OWNER'`.
* `isOwner()` — prefers role inside `state.participants` for `state.me.id`, falls back to `extractRole(state.me) === 'OWNER'`.
* `otherParticipantIds()` — returns IDs from `state.participants` excluding `null`, `''`, and `state.me?.id`.

### Channel Allocation

| Message | Channel | Direction | Purpose |
| --- | --- | --- | --- |
| `HELLO` | TCP | Guest → Owner | Request current snapshot on join/owner-change |
| `SYNC` / `STATE` | TCP | Owner → Guest(s) | Authoritative state & leaderboard broadcast |
| `GO` | TCP | Owner → Guests | Synchronized countdown + deterministic turn `seed` |
| `START_MY_TURN` | TCP | Driver → Owner | Confirm readiness on `READY_WAIT` |
| `SKIP_TURN` | TCP | Driver → Owner | Skip current turn / advance from `TURN_RESULT` |
| `DRIVE` | UDP | Driver → Others | Throttled (\~15 Hz) live spectating telemetry |
| `RUN_END` | TCP | Driver → Owner | Submit final score & stats (clamped/validated by `OWNER`) |
| `REACT` | TCP | Spectator → Others | Floating emoji reaction bubbles (`ALLOWED_EMOJIS` allowlist) |

### Robustness & Safety Nets

* **Deterministic Spectating:** Use a seeded PRNG (`mulberry32`) driven by `game.seed` so all clients spawn identical entities while UDP only transmits lightweight driver telemetry.
* **Timers (Owner):** 20s auto-skip on `READY_WAIT`, 5.5s auto-advance on `TURN_RESULT`, 12s inactivity timeout on `RUNNING` for guest drivers.
* **Disconnect Mid-Turn:** When the active `driverId` leaves, shift `game.queueIndex = Math.max(-1, prevIdx - 1)` before finalizing so `cueTurn(queueIndex + 1)` lands on the exact next player.
* **Input Release:** Always release held pointer/keyboard controls on `blur`, `visibilitychange`, `MINIMIZED`, and phase exit. Use `setPointerCapture` for touch/mouse hold buttons.
* **No-Op Empty Broadcasts:** `broadcastTcp()` returns early when `otherParticipantIds().length === 0`, keeping solo mode clean.

## 6. Deployment & Publication Checklist

1. Verify `icon.png` is `PNG (48, 48)`:

   ```bash
   python -c "import struct; d=open('games/<slug>/icon.png','rb').read(24); print('PNG' if d[:8]==b'\x89PNG\r\n\x1a\n' else 'NOT PNG', struct.unpack('>II', d[16:24]))"
   ```
2. Push to `main` and wait 1–2 minutes for GitHub Pages Actions build.
3. Confirm both hosted files return HTTP 200 (not 404):
   * `https://shovan-sahu.github.io/f4t-arcade/games/<slug>/index.html`
   * `https://shovan-sahu.github.io/f4t-arcade/games/<slug>/icon.png`
4. Test live inside a Free4Talk room (`?app-store-dev=true`) using **Disable cache** in DevTools → Network when retesting updates.
5. Email `free4talk.help@gmail.com` with subject `Request to Publish an External App on Free4Talk`, supplying `App Name`, `App Description`, `GitHub Username: SHOVAN-SAHU`, `GitHub Repository: f4t-arcade`, `App Path: games/<slug>` (no leading/trailing slash, no `index.html`), and `Contact Email`.

## 7. Known Pending Items in `games/moto-rush-4-lane`

* Replace stubbed Web Audio SFX in `src/audio.js` with synthesized oscillators (engine hum, nitro boost, near-miss whoosh, countdown beeps, crash thud, new-best chime).
* Optionally add vehicle PNGs under `games/moto-rush-4-lane/assets/` (or remove `loadSprite` calls in `engine.js` to eliminate harmless 404 logs if keeping vector graphics).
* Optionally rename the `Next Rider` button to `See Results` on the final/solo turn.