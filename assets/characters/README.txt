FIVE NIGHTS AT BAILEY'S — CUSTOM FRIEND CHARACTER ASSETS
========================================================

You can customize any monster to look like your real friends in TWO ways:

1. IN-GAME CUSTOMIZER (Easiest — works immediately):
   - Launch the game and click "FRIENDS / CUSTOMIZE" on the title screen.
   - Rename any enemy, adjust AI speed/aggression, upload a Face Photo (.png/.jpg),
     or load a 3D Model (.glb/.gltf) directly from your PC.
   - Face photos are automatically dithered & pixelated to match the PS1 art style.

2. PERMANENT FILE DROP-IN (When running via play.bat / local server):
   - Place face images or 3D models in this folder, e.g.:
       assets/characters/bailey_face.png
       assets/characters/bailey.glb
       assets/characters/marcus.glb
       assets/characters/devon.glb
   - Update `faceTextureUrl` or `modelUrl` in `js/config.js` under `DEFAULT_FRIEND_ROSTER`.
   - Supported 3D formats: .glb / .gltf (auto-scaled to match character height, with
     nearest-neighbor PS1 texture filtering applied automatically!).
