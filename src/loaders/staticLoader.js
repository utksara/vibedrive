// Static Loader Architecture for VibeDrive: Pune
// Loads precompiled static world artifacts ONCE from src/static_world_compiled.json AND
// precompiled binary terrain buffers (public/static/heightfield.bin, terrain_scatter.bin)
// with IndexedDB persistent caching + Electron IPC direct binary read (zero cold-boot CPU baking!).

import compiledStaticWorld from '../static_world_compiled.json';

const IDB_NAME = 'vibedrive_static_cache_v3';
const IDB_STORE = 'bins';

function openBinCacheDb() {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet(key) {
  const db = await openBinCacheDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet(key, val) {
  const db = await openBinCacheDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(val, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function fetchStaticBinRaw(fileName) {
  // 1. Electron desktop IPC direct binary read (2 ms, bypasses file:// fetch restriction!)
  if (window.vibeDriveDesktop?.readStaticBin) {
    try {
      const buf = await window.vibeDriveDesktop.readStaticBin(fileName);
      if (buf && buf.byteLength > 32) return buf;
    } catch {
      // Fall through to fetch
    }
  }
  // 2. HTTP / Vite dev server fetch
  try {
    const resp = await fetch(`./static/${fileName}`);
    if (resp.ok) return await resp.arrayBuffer();
  } catch {
    // Graceful fallback handled by caller
  }
  return null;
}

export class StaticLoader {
  constructor() {
    this.kind = 'static';
    this.cache = new Map();
    this.loadCount = 0;
    this.binaryCacheHit = false;
    this.binaryLoadMs = 0;
    this.compiledVersion = compiledStaticWorld.version || 3;
    this.compiledAt = compiledStaticWorld.compiledAt || 'v3';
  }

  _getOrBuild(key, factory) {
    if (this.cache.has(key)) return this.cache.get(key);
    const val = factory();
    this.cache.set(key, val);
    this.loadCount++;
    return val;
  }

  loadCityMapData() {
    return this._getOrBuild('city_map_data', () => ({
      worldHalfSize: compiledStaticWorld.worldHalfSize,
      worldBounds: compiledStaticWorld.worldBounds,
      lonavalaLakes: compiledStaticWorld.lonavalaLakes,
      nodes: compiledStaticWorld.nodes,
      edges: compiledStaticWorld.edges,
      parkingLots: compiledStaticWorld.parkingLots
    }));
  }

  loadNeighborhoods() {
    return this._getOrBuild('neighborhoods', () => compiledStaticWorld.neighborhoods || []);
  }

  loadBuildingsData() {
    return this._getOrBuild('buildings_data', () => compiledStaticWorld.buildings || {
      config: {},
      towers: [],
      traditionalWadas: [],
      techParks: []
    });
  }

  loadSpatialCells() {
    return this._getOrBuild('spatial_cells', () => compiledStaticWorld.spatialCells || {
      cellSize: 250,
      cells: []
    });
  }

  loadBusRoutesGraph() {
    return this._getOrBuild('bus_routes_graph', () => compiledStaticWorld.busGraph || {
      stops: [],
      routes: [],
      graphEdges: [],
      optimizationReport: null
    });
  }

  // Load precompiled binary heightfield & terrain scatter buffers (cached in memory + IndexedDB!)
  async loadBinaryTerrainAssets() {
    if (this.cache.has('binary_terrain')) return this.cache.get('binary_terrain');
    const t0 = performance.now();
    const versionKey = `${this.compiledVersion}_${this.compiledAt}`;

    const loadOne = async (fileName) => {
      const cacheKey = `${versionKey}_${fileName}`;
      const cached = await idbGet(cacheKey);
      if (cached && cached.byteLength > 32) {
        this.binaryCacheHit = true;
        return cached;
      }
      const raw = await fetchStaticBinRaw(fileName);
      if (raw && raw.byteLength > 32) {
        idbSet(cacheKey, raw).catch(() => {});
        return raw;
      }
      return null;
    };

    const [heightfieldBuf, terrainScatterBuf] = await Promise.all([
      loadOne('heightfield.bin'),
      loadOne('terrain_scatter.bin')
    ]);

    const result = { heightfieldBuf, terrainScatterBuf };
    this.cache.set('binary_terrain', result);
    this.loadCount++;
    this.binaryLoadMs = Number((performance.now() - t0).toFixed(1));
    return result;
  }

  loadSingletonAsset(key, builderFn) {
    return this._getOrBuild(`runtime_${key}`, builderFn);
  }

  getStats() {
    return {
      loaderType: 'static',
      compiledVersion: this.compiledVersion,
      compiledAt: this.compiledAt,
      cachedKeys: Array.from(this.cache.keys()),
      uniqueLoads: this.loadCount,
      binaryLoaded: Boolean(this.cache.get('binary_terrain')?.heightfieldBuf),
      binaryCacheHit: this.binaryCacheHit,
      binaryLoadMs: this.binaryLoadMs
    };
  }
}

export const staticLoader = new StaticLoader();
