// Open-World Graph Traffic System for Static Pune Road Network.
// Multi-Resolution + Pooled Shared Geometry Architecture:
// - All car & truck geometries + palette materials are pooled ONCE (userData.shared = true)
// - Tier 2 (<= 135m): Full car/truck mesh + dynamic brake lights + exact SAT OBB collision
// - Tier 3 (135–520m): Single 1-draw-call InstancedMesh colored proxy box (M_approx, 12 tris/vehicle)
// - Tier 0 (> 520m / OOV): Unloaded from 3D (lightweight AI spline physics + minimap dot only!)

import * as THREE from 'three';
import { computeTrafficProfile, getCityLightDistribution } from './config.js';
import { LANE_OFFSET } from './map.js';
import { disposeThreeObject } from './loaders/multiResLoader.js';

const CAR_COLORS = [
  '#dde1e6', '#9aa3ae', '#454c57', '#354d6e', '#7e353d', '#c5b8a4', '#4d6558', '#2c3038'
];

const TRUCK_CAB_COLORS = [
  '#d98b2b', '#c94c38', '#2f727a', '#355c8c', '#b56e3b', '#3f6e4c'
];

const TRUCK_CARGO_COLORS = [
  '#4e6552', '#5b564e', '#46576b', '#7a6953', '#6e5045'
];

const UP_AXIS = new THREE.Vector3(0, 1, 0);

function markShared(obj) {
  if (obj) {
    obj.userData = obj.userData || {};
    obj.userData.shared = true;
  }
  return obj;
}

function sampleEdgeAt(edge, u, forward) {
  const effU = forward ? u : 1 - u;
  const arr = edge.samples;
  const fIdx = Math.max(0, Math.min(arr.length - 1, effU * (arr.length - 1)));
  const i0 = Math.min(arr.length - 2, Math.floor(fIdx));
  const i1 = i0 + 1;
  const t = fIdx - i0;
  const a = arr[i0];
  const b = arr[i1];

  const pos = new THREE.Vector3().lerpVectors(a.pos, b.pos, t);
  const tan = new THREE.Vector3().lerpVectors(a.tan, b.tan, t).normalize();
  const right = new THREE.Vector3().lerpVectors(a.right, b.right, t).normalize();
  if (!forward) {
    tan.negate();
    right.negate();
  }
  return { pos, tan, right };
}

function computeLaneOffset(edge, isTruck, laneBias) {
  if (edge.width >= 22) {
    return isTruck ? -8.9 : -(3.4 + laneBias * 3.8);
  }
  if (edge.width <= 12) {
    return isTruck ? -2.6 : -(2.2 + laneBias * 0.6);
  }
  if (edge.width >= 17) {
    return isTruck ? -5.5 : -(3.3 + laneBias * 2.1);
  }
  return -LANE_OFFSET * (isTruck ? 0.84 : 0.76);
}

function appendHermiteSegment(points, p0, t0, p1, t1, steps, handleScale = 0.52) {
  const chord = Math.hypot(p1.x - p0.x, p1.z - p0.z);
  const m = Math.max(2.5, chord * handleScale);
  const m0x = t0.x * m;
  const m0z = t0.z * m;
  const m1x = t1.x * m;
  const m1z = t1.z * m;

  for (let i = 1; i <= steps; i++) {
    const s = i / steps;
    const s2 = s * s;
    const s3 = s2 * s;
    const h00 = 2 * s3 - 3 * s2 + 1;
    const h10 = s3 - 2 * s2 + s;
    const h01 = -2 * s3 + 3 * s2;
    const h11 = s3 - s2;
    const x = h00 * p0.x + h10 * m0x + h01 * p1.x + h11 * m1x;
    const z = h00 * p0.z + h10 * m0z + h01 * p1.z + h11 * m1z;
    const y = p0.y + (p1.y - p0.y) * s;
    points.push(new THREE.Vector3(x, y, z));
  }
}

function finalizeSplinePath(rawPoints, entryTan, exitTan, map) {
  const pts = [];
  for (let i = 0; i < rawPoints.length; i++) {
    const p = rawPoints[i];
    if (pts.length > 0 && pts[pts.length - 1].distanceToSquared(p) < 0.04) continue;
    const py = map ? map.getDriveSurfaceHeight(p.x, p.z) + 0.06 : p.y;
    pts.push(new THREE.Vector3(p.x, py, p.z));
  }
  if (pts.length < 2) {
    const p0 = rawPoints[0] || new THREE.Vector3();
    const p1 = rawPoints[rawPoints.length - 1] || p0.clone().add(new THREE.Vector3(0, 0, 1));
    pts.push(p0.clone(), p1.clone());
  }

  const cumDist = [0];
  let totalLen = 0;
  for (let i = 1; i < pts.length; i++) {
    totalLen += pts[i].distanceTo(pts[i - 1]);
    cumDist.push(totalLen);
  }
  totalLen = Math.max(0.5, totalLen);

  const tans = new Array(pts.length);
  tans[0] = entryTan.clone().normalize();
  tans[pts.length - 1] = exitTan.clone().normalize();
  for (let i = 1; i < pts.length - 1; i++) {
    const d = new THREE.Vector3().subVectors(pts[i + 1], pts[i - 1]);
    if (d.lengthSq() < 1e-6) tans[i] = tans[i - 1].clone();
    else tans[i] = d.normalize();
  }

  return { pts, tans, cumDist, totalLen };
}

function sampleSplinePath(path, dist) {
  const d = Math.max(0, Math.min(path.totalLen, dist));
  const { pts, tans, cumDist } = path;
  let lo = 0;
  let hi = cumDist.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cumDist[mid] <= d) lo = mid;
    else hi = mid;
  }
  const segLen = Math.max(1e-5, cumDist[hi] - cumDist[lo]);
  const t = Math.max(0, Math.min(1, (d - cumDist[lo]) / segLen));
  const pos = new THREE.Vector3().lerpVectors(pts[lo], pts[hi], t);
  const tan = new THREE.Vector3().lerpVectors(tans[lo], tans[hi], t);
  if (tan.lengthSq() < 1e-6) tan.copy(tans[lo]);
  else tan.normalize();
  return { pos, tan };
}

// Exact 2D Oriented Bounding Box (OBB) collision test via Separating Axis Theorem (SAT).
export function testObb2D(a, b) {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  const maxR = a.boundR + b.boundR;
  if (dx * dx + dz * dz > maxR * maxR) return null;

  const aRx = -a.fz;
  const aRz = a.fx;
  const bRx = -b.fz;
  const bRz = b.fx;

  const axes = [
    [a.fx, a.fz],
    [aRx, aRz],
    [b.fx, b.fz],
    [bRx, bRz]
  ];

  let minOverlap = Infinity;
  let mtvX = 0;
  let mtvZ = 0;

  for (let i = 0; i < 4; i++) {
    const nx = axes[i][0];
    const nz = axes[i][1];
    const projDelta = dx * nx + dz * nz;
    const rA = Math.abs(a.fx * nx + a.fz * nz) * a.halfL + Math.abs(aRx * nx + aRz * nz) * a.halfW;
    const rB = Math.abs(b.fx * nx + b.fz * nz) * b.halfL + Math.abs(bRx * nx + bRz * nz) * b.halfW;
    const overlap = rA + rB - Math.abs(projDelta);
    if (overlap <= 0) return null;
    if (overlap < minOverlap) {
      minOverlap = overlap;
      const sign = projDelta >= 0 ? 1 : -1;
      mtvX = nx * sign;
      mtvZ = nz * sign;
    }
  }

  return { overlap: minOverlap, nx: mtvX, nz: mtvZ };
}

export class TrafficSystem {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.headlightMat = markShared(new THREE.MeshBasicMaterial({ color: '#fff3d4' }));
    this.amberMat = markShared(new THREE.MeshBasicMaterial({ color: '#ffae38' }));
    this.tailNormalMat = markShared(new THREE.MeshBasicMaterial({ color: '#e62235' }));
    this.tailBrakeMat = markShared(new THREE.MeshBasicMaterial({ color: '#ff4a56' }));

    this._initSharedPools();

    this.vehicles = [];
    this.profile = null;
    this.headlightsOn = true;
    this.multiRes = null;
    this.t3ProxyMesh = null;
    this.tmpDummy = new THREE.Object3D();
    this.tmpZeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  }

  _initSharedPools() {
    this.carPaintMats = CAR_COLORS.map((hex) =>
      markShared(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.68, metalness: 0.08 }))
    );
    this.truckCabMats = TRUCK_CAB_COLORS.map((hex) =>
      markShared(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.76, metalness: 0.05 }))
    );
    this.truckCargoMats = TRUCK_CARGO_COLORS.map((hex) =>
      markShared(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.92, metalness: 0.0 }))
    );
    this.glassMat = markShared(new THREE.MeshStandardMaterial({ color: '#1b2432', roughness: 0.54, metalness: 0.1 }));
    this.darkMat = markShared(new THREE.MeshStandardMaterial({ color: '#1d2026', roughness: 0.92 }));

    const carWheelGeo = markShared(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10));
    carWheelGeo.rotateZ(Math.PI / 2);
    const truckWheelGeo = markShared(new THREE.CylinderGeometry(0.46, 0.46, 0.32, 10));
    truckWheelGeo.rotateZ(Math.PI / 2);

    this.geos = {
      carBody: markShared(new THREE.BoxGeometry(1.82, 0.56, 4.15)),
      carCabin: markShared(new THREE.BoxGeometry(1.56, 0.52, 2.0)),
      carRoof: markShared(new THREE.BoxGeometry(1.5, 0.08, 1.65)),
      carWheel: carWheelGeo,
      carHl: markShared(new THREE.BoxGeometry(0.36, 0.14, 0.08)),
      carTl: markShared(new THREE.BoxGeometry(1.56, 0.14, 0.08)),
      truckChassis: markShared(new THREE.BoxGeometry(2.35, 0.45, 7.6)),
      truckCab: markShared(new THREE.BoxGeometry(2.38, 2.25, 2.2)),
      truckWind: markShared(new THREE.BoxGeometry(2.12, 0.82, 0.08)),
      truckCargo: markShared(new THREE.BoxGeometry(2.46, 2.55, 5.25)),
      truckStripe: markShared(new THREE.BoxGeometry(2.42, 0.22, 2.24)),
      truckMarker: markShared(new THREE.BoxGeometry(0.18, 0.14, 0.14)),
      truckWheel: truckWheelGeo,
      truckHl: markShared(new THREE.BoxGeometry(0.42, 0.2, 0.08)),
      truckTl: markShared(new THREE.BoxGeometry(0.56, 0.22, 0.08)),
      proxyBox: markShared(new THREE.BoxGeometry(1, 1, 1))
    };
    this.proxyMat = markShared(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.72, metalness: 0.05 }));
  }

  _buildCarMesh(colorIdx) {
    const g = new THREE.Group();
    const paint = this.carPaintMats[colorIdx % this.carPaintMats.length];
    const body = new THREE.Mesh(this.geos.carBody, paint);
    body.position.set(0, 0.58, 0);
    const cabin = new THREE.Mesh(this.geos.carCabin, this.glassMat);
    cabin.position.set(0, 1.08, -0.15);
    const roof = new THREE.Mesh(this.geos.carRoof, paint);
    roof.position.set(0, 1.35, -0.18);

    for (const [wx, wz] of [[-0.9, 1.25], [0.9, 1.25], [-0.9, -1.25], [0.9, -1.25]]) {
      const w = new THREE.Mesh(this.geos.carWheel, this.darkMat);
      w.position.set(wx, 0.32, wz);
      g.add(w);
    }

    const hlL = new THREE.Mesh(this.geos.carHl, this.headlightMat);
    hlL.position.set(-0.58, 0.64, 2.08);
    const hlR = new THREE.Mesh(this.geos.carHl, this.headlightMat);
    hlR.position.set(0.58, 0.64, 2.08);
    const tl = new THREE.Mesh(this.geos.carTl, this.tailNormalMat);
    tl.position.set(0, 0.66, -2.08);

    g.add(body, cabin, roof, hlL, hlR, tl);
    g.userData.tailMeshes = [tl];
    return g;
  }

  _buildTruckMesh(cabIdx, cargoIdx) {
    const g = new THREE.Group();
    const cabMat = this.truckCabMats[cabIdx % this.truckCabMats.length];
    const cargoMat = this.truckCargoMats[cargoIdx % this.truckCargoMats.length];

    const chassis = new THREE.Mesh(this.geos.truckChassis, this.darkMat);
    chassis.position.set(0, 0.66, 0);
    const cab = new THREE.Mesh(this.geos.truckCab, cabMat);
    cab.position.set(0, 1.95, 2.65);
    const windshield = new THREE.Mesh(this.geos.truckWind, this.glassMat);
    windshield.position.set(0, 2.28, 3.76);
    const cargo = new THREE.Mesh(this.geos.truckCargo, cargoMat);
    cargo.position.set(0, 2.15, -1.15);
    const stripe = new THREE.Mesh(this.geos.truckStripe, this.amberMat);
    stripe.position.set(0, 1.48, 2.65);

    for (const x of [-0.85, 0, 0.85]) {
      const marker = new THREE.Mesh(this.geos.truckMarker, this.amberMat);
      marker.position.set(x, 3.16, 3.68);
      g.add(marker);
    }

    for (const [wx, wz] of [
      [-1.18, 2.6], [1.18, 2.6],
      [-1.18, -1.0], [1.18, -1.0],
      [-1.18, -2.5], [1.18, -2.5]
    ]) {
      const w = new THREE.Mesh(this.geos.truckWheel, this.darkMat);
      w.position.set(wx, 0.46, wz);
      g.add(w);
    }

    const hlL = new THREE.Mesh(this.geos.truckHl, this.headlightMat);
    hlL.position.set(-0.78, 1.08, 3.76);
    const hlR = new THREE.Mesh(this.geos.truckHl, this.headlightMat);
    hlR.position.set(0.78, 1.08, 3.76);

    const tlL = new THREE.Mesh(this.geos.truckTl, this.tailNormalMat);
    tlL.position.set(-0.78, 0.96, -3.82);
    const tlR = new THREE.Mesh(this.geos.truckTl, this.tailNormalMat);
    tlR.position.set(0.78, 0.96, -3.82);

    g.add(chassis, cab, windshield, cargo, stripe, hlL, hlR, tlL, tlR);
    g.userData.tailMeshes = [tlL, tlR];
    return g;
  }

  clear() {
    if (this.multiRes) {
      for (const v of this.vehicles) {
        if (v.loadable) this.multiRes.unregister(v.loadable.id);
      }
    }
    if (this.t3ProxyMesh) {
      this.group.remove(this.t3ProxyMesh);
      this.t3ProxyMesh.dispose();
      this.t3ProxyMesh = null;
    }
    while (this.group.children.length > 0) {
      const child = this.group.children[0];
      this.group.remove(child);
      disposeThreeObject(child);
    }
    this.vehicles = [];
  }

  populate(map, timingId, destinationId, multiRes = this.multiRes) {
    this.multiRes = multiRes || this.multiRes;
    this.clear();
    this.profile = computeTrafficProfile(timingId, destinationId);

    const count = Math.round(this.profile.vehicleCount * 1.9);
    const edges = map.edges.filter((e) => !e.oldCityRestricted && e.allowPrivateCars !== false);
    if (!edges.length) return;

    for (let i = 0; i < count; i++) {
      const edge = edges[i % edges.length];
      const forward = Math.random() < 0.5;
      const isTruck = Math.random() < this.profile.truckShare;
      const laneBias = Math.random();
      const laneOffset = computeLaneOffset(edge, isTruck, laneBias);

      const marginU = Math.min(0.32, 34 / Math.max(50, edge.length));
      let u = marginU + Math.random() * Math.max(0.08, 1 - marginU * 2);
      for (let attempt = 0; attempt < 6; attempt++) {
        const candU = marginU + Math.random() * Math.max(0.08, 1 - marginU * 2);
        const tooClose = this.vehicles.some(
          (o) => o.edge === edge && o.forward === forward && Math.abs(o.u - candU) * edge.length < 24
        );
        if (!tooClose) {
          u = candU;
          break;
        }
      }

      const baseSpeed = isTruck ? 8.2 + Math.random() * 3.0 : 11.2 + Math.random() * 5.2;
      const halfW = isTruck ? 1.23 : 0.91;
      const halfL = isTruck ? 3.8 : 2.08;
      const proxyColorHex = isTruck
        ? TRUCK_CARGO_COLORS[i % TRUCK_CARGO_COLORS.length]
        : CAR_COLORS[i % CAR_COLORS.length];

      const v = {
        id: `traffic_${i}`,
        proxyIdx: i,
        proxyActive: false,
        proxyColorHex,
        colorIdx: i,
        mesh: null,
        isTruck,
        laneBias,
        edge,
        forward,
        u,
        baseSpeed,
        speed: baseSpeed,
        laneOffset,
        plannedNext: null,
        transition: null,
        isBraking: false,
        stuckTimer: 0,
        pos: new THREE.Vector3(),
        fwd: new THREE.Vector3(0, 0, -1),
        quatInit: false,
        halfW,
        halfL,
        boundR: Math.hypot(halfW, halfL),
        loadable: null
      };

      this._placeVehicle(v, 0);

      if (this.multiRes) {
        v.loadable = this.multiRes.register({
          id: v.id,
          kind: 'traffic',
          x: v.pos.x,
          y: v.pos.y,
          z: v.pos.z,
          radius: v.boundR + 1.0,
          hasInteraction: false,
          t2Radius: 135,
          t3Radius: 520,
          t4Radius: 520,
          parentGroup: this.group,
          onLoadData: (dataTier) => {
            if (dataTier === 2) {
              v.proxyActive = false;
              v.mesh = v.isTruck
                ? this._buildTruckMesh(v.colorIdx, v.colorIdx)
                : this._buildCarMesh(v.colorIdx);
              v.quatInit = false;
              this._placeVehicle(v, 0);
              return v.mesh;
            }
            if (dataTier === 3) {
              v.proxyActive = true;
              return null;
            }
            return null;
          },
          onUnloadData: (oldTier, obj) => {
            v.proxyActive = false;
            if (oldTier === 2) v.mesh = null;
            if (obj) disposeThreeObject(obj);
          }
        });
      } else {
        v.mesh = v.isTruck
          ? this._buildTruckMesh(v.colorIdx, v.colorIdx)
          : this._buildCarMesh(v.colorIdx);
        this._placeVehicle(v, 0);
        this.group.add(v.mesh);
      }

      this.vehicles.push(v);
    }

    // Single global InstancedMesh for ALL Tier-3 traffic vehicles (135–520 m: 12-tri colored proxy in 1 draw call!)
    if (this.vehicles.length) {
      this.t3ProxyMesh = new THREE.InstancedMesh(this.geos.proxyBox, this.proxyMat, this.vehicles.length);
      this.t3ProxyMesh.frustumCulled = false;
      const tmpC = new THREE.Color();
      for (const v of this.vehicles) {
        this.t3ProxyMesh.setColorAt(v.proxyIdx, tmpC.set(v.proxyColorHex));
        this.t3ProxyMesh.setMatrixAt(v.proxyIdx, this.tmpZeroMat);
      }
      if (this.t3ProxyMesh.instanceColor) this.t3ProxyMesh.instanceColor.needsUpdate = true;
      this.t3ProxyMesh.instanceMatrix.needsUpdate = true;
      this.group.add(this.t3ProxyMesh);
    }

    this.applyTiming(timingId);
  }

  applyTiming(timingId) {
    const { headlightsOn: on } = getCityLightDistribution(timingId);
    this.headlightsOn = on;
    this.headlightMat.color.set(on ? '#fff3cf' : '#c2c5cb');
    this.amberMat.color.set(on ? '#ffb545' : '#c78a32');
    this.tailNormalMat.color.set(on ? '#d92234' : '#85202b');
    this.tailBrakeMat.color.set(on ? '#ff555c' : '#ff2e38');
  }

  _applyTransform(v, pos, fwd, dt) {
    v.pos.copy(pos);
    v.fwd.copy(fwd).normalize();
    if (v.loadable) v.loadable.setPosition(v.pos.x, v.pos.y, v.pos.z);

    if (!v.mesh) return;
    v.mesh.position.copy(v.pos);

    const right = new THREE.Vector3().crossVectors(UP_AXIS, v.fwd);
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
    else right.normalize();
    const trueUp = new THREE.Vector3().crossVectors(v.fwd, right).normalize();
    const m = new THREE.Matrix4().makeBasis(right, trueUp, v.fwd);
    const targetQ = new THREE.Quaternion().setFromRotationMatrix(m);

    if (!v.quatInit || dt <= 0) {
      v.mesh.quaternion.copy(targetQ);
      v.quatInit = true;
    } else {
      const alpha = 1 - Math.exp(-15.0 * dt);
      v.mesh.quaternion.slerp(targetQ, alpha);
    }

    const tlMat = v.isBraking ? this.tailBrakeMat : this.tailNormalMat;
    const tms = v.mesh.userData.tailMeshes;
    if (tms && tms[0].material !== tlMat) {
      for (let i = 0; i < tms.length; i++) tms[i].material = tlMat;
    }
  }

  _placeVehicle(v, dt = 0) {
    if (v.transition) {
      const sample = sampleSplinePath(v.transition.path, v.transition.dist);
      this._applyTransform(v, sample.pos, sample.tan, dt);
      return;
    }
    const frame = sampleEdgeAt(v.edge, v.u, v.forward);
    const pos = frame.pos.clone().addScaledVector(frame.right, v.laneOffset);
    pos.y += 0.06;
    this._applyTransform(v, pos, frame.tan, dt);
  }

  _planNextJunction(v, map) {
    const arrivedNodeId = v.forward ? v.edge.to : v.edge.from;
    const prevNodeId = v.forward ? v.edge.from : v.edge.to;
    const links = (map.adjacency[arrivedNodeId] || []).filter(
      (l) => !l.edge.oldCityRestricted && l.edge.allowPrivateCars !== false
    );
    const candidates = links.filter((l) => l.to !== prevNodeId);
    const rb = map.roundaboutById?.[arrivedNodeId] || null;

    const endFrame = sampleEdgeAt(v.edge, 0.96, v.forward);
    const inDir = new THREE.Vector3(endFrame.tan.x, 0, endFrame.tan.z).normalize();

    let chosen = null;
    let isUTurn = false;

    if (candidates.length > 0) {
      const weights = candidates.map((l) => {
        const outFrame = sampleEdgeAt(l.edge, 0.04, l.forward);
        const outDir = new THREE.Vector3(outFrame.tan.x, 0, outFrame.tan.z).normalize();
        const dot = inDir.x * outDir.x + inDir.z * outDir.z;
        if (dot > 0.72) return 1.85;
        if (dot > -0.25) return 1.25;
        return 0.55;
      });
      const sumW = weights.reduce((a, b) => a + b, 0);
      let r = Math.random() * sumW;
      chosen = candidates[candidates.length - 1];
      for (let i = 0; i < candidates.length; i++) {
        r -= weights[i];
        if (r <= 0) {
          chosen = candidates[i];
          break;
        }
      }
    } else if (links.length > 0) {
      chosen = links[0];
      isUTurn = true;
    }

    if (!chosen) return null;

    const outFrame = sampleEdgeAt(chosen.edge, 0.04, chosen.forward);
    const outDir = new THREE.Vector3(outFrame.tan.x, 0, outFrame.tan.z).normalize();
    const dot = Math.max(-1, Math.min(1, inDir.x * outDir.x + inDir.z * outDir.z));
    const turnAngle = isUTurn ? Math.PI : Math.acos(dot);

    let cornerSpeed;
    if (rb) {
      cornerSpeed = v.isTruck
        ? Math.min(v.baseSpeed * 0.52, 4.7)
        : Math.min(v.baseSpeed * 0.48, 6.2);
    } else if (isUTurn || turnAngle > 2.2) {
      cornerSpeed = v.isTruck ? 3.8 : 4.6;
    } else if (turnAngle > 1.15) {
      cornerSpeed = v.isTruck
        ? Math.min(v.baseSpeed * 0.48, 4.6)
        : Math.min(v.baseSpeed * 0.46, 6.2);
    } else if (turnAngle > 0.45) {
      const hwBoost = v.edge.style === 'highway' && chosen.edge.style === 'highway' ? 1.18 : 1.0;
      cornerSpeed = v.baseSpeed * (v.isTruck ? 0.65 : 0.7) * hwBoost;
    } else {
      const straightBoost = v.edge.style === 'highway' && chosen.edge.style === 'highway' ? 1.32 : 0.88;
      cornerSpeed = v.baseSpeed * straightBoost;
    }

    const triggerDist = rb
      ? Math.min(v.edge.length * 0.36, 22.5)
      : isUTurn
        ? Math.min(v.edge.length * 0.35, v.edge.style === 'highway' ? 22.0 : 19.0)
        : Math.min(v.edge.length * 0.35, v.edge.style === 'highway' ? 21.0 : 16.5);

    return { nodeId: arrivedNodeId, link: chosen, rb, turnAngle, cornerSpeed, isUTurn, triggerDist };
  }

  _enterJunctionTransition(v, map, plan) {
    const chosen = plan.link;
    const nextEdge = chosen.edge;
    const nextForward = chosen.forward;
    const nextLaneOffset = computeLaneOffset(nextEdge, v.isTruck, v.laneBias);

    const entryFrame = sampleEdgeAt(v.edge, v.u, v.forward);
    const P0 = entryFrame.pos.clone().addScaledVector(entryFrame.right, v.laneOffset);
    P0.y += 0.06;
    const T0 = new THREE.Vector3(entryFrame.tan.x, 0, entryFrame.tan.z).normalize();

    const exitDist = Math.min(nextEdge.length * 0.36, plan.rb ? 22.5 : plan.isUTurn ? 19.0 : 16.5);
    const exitU = exitDist / Math.max(20, nextEdge.length);
    const exitFrame = sampleEdgeAt(nextEdge, exitU, nextForward);
    const Pn = exitFrame.pos.clone().addScaledVector(exitFrame.right, nextLaneOffset);
    Pn.y += 0.06;
    const Tn = new THREE.Vector3(exitFrame.tan.x, 0, exitFrame.tan.z).normalize();

    const rawPoints = [P0.clone()];

    if (plan.rb) {
      const rb = plan.rb;
      const ringR = v.isTruck ? 13.8 : 11.4;
      const entryAngle = Math.atan2(P0.z - rb.z, P0.x - rb.x);
      const exitAngle = Math.atan2(Pn.z - rb.z, Pn.x - rb.x);
      let sweep = ((exitAngle - entryAngle) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      if (sweep < 0.2) sweep += Math.PI * 2;

      const ringPoint = (ang) => new THREE.Vector3(rb.x + Math.cos(ang) * ringR, rb.y + 0.06, rb.z + Math.sin(ang) * ringR);
      const ringTan = (ang) => new THREE.Vector3(-Math.sin(ang), 0, Math.cos(ang)).normalize();

      if (sweep < 0.85) {
        const midAng = entryAngle + sweep * 0.5;
        const pMid = ringPoint(midAng);
        const tMid = ringTan(midAng);
        appendHermiteSegment(rawPoints, P0, T0, pMid, tMid, 8, 0.48);
        appendHermiteSegment(rawPoints, pMid, tMid, Pn, Tn, 8, 0.48);
      } else {
        const leadAngle = Math.min(0.36, sweep * 0.28);
        const thetaIn = entryAngle + leadAngle;
        const thetaOut = entryAngle + sweep - leadAngle;
        const pIn = ringPoint(thetaIn), tIn = ringTan(thetaIn);
        const pOut = ringPoint(thetaOut), tOut = ringTan(thetaOut);
        appendHermiteSegment(rawPoints, P0, T0, pIn, tIn, 9, 0.48);
        const arcSpan = Math.max(0, thetaOut - thetaIn);
        if (arcSpan > 0.05) {
          const arcSteps = Math.max(3, Math.ceil((arcSpan * ringR) / 2.2));
          for (let k = 1; k <= arcSteps; k++) rawPoints.push(ringPoint(thetaIn + (arcSpan * k) / arcSteps));
        }
        appendHermiteSegment(rawPoints, pOut, tOut, Pn, Tn, 9, 0.48);
      }
    } else if (plan.isUTurn || plan.turnAngle > 2.45) {
      const node = map.nodes[plan.nodeId];
      const rightIn = new THREE.Vector3(-T0.z, 0, T0.x).normalize();
      const rLoop = 8.0;
      const cx = node.x + rightIn.x * 1.5;
      const cz = node.z + rightIn.z * 1.5;
      const pStart = new THREE.Vector3(cx - rightIn.x * rLoop, node.y + 0.06, cz - rightIn.z * rLoop);
      const pEnd = new THREE.Vector3(cx + rightIn.x * rLoop, node.y + 0.06, cz + rightIn.z * rLoop);
      appendHermiteSegment(rawPoints, P0, T0, pStart, T0, 6, 0.45);
      for (let k = 1; k <= 14; k++) {
        const a = (k / 14) * Math.PI;
        rawPoints.push(new THREE.Vector3(
          cx + (-Math.cos(a) * rightIn.x + Math.sin(a) * T0.x) * rLoop,
          node.y + 0.06,
          cz + (-Math.cos(a) * rightIn.z + Math.sin(a) * T0.z) * rLoop
        ));
      }
      appendHermiteSegment(rawPoints, pEnd, Tn, Pn, Tn, 6, 0.45);
    } else {
      const chord = Math.hypot(Pn.x - P0.x, Pn.z - P0.z);
      const steps = Math.max(8, Math.ceil(chord / 2.2));
      const handleScale = plan.turnAngle > 0.75 ? 0.55 : 0.45;
      appendHermiteSegment(rawPoints, P0, T0, Pn, Tn, steps, handleScale);
    }

    const path = finalizeSplinePath(rawPoints, entryFrame.tan, exitFrame.tan, map);
    v.transition = {
      path, dist: 0, maxSpeed: plan.cornerSpeed,
      isRoundabout: Boolean(plan.rb), rbId: plan.rb ? plan.rb.id : null,
      nextEdge, nextForward, nextU: exitU, nextLaneOffset
    };
    v.plannedNext = null;
  }

  update(dt, map, player, buses = null) {
    const vehicles = this.vehicles;
    const count = vehicles.length;
    let proxyUpdated = false;

    for (let i = 0; i < count; i++) {
      const v = vehicles[i];

      const isOnHighway = v.edge?.style === 'highway';
      const isOnTunnel = v.edge?.style === 'tunnel';
      const isOnVillageLane = v.edge?.style === 'village_lane';
      const isOnVillageHw = v.edge?.style === 'village_highway';
      const roadCruiseSpeed = isOnHighway
        ? v.baseSpeed * (v.isTruck ? 1.32 : 1.42)
        : isOnTunnel
          ? v.baseSpeed * (v.isTruck ? 1.15 : 1.24)
          : isOnVillageHw
            ? v.baseSpeed * (v.isTruck ? 1.05 : 1.12)
            : isOnVillageLane
              ? v.baseSpeed * 0.68
              : v.baseSpeed;
      let targetSpeed = roadCruiseSpeed;
      let approachingRb = null;
      let distToNode = Infinity;

      if (v.transition) {
        const tr = v.transition;
        const progress = tr.dist / tr.path.totalLen;
        const exitCruise = tr.nextEdge?.style === 'highway'
          ? v.baseSpeed * (v.isTruck ? 1.25 : 1.35)
          : v.baseSpeed * 0.88;
        if (progress > 0.72) {
          const exitT = (progress - 0.72) / 0.28;
          targetSpeed = tr.maxSpeed + (exitCruise - tr.maxSpeed) * exitT;
        } else {
          targetSpeed = tr.maxSpeed;
        }
      } else {
        distToNode = (1 - v.u) * v.edge.length;
        const planLookahead = isOnHighway ? 78 : 58;
        if (!v.plannedNext && distToNode < planLookahead) {
          v.plannedNext = this._planNextJunction(v, map);
        }
        if (v.plannedNext) {
          const plan = v.plannedNext;
          const brakeStart = plan.triggerDist + (isOnHighway ? 52.0 : 34.0);
          if (distToNode < brakeStart) {
            const brakeT = Math.max(0, Math.min(1, (brakeStart - distToNode) / Math.max(8, brakeStart - plan.triggerDist)));
            const smoothT = brakeT * brakeT * (3 - 2 * brakeT);
            targetSpeed = Math.min(targetSpeed, roadCruiseSpeed + (plan.cornerSpeed - roadCruiseSpeed) * smoothT);
          }
          if (plan.rb && distToNode < plan.triggerDist + 16) approachingRb = plan.rb;
        }
      }

      for (let j = 0; j < count; j++) {
        if (i === j) continue;
        const o = vehicles[j];
        const dx = o.pos.x - v.pos.x;
        const dz = o.pos.z - v.pos.z;
        const dSq = dx * dx + dz * dz;
        if (dSq > 26 * 26 || dSq < 0.01) continue;

        const d = Math.sqrt(dSq);
        const dirX = dx / d;
        const dirZ = dz / d;
        const aheadDot = dirX * v.fwd.x + dirZ * v.fwd.z;
        const headingDot = v.fwd.x * o.fwd.x + v.fwd.z * o.fwd.z;
        const latDist = Math.abs(-dirX * v.fwd.z + dirZ * v.fwd.x) * d;

        if (aheadDot > 0.62 && headingDot > 0.2 && latDist < v.halfW + o.halfW + 1.05) {
          const minGap = v.halfL + o.halfL + 4.2;
          if (d < minGap + 12) {
            const ratio = Math.max(0, (d - minGap) / 12);
            const safeSpeed = d <= minGap ? 0 : o.speed * 0.92 + (targetSpeed - o.speed * 0.92) * ratio;
            targetSpeed = Math.min(targetSpeed, Math.max(0, safeSpeed));
          }
        }
        if (approachingRb && o.transition?.isRoundabout && o.transition.rbId === approachingRb.id && d < 21 && aheadDot > 0.15) {
          const yieldFactor = Math.max(0, (d - 9.5) / 11.5);
          targetSpeed = Math.min(targetSpeed, 2.2 * yieldFactor);
        }
      }

      if (buses) {
        for (let bIdx = 0; bIdx < buses.length; bIdx++) {
          const b = buses[bIdx];
          if (Math.abs(b.pos.y - v.pos.y) > 3.0) continue;
          const bdx = b.pos.x - v.pos.x;
          const bdz = b.pos.z - v.pos.z;
          const bdSq = bdx * bdx + bdz * bdz;
          if (bdSq > 28 * 28 || bdSq < 0.01) continue;
          const bd = Math.sqrt(bdSq);
          const dirX = bdx / bd;
          const dirZ = bdz / bd;
          const aheadDot = dirX * v.fwd.x + dirZ * v.fwd.z;
          const latDist = Math.abs(-dirX * v.fwd.z + dirZ * v.fwd.x) * bd;
          if (aheadDot > 0.62 && latDist < v.halfW + b.halfW + 1.0) {
            const minGap = v.halfL + b.halfL + 4.4;
            if (bd < minGap + 13) {
              const ratio = Math.max(0, (bd - minGap) / 13);
              const safeSpeed = bd <= minGap ? 0 : b.speed * 0.9 + (targetSpeed - b.speed * 0.9) * ratio;
              targetSpeed = Math.min(targetSpeed, Math.max(0, safeSpeed));
            }
          }
        }
      }

      const pdx = player.pos.x - v.pos.x;
      const pdz = player.pos.z - v.pos.z;
      const pdSq = pdx * pdx + pdz * pdz;
      if (pdSq < 22 * 22 && pdSq > 0.04) {
        const pd = Math.sqrt(pdSq);
        const aheadDot = (pdx * v.fwd.x + pdz * v.fwd.z) / pd;
        const latDist = Math.abs(-pdx * v.fwd.z + pdz * v.fwd.x);
        if (aheadDot > 0.72 && latDist < v.halfW + 1.45) {
          const minPlayerGap = v.halfL + 4.8;
          if (pd <= minPlayerGap) targetSpeed = 0;
          else {
            const ratio = Math.max(0, (pd - minPlayerGap) / 13);
            targetSpeed = Math.min(targetSpeed, Math.abs(player.speed) * 0.8 + ratio * 6);
          }
        }
      }

      if (targetSpeed < 0.6 && v.transition) {
        v.stuckTimer += dt;
        if (v.stuckTimer > 2.8) targetSpeed = Math.max(targetSpeed, 2.8);
      } else {
        v.stuckTimer = 0;
      }

      const braking = targetSpeed < v.speed - 0.55;
      if (braking) {
        v.speed = Math.max(targetSpeed, v.speed - (v.isTruck ? 3.8 : 5.2) * dt);
      } else {
        v.speed = Math.min(targetSpeed, v.speed + (v.isTruck ? 1.7 : 2.6) * dt);
      }
      v.speed = Math.max(0, v.speed);
      v.isBraking = braking || (v.speed < 1.2 && targetSpeed < 1.2);

      const stepMeters = v.speed * dt;
      if (v.transition) {
        v.transition.dist += stepMeters;
        if (v.transition.dist >= v.transition.path.totalLen) {
          const leftover = v.transition.dist - v.transition.path.totalLen;
          v.edge = v.transition.nextEdge;
          v.forward = v.transition.nextForward;
          v.laneOffset = v.transition.nextLaneOffset;
          v.u = Math.min(0.95, v.transition.nextU + leftover / Math.max(20, v.edge.length));
          v.transition = null;
          v.plannedNext = null;
        }
      } else {
        v.u += stepMeters / Math.max(20, v.edge.length);
        const remMeters = (1 - v.u) * v.edge.length;
        if (!v.plannedNext && remMeters < 58) v.plannedNext = this._planNextJunction(v, map);
        const plan = v.plannedNext;
        if (plan && remMeters <= plan.triggerDist) {
          const overshoot = Math.max(0, plan.triggerDist - remMeters);
          v.u = Math.max(0.05, Math.min(0.98, 1 - plan.triggerDist / Math.max(20, v.edge.length)));
          this._enterJunctionTransition(v, map, plan);
          if (v.transition) v.transition.dist = Math.min(v.transition.path.totalLen * 0.5, overshoot);
        } else if (v.u >= 0.985) {
          const fallbackPlan = this._planNextJunction(v, map);
          if (fallbackPlan) this._enterJunctionTransition(v, map, fallbackPlan);
          else {
            v.forward = !v.forward;
            v.u = 0.05;
          }
        }
      }

      this._placeVehicle(v, dt);

      // Update single-draw-call Tier-3 proxy instance matrix
      if (this.t3ProxyMesh) {
        if (v.proxyActive) {
          const hBox = v.isTruck ? 2.75 : 1.32;
          this.tmpDummy.position.set(v.pos.x, v.pos.y + hBox * 0.5 + 0.15, v.pos.z);
          this.tmpDummy.rotation.set(0, Math.atan2(v.fwd.x, v.fwd.z), 0);
          this.tmpDummy.scale.set(v.halfW * 2, hBox, v.halfL * 2);
          this.tmpDummy.updateMatrix();
          this.t3ProxyMesh.setMatrixAt(v.proxyIdx, this.tmpDummy.matrix);
        } else {
          this.t3ProxyMesh.setMatrixAt(v.proxyIdx, this.tmpZeroMat);
        }
        proxyUpdated = true;
      }

      // Exact geometric OBB-vs-OBB SAT collision with player car (only for nearby Tier-2 vehicles!)
      if (v.mesh && Math.abs(player.pos.y - v.pos.y) < 2.8) {
        const pFx = Math.sin(player.yaw);
        const pFz = Math.cos(player.yaw);
        const vHorizLen = Math.hypot(v.fwd.x, v.fwd.z) || 1;
        const hit = testObb2D(
          { x: player.pos.x, z: player.pos.z, fx: pFx, fz: pFz, halfW: 0.96, halfL: 2.21, boundR: 2.41 },
          {
            x: v.pos.x, z: v.pos.z,
            fx: v.fwd.x / vHorizLen, fz: v.fwd.z / vHorizLen,
            halfW: v.halfW, halfL: v.halfL, boundR: v.boundR
          }
        );
        if (hit) {
          player.pos.x += hit.nx * hit.overlap;
          player.pos.z += hit.nz * hit.overlap;
          const velDotNormal = (pFx * hit.nx + pFz * hit.nz) * player.speed;
          if (velDotNormal < 0) player.speed *= 0.65;
          player.syncTransform();
        }
      }
    }

    if (proxyUpdated && this.t3ProxyMesh) {
      this.t3ProxyMesh.instanceMatrix.needsUpdate = true;
    }
  }
}
