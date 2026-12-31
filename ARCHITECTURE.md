# VibeDrive: Pune — System, Memory & Compute Architecture

This document describes the end-to-end engineering architecture of **VibeDrive: Pune**, covering process topology, storage-to-memory loading pipelines, memory budgets, caching layers, and the build-time, startup, event-driven, and per-frame computational graphs.

---

## 1. High-Level System & Process Architecture

VibeDrive runs as a multi-process **Electron 33 / Chromium** desktop application wrapping a **Three.js (WebGL2)** 3D engine, a **2D Canvas** strategic minimap, a **Web Audio API** synthesizer/ambient mixer, and an **HTML/CSS glassmorphic HUD** (~20,085 LOC across 20 modules).

```mermaid
flowchart TB
  subgraph Storage["Local Storage (2.3 MB dist + 1.2 MB public + 265–271 MB Electron Runtime)"]
    Bundle["dist/assets/index-*.js (1.16 MB / 291 KB gzip)<br/>Inlines static_world_compiled.json (235 KB),<br/>tree_geometries.json (20 KB), items_list.yaml (14 KB)"]
    PublicAssets["public/<br/>9 Roundabout Portraits (856 KB)<br/>Dagdusheth Ganpati PNG (291 KB)"]
    LocalMusic["music/ (Optional local MP3/WAV/OGG/FLAC)"]
  end

  subgraph ElectronMain["Electron Main Process (electron/main.cjs)"]
    WinMgr["BrowserWindow Manager (mainWin)"]
    MusicIPC["Local Music Scanner & File Reader IPC"]
    ChromeSpawn["Signed-In System Chrome Spawner (detached)"]
    YtWin["Optional Secondary BrowserWindow<br/>(partition: persist:vibedrive_yt)"]
  end

  subgraph Preload["Context-Isolated Preload Bridge (electron/preload.cjs)"]
    API["window.vibeDriveDesktop IPC API"]
  end

  subgraph Renderer["Renderer Process (Three.js + Web Audio + DOM)"]
    StaticL["StaticLoader (src/loaders/staticLoader.js)<br/>Singleton Cache"]
    DynamicL["DynamicLoader (src/loaders/dynamicLoader.js)<br/>Astronomy + Sky + PMREM Reflections"]
    Sim["Simulation Core<br/>StaticPuneMap · PlayerCar · FirstPersonWalker<br/>TrafficSystem · MaharashtraBusSystem · PuneWorld"]
    WebAudio["VibeRadio (Web Audio API Synth + Ambient)"]
    Minimap["StaticPuneMinimap (2D Canvas)"]
    UI["VibeUI (DOM HUD + Overlays)"]
  end

  subgraph GPU["Chromium GPU Process (ANGLE / OpenGL / D3D11)"]
    WebGL["WebGL2 Buffers, InstancedMesh Matrices,<br/>Canvas & Image Textures, PMREM Cubemap,<br/>EffectComposer + UnrealBloomPass"]
  end

  Bundle --> Renderer
  PublicAssets -->|THREE.TextureLoader| Renderer
  LocalMusic -->|IPC ArrayBuffer| MusicIPC --> API --> WebAudio
  API <--> WinMgr
  API --> ChromeSpawn
  API --> YtWin
  StaticL --> Sim
  DynamicL --> Sim
  Sim --> WebGL
  Sim --> Minimap
  Sim --> UI
```

### Core Codebase Inventory

| Layer | Module(s) | Responsibility | Size |
| :--- | :--- | :--- | ---: |
| **Build-Time Compiler** | `scripts/compile_static_world.mjs` | Precompiles expanded Pune + Old City + Lonavala map, 10 neighbourhood polygons (500 m segments), 1,006 buildings + 21 Tech Parks, and mathematically optimized City/Express bus graph into `src/static_world_compiled.json`. | 1,426 LOC |
| **Desktop Shell & IPC** | `electron/main.cjs`, `electron/preload.cjs` | Window lifecycle, local `music/` discovery, signed-in Google Chrome launcher, persistent In-App YouTube `BrowserWindow`. | 418 LOC |
| **Loaders** | `src/loaders/staticLoader.js`, `src/loaders/dynamicLoader.js` | Separates immutable precompiled static world caches from session/timing-recompiled astronomy, sky, lighting, and PMREM reflections. | 251 LOC |
| **World & Geometry** | `src/map.js`, `src/world.js`, `src/buildings.js`, `src/trees.js` | Road graph, heightfield, terrain grass & night light scatter, Indian sidewalks, streetlights, 7 landmarks (incl. Flat 601 & Parvati Temple), Old City Wadas, reflective commercial towers, Tech Parks, branching foliage trees. | 9,015 LOC |
| **Sky & Astronomy** | `src/astronomy.js`, `src/sky.js`, `src/config.js` | Real-date Pune Sun/Moon/Star ephemeris, GLSL sky dome, static clouds, lunar optical shader, single authoritative `getCityLightDistribution()`. | 1,549 LOC |
| **Agents & Physics** | `src/car.js`, `src/walker.js`, `src/traffic.js`, `src/buses.js` | Ackermann car physics + 5-speed gears, articulated walker with jump/climb/postures, C1 Hermite spline traffic with OBB SAT, Maharashtra PMPML/MSRTC bus fleet + sidewalk shelters + interior LED screens. | 3,762 LOC |
| **Orchestration, UI & Audio** | `src/main.js`, `src/ui.js`, `src/minimap.js`, `src/audio.js` | Main 60 Hz game loop, WebGL2 `EffectComposer`, hybrid mouse-click raycaster for `Q`, bus boarding/riding state machine, minimap, DOM HUD, Web Audio synth & ambient mixer. | 3,664 LOC |

---

## 2. Memory Architecture

### 2.1 Storage-to-Memory Loading Pipeline

Assets enter memory through four distinct paths with sharply different costs and lifecycles:

```mermaid
flowchart LR
  subgraph Build["Phase 0: Offline Build Time"]
    YAML["items_list.yaml (14 KB)"] --> Compiler["compile_static_world.mjs"]
    Compiler --> StaticJSON["static_world_compiled.json (235 KB)"]
    TreePy["scripts/process_trees.py"] --> TreeJSON["tree_geometries.json (20 KB)"]
    StaticJSON & TreeJSON & YAML --> Vite["Vite / Rollup Bundler"]
    Vite --> JSBundle["dist/assets/index-*.js (1.16 MB)"]
  end

  subgraph Boot["Phase 1: Cold Startup (Renderer Load)"]
    JSBundle -->|Parse & eval once| V8Heap["V8 JS Heap"]
    V8Heap -->|StaticLoader.cache| StaticMem["Static Map, Neighbourhoods,<br/>Buildings, Bus Graph"]
    StaticMem -->|CPU Bake| TypedArrays["heightGrid + roadDistGrid<br/>(Float32Array: 1.04 MB)"]
    StaticMem -->|2D Canvas Paint| ProcTex["~100+ Procedural CanvasTextures<br/>(CPU Canvas -> GPU Texture2D)"]
    StaticMem -->|Mesh Merge & Instancing| GeoBufs["BufferGeometry + InstancedMesh<br/>(CPU Float32 -> GPU VBO/IBO)"]
    PublicDisk["public/roundabouts/*.jpg (856 KB)<br/>public/idols/dagdusheth_ganpati.png (291 KB)"] -->|Async Image Decode| GPUTex["GPU Texture2D"]
  end

  subgraph Runtime["Phase 2: Dynamic Runtime Events"]
    TimingEvt["Timing Change / Session Start"] --> DynL["DynamicLoader"]
    DynL -->|256x128 Canvas -> PMREM| EnvMap["GPU PMREM Cube/2D EnvMap<br/>(Old RT disposed)"]
    DynL -->|Repaint 256x512 Canvas| WinEmis["Building EmissiveMaps<br/>(needsUpdate = true)"]
    MusicEvt["Local Audio Selected"] -->|IPC ArrayBuffer| AudioBuf["Web Audio Decoded PCM Buffers"]
  end
```

1. **Vite-Inlined Static Data (Synchronous, Zero Disk I/O After Bundle Load)**
   - `src/static_world_compiled.json` (`235 KB`), `src/tree_geometries.json` (`20 KB`), and `src/items_list.yaml?raw` (`14 KB`) are statically bundled into `dist/assets/index-*.js` (`1.16 MB` minified, `291 KB` gzipped).
   - `StaticLoader` (`src/loaders/staticLoader.js`) exposes these via an in-memory singleton `Map` so switching timings or starting a new drive never re-parses or re-instantiates static datasets.
2. **Asynchronous Image Assets (`public/`, `1.2 MB` on disk)**
   - 9 Maharashtra historical portraits (`public/roundabouts/*.jpg`, `41–184 KB` each, `856 KB` total) and the cockpit Shrimant Dagdusheth Halwai Ganpati idol (`public/idols/dagdusheth_ganpati.png`, `291 KB`) are decoded asynchronously by Chromium's image decoder via `THREE.TextureLoader` and uploaded to GPU VRAM.
3. **Procedurally Synthesized Runtime Textures (CPU 2D Canvas -> GPU VRAM)**
   - At boot, the Renderer paints procedural textures onto offscreen `<canvas>` elements and uploads them as `THREE.CanvasTexture` objects: terrain grass (`512×512`), 3 road surfaces (`512×512`), Indian sidewalk pavers (`256×512`), kerb stripes (`512×64`), 4 modern building facades (`512×1024` diffuse + `256×512` emissive + `256×512` roughness & metalness maps for commercial glass), 4 Old City Wada facades (`512×512` + `256×256`), tree bark (`128×256`) and alpha leaf-sprig cluster (`256×256`), plus per-entity signage (21 Tech Park signs, 34 Bus Stop signs, 9 Chowk plaques, and 39 Bus number & `512×144` interior LED displays).
4. **On-Demand Audio Assets**
   - Default online radio (`Chrome (Signed-In)`) spawns the user's normal Chrome browser out-of-process with zero Electron RAM overhead.
   - `In-App YT` lazily creates a secondary `BrowserWindow` (`partition: 'persist:vibedrive_yt'`), adding `~150–250 MB` when active.
   - `Offline` mode either runs zero-sample-RAM procedural Web Audio oscillators/filters (`VibeRadio`) or streams user-supplied files from `music/` over IPC (`vibedrive:read-music-file`) into decoded `AudioBuffer` memory on demand.

---

### 2.2 Multi-Process Memory Footprint & Subsystem Budget

#### Live Process Footprint (Packaged Linux Electron Binary)

Electron splits memory across **6 OS processes**. Under normal steady-state rendering of the full 3D open world (measured via `/proc/<pid>/smaps_rollup` across builds):

| Process Role | Typical Steady-State PSS | Under Aggressive OS Paging (WSL2 Swap) | Primary Memory Residents |
| :--- | ---: | ---: | :--- |
| **GPU Process** (`--type=gpu-process`) | `145 – 185 MB` | `~89 MB` | WebGL2 context, VBOs/IBOs, `InstancedMesh` matrices, mipmapped Canvas/Image textures, PMREM cubemap, `EffectComposer` + `UnrealBloomPass` render targets, shader programs. |
| **Renderer Process** (`--type=renderer`) | `80 – 115 MB` | `~47 MB` | V8 JS heap, Three.js scene graph & CPU geometry mirrors, `StaticLoader` cache, `heightGrid`/`roadDistGrid` TypedArrays, offscreen 2D Canvas backing stores, Web Audio graph, DOM/CSS. |
| **Main Process** (Browser) | `70 – 81 MB` | `~30 MB` | Electron/Chromium browser process, IPC handlers, window compositor state. |
| **Helper Processes (×3)** (Network, Storage, Utility) | `50 – 56 MB` | `~22 MB` | Chromium sandboxed utility & network services. |
| **Total (6 Processes)** | **`~350 – 415 MB PSS`** (`~575 – 620 MB Sum RSS`) | **`188.3 MB PSS`** (`157.5 MB Private Dirty`) | Baseline Chromium/Electron overhead accounts for ~220–260 MB; Three.js 3D world + post-processing accounts for ~110–160 MB. |
| **Optional In-App YouTube Window** | `+150 – 250 MB PSS` | — | Dedicated Chromium renderer + media pipeline when `In-App YT` mode is enabled. |

#### Analytical Subsystem Memory Breakdown (Renderer CPU + GPU VRAM)

| Subsystem | Key Data Structures | CPU Heap Est. | GPU VRAM Est. | Notes |
| :--- | :--- | ---: | ---: | :--- |
| **Static Map & Heightfield** (`src/map.js`) | `heightGrid` + `roadDistGrid` (`341×381` `Float32Array` × 2), `60+` road edges (~2,500 samples), `1,006` OBB `buildingColliders`, `climbableSurfaces`, `10` neighbourhood polygons, `busGraph`. | `~3.2 MB` | `0 MB` | Grids are exact `1.04 MB` (`129,921 × 4 B × 2`). |
| **Terrain Mesh & Sky** (`src/world.js`, `src/sky.js`) | `241×271 = 65,311` vertices (`position`, `normal`, `uv`, `color`, `aScatterLight` = 14 floats/vert = `3.66 MB`) + `388,800` indices (`1.56 MB`), `6200 m` sky sphere, `~1,800` starfield points, Moon billboard, PMREM envMap. | `~6.0 MB` | `~8.5 MB` | `aScatterLight` baked once into vertex attribute; PMREM RT disposed on timing switch. |
| **Buildings, Wadas, Tech Parks & Borders** (`src/buildings.js`) | 8 merged facade `BufferGeometry` meshes (4 modern + 4 Wada); `InstancedMesh` matrices (`64 B/instance`) for `16,954` balcony slabs + `16,954` railings + `5,558` stilt pillars + `290` residential compound borders + `609` Wada roofs/plinths/balconies + `21` Tech Parks; facade/roughness/metalness/emissive textures. | `~14 MB` | `~26 MB` | Merged facades & `InstancedMesh` keep draw calls low (~30 draw calls for 1,006 buildings). |
| **Trees & Foliage** (`src/trees.js`) | `1,451` trees across 9 species; per-species `InstancedMesh` batches for trunks, primary boughs, secondary twigs, Banyan roots, primary/secondary 4-card leaf sprigs (~18k sprig instances), blossoms; shared bark & leaf-sprig textures. | `~5.5 MB` | `~6.5 MB` | Only 2 shared procedural textures across all 1,451 trees. |
| **Roads, Sidewalks, Streetlights & Landmarks** (`src/world.js`) | Merged sidewalk paver & kerb meshes, streetlight shafts/arms/braces/hoods/bulbs/pools, 9 Roundabouts + portraits, 7 Parking Lots, Sahyadri Tunnel + Lonavala Village (cottages + 2 lakes), Parvati Temple, Sahyadri Heights + 6th-floor Flat 601 interior. | `~12 MB` | `~22 MB` | Landmark interiors (Flat 601, Parvati Temple) stay resident in scene graph. |
| **Traffic & Maharashtra Buses** (`src/traffic.js`, `src/buses.js`) | ~35–75 NPC cars/trucks; `34` sidewalk bus shelters (`34` `512×192` sign canvases); `39` live buses (30 City + 9 Express), each with full cabin interior + `256×96` number texture + `512×144` interior LED canvas. | `~18 MB` | `~28 MB` | Largest per-entity optimization opportunity: 39 buses currently hold individual geometries and 39 live LED canvases. |
| **Post-Processing & WebGL Framebuffers** (`src/main.js`) | `EffectComposer` ping-pong RGBA render targets + `UnrealBloomPass` 5-level separable Gaussian mip chain at `min(DPR, 2)` + MSAA backbuffer. | `~0.5 MB` | `~35 – 60 MB` | Scales directly with viewport area × `DPR²`. |
| **Minimap, UI & Audio** (`src/minimap.js`, `src/audio.js`) | `248×286` DPR-scaled 2D canvas, Web Audio nodes, optional decoded local tracks. | `~4 MB` | `~2 MB` | Negligible overhead; local audio files add ~10–40 MB PCM per active track. |

---

### 2.3 Caching Architecture

VibeDrive uses **five distinct caching strategies** across build time, runtime RAM, persistent storage, and GPU resources:

| Cache Layer | Location / Key | What Is Cached | Lifetime & Invalidation |
| :--- | :--- | :--- | :--- |
| **1. Build-Time Precompiled Static World** | `src/static_world_compiled.json`, `src/tree_geometries.json` | Expanded Pune + Old City + Lonavala road topology, 10 neighbourhood polygons (500 m segments), 1,006 building placements, 21 Tech Park clusters, and the mathematically solved & verified City/Express bus route graph. | Regenerated only when `npm run compile:static` or `npm run trees:process` is run. Never recomputed at runtime. |
| **2. In-Memory `StaticLoader` Singleton Map** | `src/loaders/staticLoader.js` (`this.cache`) | Parsed `city_map_data`, `neighborhoods`, `buildings_data`, `bus_routes_graph`, and hydrated `runtime_static_pune_map` (`StaticPuneMap`). | Lives for the entire Electron session; immune to menu returns, drive restarts, and timing switches (`staticLoadsUnchanged === true`). |
| **3. Pre-Baked Spatial Lookup & Light Grids** | `StaticPuneMap.heightGrid`, `roadDistGrid`, `terrainGeo.attributes.aScatterLight` | Continuous elevation, road proximity, and night directional highway/city light scattering across the `5.45 × 6.30 km` world. | Baked once at cold boot; queried in `O(1)` via bilinear interpolation on every frame and scaled via GPU uniform `uNightScatterStrength` on timing switch. |
| **4. GPU Resource Reuse & Dynamic Light Pooling** | `world.roundaboutLights` (4), `world.streetPointLights` (6), `traffic` & `buses` shared materials, `DynamicLoader.currentEnvRT` | Instead of allocating hundreds of expensive real-time WebGL `PointLight`s, 10 pooled lights dynamically track the 4 closest roundabouts and 6 closest streetlights to the camera/player. Explicit `.dispose()` frees replaced PMREM render targets, starfields, GPS ribbons, and despawned traffic meshes. | Reassigned dynamically per frame; old dynamic GPU targets disposed immediately on regeneration. |
| **5. Persistent Disk / Browser Caches** | `localStorage['vibedrive_custom_tree_catalog_v1']`, Electron `partition: 'persist:vibedrive_yt'`, `lastChromeVideoId` | Online-refreshed Wikimedia tree geometry catalog, persistent YouTube login session/cookies (non-incognito), and Chrome tab deduplication. | Persists across app restarts on disk (`app.getPath('userData')`); `lastChromeVideoId` resets per session or track switch. |

> **Implemented Optimization (v3 — 4-Tier Multi-Resolution Loader & Binary Static Assets):** The eager boot & residency trade-off above has been replaced by:
> 1. **Precompiled Binary Terrain Assets** (`public/static/heightfield.bin` `507.5 KB` + `public/static/terrain_scatter.bin` `510.3 KB`) read directly via allowlisted Electron IPC (`vibedrive:read-static-bin`) and persisted in IndexedDB (`vibedrive_static_cache_v3`), cutting cold-boot hydration down to **~2.7 s** (zero runtime heightfield or light-scatter baking!).
> 2. **4-Tier Multi-Resolution World Loader** (`src/loaders/multiResLoader.js`, `683` registered `Loadable = { Data, Interaction }` objects across buildings, trees, roads/sidewalks/streetlights, roundabouts, buses, bus shelters, traffic, tunnel, Lonavala Village, Flat 601 interior, and interactables) with expanded FOV culling, hysteresis, and 3.5 s grace GPU disposal, explicitly excluding omnipresent globals (`sky_dome`, `sun_moon_stars`, `distant_sahyadri_ring`, `terrain_surface`, `global_fog`, `pmrem_reflections`, `audio_radio`).
> 3. **On-Demand Interiors & Pooling**: Flat 601 interior mounts strictly on Floor 6 arrival (`Tier 1`) and disposes on Ground Floor return; all 39 Maharashtra buses share pooled exterior templates and **1** single passenger cabin interior + **1** `512×144` Next-Stop LED canvas mounted only on the Tier-1 / ridden bus, while Tier-3 buses & traffic render via 1-draw-call `InstancedMesh` proxies.

| Tier | Surface Distance (Enter / Exit) | Geometry Data Component | Interaction Component (`Q` / `Enter` / Raycast) |
| :--- | :--- | :--- | :--- |
| **Tier 1** | `0 – 8.5 m` (exit `11.5 m`) or forced indoors/riding | Full detail `M` | **ON** (`Q` pick hitboxes, doors/window/switches/furniture, Parvati prayer, bus cabin & boarding) |
| **Tier 2** | `8.5 – 135 m` (exit `162 m`, 360° safety bubble) | Full detail `M` + collision | **OFF** |
| **Tier 3** | `135 – 520 m` (exit `565 m`, expanded FOV + `215 m` turn buffer) | Precompiled `M_approx` (no balconies/pillars/walls/sidewalks/poles/cabins; 2-card trees; 12-tri vehicle/bus `InstancedMesh`) | **OFF** |
| **Tier 4** | `520 – 1,850 m` (exit `1,960 m`, expanded FOV) | Precompiled `M_impostor` (merged flat skyline prisms `t4SkylinePrisms`, 8-tri canopy clumps, road ribbons only) | **OFF** |
| **Tier 0** | `> 1,850 m` or out of FOV `> 3.5 s` | Unloaded & non-shared GPU buffers `.dispose()`d (`~76%` of loadables unloaded at any moment) | **OFF** |

---

## 3. Compute Architecture & Computational Graph

Computations in VibeDrive are partitioned into **four distinct temporal tiers**: Offline Build-Time, Cold Boot Static Hydration, Event-Driven Dynamic Compilation, and the Real-Time 60 Hz Simulation/Render Loop.

### 3.1 Master Computational Graph (End-to-End DAG)

```mermaid
flowchart TB
  subgraph T0["Tier 0 · Build-Time Static Compiler (Offline Node.js)"]
    N0["items_list.yaml + World Seeds"] --> N1["Organic 500 m Polygon Resampler<br/>(10 Neighbourhoods + Non-Circular Old City)"]
    N0 --> N2["Road Spline Sampler + Building Placement<br/>(609 Wadas · 290 Residential · 107 Commercial)"]
    N2 --> N3["Same-Block BFS Clustering<br/>(21 Tech Park Campuses)"]
    N1 & N2 --> N4["Bus Graph Optimizer<br/>Set Cover (≤500 m) -> DFS Paths (≤1.5 km, min turns)<br/>-> Connectivity Merge -> Redundant Pruning -> Verifier"]
    N1 & N3 & N4 --> SJSON["static_world_compiled.json"]
  end

  subgraph T1["Tier 1 · Cold Boot Hydration (Once per Launch)"]
    SJSON --> SL["StaticLoader Singleton"]
    SL --> MapInit["StaticPuneMap<br/>CatmullRomCurve3 + Roundabouts + Parking"]
    MapInit --> BakeH["_bakeHeightfield()<br/>341×381 grid × FBM + nearest road seg"]
    BakeH --> WorldInit["PuneWorld + Buildings + Trees + Buses<br/>Terrain Mesh · Sidewalks · Streetlights<br/>Merged Facades · InstancedMesh · Bus Loops"]
    WorldInit --> BakeL["_bakeTerrainLightScatter()<br/>65,311 verts × highway/chowk emitters"]
  end

  subgraph T2["Tier 2 · Dynamic Loader (On Session Start / Timing Switch)"]
    Clock["Current Date + Timing ID"] --> Astro["computePuneAstronomy()<br/>Solar Ephemeris + Meeus Ch.47 Moon + LST"]
    Astro --> SkyUpd["StaticSkySystem.applyTiming()<br/>Sky Uniforms + 3D Starfield + Moon Basis"]
    Astro --> PMREM["DynamicLoader._buildSkyReflectionEnvMap()<br/>256×128 Equirect Canvas -> GPU PMREM"]
    Clock --> LightDist["getCityLightDistribution(timingId)<br/>Single City Light Authority"]
    LightDist --> WinPaint["Stratified-Rank Window Emissive Repaint<br/>+ Commercial Glass envMapIntensity"]
    Clock --> TrafPop["TrafficSystem.populate()<br/>(Excludes oldCityRestricted edges)"]
  end

  subgraph T3["Tier 3 · Real-Time 60 Hz Frame Graph (requestAnimationFrame)"]
    Inputs["Keyboard + Mouse Drag/Click NDC + PointerLock"] --> ModeBranch{"Active Mode"}
    ModeBranch -->|driving| CarPhys["PlayerCar.update()<br/>Ackermann · 5 Gears · Old City Gate · OBB SAT"]
    CarPhys --> GPS["Throttled 0.35s Dijkstra GPS Router"]
    ModeBranch -->|walking| WalkPhys["FirstPersonWalker.update()<br/>Gravity/Jump/Ledge-Mantle · Sidewalk +0.22 m"]
    WalkPhys --> MousePick["Nearby-Filtered THREE.Raycaster<br/>Hover/Click Selection + 3D Wireframe Box"]
    ModeBranch -->|riding_bus| BusCam["Bus Cabin Interior Camera<br/>(Silent Passenger View of LED Screen)"]

    CarPhys & WalkPhys & BusCam --> TrafficUpd["TrafficSystem.update()<br/>C1 Hermite Splines · Gap Yield · OBB SAT"]
    CarPhys & WalkPhys & BusCam --> BusUpd["MaharashtraBusSystem.update()<br/>O(log N) Loop Sample · 5.0 s Stop Dwell · OBB SAT"]
    TrafficUpd & BusUpd --> WorldUpd["PuneWorld.update()<br/>10 Pooled PointLights · Waterfalls · Door/Window Lerp"]
    WorldUpd --> SkySync["StaticSkySystem.syncToCamera()"]

    SkySync --> Render3D["WebGL2 EffectComposer<br/>RenderPass (GLSL + PBR) -> UnrealBloomPass"]
    BusUpd & TrafficUpd & GPS --> Minimap2D["StaticPuneMinimap.render() (2D Canvas)"]
    CarPhys & WalkPhys & BusUpd --> AudioUpd["VibeRadio (Web Audio Sequencer + Road/Waterfall Ambience)"]
    CarPhys & WalkPhys & BusCam --> HudUpd["VibeUI DOM Sync"]
  end

  T1 --> T2 --> T3
```

---

### 3.2 Detailed Calculations by Tier

#### Tier 0 — Offline Build-Time Optimization (`scripts/compile_static_world.mjs`)

1. **500 m Straight-Line Locus Neighbourhood Polygons**
   - Samples each neighbourhood's non-circular radial contour $r(\theta)$ densely ($N = 360$), computes total perimeter $P$, chooses $k = \text{round}(P / 500)$, and marches equal arc-length chords so every straight polygon edge is $\approx 480\text{–}520\text{ m}$.
   - Old City surrounds Parvati Hill $(0, -40)$ with an organic 13-edge polygon of rough radius $\approx 1.0\text{ km}$ ($830\text{–}1,170\text{ m}$).
2. **Same-Block Commercial Tech Park Clustering**
   - Runs BFS connected components on commercial towers within $165\text{ m}$, rejecting edges whose midpoint samples cross within $16\text{ m}$ of any road segment so no Tech Park campus wall ever blocks a street.
3. **Bus Route Network Combinatorial Optimization**
   - **Coverage Sampling**: Generates $432$ city grid points ($140\text{ m}$ spacing) across all Pune urban neighbourhoods plus all city junctions.
   - **Greedy Set Cover**: Selects minimum sidewalk stop nodes covering 100% of Pune sample points within $\le 500\text{ m}$ walking distance (achieved worst-case walk: **$494\text{ m}$**).
   - **Constrained Path Enumeration & Min-Turn Scoring**: Enumerates simple road paths of length $\le 1,490\text{ m}$ ($\le 1.5\text{ km}$) on city streets (including Old City narrow lanes) and scores each candidate by:
     $$\text{Score}(r) = 120 \cdot \Delta_{\text{stops}} + 180 \cdot \Delta_{\text{components}} + 22 \cdot \mathbb{I}_{\text{transfer}} + 0.015 \cdot L_r - 34 \cdot N_{\text{turns}} - 26 \cdot \sum \theta_{\text{turn}}$$
   - **Pruning & Formal Proof**: Drops any redundant route that preserves 100% stop cover and $1$ connected component in the City Bus + $\le 500\text{ m}$ walk transfer graph. Express routes (`101`, `102`, `103`) enforce consecutive stop spacing $\ge 1,000\text{ m}$ (achieved minimum: **$1,233\text{ m}$**). All route identifiers are strictly numeric (`1..15`, `101..103`).

#### Tier 1 — Cold Boot One-Time Calculations

| Computation | Formula / Algorithm | Complexity | Startup Cost |
| :--- | :--- | :--- | :--- |
| **Road Polyline Sampling** (`map.js`) | 3-point centripetal `CatmullRomCurve3`, S-curve elevation smoothing $y(u) = y_a + (y_b - y_a)(3u^2 - 2u^3)$, orthonormal `(tan, flatTan, right)` frames every $\sim 10\text{ m}$. | $O(E \cdot S)$ | Low (`< 30 ms`) |
| **Heightfield Baking** (`map.js`) | `341 × 381 = 129,921` cells; each evaluates 4-octave `fbm2D` natural Sahyadri/Parvati/Lonavala relief, lake basin carving, tunnel corridor excavation, and nearest-point distance against all ~2,500 road segments with smoothstep shoulder blending. | $O(G_x G_z \cdot N_{\text{seg}})$ (~325M checks) | **High (Primary cold-boot hotspot)** |
| **Terrain Mesh & Night Light Scatter** (`world.js`) | `65,311` vertices; computes vertex normals, biome tinting (grass/basalt/Old City/Lonavala), plus directional scatter accumulation $\sum_e w_e \cdot \text{atten}(d) \cdot \text{wrap}(\hat{n}\cdot\hat{d}) \cdot \text{hillCatch}$ for night hill separation across highways. | $O(V \cdot N_{\text{emit}})$ | **Medium–High** |
| **Bus Bidirectional Loops** (`buses.js`) | Stitches outgoing and return road legs in left-hand Indian lane offsets into closed arc-length-parameterized polylines with exact stop event distances `s`. | $O(R \cdot S)$ | Low (`< 25 ms`) |

#### Tier 2 — Dynamic Loader Computations (Re-Compiled per Timing / Session)

1. **Pune Real-Date Astronomy (`src/astronomy.js`)**
   - Converts current local calendar date (`18.5204° N, 73.8567° E`, IST `UTC+5:30`) to Julian Date `JD`.
   - **Sun**: Computes solar mean longitude $L_0$, anomaly $M$, equation of center $C$, ecliptic obliquity $\varepsilon$, RA/Dec, Equation of Time, and exact Pune sunrise, solar noon, and sunset hours for today; maps the selected timing preset (e.g., Early Morning = `-0.78 h` before sunrise) to exact horizontal `(Alt, Az)` and 3D unit vector.
   - **Moon**: Evaluates Jean Meeus Ch. 47 periodic perturbation terms ($D, M, M', F$) for lunar RA/Dec, illuminated phase fraction, bright-limb angle, and right-handed billboard basis (`det = +1`).
   - **Stars**: Computes Greenwich & Local Sidereal Time (`LST`) and rotates catalog + procedural stars onto the `5,900 m` celestial sphere.
2. **Dynamic Sky Reflection Cubemap (`src/loaders/dynamicLoader.js`)**
   - Paints a `256×128` equirectangular sky gradient + directional solar specular halo + sunlit clouds matching active timing & sun azimuth/elevation, then runs `THREE.PMREMGenerator.fromEquirectangular()` on the GPU.
   - Binds the resulting mipmapped reflection map **selectively** to commercial glass curtain-wall materials (using per-pixel `roughnessMap` $\approx 0.086$ on glass vs $0.83$ on mullions and `metalnessMap` $\approx 0.85$ vs $0.19$) while keeping terrain and asphalt matte (`metalness = 0`).
3. **Single City Light Authority (`getCityLightDistribution`)**
   - Computes exact window lighting targets (`early_morning: 5%`, `day/pre_evening: 0%`, `dusk: 50%`, `late_night: 10%`), repaints stratified-rank emissive window textures across modern & Wada styles, and synchronizes streetlights, roundabout masts, rooftop beacons, and vehicle headlights.

#### Tier 3 — Per-Frame 60 Hz Simulation & Rendering Calculations

| Subsystem | Per-Frame Computation | Complexity |
| :--- | :--- | :--- |
| **Player Car Physics** (`src/car.js`) | Gear speed cap $v_{\max} = \text{gears}[g] / 3.6$; non-linear progressive steering curve $0.45|s| + 0.55s^2$ with speed-sensitive wheel lock; Ackermann bicycle kinematics $\dot{\psi} = \frac{v}{L}\tan\delta$; Old City private-car restriction check (`isOldCityCarRestrictedAt`); 2D OBB-vs-OBB Separating Axis Theorem (`testObb2D`) against `buildingColliders` & OBB-vs-Circle against roundabouts; terrain normal alignment + suspension roll/pitch. | $O(N_{\text{colliders}})$ broad-phase AABB + exact SAT |
| **Walker Physics & Hybrid Mouse Pick** (`src/walker.js`, `src/main.js`) | Gravity ($18\text{ m/s}^2$), jump velocity ($7.25\text{ m/s}$), coyote time ($0.12\text{ s}$), jump buffering ($0.14\text{ s}$), automatic step-up ($0.56\text{ m}$ including $+0.22\text{ m}$ Indian sidewalks), ledge-mantling (`findClimbableLedgeAhead` up to $2.25\text{ m}$), height-aware 3D `climbableSurfaces` collision; nearby-filtered `THREE.Raycaster` over interactable pick boxes to lock/highlight selected object for `Q`. | $O(N_{\text{colliders}} + N_{\text{nearInteractables}})$ |
| **Traffic AI** (`src/traffic.js`) | $C^1$ Cubic Hermite junction/roundabout splines (clockwise circulatory merge around chaurahas, $8\text{ m}$ dead-end U-turns); pairwise following-gap & roundabout right-of-way yielding; asymmetric braking/acceleration & brake lights; player car SAT OBB collision; strict filtering excluding `oldCityRestricted` streets. | $O(N_{\text{vehicles}}^2)$ with $26\text{ m}$ distance cull |
| **Maharashtra Bus Fleet** (`src/buses.js`) | Binary-search arc-length loop lookup $O(\log S)$ per bus; $38\text{ m}$ stop deceleration ramp; exact $5.0\text{ s}$ real-time stop dwell timer with pneumatic door interpolation; silent `512×144` interior Next-Stop LED redraw on stop state transitions; player car SAT OBB collision. | $O(N_{\text{buses}} \log S)$ |
| **Dynamic Light Pooling & World Anim** (`src/world.js`) | Sorts roundabout and streetlight positions by squared distance to focus actor to assign `4` roundabout + `6` streetlight `PointLight`s; advances GLSL waterfall `uTime`, mist particle Y-advection, Flat 601 ceiling fans / hinged door / sliding glass window interpolation, and Parvati Temple prayer sparkles. | $O(N_{\text{lamps}})$ |
| **Live GPS Routing** (`src/map.js`) | Throttled every $0.35\text{ s}$ when a minimap pin is active; Dijkstra shortest path over car-allowed road graph + clockwise roundabout deflection + 3D ribbon mesh rebuild. | $O(V^2)$ on ~55 nodes (amortized) |
| **GPU Render Pipeline** (`src/main.js`, `src/sky.js`) | 1) `RenderPass`: Custom GLSL shaders (sky gradient + 5-octave FBM clouds, starfield point sprites, Lommel-Seeliger/Rayleigh lunar extinction & daylight white-moon blend, terrain night light-scatter `onBeforeCompile` hook, animated waterfall shader) + PBR `MeshStandardMaterial` meshes.<br/>2) `UnrealBloomPass`: 5-level separable blur bloom thresholded per timing.<br/>3) ACES Filmic tone mapping + sRGB output. | GPU fragment/vertex bound |
| **2D Minimap & Audio** (`src/minimap.js`, `src/audio.js`) | 2D Canvas redraw of 10 neighbourhood polygons, roads, 34 bus stops, live traffic/buses, GPS path, and heading arrow; Web Audio lookahead step-sequencer (`chillsynth` pads/arps/drums) + speed/waterfall bandpass ambient filters. | Low (`< 1 ms/frame`) |

---

## 4. Known Architectural Bottlenecks & Recommended Evolution Path

The current architecture prioritizes complete static world fidelity and zero-dependency portability, resulting in three clear optimization frontiers:

1. **Cold-Boot CPU Baking -> Precompiled Binary Static Assets**: Moving `_bakeHeightfield()` (`heightfield.bin`, quantized `Int16Array`, ~500 KB) and `_bakeTerrainLightScatter()` vertex buffers into `scripts/compile_static_world.mjs`, and pre-rendering static repeating textures (grass, asphalt, pavers, building facades) as static PNG/WebP files will cut cold boot time from several seconds to `< 1.5 s`.
2. **Bus Geometry & Canvas Pooling**: Sharing 1 exterior mesh template per bus agency (PMPML / MSRTC) and instantiating the detailed passenger cabin + `512×144` Next-Stop LED canvas **only on the currently ridden bus** removes ~1,400 scene nodes and 38 idle canvas textures.
3. **Neighbourhood Spatial Streaming + On-Demand Interiors + Building LOD**: The 10 precompiled neighbourhood polygons map naturally to distance-based streaming (~1.2–1.5 km active radius with `.dispose()` on unloaded regions such as Lonavala while driving in South Pune), mounting Flat 601 exclusively during the Wing A lift blackout cutscene, and disabling 3D residential balconies beyond `350 m`.
