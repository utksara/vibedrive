// Open-World Graph Traffic System for Static Pune Road Network.
// Vehicles drive along interconnected road edges, smoothly turn onto new roads at intersections,
// and dynamically adjust density & car/truck mix based on BOTH Timing AND Destination.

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

function createCarMesh(colorHex, headlightMat, taillightMat) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.42, metalness: 0.22 });
  const glass = new THREE.MeshStandardMaterial({ color: '#1b2432', roughness: 0.2, metalness: 0.4 });
  const dark = new THREE.MeshStandardMaterial({ color: '#1d2026', roughness: 0.85 });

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
  const cabMat = new THREE.MeshStandardMaterial({ color: cabHex, roughness: 0.5, metalness: 0.15 });
  const cargoMat = new THREE.MeshStandardMaterial({ color: cargoHex, roughness: 0.88 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#1b2633', roughness: 0.25 });
  const dark = new THREE.MeshStandardMaterial({ color: '#1a1c20', roughness: 0.9 });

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
    this.taillightMat = new THREE.MeshBasicMaterial({ color: '#e62235' });
    this.amberMat = new THREE.MeshBasicMaterial({ color: '#ffae38' });

    this.vehicles = [];
    this.profile = null;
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
          obj.material !== this.taillightMat &&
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

    // Spread traffic naturally across all interconnected static Pune roads
    const count = Math.round(this.profile.vehicleCount * 1.45);
    const edges = map.edges;

    for (let i = 0; i < count; i++) {
      const edge = edges[i % edges.length];
      const forward = Math.random() < 0.5;
      const isTruck = Math.random() < this.profile.truckShare;
      const u = 0.12 + Math.random() * 0.76;

      const mesh = isTruck
        ? createTruckMesh(
            TRUCK_CAB_COLORS[i % TRUCK_CAB_COLORS.length],
            TRUCK_CARGO_COLORS[i % TRUCK_CARGO_COLORS.length],
            this.headlightMat,
            this.taillightMat,
            this.amberMat
          )
        : createCarMesh(
            CAR_COLORS[i % CAR_COLORS.length],
            this.headlightMat,
            this.taillightMat
          );

      const baseSpeed = isTruck ? 8.5 + Math.random() * 3.5 : 11.5 + Math.random() * 6.0;
      const laneOffset = -(edge.width >= 17 ? (isTruck ? 5.6 : 3.2 + Math.random() * 2.2) : LANE_OFFSET * 0.78);

      // Exact visual mesh half-extents (matches createCarMesh & createTruckMesh geometry!)
      const halfW = isTruck ? 1.23 : 0.91;
      const halfL = isTruck ? 3.8 : 2.08;
      const v = {
        mesh,
        isTruck,
        edge,
        forward,
        u,
        baseSpeed,
        speed: baseSpeed,
        laneOffset,
        pos: new THREE.Vector3(),
        fwd: new THREE.Vector3(0, 0, -1),
        halfW,
        halfL,
        boundR: Math.hypot(halfW, halfL)
      };
      this._placeVehicle(v);
      this.group.add(mesh);
      this.vehicles.push(v);
    }

    this.applyTiming(timingId);
  }

  applyTiming(timingId) {
    const { headlightsOn: on } = getCityLightDistribution(timingId);
    this.headlightMat.color.set(on ? '#fff3cf' : '#c2c5cb');
    this.taillightMat.color.set(on ? '#ff2a3c' : '#8f1f29');
    this.amberMat.color.set(on ? '#ffb545' : '#c78a32');
  }

  _placeVehicle(v) {
    const frame = sampleEdgeAt(v.edge, v.u, v.forward);
    v.pos.copy(frame.pos).addScaledVector(frame.right, v.laneOffset);
    v.pos.y += 0.06;
    v.fwd.copy(frame.tan);
    v.mesh.position.copy(v.pos);

    const up = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(up, v.fwd).normalize();
    const trueUp = new THREE.Vector3().crossVectors(v.fwd, right).normalize();
    const m = new THREE.Matrix4().makeBasis(right, trueUp, v.fwd);
    v.mesh.quaternion.setFromRotationMatrix(m);
  }

  _advanceToNextEdge(v, map) {
    const arrivedNodeId = v.forward ? v.edge.to : v.edge.from;
    const prevNodeId = v.forward ? v.edge.from : v.edge.to;
    const links = map.adjacency[arrivedNodeId] || [];
    const candidates = links.filter((l) => l.to !== prevNodeId);
    const chosen =
      candidates.length > 0
        ? candidates[Math.floor(Math.random() * candidates.length)]
        : links[0];

    if (chosen) {
      v.edge = chosen.edge;
      v.forward = chosen.forward;
      v.u = 0.02;
    } else {
      v.forward = !v.forward;
      v.u = 0.02;
    }
  }

  update(dt, map, player) {
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      let targetSpeed = v.baseSpeed;

      // Keep gap behind other traffic on same edge & direction
      for (let j = 0; j < this.vehicles.length; j++) {
        if (i === j) continue;
        const o = this.vehicles[j];
        if (o.edge === v.edge && o.forward === v.forward) {
          const distAhead = (o.u - v.u) * v.edge.length;
          if (distAhead > 0 && distAhead < 18) {
            targetSpeed = Math.min(targetSpeed, o.speed * Math.max(0.15, (distAhead - 7) / 11));
          }
        }
      }

      // Gently slow down if player car is directly ahead of this traffic vehicle
      const toPlayer = new THREE.Vector3().subVectors(player.pos, v.pos);
      const distPlayer = toPlayer.length();
      if (distPlayer < 20 && distPlayer > 0.1) {
        const aheadDot = toPlayer.dot(v.fwd) / distPlayer;
        if (aheadDot > 0.78) {
          targetSpeed = Math.min(targetSpeed, Math.max(0, Math.abs(player.speed) * 0.7));
        }
      }

      v.speed += (targetSpeed - v.speed) * Math.min(1, dt * 4.2);
      v.u += (v.speed * dt) / Math.max(20, v.edge.length);

      if (v.u >= 0.99) {
        this._advanceToNextEdge(v, map);
      }

      this._placeVehicle(v);

      // Exact geometric OBB-vs-OBB SAT collision with player car (zero invisible side forcefield!)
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
          // Damp only velocity component pushing into the vehicle; allow smooth side-grazing!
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
