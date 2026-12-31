// Open-World Graph Traffic System for Static Pune Road Network.
// Vehicles follow continuous C1-smooth 3D splines through roundabouts, turns, straight crossings,
// and dead-end plazas — decelerating realistically before junctions (with glowing brake lights!),
// yielding smoothly to traffic & the player, and accelerating cleanly out of turns with zero snapping.

import * as THREE from 'three';
import { computeTrafficProfile, getCityLightDistribution } from './config.js';
import { LANE_OFFSET } from './map.js';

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

function createCarMesh(colorHex, headlightMat, taillightMat) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.68, metalness: 0.08 });
  const glass = new THREE.MeshStandardMaterial({ color: '#1b2432', roughness: 0.54, metalness: 0.1 });
  const dark = new THREE.MeshStandardMaterial({ color: '#1d2026', roughness: 0.92 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.56, 4.15), paint);
  body.position.set(0, 0.58, 0);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.52, 2.0), glass);
  cabin.position.set(0, 1.08, -0.15);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 1.65), paint);
  roof.position.set(0, 1.35, -0.18);

  const wGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10);
  wGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [[-0.9, 1.25], [0.9, 1.25], [-0.9, -1.25], [0.9, -1.25]]) {
    const w = new THREE.Mesh(wGeo, dark);
    w.position.set(wx, 0.32, wz);
    g.add(w);
  }

  const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.08), headlightMat);
  hlL.position.set(-0.58, 0.64, 2.08);
  const hlR = hlL.clone();
  hlR.position.x = 0.58;

  const tl = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.14, 0.08), taillightMat);
  tl.position.set(0, 0.66, -2.08);

  g.add(body, cabin, roof, hlL, hlR, tl);
  return g;
}

function createTruckMesh(cabHex, cargoHex, headlightMat, taillightMat, amberMat) {
  const g = new THREE.Group();
  const cabMat = new THREE.MeshStandardMaterial({ color: cabHex, roughness: 0.76, metalness: 0.05 });
  const cargoMat = new THREE.MeshStandardMaterial({ color: cargoHex, roughness: 0.92, metalness: 0.0 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#1b2633', roughness: 0.55, metalness: 0.08 });
  const dark = new THREE.MeshStandardMaterial({ color: '#1a1c20', roughness: 0.94 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.45, 7.6), dark);
  chassis.position.set(0, 0.66, 0);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.38, 2.25, 2.2), cabMat);
  cab.position.set(0, 1.95, 2.65);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.82, 0.08), glassMat);
  windshield.position.set(0, 2.28, 3.76);

  const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.46, 2.55, 5.25), cargoMat);
  cargo.position.set(0, 2.15, -1.15);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.22, 2.24), amberMat);
  stripe.position.set(0, 1.48, 2.65);

  for (const x of [-0.85, 0, 0.85]) {
    const marker = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.14), amberMat);
    marker.position.set(x, 3.16, 3.68);
    g.add(marker);
  }

  const wGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.32, 10);
  wGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [
    [-1.18, 2.6], [1.18, 2.6],
    [-1.18, -1.0], [1.18, -1.0],
    [-1.18, -2.5], [1.18, -2.5]
  ]) {
    const w = new THREE.Mesh(wGeo, dark);
    w.position.set(wx, 0.46, wz);
    g.add(w);
  }

  const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.08), headlightMat);
  hlL.position.set(-0.78, 1.08, 3.76);
  const hlR = hlL.clone();
  hlR.position.x = 0.78;

  const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.08), taillightMat);
  tlL.position.set(-0.78, 0.96, -3.82);
  const tlR = tlL.clone();
  tlR.position.x = 0.78;

  g.add(chassis, cab, windshield, cargo, stripe, hlL, hlR, tlL, tlR);
  return g;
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
    // 6-lane divided highway & Sahyadri tunnel: trucks take outer slow lane, cars spread across fast/mid lanes!
    return isTruck ? -8.9 : -(3.4 + laneBias * 3.8);
  }
  if (edge.width <= 12) {
    // Cozy narrow Lonavala village lane (10.5m wide): keep cleanly inside left half of lane!
    return isTruck ? -2.6 : -(2.2 + laneBias * 0.6);
  }
  if (edge.width >= 17) {
    return isTruck ? -5.5 : -(3.3 + laneBias * 2.1);
  }
  return -LANE_OFFSET * (isTruck ? 0.84 : 0.76);
}

// Evaluate a C1-continuous 2D Cubic Hermite segment between (p0, t0) and (p1, t1)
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

// Convert ordered 3D polyline points into an arc-length-parameterized smooth spline path with ground heights & unit tangents!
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

  // Smooth tangents along the path with exact boundary tangents so entry & exit have ZERO heading snap!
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
// Returns { overlap, nx, nz } pushing box A cleanly out of box B, or null if geometries do not touch.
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

    this.headlightMat = new THREE.MeshBasicMaterial({ color: '#fff3d4' });
    this.amberMat = new THREE.MeshBasicMaterial({ color: '#ffae38' });
    this.tailNormalColor = new THREE.Color('#e62235');
    this.tailBrakeColor = new THREE.Color('#ff4a56');

    this.vehicles = [];
    this.profile = null;
    this.headlightsOn = true;
  }

  clear() {
    while (this.group.children.length > 0) {
      const child = this.group.children[0];
      this.group.remove(child);
      child.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (
          obj.material &&
          obj.material !== this.headlightMat &&
          obj.material !== this.amberMat
        ) {
          obj.material.dispose();
        }
      });
    }
    this.vehicles = [];
  }

  populate(map, timingId, destinationId) {
    this.clear();
    this.profile = computeTrafficProfile(timingId, destinationId);

    // Spread traffic across car-allowed Pune roads, Parvati Hill access, 3 expressways, tunnel & Lonavala!
    // Old City narrow Peth streets (oldCityRestricted) block private cars/trucks — City Buses only!
    const count = Math.round(this.profile.vehicleCount * 1.9);
    const edges = map.edges.filter((e) => !e.oldCityRestricted && e.allowPrivateCars !== false);
    if (!edges.length) return;

    for (let i = 0; i < count; i++) {
      const edge = edges[i % edges.length];
      const forward = Math.random() < 0.5;
      const isTruck = Math.random() < this.profile.truckShare;
      const laneBias = Math.random();
      const laneOffset = computeLaneOffset(edge, isTruck, laneBias);

      // Keep clear of junction approaches on spawn and avoid overlapping existing vehicles
      const marginU = Math.min(0.32, 34 / Math.max(50, edge.length));
      let u = marginU + Math.random() * Math.max(0.08, 1 - marginU * 2);
      for (let attempt = 0; attempt < 6; attempt++) {
        const candU = marginU + Math.random() * Math.max(0.08, 1 - marginU * 2);
        const tooClose = this.vehicles.some(
          (o) =>
            o.edge === edge &&
            o.forward === forward &&
            Math.abs(o.u - candU) * edge.length < 24
        );
        if (!tooClose) {
          u = candU;
          break;
        }
      }

      const taillightMat = new THREE.MeshBasicMaterial({ color: this.tailNormalColor.clone() });
      const mesh = isTruck
        ? createTruckMesh(
            TRUCK_CAB_COLORS[i % TRUCK_CAB_COLORS.length],
            TRUCK_CARGO_COLORS[i % TRUCK_CARGO_COLORS.length],
            this.headlightMat,
            taillightMat,
            this.amberMat
          )
        : createCarMesh(
            CAR_COLORS[i % CAR_COLORS.length],
            this.headlightMat,
            taillightMat
          );

      const baseSpeed = isTruck ? 8.2 + Math.random() * 3.0 : 11.2 + Math.random() * 5.2;

      // Exact visual mesh half-extents (matches createCarMesh & createTruckMesh geometry!)
      const halfW = isTruck ? 1.23 : 0.91;
      const halfL = isTruck ? 3.8 : 2.08;
      const v = {
        mesh,
        taillightMat,
        isTruck,
        laneBias,
        edge,
        forward,
        u,
        baseSpeed,
        speed: baseSpeed,
        laneOffset,
        plannedNext: null, // { link, turnAngle, cornerSpeed, isRoundabout, isUTurn }
        transition: null, // { path, dist, maxSpeed, nextEdge, nextForward, nextU, nextLaneOffset, rbId, isRoundabout }
        isBraking: false,
        stuckTimer: 0,
        pos: new THREE.Vector3(),
        fwd: new THREE.Vector3(0, 0, -1),
        quatInit: false,
        halfW,
        halfL,
        boundR: Math.hypot(halfW, halfL)
      };
      this._placeVehicle(v, 0);
      this.group.add(mesh);
      this.vehicles.push(v);
    }

    this.applyTiming(timingId);
  }

  applyTiming(timingId) {
    const { headlightsOn: on } = getCityLightDistribution(timingId);
    this.headlightsOn = on;
    this.headlightMat.color.set(on ? '#fff3cf' : '#c2c5cb');
    this.amberMat.color.set(on ? '#ffb545' : '#c78a32');
    this.tailNormalColor.set(on ? '#d92234' : '#85202b');
    this.tailBrakeColor.set(on ? '#ff555c' : '#ff2e38');
    for (const v of this.vehicles) {
      v.taillightMat.color.copy(v.isBraking ? this.tailBrakeColor : this.tailNormalColor);
    }
  }

  _applyTransform(v, pos, fwd, dt) {
    v.pos.copy(pos);
    v.fwd.copy(fwd).normalize();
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
      // Smooth angular tracking eliminates any micro-jitter while keeping tires locked onto spline
      const alpha = 1 - Math.exp(-15.0 * dt);
      v.mesh.quaternion.slerp(targetQ, alpha);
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

  // Decide the vehicle's upcoming route & target corner speed ~52m BEFORE reaching a junction!
  _planNextJunction(v, map) {
    const arrivedNodeId = v.forward ? v.edge.to : v.edge.from;
    const prevNodeId = v.forward ? v.edge.from : v.edge.to;
    const links = (map.adjacency[arrivedNodeId] || []).filter(
      (l) => !l.edge.oldCityRestricted && l.edge.allowPrivateCars !== false
    );
    const candidates = links.filter((l) => l.to !== prevNodeId);
    const rb = map.roundaboutById?.[arrivedNodeId] || null;

    // Incoming travel direction near node end
    const endFrame = sampleEdgeAt(v.edge, 0.96, v.forward);
    const inDir = new THREE.Vector3(endFrame.tan.x, 0, endFrame.tan.z).normalize();

    let chosen = null;
    let isUTurn = false;

    if (candidates.length > 0) {
      // Natural driver routing weights: go straight or take smooth turns more often than acute hairpins!
      const weights = candidates.map((l) => {
        const outFrame = sampleEdgeAt(l.edge, 0.04, l.forward);
        const outDir = new THREE.Vector3(outFrame.tan.x, 0, outFrame.tan.z).normalize();
        const dot = inDir.x * outDir.x + inDir.z * outDir.z;
        if (dot > 0.72) return 1.85; // Straight ahead
        if (dot > -0.25) return 1.25; // Left / Right turn
        return 0.55; // Acute turn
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
      // Dead-end landmark (e.g. Sahyadri Waterfall plaza): execute a calm smooth U-turn loop!
      chosen = links[0];
      isUTurn = true;
    }

    if (!chosen) return null;

    const outFrame = sampleEdgeAt(chosen.edge, 0.04, chosen.forward);
    const outDir = new THREE.Vector3(outFrame.tan.x, 0, outFrame.tan.z).normalize();
    const dot = Math.max(-1, Math.min(1, inDir.x * outDir.x + inDir.z * outDir.z));
    const turnAngle = isUTurn ? Math.PI : Math.acos(dot);

    // Realistic corner / roundabout speeds (m/s):
    // - Roundabout: cars ~5.2–6.5 m/s (19–23 km/h), trucks ~4.0–5.0 m/s (14–18 km/h)
    // - Sharp 90° turn: cars ~5.0–6.2 m/s, trucks ~3.8–4.8 m/s
    // - Gentle bend: ~65–80% cruise speed
    // - Straight non-roundabout crossing: ~88% cruise speed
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

    return {
      nodeId: arrivedNodeId,
      link: chosen,
      rb,
      turnAngle,
      cornerSpeed,
      isUTurn,
      triggerDist
    };
  }

  // Build C1-continuous smooth spline through a roundabout, turn, straight junction, or dead-end U-turn!
  _enterJunctionTransition(v, map, plan) {
    const chosen = plan.link;
    const nextEdge = chosen.edge;
    const nextForward = chosen.forward;
    const nextLaneOffset = computeLaneOffset(nextEdge, v.isTruck, v.laneBias);

    // Exact current position & tangent (0.00 m jump, 0.0 deg heading snap!)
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
      // === INDIAN ROUNDABOUT (CHAURAHA): Smooth Entry Merge -> Clockwise Circulatory Ring -> Smooth Exit Merge ===
      const rb = plan.rb;
      const ringR = v.isTruck ? 13.8 : 11.4;
      const entryAngle = Math.atan2(P0.z - rb.z, P0.x - rb.x);
      const exitAngle = Math.atan2(Pn.z - rb.z, Pn.x - rb.x);

      // Clockwise sweep in XZ (+X East, +Z South): increasing angle moves clockwise keeping island on RIGHT!
      let sweep = ((exitAngle - entryAngle) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      if (sweep < 0.2) sweep += Math.PI * 2;

      const ringPoint = (ang) =>
        new THREE.Vector3(rb.x + Math.cos(ang) * ringR, rb.y + 0.06, rb.z + Math.sin(ang) * ringR);
      const ringTan = (ang) => new THREE.Vector3(-Math.sin(ang), 0, Math.cos(ang)).normalize();

      if (sweep < 0.85) {
        // Gentle immediate left turn around the outer perimeter of the roundabout without looping 360°!
        const midAng = entryAngle + sweep * 0.5;
        const pMid = ringPoint(midAng);
        const tMid = ringTan(midAng);
        appendHermiteSegment(rawPoints, P0, T0, pMid, tMid, 8, 0.48);
        appendHermiteSegment(rawPoints, pMid, tMid, Pn, Tn, 8, 0.48);
      } else {
        const leadAngle = Math.min(0.36, sweep * 0.28);
        const thetaIn = entryAngle + leadAngle;
        const thetaOut = entryAngle + sweep - leadAngle;

        const pIn = ringPoint(thetaIn);
        const tIn = ringTan(thetaIn);
        const pOut = ringPoint(thetaOut);
        const tOut = ringTan(thetaOut);

        // 1. Smooth entry merge from approach road into clockwise circulatory lane
        appendHermiteSegment(rawPoints, P0, T0, pIn, tIn, 9, 0.48);

        // 2. Smooth circulatory arc around the chauraha island
        const arcSpan = Math.max(0, thetaOut - thetaIn);
        if (arcSpan > 0.05) {
          const arcSteps = Math.max(3, Math.ceil((arcSpan * ringR) / 2.2));
          for (let k = 1; k <= arcSteps; k++) {
            const ang = thetaIn + (arcSpan * k) / arcSteps;
            rawPoints.push(ringPoint(ang));
          }
        }

        // 3. Smooth exit merge peeling off circulatory lane straight into outgoing left-hand lane
        appendHermiteSegment(rawPoints, pOut, tOut, Pn, Tn, 9, 0.48);
      }
    } else if (plan.isUTurn || plan.turnAngle > 2.45) {
      // === DEAD-END PLAZA U-TURN (e.g. Sahyadri Waterfall): True 8m-radius semicircular turnaround ===
      const node = map.nodes[plan.nodeId];
      const rightIn = new THREE.Vector3(-T0.z, 0, T0.x).normalize();
      const rLoop = 8.0;
      const cx = node.x + rightIn.x * 1.5;
      const cz = node.z + rightIn.z * 1.5;

      const pStart = new THREE.Vector3(cx - rightIn.x * rLoop, node.y + 0.06, cz - rightIn.z * rLoop);
      const pTop = new THREE.Vector3(cx + T0.x * rLoop, node.y + 0.06, cz + T0.z * rLoop);
      const pEnd = new THREE.Vector3(cx + rightIn.x * rLoop, node.y + 0.06, cz + rightIn.z * rLoop);

      // 1. Gentle lead-in to wide side of turnaround circle
      appendHermiteSegment(rawPoints, P0, T0, pStart, T0, 6, 0.45);
      // 2. Smooth 180° semicircular sweep around the landmark plaza
      const semiSteps = 14;
      for (let k = 1; k <= semiSteps; k++) {
        const a = (k / semiSteps) * Math.PI; // 0 = -rightIn, PI/2 = +T0, PI = +rightIn
        const sx = cx + (-Math.cos(a) * rightIn.x + Math.sin(a) * T0.x) * rLoop;
        const sz = cz + (-Math.cos(a) * rightIn.z + Math.sin(a) * T0.z) * rLoop;
        rawPoints.push(new THREE.Vector3(sx, node.y + 0.06, sz));
      }
      // 3. Smooth merge straight into return left-hand lane
      appendHermiteSegment(rawPoints, pEnd, Tn, Pn, Tn, 6, 0.45);
    } else {
      // === STANDARD INTERSECTION / SHARP CORNER / STRAIGHT CROSSING: Smooth C1 Hermite Arc ===
      const chord = Math.hypot(Pn.x - P0.x, Pn.z - P0.z);
      const steps = Math.max(8, Math.ceil(chord / 2.2));
      // 0.55 closely matches a true quarter-circle steering curve for 90° turns and stays straight for 0° crossings!
      const handleScale = plan.turnAngle > 0.75 ? 0.55 : 0.45;
      appendHermiteSegment(rawPoints, P0, T0, Pn, Tn, steps, handleScale);
    }

    const path = finalizeSplinePath(rawPoints, entryFrame.tan, exitFrame.tan, map);

    v.transition = {
      path,
      dist: 0,
      maxSpeed: plan.cornerSpeed,
      isRoundabout: Boolean(plan.rb),
      rbId: plan.rb ? plan.rb.id : null,
      nextEdge,
      nextForward,
      nextU: exitU,
      nextLaneOffset
    };
    v.plannedNext = null;
  }

  update(dt, map, player) {
    const vehicles = this.vehicles;
    const count = vehicles.length;

    for (let i = 0; i < count; i++) {
      const v = vehicles[i];

      // 1. Determine base desired speed from road / highway / tunnel / Lonavala village lane!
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
        // Hold smooth corner speed through entry & apex; gradually accelerate out on the final 30% of the exit merge!
        if (progress > 0.72) {
          const exitT = (progress - 0.72) / 0.28;
          targetSpeed = tr.maxSpeed + (exitCruise - tr.maxSpeed) * exitT;
        } else {
          targetSpeed = tr.maxSpeed;
        }
      } else {
        distToNode = (1 - v.u) * v.edge.length;

        // Plan upcoming junction ~68m ahead (extra runway on fast highways!) so vehicles brake smoothly BEFORE turns!
        const planLookahead = isOnHighway ? 78 : 58;
        if (!v.plannedNext && distToNode < planLookahead) {
          v.plannedNext = this._planNextJunction(v, map);
        }

        if (v.plannedNext) {
          const plan = v.plannedNext;
          const brakeStart = plan.triggerDist + (isOnHighway ? 52.0 : 34.0);
          if (distToNode < brakeStart) {
            const brakeT = Math.max(
              0,
              Math.min(1, (brakeStart - distToNode) / Math.max(8, brakeStart - plan.triggerDist))
            );
            const smoothT = brakeT * brakeT * (3 - 2 * brakeT);
            targetSpeed = Math.min(
              targetSpeed,
              roadCruiseSpeed + (plan.cornerSpeed - roadCruiseSpeed) * smoothT
            );
          }
          if (plan.rb && distToNode < plan.triggerDist + 16) {
            approachingRb = plan.rb;
          }
        }
      }

      // 2. Unified 3D Spatial Following Gap + Roundabout Right-of-Way Yielding!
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

        // Lateral distance from our forward centerline
        const latDist = Math.abs(-dirX * v.fwd.z + dirZ * v.fwd.x) * d;

        // Case A: Vehicle directly ahead moving in a compatible direction (road, turn, OR inside roundabout!)
        if (aheadDot > 0.62 && headingDot > 0.2 && latDist < v.halfW + o.halfW + 1.05) {
          const minGap = v.halfL + o.halfL + 4.2;
          if (d < minGap + 12) {
            const ratio = Math.max(0, (d - minGap) / 12);
            const safeSpeed = d <= minGap ? 0 : o.speed * 0.92 + (targetSpeed - o.speed * 0.92) * ratio;
            targetSpeed = Math.min(targetSpeed, Math.max(0, safeSpeed));
          }
        }

        // Case B: Approaching a roundabout while another vehicle is already circulating right across our entry!
        if (
          approachingRb &&
          o.transition?.isRoundabout &&
          o.transition.rbId === approachingRb.id &&
          d < 21 &&
          aheadDot > 0.15
        ) {
          // Yield smoothly to traffic already inside the chauraha!
          const yieldFactor = Math.max(0, (d - 9.5) / 11.5);
          targetSpeed = Math.min(targetSpeed, 2.2 * yieldFactor);
        }
      }

      // 3. Yield politely if player car is directly ahead of this AI vehicle
      const pdx = player.pos.x - v.pos.x;
      const pdz = player.pos.z - v.pos.z;
      const pdSq = pdx * pdx + pdz * pdz;
      if (pdSq < 22 * 22 && pdSq > 0.04) {
        const pd = Math.sqrt(pdSq);
        const aheadDot = (pdx * v.fwd.x + pdz * v.fwd.z) / pd;
        const latDist = Math.abs(-pdx * v.fwd.z + pdz * v.fwd.x) / pd * pd;
        if (aheadDot > 0.72 && latDist < v.halfW + 1.45) {
          const minPlayerGap = v.halfL + 4.8;
          if (pd <= minPlayerGap) {
            targetSpeed = 0;
          } else {
            const ratio = Math.max(0, (pd - minPlayerGap) / 13);
            targetSpeed = Math.min(targetSpeed, Math.abs(player.speed) * 0.8 + ratio * 6);
          }
        }
      }

      // Anti-deadlock gently frees vehicles already inside a junction if paused > 2.8s
      if (targetSpeed < 0.6 && v.transition) {
        v.stuckTimer += dt;
        if (v.stuckTimer > 2.8) {
          targetSpeed = Math.max(targetSpeed, 2.8);
        }
      } else {
        v.stuckTimer = 0;
      }

      // 4. Realistic asymmetric acceleration vs braking physics + live brake lights!
      const braking = targetSpeed < v.speed - 0.55;
      if (braking) {
        // Smooth, firm braking deceleration (~5.2 m/s^2 cars, ~3.8 m/s^2 trucks)
        const decelRate = v.isTruck ? 3.8 : 5.2;
        v.speed = Math.max(targetSpeed, v.speed - decelRate * dt);
      } else {
        // Smooth, progressive throttle acceleration (~2.6 m/s^2 cars, ~1.7 m/s^2 trucks)
        const accelRate = v.isTruck ? 1.7 : 2.6;
        v.speed = Math.min(targetSpeed, v.speed + accelRate * dt);
      }
      v.speed = Math.max(0, v.speed);

      const showBrakeLight = braking || (v.speed < 1.2 && targetSpeed < 1.2);
      if (showBrakeLight !== v.isBraking) {
        v.isBraking = showBrakeLight;
        v.taillightMat.color.copy(showBrakeLight ? this.tailBrakeColor : this.tailNormalColor);
      }

      // 5. Advance seamlessly along active junction spline OR road edge (carrying over exact overshoot distance!)
      let stepMeters = v.speed * dt;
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
        if (!v.plannedNext && remMeters < 58) {
          v.plannedNext = this._planNextJunction(v, map);
        }
        const plan = v.plannedNext;
        if (plan && remMeters <= plan.triggerDist) {
          // Carry exact sub-frame overshoot into spline distance so there is 0.00m jump or stall!
          const overshoot = Math.max(0, plan.triggerDist - remMeters);
          v.u = Math.max(0.05, Math.min(0.98, 1 - plan.triggerDist / Math.max(20, v.edge.length)));
          this._enterJunctionTransition(v, map, plan);
          if (v.transition) {
            v.transition.dist = Math.min(v.transition.path.totalLen * 0.5, overshoot);
          }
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

      // 6. Exact geometric OBB-vs-OBB SAT collision with player car (zero invisible side forcefield!)
      if (Math.abs(player.pos.y - v.pos.y) < 2.8) {
        const pFx = Math.sin(player.yaw);
        const pFz = Math.cos(player.yaw);
        const vHorizLen = Math.hypot(v.fwd.x, v.fwd.z) || 1;
        const hit = testObb2D(
          {
            x: player.pos.x,
            z: player.pos.z,
            fx: pFx,
            fz: pFz,
            halfW: 0.96, // Exact player car bumper half-width (1.92 / 2)
            halfL: 2.21, // Exact player car bumper half-length (4.42 / 2)
            boundR: 2.41
          },
          {
            x: v.pos.x,
            z: v.pos.z,
            fx: v.fwd.x / vHorizLen,
            fz: v.fwd.z / vHorizLen,
            halfW: v.halfW,
            halfL: v.halfL,
            boundR: v.boundR
          }
        );

        if (hit) {
          player.pos.x += hit.nx * hit.overlap;
          player.pos.z += hit.nz * hit.overlap;
          const velDotNormal = (pFx * hit.nx + pFz * hit.nz) * player.speed;
          if (velDotNormal < 0) {
            player.speed *= 0.65;
          }
          player.syncTransform();
        }
      }
    }
  }
}
