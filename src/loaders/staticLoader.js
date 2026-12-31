// Static Loader Architecture for VibeDrive: Pune
// Loads precompiled static world artifacts (city map, neighbourhoods with 500m straight-line boundaries,
// precompiled Old City Wadas + residential/commercial towers + Tech Parks, and pre-solved optimized bus route graph)
// ONCE from src/static_world_compiled.json and caches hydrated instances so they are NEVER re-parsed
// or re-compiled across drives, menu returns, or timing changes.

import compiledStaticWorld from '../static_world_compiled.json';

export class StaticLoader {
  constructor() {
    this.kind = 'static';
    this.cache = new Map();
    this.loadCount = 0;
    this.compiledVersion = compiledStaticWorld.version || 1;
    this.compiledAt = compiledStaticWorld.compiledAt || null;
  }

  _getOrBuild(key, factory) {
    if (this.cache.has(key)) {
      return this.cache.get(key);
    }
    const val = factory();
    this.cache.set(key, val);
    this.loadCount++;
    return val;
  }

  // 1. Static City Map & Road Graph Data (nodes, edges, bounds, lakes, parking lots)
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

  // 2. Static Neighbourhood Regions (center coords, name, Marathi name, ~500m straight-line boundary polygon)
  loadNeighborhoods() {
    return this._getOrBuild('neighborhoods', () => compiledStaticWorld.neighborhoods || []);
  }

  // 3. Static Precompiled Buildings, Old City Traditional Wadas & Official Tech Park Campuses
  loadBuildingsData() {
    return this._getOrBuild('buildings_data', () => compiledStaticWorld.buildings || {
      config: {},
      towers: [],
      traditionalWadas: [],
      techParks: []
    });
  }

  // 4. Static Optimized Bus Network Graph (stops on sidewalks, City & Express routes, transfer graph & solver report)
  loadBusRoutesGraph() {
    return this._getOrBuild('bus_routes_graph', () => compiledStaticWorld.busGraph || {
      stops: [],
      routes: [],
      graphEdges: [],
      optimizationReport: null
    });
  }

  // Register a hydrated runtime static asset (e.g. StaticPuneMap, static world root) so it builds strictly once
  loadSingletonAsset(key, builderFn) {
    return this._getOrBuild(`runtime_${key}`, builderFn);
  }

  getStats() {
    return {
      loaderType: 'static',
      compiledVersion: this.compiledVersion,
      compiledAt: this.compiledAt,
      cachedKeys: Array.from(this.cache.keys()),
      uniqueLoads: this.loadCount
    };
  }
}

export const staticLoader = new StaticLoader();
