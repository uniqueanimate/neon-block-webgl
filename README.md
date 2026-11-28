# Neon Block 3D

An open-city street brawler that runs entirely in the browser. Built with **three.js** and **WebGL**, no build step and no dependencies to install — just static files.

![Neon Block 3D preview](docs/preview.jpg)

Drive, fight, shop and take on jobs in a procedurally generated neon city. Everything from the road markings to the character faces is generated at runtime from code and canvas textures.

---

## Features

**World**
- Procedurally generated 5×5 city grid — 250 m across, 77 buildings, sidewalks, road markings, street lamps, trees and neon signs (English + Devanagari)
- Full day/night cycle with moving sun, sky shader, stars, fog and emissive building windows
- Parked and moving traffic: cars, auto-rickshaws, trucks and motorbikes

**Driving**
- Enter any vehicle with `F` (or the on-screen CAR button)
- Arcade handling with lean, wheelie, handbrake and speed-sensitive chase camera
- Vehicle-to-vehicle collision — traffic no longer drives through itself or through buildings

**On foot**
- Block-style characters with procedurally drawn faces and hair
- Punch / kick / block / dodge, combo counter, super meter
- Firearms: pistol, SMG, rifle, shotgun (6 pellets) and sniper — each with its own magazine and reserve ammo
- GTA-style weapon wheel (`Tab` or click the gun icon) with click-to-equip slots

**The mall**
- Walk in through the front doors, take the escalator or the lift to the mezzanine
- Four shop counters — buy health, armour, ammo and weapons from a full shop panel
- Work a shift at the job counter to earn money; the shopkeeper hands over your purchase

**Systems**
- Wallet HUD, wanted stars, police response
- Mission system: offers arrive as a notification badge, open it to accept or decline
- Full-screen city map (`M`) with live markers
- Terms of Use gate before play

---

## Controls

| Action | Desktop | Touch |
| --- | --- | --- |
| Move / drive | `W A S D` | left joystick |
| Sprint | `Shift` | push stick fully |
| Camera | drag mouse / `Q` `E` | drag screen |
| Enter / exit vehicle | `F` | CAR button |
| Punch / kick | `J` / `K` | PUN / KIK |
| Block / dodge | `B` / `Space` | BLK / DODGE |
| Super attack | `L` | SUPER |
| Aim / fire | right mouse / left click | AIM / FIRE |
| Reload | `R` | — |
| Weapon wheel | `Tab` (hold) or click the gun icon | tap gun icon |
| Next weapon | `G` / mouse wheel | — |
| Map | `M` or click the radar | tap radar |
| Bloom toggle | `B` | — |

---

## Running locally

The game loads its vehicle models with `fetch`, so it needs to be served over HTTP — opening `index.html` directly from disk will fall back to simple box cars.

```bash
# Python 3 (already installed on most systems)
python3 -m http.server 8000

# or Node
npx serve .
```

Then open <http://localhost:8000>.

---

## Deploying to GitHub Pages

1. Push this folder to a public GitHub repository
2. Go to **Settings → Pages**
3. Under **Source**, choose `Deploy from a branch`
4. Select branch `main` and folder `/ (root)`, then **Save**
5. The site goes live at `https://<username>.github.io/<repo>/` after a minute or two

No build step, no CI configuration and no environment variables are required.

---

## Project structure

```
.
├── index.html              entry point
├── css/
│   └── style.css           UI, HUD overlays, responsive touch controls
├── js/
│   ├── vendor/
│   │   └── three.min.js    three.js r160 (MIT)
│   ├── core.js             constants, helpers, audio, shared game state
│   ├── renderer.js         renderer, lights, sky shader, bloom post-processing
│   ├── textures.js         procedural canvas textures, neon signs, asphalt
│   ├── world.js            ground, road markings, city blocks, buildings, props
│   ├── vehicles.js         Car class, vehicle meshes, GLB loader
│   ├── mall.js             mall floors, shops, lift, escalator
│   ├── collision.js        solid queries and body push-out
│   ├── characters.js       fighters, block characters, poses, particles
│   ├── camera.js           day/night cycle, third-person camera, world spawn
│   ├── combat.js           melee, firearms, knockouts
│   ├── shop.js             shop items and purchase flow
│   ├── missions.js         mission definitions and tracking
│   ├── input.js            keyboard/touch input, weapon switching, interaction
│   ├── update.js           player, NPC and police simulation, main step()
│   ├── hud.js              2D HUD, minimap, map, shop and mission panels
│   └── main.js             game loop, start flow, terms gate
├── assets/
│   └── models/             sedan.glb, police.glb, race.glb, taxi.glb
└── docs/
    └── preview.jpg
```

Scripts are plain classic scripts loaded in dependency order — no bundler, no transpiler, no framework.

---

## Technical notes

- **Renderer** — three.js r160, `MeshLambertMaterial` throughout for performance, one directional shadow-casting light with a tuned bias to avoid ground acne
- **Post-processing** — hand-written bright-pass + separable blur + composite bloom, wrapped in a try/catch with an automatic fallback so a failing GPU never leaves a black screen
- **Self-test** — on boot the game probes its own framebuffer; if the scene or the bloom composite renders black it disables the offending stage and brightens the lighting
- **Model loader** — a small GLB parser (~120 lines) reads positions, normals and node transforms directly from the binary container, splits glass triangles into a separate transparent mesh and bakes per-vertex colours. No `GLTFLoader` dependency
- **Characters** — built from boxes and cylinders with an IK-ish two-bone leg solver for walking and running
- **Performance** — vehicle bodies are merged into a single buffer geometry, materials and geometries are shared and reference-counted, and an automatic quality manager drops shadows and bloom if the frame rate falls

---

## Credits

- **three.js** — MIT License, © 2010-2023 three.js authors
- **Vehicle models** — supplied by the repository owner; confirm the licence of the `.glb` files before redistributing
- **Everything else** — city, characters, textures, UI and game code generated for this project

---

## License

Source code released under the [MIT License](LICENSE).

Neon Block is an independent fan-made project. It is **not affiliated with, endorsed by, or connected to** Rockstar Games, Take-Two Interactive, the Grand Theft Auto series, or any other publisher or brand.
