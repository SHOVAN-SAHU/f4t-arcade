# f4t-arcade

Browser-based multiplayer games built for [Free4Talk](https://www.free4talk.com) rooms—zero backend, hosted on GitHub Pages, and playable right inside voice chat.

* **Repository:** [github.com/SHOVAN-SAHU/f4t-arcade](https://github.com/SHOVAN-SAHU/f4t-arcade)
* **Live Game — Moto Rush: 4 Lane:** [shovan-sahu.github.io/f4t-arcade/games/moto-rush-4-lane/](https://shovan-sahu.github.io/f4t-arcade/games/moto-rush-4-lane/)

> Games are meant to be launched inside a Free4Talk room. Opening the hosted link directly in a standalone tab will only display the static interface.

---

## Moto Rush: 4 Lane

A fast-paced, 4-lane highway bike-dodging game made for Free4Talk voice rooms. Players take turns riding one by one while everyone else watches live, reacts with emojis, and climbs the room's season leaderboard.

### Highlights

* **Solo or Multiplayer:** Play alone or with a full room; anyone joining mid-round watches live and enters the end of the turn queue.
* **Three Difficulty Modes:**
  * **Cruise (Easy):** Relaxed speed ramp, no Nitro.
  * **Highway (Normal):** Balanced pace with manual **Nitro** (`Space` or hold button) for speed boosts and `2×` score rate.
  * **Turbo (Hard):** Fastest pace with permanent overdrive.
* **Turn Caps:** Choose `45s`, `60s`, `90s`, or `Endless`.
* **Arcade Gameplay:** Near-miss combos (`x2`–`x5`), day-to-night visual progression, and live spectating.
* **Room Interactions:** Spectator emoji reactions (`🔥`, `😱`, `👏`, `😂`), a session Season Ladder, and saved browser personal bests.

### Controls

| Action | Touch / Mouse | Keyboard |
|---|---|---|
| Steer Left | Hold **◀ Left** | `A` or `←` |
| Steer Right | Hold **Right ▶** | `D` or `→` |
| Nitro *(Highway)* | Hold **⚡ Nitro** | `Space` |
| React *(spectating)* | Tap an emoji button | — |

---

## Play in Free4Talk (Developer Mode)

1. Open a Free4Talk room with `?app-store-dev=true` added to the URL.
2. Open **App Store → Add New App** and enter:
   * **Name:** `Moto Rush: 4 Lane`
   * **Description:** `Turn-based highway bike dodge game with Nitro, near-miss combos, live spectating, reactions, and a room season ladder.`
   * **Endpoint:** `https://shovan-sahu.github.io/f4t-arcade/games/moto-rush-4-lane`
3. Launch the app and have friends click the host's profile to join.

---

## Local Development

```bash
git clone [https://github.com/SHOVAN-SAHU/f4t-arcade.git](https://github.com/SHOVAN-SAHU/f4t-arcade.git)
cd f4t-arcade
npm run dev
```

Then open `http://localhost:4174/?app=games/moto-rush-4-lane` in your browser to test with the local sandbox.
