# 5 Nights at Shornjays — Central Authoritative Multiplayer Server

Private cooperative multiplayer backend built with **Node.js**, **Socket.IO**, and built-in **SQLite** (`node:sqlite`, with automatic JSON fallback on older Node versions).

## Security & IP Privacy Architecture

- **Central Server Relay Only:** `Player 1 -> Secure Server (HTTPS/WSS) -> Player 2 / 3 / 4`.
- **Zero P2P / Zero Direct IP Exposure:** Clients never connect peer-to-peer and never receive each other's IP addresses, network metadata, or private reconnect tokens.
- **Server Authority:** The central server validates movement, walls/closed-door collisions, interactions, 1-at-a-time Security PC & maintenance ownership, shared Nights 1–5 `NightDirector` attack budgets, CCTV posing, Enraged Davud & Budgee, shared `ryanThomasNoteFound`, and both Night 5 endings.
- **Private Lobbies Only:** Cryptographically random 6-character codes, rate-limited joining, no public lobby list, no account registration.

## Local Development

```bash
cd server
npm install
cp .env.example .env
npm start
```

Then open `http://127.0.0.1:3001` in 2–4 browser tabs (Single-Player also continues working 100% offline via `dist/5_nights_at_shornjays.html`).

## Production Deployment & Google Sites Compatibility

### GitHub Pages multiplayer setup

The game is already hosted at `https://userorger.github.io/S19SA0XZ/`. The `render.yaml` blueprint in the repository root creates a Node.js multiplayer service with the correct allowed origin and health check.

[Deploy the multiplayer server on Render](https://render.com/deploy?repo=https://github.com/userorger/S19SA0XZ)

After the service is live, copy its `https://...onrender.com` address into the game's Multiplayer → Server Endpoint field. For friends, share `https://userorger.github.io/S19SA0XZ/?server=YOUR_SERVER_URL` so the endpoint is selected automatically. Create a private lobby and share its six-character code.

The blueprint uses Render's free plan for testing. It may take about a minute to wake after inactivity, and campaign storage on the free instance can be lost on restarts. For persistent campaigns, use a paid instance with a persistent disk and set `DB_PATH` to a file on the disk.

Google Sites can host your homepage/launcher, while the static frontend and persistent multiplayer server run separately:

1. **Multiplayer Backend (Node.js + WSS):** Deploy `FiveNightsAtBaileys/` (running `cd server && npm install && npm start`) to a persistent Node.js host with automatic TLS/WSS (e.g., Render, Railway, Fly.io, or a VPS behind Nginx/Caddy).
   - Set environment variables:
     - `NODE_ENV=production`
     - `PORT=3001` (or platform `PORT`)
     - `HOST=0.0.0.0`
     - `SERVE_STATIC=false` (if hosting frontend separately)
     - `ALLOWED_ORIGINS=https://your-static-game-domain.pages.dev` (explicit origins only — never `*`)
2. **Static Game Frontend (HTTPS):** Host `index.html`, `css/`, and `js/` on Cloudflare Pages, Netlify, Vercel, or GitHub Pages.
   - Configure the multiplayer endpoint via query parameter (`?server=https://mp.yourdomain.com`) or by setting `window.SHORNJAYS_SERVER_URL = 'https://mp.yourdomain.com'` before loading `js/main.js`.
3. **Google Sites Launcher / Embed:** Add an Embed URL or Launch Button on Google Sites pointing to `https://your-static-game-domain.pages.dev/?server=https://mp.yourdomain.com`. Friends simply click the link in their browser and enter your 6-character lobby code — no downloads or IP sharing required.
