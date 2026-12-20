# 5 Nights at Shornjays — v0.1.0-rc.1

Release candidate for the first tagged GitHub release.

## Highlights

- Revised multiplayer guard appearances with additional facial and clothing detail.
- Added character rig assets with corrected face textures to the source tree.
- Private cooperative lobbies support shared shift progression, security systems, reconnects, and Night 5 ending votes.
- Single-player includes an interactive opening, evening exploration, night shifts, and multiple endings.

## Run locally

Install Node.js 22 or newer, then run `npm ci` and `npm start` from the `server` directory. Open http://127.0.0.1:3001. Use separate browser tabs to test a private lobby. The game loads Three.js from jsDelivr, so an internet connection is required.

## Release checks

Run `node scripts/release-check.mjs` from the repository root. See `server/README.md` for production configuration and multiplayer deployment.

## Known limitations

- The staged GLB files are included as source assets. The current game uses procedural character models and does not automatically load the staged rigs.
- A public multiplayer deployment requires a persistent Node.js host, HTTPS, and an explicit allowed origin configuration.
- Browser gameplay and visual appearance still need a manual release playthrough.
