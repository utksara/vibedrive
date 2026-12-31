# VibeDrive: Pune

An aesthetic 3D scenic car driving game inspired by the roads of **Pune, India** — cruising along a 4-lane boulevard nestled between terraced Sahyadri hills (*tekdis*) and 10–24 floor high-rise towers, beneath a static, realistic sky with real-date Pune astronomy (Sun, Moon phase & position, and real stars calculated for today within 24 hours).

## Direct Play (No Setup Required)

- **Windows**: Double-click `Play-VibeDrive.bat` or run `bin/windows/VibeDrive-win32-x64/VibeDrive.exe`
- **Linux / WSLg**: Run `./play-vibedrive.sh` or `bin/linux/vibedrive-linux-x64/vibedrive --no-sandbox`

## Two Tasks

1. **Task 1 / 2 — Home to Destination**: Choose your timing and Pune destination, drive along the hill-and-towers corridor, and pull into the arrival plaza.
2. **Task 2 / 2 — Destination to Home**: Enjoy the scenic arrival view (optionally switch timing for the return drive), then drive back home to complete the round trip.

## Home & Destinations

- **Home · Sahyadri Heights (`घर · सह्याद्री हाईट्स`)** — Complete Pune gated residential society with a full perimeter compound wall, security guard cabin, continuous terracotta walking/jogging track, landscaped society garden (octagonal gazebo, stone fountain, benches, flowerbeds & trees), companion Wing B tower, and **Wing A** right beside the entrance. Walk to the Wing A Lift Lobby and press `Enter` (blackout lift cutscene) to reach the warm yellow 6th-floor lobby with non-interactable neighbor apartment doors (**Flats 602, 603 & 604**) and your spacious **30×30 ft 6th-floor 1-BHK house (Flat 601)** with bright white interior walls, an interactive hinged main door, Living Room (`30×15 ft`), Bedroom (`15×15 ft`) with a 2-track slideable glass East window and sculpted Table Lamp, Kitchen (`15×7.5 ft`), Bathroom (`15×7.5 ft`), individual wall light switches for every room, and an open **East-facing 6th-floor balcony** overlooking Pune. Press `Q` to open/close the Flat 601 main door and slideable glass Bedroom window, lie down on the bed, sit on the couch, sit on any chair/garden bench, or toggle room lights and the bedroom table lamp (or click the Flat 601 Lights bar while indoors).
1. **Hilltop Restaurant** *(Edge of City)* — Climbs past high-rises onto a ridge terrace overlooking Pune with climbable stone stairs and terrace deck.
2. **Sahyadri Waterfall** *(Outskirts of City)* — Leaves the city into misty ghat curves ending at a cascading multi-tier waterfall and climbable basalt boulders.
3. **Green Neighborhood Cafe (Nearby)** — Shorter drive into a rain-tree & gulmohar canopy lane.
4. **Green Neighborhood Cafe (Opposite Side of City)** — Full cross-city skyline cruise to a far-side botanical glasshouse cafe.
5. **Parvati Temple · City Hill (`श्री पार्वती मंदिर`)** *(Middle of City)* — Hilltop ascent crowned by a Peshwa-era Parvati Temple featuring climbable stone steps, open pillared Sabhamandap, Garbhagriha sanctum (Shivalinga, Devi Parvati, and Lord Ganesha with brass Samai oil lamps), tiered Maratha-Nagara Shikhara with golden Kalash and saffron Bhagwa flag, hanging brass Ghanta bell, Deepmal lamp tower, and interactive praying (`Q`) surrounded by a 360° vista of Pune.
6. **Lonavala Hill Village** *(Beyond NW Highway Tunnel)* — Enter the 267 m Sahyadri Mountain Tunnel at the northwest end of the West Edge Expressway (NH-48) to emerge into a 1.46 km hill-station valley with pitched-roof bungalows, twin alpine lakes (Tungarli Lake & Bhushi Lake) with climbable wooden jetties, smaller explorer lanes, and sparse streetlights for darker starry nights.

## Highways & City Road Network

- **South Bypass Highway (NH-65)**: 6-lane divided expressway running East to West along the southern edge of Pune.
- **West Edge Expressway (NH-48)**: 6-lane western foothill expressway heading North (into the Sahyadri Mountain Tunnel to Lonavala) and South-West.
- **East Edge Expressway (NH-753F)**: 6-lane eastern skyline expressway heading North-East and South.
- **9 Maharashtra Heritage Roundabouts (Chaurahas)**: Named after historical icons of Maharashtra with bilingual Marathi (Devanagari) + English plaques, framed portraits, and high-mast streetlights.
- **Dedicated 3D Parking Lots**: Paved 5-bay parking lots with Marathi/English signage at Home and every destination.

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

- `W / S` or `Up / Down` — Accelerate / Brake & Reverse (automatically enables Rear View camera & reverse lamps)
- `A / D` or `Left / Right` — Full 3D Manual Steering & U-Turns (zero auto-steer)
- `Shift + Up / Down` — Shift 5-Speed Gearbox (`G1: 20`, `G2: 40`, `G3: 60`, `G4: 80`, `G5: 120` km/h)
- `Space` — Handbrake (while driving) / Jump & Climb Ledges (while on foot)
- **Bottom-Left Static Map** — Always visible (Pune, 3 highways, Sahyadri Tunnel & Lonavala Village); click any landmark pin anytime to toggle a live 3D GPS route
- `G` — Toggle 3D glowing GPS guide ribbon on asphalt
- `C` — Cycle Camera (Chase, Low Cinematic, Inside-Car RHD Cockpit with center Shrimant Dagdusheth Halwai Ganpati dashboard idol, Scenic) / Toggle 3rd-Person & 1st-Person on foot
- `Mouse Drag` — Free-look around the sky, Moon, stars & Pune skyline
- `X` — Toggle Speed Cruise (respects current gear speed limit while you steer manually)
- `[` / `]` — Previous / Next Radio Track
- `M` / `-` / `+` — Mute / Volume Down / Volume Up
- `H` — Minimal HUD (keeps bottom-left Map visible)
- `Enter` *(state transitions)* — Step out of / board your parked car, or ride the Sahyadri Heights Wing A Lift (blackout cutscene between Ground Floor Lobby and 6th-Floor Flat 601)
- `Q` *(unified object interaction on foot)* — Pray at Parvati Temple (`श्री पार्वती मंदिर`), open/close the Flat 601 main door and slideable glass Bedroom window, lie down on the Bedroom bed, sit on the Living Room couch, sit on any Balcony/Study/Dining chair or Society Garden bench, or toggle each Flat 601 room light switch and the Bedroom Table Lamp (press `Q` or move with `WASD`/`Space` to stand/get up)
- `Esc` — Exit mouse look / Trip Menu
- `F11` — Fullscreen

## Memory Footprint

Measured live on the packaged Electron binary (`vibedrive-linux-x64/vibedrive`) with the full 3D open world actively rendering (Windows `VibeDrive.exe` Task Manager working set sits in the same ~350–450 MB range; enabling In-App YouTube adds ~150–250 MB for the secondary Chromium player process):

| Update | Unique RAM (PSS) | Private Dirty | Sum RSS (6 Procs) | Breakdown (PSS) |
| :--- | :--- | :--- | :--- | :--- |
| **Pune Open World + 3 Highways + Anti-Glare & Night Hill Scatter** *(2026-12-29)* | **381.8 MB** | 140.5 MB | 608.4 MB | GPU `198.1 MB`, Main `72.2 MB`, Renderer `61.9 MB`, Helpers `49.5 MB` |
| **Sahyadri NW Highway Tunnel + Lonavala Village (168 Houses, 2 Lakes, 1.46 km Highway & 8 Lanes)** *(2026-12-29)* | **381.5 MB** | 147.3 MB | 608.3 MB | GPU `179.1 MB`, Renderer `81.0 MB`, Main `70.9 MB`, Helpers `50.5 MB` |
| **Daylight White Moon Optical Fix** *(2026-12-29)* | **382.8 MB** | 146.9 MB | 610.6 MB | GPU `180.2 MB`, Renderer `80.8 MB`, Main `71.7 MB`, Helpers `50.1 MB` |
| **Parvati Temple (Interactive Prayer) + Cockpit Dagdusheth Ganpati Idol + Rear Bumper Sticker** *(2026-12-30)* | **350.5 MB** | 119.5 MB | 574.5 MB | GPU `145.7 MB`, Renderer `81.5 MB`, Main `72.8 MB`, Helpers `50.6 MB` |
| **Sahyadri Heights Gated Society (Boundary, Garden, Walking Track) + Wing A Lift Cutscene + 6th-Floor 1-BHK Flat 601 (East Balcony)** *(2026-12-30)* | **385.0 MB** | 149.0 MB | 612.0 MB | GPU `179.7 MB`, Renderer `82.9 MB`, Main `72.0 MB`, Helpers `50.4 MB` |
| **Compact 20×20 ft Flat 601 Floorplan (Living 20×10, Bedroom 10×10, Kitchen 10×5, Bathroom 10×5 ft)** *(2026-12-30)* | **385.0 MB** | 148.2 MB | 611.5 MB | GPU `180.8 MB`, Renderer `81.9 MB`, Main `72.0 MB`, Helpers `50.2 MB` |
| **Enter Key Binding for Wing A Lift** *(2026-12-30)* | **351.5 MB** | 120.8 MB | 575.9 MB | GPU `145.2 MB`, Renderer `83.5 MB`, Main `72.4 MB`, Helpers `50.4 MB` |
| **Spacious 30×30 ft Flat 601 Floorplan (Living 30×15, Bedroom 15×15, Kitchen 15×7.5, Bathroom 15×7.5 ft)** *(2026-12-30)* | **384.1 MB** | 147.2 MB | 611.4 MB | GPU `180.4 MB`, Renderer `81.3 MB`, Main `71.7 MB`, Helpers `50.7 MB` |
| **Unified Q Object Interaction (Pray/Bed/Couch/Chairs) + White House Interior & Yellow Lobby** *(2026-12-30)* | **349.2 MB** | 119.9 MB | 573.6 MB | GPU `145.2 MB`, Renderer `82.1 MB`, Main `71.5 MB`, Helpers `50.4 MB` |
| **Flat 601 Per-Room Light Switches + Interactive Bedroom Table Lamp** *(2026-12-30)* | **385.5 MB** | 149.1 MB | 612.9 MB | GPU `179.8 MB`, Renderer `82.9 MB`, Main `72.1 MB`, Helpers `50.7 MB` |
| **Flat 601 Hinged Door + Slideable Glass Bedroom Window + 6th-Floor Neighbor Doors (Flats 602–604)** *(2026-12-30)* | **353.5 MB** | 121.2 MB | 578.2 MB | GPU `146.6 MB`, Renderer `84.0 MB`, Main `72.2 MB`, Helpers `50.7 MB` |
| **4-Tier Multi-Resolution World Loader (`Loadable = { Data, Interaction }`) + Precompiled Static Binaries (`heightfield.bin`, `terrain_scatter.bin`) + IndexedDB Cache + Shared Bus Cabin Pool + On-Demand Flat 601 & Lonavala Streaming** *(2027-01-01)* | **578.3 MB** *(2.72 s cold boot; 523/683 loadables unloaded at Tier 0)* | 329.2 MB | 827.7 MB | GPU `326.6 MB`, Renderer `122.3 MB`, Main `77.2 MB`, Helpers `52.1 MB` |
| **Timing-Aware Tier 3/4 Night Skyline + 3D Sculpted Dashboard Ganpati & Dynamic Shadow + Bus Front Terminus & Shelter Route Map Posters + 5 Real Wada Styles + Dense Old Town, Transition Ring & 4 Entry Parking Lots + 7.2 m Lanes + Roundabout Bus Routing + Road/Grass Clearance** *(2027-01-01)* | **501.5 MB** *(2.55 s cold boot; 503/725 loadables unloaded at Tier 0)* | 263.7 MB | 748.4 MB | 6 Procs (Electron GPU + Renderer + Main + Helpers) |
| **City Bus >= 2 km & >= 4 Stops Constraint + Express 101 Fleet Frequency Fix + Deccan Cyber Park Stop (Home Removed) + Parallel Colored Route Map Lines + Exact Door-to-Shelter Stop Alignment** *(2027-01-01)* | **502.7 MB** *(52 active buses across 7 city & 3 express routes; 37 shaded stops)* | 264.0 MB | 749.7 MB | 6 Procs (Electron GPU + Renderer + Main + Helpers) |
| **Paired Bidirectional Opposite-Sidewalk Bus Shelters (76 Shelters across 38 Stops) + Minimap Stop Markers + Extended 240 m Shelter Draw Distance** *(2027-01-01)* | **565.4 MB** *(76 paired shelters reusing shared sign & route-map textures)* | 317.4 MB | 823.3 MB | 6 Procs (Electron GPU + Renderer + Main + Helpers) |
| **Bus-to-Bus & Bus-to-Traffic Collision Avoidance + Smooth Right-Lane Overtaking + Staggered Route Spawning + Traffic Yielding to Buses** *(2027-01-01)* | **545.7 MB** *(52 active buses; 0 close overlaps verified live)* | 293.8 MB | 804.6 MB | 6 Procs (Electron GPU + Renderer + Main + Helpers) |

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
