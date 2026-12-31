// 4-Tier Multi-Resolution World Loader (Loadable = { Data, Interaction })
// Dynamically mounts precompiled static LOD representations by distance + expanded camera FOV
// with hysteresis & grace disposal, excluding omnipresent globals (sky, stars, moon, fog, audio):
//
//   Tier 1 (0 – 8.5 m):      Full geometry M + active Interaction Logic (Q-raycast, doors, switches, boarding, lift)
//   Tier 2 (8.5 – 135 m):    Full geometry M + active physics/collision (360° safety bubble), Interaction Logic OFF
//   Tier 3 (135 – 520 m):    Precompiled reduced-order M_approx (no balconies/pillars/walls/bollards/interiors)
//   Tier 4 (520 – 1,850 m):  Precompiled ultra-light M_impostor (merged flat skyline prism / canopy proxy)
//   Tier 0 (> 1,850 m / OOV): Unloaded & GPU resources cleanly disposed after 3.5 s grace window!

import * as THREE from 'three';

export const TIER_CONFIG = {
  t1Enter: 8.5,
  t1Exit: 11.5,
  t2Enter: 135,
  t2Exit: 162,
  t3Enter: 520,
  t3Exit: 565,
  t4Enter: 1850,
  t4Exit: 1960,
  turnBuffer360: 215,       // 360° medium-range keep-alive prevents hitching on U-turns / mouse drag
  fovCosThreshold: 0.14,    // ~82° half-angle expanded FOV cone (+35° margin beyond camera frustum!)
  graceDisposeSec: 3.5,
  maxTransitionsPerFrame: 12
};

// Recursively dispose non-shared geometries, materials & textures to prevent GPU VRAM leaks!
export function disposeThreeObject(obj) {
  if (!obj) return 0;
  let disposed = 0;
  obj.traverse((child) => {
    if (child.geometry && !child.geometry.userData?.shared) {
      child.geometry.dispose();
      disposed++;
    }
    if (child.material) {
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mats) {
        if (!m || m.userData?.shared) continue;
        if (m.map && !m.map.userData?.shared) m.map.dispose();
        if (m.emissiveMap && !m.emissiveMap.userData?.shared) m.emissiveMap.dispose();
        m.dispose();
        disposed++;
      }
    }
  });
  return disposed;
}

/**
 * Unified Loadable abstraction for every non-omnipresent world object.
 * Each Loadable owns two distinct components:
 *   1. Data component: precompiled static geometry tiers (Tier 1/2 = M, Tier 3 = M_approx, Tier 4 = M_impostor)
 *   2. Interaction component: Q-interactables, raycast pick hitboxes, doors/switches/boarding (strictly Tier 1!)
 */
export class Loadable {
  constructor({
    id,
    kind = 'generic',
    x = 0,
    y = 0,
    z = 0,
    radius = 20,
    hasInteraction = false,
    omnipresent = false,
    alwaysActiveData = false,
    t1Radius = null,
    t2Radius = null,
    t3Radius = null,
    t4Radius = null,
    parentGroup = null,
    onLoadData = null,
    onUnloadData = null,
    onEnableInteraction = null,
    onDisableInteraction = null
  }) {
    this.id = id;
    this.kind = kind;
    this.x = x;
    this.y = y;
    this.z = z;
    this.radius = radius;
    this.hasInteraction = hasInteraction;
    this.omnipresent = omnipresent;
    this.alwaysActiveData = alwaysActiveData;

    this.t1Radius = t1Radius;
    this.t2Radius = t2Radius;
    this.t3Radius = t3Radius;
    this.t4Radius = t4Radius;
    this.parentGroup = parentGroup;

    // Data component callbacks & active mounted Object3D
    this.onLoadData = onLoadData;
    this.onUnloadData = onUnloadData;
    this.activeMesh = null;
    this.mountedDataTier = 0; // 0 = unloaded, 2 = full M, 3 = M_approx, 4 = M_impostor

    // Interaction component callbacks & active flag
    this.onEnableInteraction = onEnableInteraction;
    this.onDisableInteraction = onDisableInteraction;
    this.interactionActive = false;

    this.currentTier = 0; // 0 = unloaded, 1 = Full+Interact, 2 = Full, 3 = Approx, 4 = Impostor
    this.forcedTier = null;
    this.outOfViewTimer = 0;
  }

  setPosition(x, y, z) {
    this.x = x;
    this.y = y;
    this.z = z;
  }

  // Transition cleanly to targetTier (0..4), updating Data and Interaction components independently!
  applyTier(targetTier) {
    if (targetTier === this.currentTier) return 0;
    let disposedCount = 0;

    // Data tier maps Tier 1 -> full mesh M (dataTier = 2), Tier 2 -> 2, Tier 3 -> 3, Tier 4 -> 4, Tier 0 -> 0
    const desiredDataTier = targetTier === 0 ? 0 : targetTier === 1 ? 2 : targetTier;
    const desiredInteract = targetTier === 1 && this.hasInteraction;

    // 1. Update Interaction component FIRST when disabling
    if (!desiredInteract && this.interactionActive) {
      this.interactionActive = false;
      this.onDisableInteraction?.(this);
    }

    // 2. Swap Data component ONLY when visual geometry tier actually changes (e.g. T1 <-> T2 keeps full M mounted!)
    if (desiredDataTier !== this.mountedDataTier) {
      if (this.activeMesh) {
        if (this.parentGroup) this.parentGroup.remove(this.activeMesh);
        if (this.onUnloadData) {
          this.onUnloadData(this.mountedDataTier, this.activeMesh, this);
        } else {
          disposedCount += disposeThreeObject(this.activeMesh);
        }
        this.activeMesh = null;
      } else if (this.mountedDataTier !== 0 && this.onUnloadData) {
        this.onUnloadData(this.mountedDataTier, null, this);
      }

      if (desiredDataTier > 0 && this.onLoadData) {
        const nextObj = this.onLoadData(desiredDataTier, this);
        if (nextObj) {
          this.activeMesh = nextObj;
          if (this.parentGroup && nextObj.parent !== this.parentGroup) {
            this.parentGroup.add(nextObj);
          }
        }
      }
      this.mountedDataTier = desiredDataTier;
    }

    // 3. Enable Interaction component AFTER full geometry M is mounted!
    if (desiredInteract && !this.interactionActive) {
      this.interactionActive = true;
      this.onEnableInteraction?.(this);
    }

    this.currentTier = targetTier;
    return disposedCount;
  }
}

export class MultiResolutionManager {
  constructor() {
    this.loadables = [];
    this.byId = new Map();
    this.omnipresentIds = new Set();
    this.totalDisposals = 0;
    this.lastTransitionCount = 0;
    this._camDir = new THREE.Vector3();
  }

  registerOmnipresent(id) {
    this.omnipresentIds.add(id);
  }

  register(loadableOrSpec) {
    const ld = loadableOrSpec instanceof Loadable ? loadableOrSpec : new Loadable(loadableOrSpec);
    if (ld.omnipresent) {
      this.omnipresentIds.add(ld.id);
      return ld;
    }
    this.loadables.push(ld);
    this.byId.set(ld.id, ld);
    return ld;
  }

  unregister(id) {
    const ld = this.byId.get(id);
    if (!ld) return;
    this.totalDisposals += ld.applyTier(0);
    this.byId.delete(id);
    const idx = this.loadables.indexOf(ld);
    if (idx >= 0) this.loadables.splice(idx, 1);
  }

  forceTier(id, tier) {
    const ld = this.byId.get(id);
    if (!ld) return;
    ld.forcedTier = tier;
  }

  _computeTargetTier(ld, fx, fy, fz, camX, camZ, fwdX, fwdZ, dt, immediate) {
    if (ld.forcedTier !== null && ld.forcedTier !== undefined) {
      ld.outOfViewTimer = 0;
      return ld.forcedTier;
    }

    const dx = ld.x - fx;
    const dz = ld.z - fz;
    const centerDist = Math.hypot(dx, dz);
    const surfDist = Math.max(0, centerDist - ld.radius);

    const t1In = ld.t1Radius ?? TIER_CONFIG.t1Enter;
    const t1Out = t1In + (TIER_CONFIG.t1Exit - TIER_CONFIG.t1Enter);
    const t2In = ld.t2Radius ?? TIER_CONFIG.t2Enter;
    const t2Out = t2In + (TIER_CONFIG.t2Exit - TIER_CONFIG.t2Enter);
    const t3In = ld.t3Radius ?? TIER_CONFIG.t3Enter;
    const t3Out = t3In + (TIER_CONFIG.t3Exit - TIER_CONFIG.t3Enter);
    const t4In = ld.t4Radius ?? TIER_CONFIG.t4Enter;
    const t4Out = t4In + (TIER_CONFIG.t4Exit - TIER_CONFIG.t4Enter);

    // 1. Inner 360° safety zone (Tier 1 & Tier 2 stay active 360° around player so reversing/turning never clips!)
    if (ld.hasInteraction) {
      const yOk = Math.abs(ld.y - fy) < 4.5;
      const inT1 = ld.currentTier === 1 ? surfDist <= t1Out && yOk : surfDist <= t1In && yOk;
      if (inT1) {
        ld.outOfViewTimer = 0;
        return 1;
      }
    }

    const inT2 = ld.currentTier === 2 || ld.currentTier === 1 ? surfDist <= t2Out : surfDist <= t2In;
    if (inT2) {
      ld.outOfViewTimer = 0;
      return 2;
    }

    // 2. Expanded FOV check for Tier 3 & Tier 4 (with 360° turn buffer inside 215 m!)
    let inExpandedFov = surfDist <= TIER_CONFIG.turnBuffer360;
    if (!inExpandedFov) {
      const cdx = ld.x - camX;
      const cdz = ld.z - camZ;
      const cLen = Math.hypot(cdx, cdz) || 1;
      // Account for object's angular radius so large 250 m cells touching FOV edge stay visible!
      const angularPad = Math.min(0.65, ld.radius / cLen);
      const dot = (cdx * fwdX + cdz * fwdZ) / cLen;
      inExpandedFov = dot + angularPad >= TIER_CONFIG.fovCosThreshold;
    }

    if (!inExpandedFov && !ld.alwaysActiveData) {
      if (ld.currentTier === 0) return 0;
      ld.outOfViewTimer += dt;
      if (immediate || ld.outOfViewTimer >= TIER_CONFIG.graceDisposeSec) {
        return 0;
      }
      // Hold lighter Tier 3/4 during brief 3.5 s grace window so quick mouse-look sweeps never hitch
      return Math.max(3, ld.currentTier);
    }

    ld.outOfViewTimer = 0;

    const inT3 = ld.currentTier === 3 ? surfDist <= t3Out : surfDist <= t3In;
    if (inT3) return 3;

    const inT4 = ld.currentTier === 4 ? surfDist <= t4Out : surfDist <= t4In;
    if (inT4) return 4;

    return 0;
  }

  update(camera, focusPos, dt = 0.016, { immediate = false } = {}) {
    if (!camera || !focusPos) return;
    camera.getWorldDirection(this._camDir);
    let fwdX = this._camDir.x;
    let fwdZ = this._camDir.z;
    const fLen = Math.hypot(fwdX, fwdZ);
    if (fLen > 1e-4) {
      fwdX /= fLen;
      fwdZ /= fLen;
    } else {
      fwdX = 0;
      fwdZ = -1;
    }

    const fx = focusPos.x;
    const fy = focusPos.y;
    const fz = focusPos.z;
    const camX = camera.position.x;
    const camZ = camera.position.z;

    const pending = [];
    for (let i = 0; i < this.loadables.length; i++) {
      const ld = this.loadables[i];
      const target = this._computeTargetTier(ld, fx, fy, fz, camX, camZ, fwdX, fwdZ, dt, immediate);
      if (target !== ld.currentTier) {
        const dSq = (ld.x - fx) ** 2 + (ld.z - fz) ** 2;
        pending.push({ ld, target, dSq });
      }
    }

    if (!pending.length) {
      this.lastTransitionCount = 0;
      return;
    }

    // Prioritize closest loadables (Tier 1 & Tier 2 first!) so nearby geometry & interactions always respond instantly
    pending.sort((a, b) => a.dSq - b.dSq);
    const budget = immediate ? pending.length : TIER_CONFIG.maxTransitionsPerFrame;
    let count = 0;
    for (let i = 0; i < pending.length && count < budget; i++) {
      const p = pending[i];
      this.totalDisposals += p.ld.applyTier(p.target);
      count++;
    }
    this.lastTransitionCount = count;
  }

  getStats() {
    const counts = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 };
    const byKind = {};
    let activeInteractions = 0;
    for (let i = 0; i < this.loadables.length; i++) {
      const ld = this.loadables[i];
      counts[ld.currentTier] = (counts[ld.currentTier] || 0) + 1;
      if (ld.interactionActive) activeInteractions++;
      if (!byKind[ld.kind]) byKind[ld.kind] = { t0: 0, t1: 0, t2: 0, t3: 0, t4: 0 };
      byKind[ld.kind][`t${ld.currentTier}`]++;
    }
    return {
      totalLoadables: this.loadables.length,
      omnipresentExcluded: Array.from(this.omnipresentIds),
      tier1_fullAndInteract: counts[1],
      tier2_fullNoInteract: counts[2],
      tier3_reducedApprox: counts[3],
      tier4_impostor: counts[4],
      tier0_unloaded: counts[0],
      activeInteractions,
      totalGpuDisposals: this.totalDisposals,
      lastFrameTransitions: this.lastTransitionCount,
      byKind
    };
  }
}
