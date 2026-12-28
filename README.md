# VibeDrive: Pune

An aesthetic 3D scenic car driving game inspired by the roads of **Pune, India** — cruising along a 4-lane boulevard nestled between terraced Sahyadri hills (*tekdis*) and 10–24 floor high-rise towers, beneath a static, realistic sky with real-date Pune astronomy (Sun, Moon phase & position, and real stars calculated for today within 24 hours).

## Direct Play (No Setup Required)

- **Windows**: Double-click `Play-VibeDrive.bat` or run `bin/windows/VibeDrive-win32-x64/VibeDrive.exe`
- **Linux / WSLg**: Run `./play-vibedrive.sh` or `bin/linux/vibedrive-linux-x64/vibedrive --no-sandbox`

## Two Tasks

1. **Task 1 / 2 — Home to Destination**: Choose your timing and Pune destination, drive along the hill-and-towers corridor, and pull into the arrival plaza.
2. **Task 2 / 2 — Destination to Home**: Enjoy the scenic arrival view (optionally switch timing for the return drive), then drive back home to complete the round trip.

## Destinations

1. **Hilltop Restaurant** *(Edge of City)* — Climbs past high-rises onto a ridge terrace overlooking Pune.
2. **Sahyadri Waterfall** *(Outskirts of City)* — Leaves the city into misty ghat curves ending at a cascading multi-tier waterfall.
3. **Green Neighborhood Cafe (Nearby)** — Shorter drive into a rain-tree & gulmohar canopy lane.
4. **Green Neighborhood Cafe (Opposite Side of City)** — Full cross-city skyline cruise to a far-side botanical glasshouse cafe.
5. **Local Hill with City View** *(Middle of City)* — Vetal Tekdi-inspired ascent surrounded by a 360° vista of 10–24 floor towers.

## Timings, Traffic & Curated Radio

Traffic density and vehicle mix dynamically combine both **timing** and **destination**:

| Timing | Sky Aesthetic | Traffic | Curated Playlist |
| :--- | :--- | :--- | :--- |
| **Early Morning** | Pre-dawn dusk, near darkness | Very minimal, mostly trucks | *Nine* — Zane Alexander |
| **Mid Morning** | Clear blue sky with static clouds | Medium, more cars | *Visibility* & *Resting State* — HOME |
| **Afternoon** | Bright sunny sky | Medium-low | *Wave* — Emil Rottmayer, *Hideaway* — Hotel Pool |
| **Pre-Evening** | Golden hour glow | High, heavy cars | *Resonance* — HOME, *Midnight Sail* — ALISON, *Azur* — Crosia |
| **Dusk** | Multi-shade twilight (indigo to coral) | Less traffic | *Night Ride* & *Slowly in My Dreams* — ALISON |
| **Late Night** | Dark midnight sky, stars & moon | Very light traffic | *Voyage* — Oddling, *Supernal* — Oddling & Crosia |

### Online (Signed-In Chrome / In-App YouTube) & Offline (Chillsynth / Local) Music Switch

- **Chrome (Signed-In)** *(default in desktop `.exe` / Linux binary)*: Opens the exact curated YouTube track directly in your normal installed **Google Chrome** browser (using your real signed-in Chrome profile / YouTube Premium so there are no ads!) and keeps VibeDrive focused on top.
- **In-App YT**: Streams inside a persistent background Electron YouTube player (auto-switches tracks without opening new Chrome tabs, synced mute/volume). Click the **`YT`** button on the car stereo to sign into your Google account once — login persists across launches.
- **Offline (Synth / Local)**: Switch to **Offline** on the menu or car stereo anytime for 100% offline driving with the built-in analog chillsynth mix (or local `.mp3`/`.wav`/`.ogg`/`.flac` files dropped into `music/` — see `music/README.txt`).

## Controls

- `W / S` or `Up / Down` — Accelerate / Brake & Reverse
- `A / D` or `Left / Right` — Full 3D Manual Steering & U-Turns (zero auto-steer)
- `Space` — Handbrake
- **Bottom-Left Static Pune Map** — Always visible; click any of the 6 landmark pins anytime during gameplay to navigate a new live GPS route
- `G` — Toggle 3D glowing GPS guide ribbon on asphalt
- `C` — Cycle Camera (Chase, Low Cinematic, Bonnet, Scenic)
- `Mouse Drag` — Free-look around the sky, Moon, stars & Pune skyline
- `X` — Toggle Speed Cruise (holds 60 km/h while you steer manually)
- `[` / `]` — Previous / Next Radio Track
- `M` / `-` / `+` — Mute / Volume Down / Volume Up
- `H` — Minimal HUD (keeps bottom-left Pune Map visible)
- `Enter` *(on arrival)* — Step out of car to explore on foot in First-Person Human POV (`WASD` walk, `Shift` jog, Click/Drag mouse or `Q/E` to look around); walk back near your parked car and press `Enter` to get back in and continue the Drive Home session
- `Esc` — Exit mouse look / Trip Menu
- `F11` — Fullscreen

## Development

```bash
npm install
npm run trees:process # Fetch real Wikimedia tree photos for src/items_list.yaml -> src/tree_geometries.json
npm run dev           # Run in browser dev mode
npm run build         # Build production web bundle to dist/
npm start             # Launch via Electron
npm run package:win   # Package standalone Windows exe
npm run package:linux # Package standalone Linux binary
```
