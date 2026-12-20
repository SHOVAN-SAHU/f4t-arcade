# How to Build a Game for Free4Talk

Welcome to **f4t-arcade**! This guide walks you through building, testing, deploying, and publishing a multiplayer (and solo-friendly) browser game for [Free4Talk](https://www.free4talk.com) rooms—**without needing a backend server, database, or paid hosting.**

Everything runs directly in the browser, syncs through Free4Talk's built-in messaging bridge, and is hosted for free on **GitHub Pages**.

---

## 1. How Free4Talk Games Work (The Big Picture)

* **Your game runs inside an `<iframe>`** inside a Free4Talk voice room.
* **Free4Talk acts as the post office:** Your game sends messages via `window.postMessage`, and Free4Talk relays them to other players in the same app session.
* **One player is the `OWNER` (Host):** They hold the official turn queue, game phase, and leaderboard so everyone sees the same truth.
* **Everyone else is a `GUEST`:** Guests send actions or final scores to the `OWNER` and render whatever state the `OWNER` broadcasts back.
* **No manual usernames or avatars:** Free4Talk only gives you a player `id` and `role`. You drop in a Free4Talk profile iframe (`external-app-client.html`), and Free4Talk renders their real name and avatar securely.

---

## 2. Folder Structure

Every game in this repo is **self-contained** inside `games/<your-game-name>/` so updating one game never breaks another.

```text
f4t-arcade/
├── index.html                    # Landing page for GitHub Pages
├── README.md                     # Repo overview & featured games
├── HOW_TO_CREATE_A_GAME.md       # This beginner guide
├── AGENTS.md                     # Technical context for AI coding agents
├── package.json                  # ES module config & `npm run dev`
├── .nojekyll                     # Prevents GitHub Pages from ignoring files
├── sandbox/                      # Local fake Free4Talk room for testing
│   ├── server.mjs                # Runs apps on :4173 and mock room UI on :4174
│   ├── index.html                # Add/remove guests, simulate lag, minimize UI
│   └── external-app-client.html  # Fake name/avatar renderer for local testing
├── templates/
│   └── starter/                  # Copy this folder to start any new game!
└── games/
    └── moto-rush-4-lane/         # Example finished game
        ├── index.html
        ├── icon.png              # Exact 48×48 PNG icon
        ├── styles/main.css
        └── src/
            ├── f4t-bridge.js     # postMessage bridge
            ├── audio.js          # Auto-mute sound manager
            ├── state.js          # State, role & ID helpers, localStorage
            ├── engine.js         # Canvas drawing, physics, collision & PRNG
            └── main.js           # Turn flow, host sync & UI wiring
```

---

## 3. Quick Start: Create & Test Locally

1. **Copy the starter template:**

   ```bash
   cp -r templates/starter games/my-awesome-game
   ```

   *(Keep folder names lowercase with hyphens. Keep your display **App Name** under **20 characters**.)*
2. **Start the local sandbox:**

   ```bash
   npm run dev
   ```
3. **Open in your browser** *(use `localhost`, not `127.0.0.1`)*:

   ```text
   http://localhost:4174/?app=games/my-awesome-game
   ```
4. **Use the sandbox tools:** Click **+ Add Guest** to simulate friends joining mid-game, **Leave** to test disconnects, **Minimize** to check compact mode and auto-mute, and **UDP Loss** to test live spectating under dropped packets.

---

## 4. Core Game Patterns (Solo, Turn-Based & Leaderboards)

* **Solo Mode:** Always allow starting with **1 player** (`if (!game.queue.length) return;`). Skipping broadcasts when `otherParticipantIds()` is empty keeps solo play error-free.
* **Safe IDs & Roles:** Free4Talk updates can occasionally omit fields or use mixed string/number IDs. Use `sameId(a, b)` for comparisons, normalize role names (`OWNER`/`HOST`, `GUEST`/`MEMBER`), and explicitly ensure `state.me.id` is included in `game.queue` even if `PARTICIPANT_LIST` omits self.
* **Live Host Transfer:** If the original host leaves and Free4Talk promotes a guest to `OWNER`, reconciling roles against `state.participants` and resetting the guest's `HELLO` handshake lets the room keep playing seamlessly.
* **TCP vs. UDP:**
  * **TCP (`sendTcp`):** State changes, `HELLO`/`SYNC`, `GO` countdown, `RUN_END` scores, and emoji reactions (`REACT`).
  * **UDP (`sendUdp`):** Fast, live position updates (\~15 Hz) while riding.
* **Leaderboards & Personal Bests:** The room's **Season Ladder** lives in the `OWNER`'s browser memory (`game.leaderboard[id]`). Each player's **Personal Best** saves in their own browser via `localStorage` (wrapped in `try/catch`).

---

## 5. Deploying & Publishing on Free4Talk

1. **Verify `icon.png` is an exact `48 × 48` PNG:**

   ```bash
   python -c "import struct; d=open('games/my-awesome-game/icon.png','rb').read(24); print('PNG' if d[:8]==b'\x89PNG\r\n\x1a\n' else 'NOT PNG', struct.unpack('>II', d[16:24]))"
   ```
2. **Push to a public GitHub repo** with **Settings → Pages** set to branch **`main`** and folder **`/ (root)`**.
3. **Confirm both URLs load** (no 404):
   * `https://<username>.github.io/<repo>/games/my-awesome-game/index.html`
   * `https://<username>.github.io/<repo>/games/my-awesome-game/icon.png`
4. **Test in Free4Talk Developer Mode** (`https://www.free4talk.com/room/<room-id>?app-store-dev=true`) → **App Store → Add New App**. Leave off any trailing `/` from the **Endpoint** URL.
5. **Submit officially** by emailing **`free4talk.help@gmail.com`** with subject **`Request to Publish an External App on Free4Talk`**:

   ```text
   App Name: <Up to 20 characters>
   App Description: <Up to 150 characters>
   
   GitHub Username: <Your GitHub Username>
   GitHub Repository: <Your Repo Name>
   App Path: games/<your-game-folder>
   
   Contact Email: <Your Email>
   ```