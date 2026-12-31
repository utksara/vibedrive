// Maharashtra Public Bus System (PMPML City Buses & MSRTC Express Buses) — Backed by StaticLoader!
// - Renders sidewalk Bus Stop Shelters with bilingual Marathi/English signage & numeric route numbers
// - Runs optimized static City Bus routes (<= 1.5 km, numeric 1..N, allowed inside Old City narrow lanes!)
//   and Express Bus routes (stops >= 1.0 km apart, numeric 101..103, serving outskirts & Lonavala!)
// - Scaled 5-10 game-min frequency (~35-70s headway) with exact 5.0-second real-time stop dwell
// - Enter key boards / alights strictly within the 5-second stop window
// - Live 3D interior LED Next-Stop screen mounted above windshield inside every bus (ZERO announcements/notifications!)

import * as THREE from 'three';
import { getCityLightDistribution } from './config.js';
import { staticLoader } from './loaders/staticLoader.js';
import { testObb2D } from './traffic.js';

const DEV_FONT = '"Noto Sans Devanagari", "Nirmala UI", "Mangal", system-ui, sans-serif';
const UP_AXIS = new THREE.Vector3(0, 1, 0);

function createBusNumberTexture(routeNumber, isExpress) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#111418';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = isExpress ? '#ff7b3b' : '#ffb830';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 88);

  // Strictly numeric-only bus route number in bold amber/gold LED digits!
  ctx.fillStyle = isExpress ? '#ffd666' : '#ffbf38';
  ctx.font = '800 64px "JetBrains Mono", monospace, system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(routeNumber), 128, 52);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createInteriorNextStopDisplay() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const draw = ({ routeNumber, isExpress, nextStopName, nextStopMarathi, atStop }) => {
    ctx.fillStyle = '#0c1014';
    ctx.fillRect(0, 0, 512, 144);
    ctx.strokeStyle = isExpress ? '#d9534f' : '#e6a229';
    ctx.lineWidth = 5;
    ctx.strokeRect(5, 5, 502, 134);

    // Top status strip (strictly numeric bus number + visual stop indicator)
    ctx.fillStyle = isExpress ? '#8c1d28' : '#b8252e';
    ctx.fillRect(10, 10, 104, 42);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 30px monospace, system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(routeNumber), 62, 32);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffbe47';
    ctx.font = `700 21px ${DEV_FONT}`;
    ctx.fillText('NEXT STOP · पुढील थांबा', 128, 32);

    // Main LED next-stop name (English + Marathi) — strictly visual Next Stop only, ZERO arrival announcements!
    ctx.fillStyle = '#ffd966';
    ctx.font = `800 32px ${DEV_FONT}`;
    ctx.fillText((nextStopName || 'Pune').toUpperCase(), 18, 82, 476);

    if (nextStopMarathi) {
      ctx.fillStyle = '#f2e8cf';
      ctx.font = `700 26px ${DEV_FONT}`;
      ctx.fillText(nextStopMarathi, 18, 120, 476);
    }
    tex.needsUpdate = true;
  };

  return { canvas, ctx, tex, draw };
}

function createBusStopSignTexture(stop) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  const isExpressOnly = stop.kind === 'express';

  ctx.fillStyle = isExpressOnly ? '#6b1622' : '#143356';
  ctx.fillRect(0, 0, 512, 192);
  ctx.fillStyle = isExpressOnly ? '#d49a3a' : '#d62839';
  ctx.fillRect(0, 0, 512, 42);

  ctx.strokeStyle = '#f2e8d0';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 184);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 22px ${DEV_FONT}`;
  ctx.fillText(
    isExpressOnly ? 'MSRTC EXPRESS STOP · एसटी बस थांबा' : 'PMPML BUS STOP · बस थांबा',
    256,
    29
  );

  ctx.fillStyle = '#ffebaa';
  ctx.font = `700 32px ${DEV_FONT}`;
  ctx.fillText(stop.marathiName || stop.name, 256, 86, 480);

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 24px ${DEV_FONT}`;
  ctx.fillText((stop.name || '').toUpperCase(), 256, 126, 480);

  // Numeric-only bus route numbers served at this stop!
  const nums = (stop.routeNumbers || []).join(' · ');
  ctx.fillStyle = '#7ce8ff';
  ctx.font = '800 24px monospace, system-ui';
  ctx.fillText(nums ? `BUS: ${nums}` : 'BUS STOP', 256, 166, 480);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Authentic Maharashtra Public Bus 3D Mesh (PMPML Red-White City Bus OR MSRTC Maroon-Cream Express Coach)
// Includes full walkable/viewable passenger cabin interior, panoramic windows, animated curb-side door & LED Next-Stop board!
function createMaharashtraBusMesh(routeNumber, isExpress, sharedMats) {
  const g = new THREE.Group();
  const len = isExpress ? 11.4 : 10.2;
  const w = 2.48;
  const h = isExpress ? 3.22 : 3.08;
  const halfL = len * 0.5;
  const halfW = w * 0.5;

  // Classic Maharashtra livery colors:
  // City (PMPML): Vibrant Pune Crimson Red lower body + Ivory-White upper band + Saffron-Gold stripe
  // Express (MSRTC Lal Pari): Heritage Deep Maroon-Red + Warm Cream upper + Gold highway belt
  const primaryHex = isExpress ? '#8e1b26' : '#c92331';
  const upperHex = isExpress ? '#f2e8d4' : '#f4f2ec';
  const stripeHex = isExpress ? '#d9a432' : '#f2b82e';

  const bodyMat = new THREE.MeshStandardMaterial({ color: primaryHex, roughness: 0.58, metalness: 0.08 });
  const upperMat = new THREE.MeshStandardMaterial({ color: upperHex, roughness: 0.62, metalness: 0.04 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: stripeHex, roughness: 0.52, metalness: 0.1 });
  const interiorWallMat = new THREE.MeshStandardMaterial({ color: '#d8d4c8', roughness: 0.88, side: THREE.DoubleSide });
  const floorMat = new THREE.MeshStandardMaterial({ color: '#3b4048', roughness: 0.92 });
  const seatMat = new THREE.MeshStandardMaterial({ color: isExpress ? '#7a2530' : '#1f538c', roughness: 0.82 });
  const poleMat = new THREE.MeshStandardMaterial({ color: '#cfd6de', roughness: 0.35, metalness: 0.65 });
  const dashMat = new THREE.MeshStandardMaterial({ color: '#242932', roughness: 0.86 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1b1e24', roughness: 0.92 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#9ec5d8',
    transparent: true,
    opacity: 0.22,
    roughness: 0.14,
    metalness: 0.25,
    side: THREE.DoubleSide,
    depthWrite: false
  });

  // 1. Undercarriage & Interior Passenger Floor (y = 0.64m)
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, 0.28, len - 0.2), darkMat);
  chassis.position.set(0, 0.5, 0);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(w - 0.16, 0.08, len - 0.24), floorMat);
  floor.position.set(0, 0.68, 0);

  // 2. Lower Body Skirt Walls (y = 0.64..1.52m) — leaving open doorway on LEFT (-X? Wait: in local +Z forward, LEFT is +X!)
  // NOTE: Forward = +Z, Up = +Y -> Right = (-1, 0, 0) in Three.js lookAt? Let's check!
  // If fwd = (sin yaw, 0, cos yaw) -> local +Z is forward!
  // Then local +X = (cos yaw, 0, -sin yaw) = LEFT of bus (curb side in Indian left-hand traffic)!
  const lowerRight = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.92, len), bodyMat);
  lowerRight.position.set(-halfW + 0.05, 1.1, 0);
  const stripeRight = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, len + 0.02), stripeMat);
  stripeRight.position.set(-halfW + 0.05, 1.44, 0);

  // Left (curb) side lower wall split around the 1.25m wide front-left passenger door (z = halfL - 2.2..halfL - 0.95)
  const doorZCenter = halfL - 1.6;
  const doorW = 1.26;
  const rearLeftLen = (doorZCenter - doorW * 0.5) - (-halfL);
  const frontLeftLen = halfL - (doorZCenter + doorW * 0.5);
  const lowerLeftRear = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.92, rearLeftLen), bodyMat);
  lowerLeftRear.position.set(halfW - 0.05, 1.1, -halfL + rearLeftLen * 0.5);
  const lowerLeftFront = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.92, frontLeftLen), bodyMat);
  lowerLeftFront.position.set(halfW - 0.05, 1.1, halfL - frontLeftLen * 0.5);
  const stripeLeftRear = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, rearLeftLen), stripeMat);
  stripeLeftRear.position.set(halfW - 0.05, 1.44, -halfL + rearLeftLen * 0.5);

  // Animated Pneumatic Folding Curb-Side Door (slides cleanly open during 5-second stop!)
  const doorPivot = new THREE.Group();
  doorPivot.position.set(halfW - 0.04, 1.64, doorZCenter);
  const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.98, doorW - 0.06), upperMat);
  const doorWindow = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.92, doorW - 0.24), glassMat);
  doorWindow.position.y = 0.28;
  const doorLower = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.82, doorW - 0.08), bodyMat);
  doorLower.position.y = -0.58;
  doorPivot.add(doorPanel, doorWindow, doorLower);

  // 3. Front & Rear Panels (with open front panoramic windshield so passenger sees clearly ahead!)
  const frontLower = new THREE.Mesh(new THREE.BoxGeometry(w, 0.98, 0.14), bodyMat);
  frontLower.position.set(0, 1.12, halfL - 0.07);
  const frontStripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.16, 0.16), stripeMat);
  frontStripe.position.set(0, 1.46, halfL - 0.07);
  const frontHeader = new THREE.Mesh(new THREE.BoxGeometry(w, 0.46, 0.18), upperMat);
  frontHeader.position.set(0, h - 0.24, halfL - 0.09);
  const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.26, h - 1.92), glassMat);
  frontGlass.position.set(0, 1.6 + (h - 1.92) * 0.5, halfL - 0.02);

  const rearLower = new THREE.Mesh(new THREE.BoxGeometry(w, 1.12, 0.14), bodyMat);
  rearLower.position.set(0, 1.18, -halfL + 0.07);
  const rearUpper = new THREE.Mesh(new THREE.BoxGeometry(w, 0.44, 0.14), upperMat);
  rearUpper.position.set(0, h - 0.24, -halfL + 0.07);
  const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.34, h - 2.08), glassMat);
  rearGlass.position.set(0, 1.72 + (h - 2.08) * 0.5, -halfL + 0.03);

  // 4. Roof + Side Window Pillars + Panoramic Glass Side Windows!
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, len), upperMat);
  roof.position.set(0, h, 0);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.2, len - 0.3), interiorWallMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, h - 0.09, 0);
  const acPod = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.24, isExpress ? 3.8 : 2.6), upperMat);
  acPod.position.set(0, h + 0.16, -0.4);

  const upperBeamR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, len), upperMat);
  upperBeamR.position.set(-halfW + 0.05, h - 0.18, 0);
  const upperBeamL = upperBeamR.clone();
  upperBeamL.position.x = halfW - 0.05;

  // Vertical window mullions along both sides
  const winH = h - 1.82;
  const winY = 1.56 + winH * 0.5;
  const pillarGeo = new THREE.BoxGeometry(0.1, winH, 0.12);
  for (let pz = -halfL + 0.15; pz <= halfL - 0.15; pz += 1.65) {
    const pR = new THREE.Mesh(pillarGeo, upperMat);
    pR.position.set(-halfW + 0.05, winY, pz);
    g.add(pR);
    if (Math.abs(pz - doorZCenter) > doorW * 0.45) {
      const pL = new THREE.Mesh(pillarGeo, upperMat);
      pL.position.set(halfW - 0.05, winY, pz);
      g.add(pL);
    }
  }
  // Transparent glass panes along both sides (open view out of the bus!)
  const sideGlassR = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.4, winH - 0.08), glassMat);
  sideGlassR.position.set(-halfW + 0.04, winY, 0);
  sideGlassR.rotation.y = -Math.PI / 2;
  const sideGlassL = new THREE.Mesh(new THREE.PlaneGeometry(rearLeftLen - 0.2, winH - 0.08), glassMat);
  sideGlassL.position.set(halfW - 0.04, winY, -halfL + rearLeftLen * 0.5);
  sideGlassL.rotation.y = Math.PI / 2;

  // 5. Exterior Numeric-Only LED Route Number Boards (Front & Rear!)
  const numTex = createBusNumberTexture(routeNumber, isExpress);
  const numMat = new THREE.MeshBasicMaterial({ map: numTex });
  const frontNumBoard = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.36), numMat);
  frontNumBoard.position.set(0, h - 0.24, halfL + 0.02);
  const rearNumBoard = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.32), numMat);
  rearNumBoard.position.set(0, h - 0.24, -halfL - 0.02);
  rearNumBoard.rotation.y = Math.PI;

  // 6. INTERIOR PASSENGER CABIN (Seats, Grab Poles, Driver Dash, Soft Strip Lights & Live Next-Stop LED Screen!)
  const dash = new THREE.Mesh(new THREE.BoxGeometry(w - 0.35, 0.72, 0.65), dashMat);
  dash.position.set(0, 1.06, halfL - 0.55);
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.03, 6, 14), darkMat);
  wheelRim.position.set(-0.62, 1.48, halfL - 0.92);
  wheelRim.rotation.x = 0.55;

  // Passenger rows (2-seat benches on right, 1-2 seat benches on left, clear central aisle!)
  const seatBaseGeo = new THREE.BoxGeometry(0.76, 0.12, 0.48);
  const seatBackGeo = new THREE.BoxGeometry(0.76, 0.58, 0.1);
  const grabGeo = new THREE.CylinderGeometry(0.022, 0.022, h - 0.82, 6);
  for (let sz = -halfL + 1.05; sz <= halfL - 2.6; sz += 1.08) {
    for (const sx of [-0.74, 0.74]) {
      const sb = new THREE.Mesh(seatBaseGeo, seatMat);
      sb.position.set(sx, 1.08, sz);
      const bk = new THREE.Mesh(seatBackGeo, seatMat);
      bk.position.set(sx, 1.42, sz - 0.22);
      g.add(sb, bk);
    }
    // Keep front passenger sightline to the overhead LED Next-Stop screen 100% unobstructed!
    if (Math.round(sz) % 2 === 0 && sz < 0.2) {
      const pole = new THREE.Mesh(grabGeo, poleMat);
      pole.position.set(-0.32, 0.68 + (h - 0.82) * 0.5, sz);
      g.add(pole);
    }
  }
  const cabinStrip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, len - 2.2), sharedMats.cabinLightMat);
  cabinStrip.position.set(0, h - 0.12, -0.3);

  // LIVE INTERIOR NEXT-STOP LED DISPLAY BOARD (visible clearly above the front windshield inside the bus!)
  const interiorDisplay = createInteriorNextStopDisplay();
  const displayHousing = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.52, 0.1), dashMat);
  displayHousing.position.set(0, h - 0.42, halfL - 0.42);
  const displayFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.66, 0.45),
    new THREE.MeshBasicMaterial({ map: interiorDisplay.tex })
  );
  // Face backward (-Z) directly toward passengers seated inside the bus!
  displayFace.position.set(0, h - 0.42, halfL - 0.48);
  displayFace.rotation.y = Math.PI;

  // 7. Wheels, Headlights & Taillights/Brake Lights
  const wGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.3, 12);
  wGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [
    [-halfW + 0.08, halfL - 1.9], [halfW - 0.08, halfL - 1.9],
    [-halfW + 0.08, -halfL + 2.2], [halfW - 0.08, -halfL + 2.2]
  ]) {
    const wh = new THREE.Mesh(wGeo, darkMat);
    wh.position.set(wx, 0.48, wz);
    g.add(wh);
  }

  const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.08), sharedMats.headlightMat);
  hlL.position.set(-0.78, 0.88, halfL + 0.01);
  const hlR = hlL.clone();
  hlR.position.x = 0.78;

  const taillightMat = new THREE.MeshBasicMaterial({ color: '#8f1a24' });
  const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.2, 0.08), taillightMat);
  tlL.position.set(-0.82, 0.94, -halfL - 0.01);
  const tlR = tlL.clone();
  tlR.position.x = 0.82;

  g.add(
    chassis, floor, lowerRight, stripeRight, lowerLeftRear, lowerLeftFront, stripeLeftRear,
    doorPivot, frontLower, frontStripe, frontHeader, frontGlass, rearLower, rearUpper, rearGlass,
    roof, ceiling, acPod, upperBeamR, upperBeamL, sideGlassR, sideGlassL,
    frontNumBoard, rearNumBoard, dash, wheelRim, cabinStrip, displayHousing, displayFace,
    hlL, hlR, tlL, tlR
  );

  return {
    group: g,
    doorPivot,
    doorClosedZ: doorZCenter,
    doorOpenZ: doorZCenter - 1.02,
    interiorDisplay,
    taillightMat,
    halfW: halfW + 0.04,
    halfL: halfL + 0.04,
    boundR: Math.hypot(halfW, halfL),
    height: h
  };
}

// Build a continuous bidirectional arc-length loop polyline for a bus route + exact stop distances along the loop!
function buildBidirectionalRouteLoop(route, map, stopByNodeId) {
  const stopNodeSet = new Set(route.stopNodeIds || route.nodeIds);
  const rawPts = [];
  const stopEvents = []; // { s, stopId, name, marathiName }
  let totalLen = 0;

  const appendLeg = (nodeSeq, isReturn) => {
    for (let i = 0; i < nodeSeq.length - 1; i++) {
      const u = nodeSeq[i];
      const v = nodeSeq[i + 1];
      const link = (map.adjacency[u] || []).find((l) => l.to === v);
      if (!link) continue;
      const edge = link.edge;
      const samples = link.forward ? edge.samples : [...edge.samples].reverse();
      // Left-hand Indian lane offset
      const laneOff = edge.width >= 22 ? -8.4 : edge.width <= 11.5 ? -2.55 : -4.6;

      // Record stop near the start of the leg (24m along outgoing edge, right alongside the sidewalk shelter!)
      if (stopNodeSet.has(u) && stopByNodeId.has(u)) {
        const st = stopByNodeId.get(u);
        const stopDist = totalLen + Math.min(edge.length * 0.25, 24);
        if (!stopEvents.length || Math.abs(stopEvents[stopEvents.length - 1].s - stopDist) > 65) {
          stopEvents.push({ s: stopDist, stop: st, nodeId: u, isReturn });
        }
      }

      for (let k = 0; k < samples.length; k++) {
        if (rawPts.length > 0 && k === 0) continue;
        const sm = samples[k];
        const rVec = link.forward ? sm.right : sm.right.clone().negate();
        const px = sm.pos.x + rVec.x * laneOff;
        const pz = sm.pos.z + rVec.z * laneOff;
        const py = map.getDriveSurfaceHeight(px, pz) + 0.04;
        const p = new THREE.Vector3(px, py, pz);
        if (rawPts.length > 0) {
          const d = p.distanceTo(rawPts[rawPts.length - 1]);
          if (d < 0.3) continue;
          totalLen += d;
        }
        rawPts.push(p);
      }

      // If last node in this leg is a terminal stop, record stop right near end of edge
      if (i === nodeSeq.length - 2 && stopNodeSet.has(v) && stopByNodeId.has(v)) {
        const st = stopByNodeId.get(v);
        const stopDist = Math.max(0, totalLen - 18);
        if (!stopEvents.length || Math.abs(stopEvents[stopEvents.length - 1].s - stopDist) > 65) {
          stopEvents.push({ s: stopDist, stop: st, nodeId: v, isReturn });
        }
      }
    }
  };

  appendLeg(route.nodeIds, false);
  appendLeg([...route.nodeIds].reverse(), true);

  // Close loop cleanly back to start point
  if (rawPts.length >= 2) {
    const closeD = rawPts[0].distanceTo(rawPts[rawPts.length - 1]);
    if (closeD > 0.5) {
      totalLen += closeD;
      rawPts.push(rawPts[0].clone());
    }
  }

  // Compute cumulative arc length & smooth unit tangents
  const cum = [0];
  let acc = 0;
  for (let i = 1; i < rawPts.length; i++) {
    acc += rawPts[i].distanceTo(rawPts[i - 1]);
    cum.push(acc);
  }
  const n = rawPts.length;
  const tans = new Array(n);
  for (let i = 0; i < n; i++) {
    const prev = rawPts[(i - 1 + n) % n];
    const next = rawPts[(i + 1) % n];
    const d = new THREE.Vector3().subVectors(next, prev);
    if (d.lengthSq() < 1e-6) d.set(0, 0, 1);
    else d.normalize();
    tans[i] = d;
  }

  stopEvents.sort((a, b) => a.s - b.s);
  return { pts: rawPts, cum, tans, totalLen: Math.max(20, acc), stopEvents };
}

function sampleLoop(loop, dist) {
  const d = ((dist % loop.totalLen) + loop.totalLen) % loop.totalLen;
  let lo = 0;
  let hi = loop.cum.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (loop.cum[mid] <= d) lo = mid;
    else hi = mid;
  }
  const span = Math.max(1e-4, loop.cum[hi] - loop.cum[lo]);
  const t = Math.max(0, Math.min(1, (d - loop.cum[lo]) / span));
  const pos = new THREE.Vector3().lerpVectors(loop.pts[lo], loop.pts[hi], t);
  const tan = new THREE.Vector3().lerpVectors(loop.tans[lo], loop.tans[hi], t).normalize();
  return { pos, tan, d };
}

export class MaharashtraBusSystem {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.busGraph = staticLoader.loadBusRoutesGraph();
    this.stops = this.busGraph.stops || [];
    this.routes = this.busGraph.routes || [];
    this.stopByNodeId = new Map(this.stops.map((s) => [s.nodeId, s]));
    this.buses = [];
    this.shelterSignMats = [];

    this.sharedMats = {
      headlightMat: new THREE.MeshBasicMaterial({ color: '#c4ccd6' }),
      cabinLightMat: new THREE.MeshBasicMaterial({ color: '#fff3d4' })
    };
    this.tailNormalColor = new THREE.Color('#8f1a24');
    this.tailBrakeColor = new THREE.Color('#ff2233');
    this.tmpMat = new THREE.Matrix4();
    this.tmpQuat = new THREE.Quaternion();
    this.tmpRight = new THREE.Vector3();
    this.tmpUp = new THREE.Vector3();
  }

  buildStaticSheltersAndFleet(map) {
    this._buildSidewalkBusShelters(map);
    this._spawnBusFleet(map);
  }

  _buildSidewalkBusShelters(map) {
    const steelMat = new THREE.MeshStandardMaterial({ color: '#2b3b4e', roughness: 0.65, metalness: 0.25 });
    const cityRoofMat = new THREE.MeshStandardMaterial({ color: '#b82530', roughness: 0.62, metalness: 0.14 });
    const expRoofMat = new THREE.MeshStandardMaterial({ color: '#7a1c28', roughness: 0.62, metalness: 0.14 });
    const benchMat = new THREE.MeshStandardMaterial({ color: '#9aa4b0', roughness: 0.45, metalness: 0.4 });
    const panelGlassMat = new THREE.MeshStandardMaterial({
      color: '#a8cadc',
      transparent: true,
      opacity: 0.32,
      roughness: 0.2,
      metalness: 0.2
    });

    for (const stop of this.stops) {
      const y = map.getDriveSurfaceHeight(stop.x, stop.z) + 0.22;
      stop.y = y;

      const sg = new THREE.Group();
      sg.position.set(stop.x, y, stop.z);
      sg.rotation.y = stop.shelterYaw;

      const isExpOnly = stop.kind === 'express';
      // Shelter rear posts (local -Z = back of sidewalk, +Z = faces road!)
      for (const px of [-2.1, 0, 2.1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.75, 6), steelMat);
        post.position.set(px, 1.38, -0.75);
        sg.add(post);
      }
      // Cantilevered bus shelter canopy roof projecting toward the curb
      const roof = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.14, 1.95), isExpOnly ? expRoofMat : cityRoofMat);
      roof.position.set(0, 2.78, -0.05);
      roof.rotation.x = 0.06;
      const backGlass = new THREE.Mesh(new THREE.BoxGeometry(4.1, 1.65, 0.05), panelGlassMat);
      backGlass.position.set(0, 1.45, -0.75);
      // Stainless Indian bus shelter waiting bench
      const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.08, 0.46), benchMat);
      benchSeat.position.set(0, 0.52, -0.42);
      const benchLegL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.42), steelMat);
      benchLegL.position.set(-1.25, 0.26, -0.42);
      const benchLegR = benchLegL.clone();
      benchLegR.position.x = 1.25;

      // High-visibility bilingual Bus Stop Name & Numeric Route Board mounted on shelter fascia + sidewalk pole!
      const signTex = createBusStopSignTexture(stop);
      const signMat = new THREE.MeshBasicMaterial({ map: signTex, color: '#edf2f7' });
      this.shelterSignMats.push(signMat);

      const signBack = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.15, 0.1), steelMat);
      signBack.position.set(0, 3.42, 0.65);
      const signF = new THREE.Mesh(new THREE.PlaneGeometry(3.12, 1.08), signMat);
      signF.position.set(0, 3.42, 0.71);
      const signB = new THREE.Mesh(new THREE.PlaneGeometry(3.12, 1.08), signMat);
      signB.position.set(0, 3.42, 0.59);
      signB.rotation.y = Math.PI;

      sg.add(roof, backGlass, benchSeat, benchLegL, benchLegR, signBack, signF, signB);
      this.group.add(sg);
    }
  }

  _spawnBusFleet(map) {
    for (const route of this.routes) {
      const loop = buildBidirectionalRouteLoop(route, map, this.stopByNodeId);
      if (loop.pts.length < 2 || !loop.stopEvents.length) continue;

      const isExpress = route.type === 'express';
      const cruiseSpeed = isExpress ? 19.5 : 11.2; // ~70 km/h Express, ~40 km/h City Bus!
      const estLoopSec = loop.totalLen / cruiseSpeed + loop.stopEvents.length * (route.stopDwellSec || 5.0);
      // Spawn staggered buses along the route loop to achieve scaled 5-10 game-min (~35-70s) frequency!
      const busCount = Math.max(1, Math.min(isExpress ? 3 : 2, Math.round(estLoopSec / (route.headwayRealSec || 48))));

      for (let b = 0; b < busCount; b++) {
        const meshData = createMaharashtraBusMesh(route.routeNumber, isExpress, this.sharedMats);
        this.group.add(meshData.group);

        const initDist = (b / busCount) * loop.totalLen;
        // Find next upcoming stop along loop from initDist
        let nextStopIdx = loop.stopEvents.findIndex((se) => se.s > initDist + 8);
        if (nextStopIdx < 0) nextStopIdx = 0;

        const bus = {
          id: `bus_${route.routeNumber}_${b}`,
          routeNumber: route.routeNumber,
          type: route.type,
          agency: route.agency,
          route,
          loop,
          meshData,
          dist: initDist,
          speed: cruiseSpeed * 0.7,
          cruiseSpeed,
          state: 'moving', // 'moving' | 'stopped'
          stopTimer: 0,
          dwellDuration: route.stopDwellSec || 5.0,
          nextStopIdx,
          currentStop: null,
          doorOpenAmt: 0,
          pos: new THREE.Vector3(),
          fwd: new THREE.Vector3(0, 0, 1),
          yaw: 0
        };

        this._refreshInteriorScreen(bus);
        this._syncBusTransform(bus, map, 1.0);
        this.buses.push(bus);
      }
    }
  }

  _refreshInteriorScreen(bus) {
    const ev = bus.state === 'stopped' && bus.currentStop
      ? bus.currentStop
      : bus.loop.stopEvents[bus.nextStopIdx];
    const st = ev?.stop;
    bus.meshData.interiorDisplay.draw({
      routeNumber: bus.routeNumber,
      isExpress: bus.type === 'express',
      nextStopName: st?.name || 'Pune',
      nextStopMarathi: st?.marathiName || '',
      atStop: bus.state === 'stopped'
    });
  }

  _syncBusTransform(bus, map, blend = 1.0) {
    const sample = sampleLoop(bus.loop, bus.dist);
    bus.pos.copy(sample.pos);
    bus.fwd.copy(sample.tan);
    bus.yaw = Math.atan2(sample.tan.x, sample.tan.z);

    const gNorm = map.getNormalAt(sample.pos.x, sample.pos.z);
    this.tmpRight.crossVectors(gNorm, sample.tan);
    if (this.tmpRight.lengthSq() < 1e-4) this.tmpRight.set(1, 0, 0);
    else this.tmpRight.normalize();
    this.tmpUp.crossVectors(sample.tan, this.tmpRight).normalize();

    this.tmpMat.makeBasis(this.tmpRight, this.tmpUp, sample.tan);
    this.tmpQuat.setFromRotationMatrix(this.tmpMat);

    bus.meshData.group.position.copy(sample.pos);
    if (blend >= 0.99) bus.meshData.group.quaternion.copy(this.tmpQuat);
    else bus.meshData.group.quaternion.slerp(this.tmpQuat, blend);

    // Smooth pneumatic passenger door slide
    const targetDoor = bus.state === 'stopped' ? 1 : 0;
    bus.doorOpenAmt += (targetDoor - bus.doorOpenAmt) * Math.min(1, blend * 1.4);
    bus.meshData.doorPivot.position.z =
      bus.meshData.doorClosedZ + (bus.meshData.doorOpenAmt || 0) * (bus.meshData.doorOpenZ - bus.meshData.doorClosedZ);
    bus.meshData.doorPivot.position.x = bus.meshData.halfW - 0.04 + (bus.doorOpenAmt || 0) * 0.14;
  }

  applyTiming(timingId) {
    const dist = getCityLightDistribution(timingId);
    const on = dist.headlightsOn;
    this.sharedMats.headlightMat.color.set(on ? '#fff0c8' : '#b8c0cc');
    this.sharedMats.cabinLightMat.color.set(on ? '#fff2cc' : '#dad8d0');
    const signTone = !dist.streetlightsOn ? '#edf2f7' : timingId === 'late_night' ? '#a6b6c8' : '#bccad8';
    for (const sm of this.shelterSignMats) sm.color.set(signTone);
  }

  // Returns closest bus currently STOPPED at a bus stop (within its 5-second boarding window!) near walker
  findBoardableBusNear(x, y, z, maxDist = 8.0) {
    let best = null;
    let bestD = maxDist;
    for (const bus of this.buses) {
      if (bus.state !== 'stopped') continue;
      if (Math.abs(bus.pos.y - y) > 3.0) continue;
      const d = Math.hypot(bus.pos.x - x, bus.pos.z - z);
      if (d < bestD) {
        bestD = d;
        best = bus;
      }
    }
    return best;
  }

  canAlightBus(bus) {
    return Boolean(bus && bus.state === 'stopped');
  }

  getAlightPosition(bus, map) {
    // Step directly out of the left-hand curb-side door (+local X = left side of bus!)
    const leftX = Math.cos(bus.yaw);
    const leftZ = -Math.sin(bus.yaw);
    const fwdX = Math.sin(bus.yaw);
    const fwdZ = Math.cos(bus.yaw);
    const ax = bus.pos.x + leftX * (bus.meshData.halfW + 1.35) + fwdX * (bus.meshData.halfL - 1.6);
    const az = bus.pos.z + leftZ * (bus.meshData.halfW + 1.35) + fwdZ * (bus.meshData.halfL - 1.6);
    const ay = map.getWalkableSupportAt(ax, az, bus.pos.y + 0.4).supportY;
    return { x: ax, y: ay, z: az, yaw: Math.atan2(leftX, leftZ) };
  }

  // First-person passenger camera mounted inside the bus cabin facing forward toward the Next-Stop LED board & windows!
  updateRidingCamera(bus, camera, lookYaw = 0, lookPitch = 0) {
    if (!bus) return;
    const g = bus.meshData.group;
    g.updateMatrixWorld();
    // Seated comfortably in a front-left window seat with crystal-clear view of BOTH the overhead LED Next-Stop screen AND outside bus stops!
    const localEye = new THREE.Vector3(0.45, 2.04, 0.55);
    const worldEye = localEye.applyMatrix4(g.matrixWorld);
    camera.position.copy(worldEye);

    const viewYaw = bus.yaw + lookYaw;
    const viewPitch = Math.max(-0.45, Math.min(0.48, lookPitch));
    const lookDist = 18;
    const lx = worldEye.x + Math.sin(viewYaw) * Math.cos(viewPitch) * lookDist;
    const ly = worldEye.y + Math.sin(viewPitch) * lookDist;
    const lz = worldEye.z + Math.cos(viewYaw) * Math.cos(viewPitch) * lookDist;
    camera.lookAt(lx, ly, lz);
  }

  update(dt, map, player, playerRidingBus = null) {
    for (const bus of this.buses) {
      if (bus.state === 'stopped') {
        bus.stopTimer -= dt;
        bus.speed = 0;
        bus.meshData.taillightMat.color.copy(this.tailBrakeColor);
        if (bus.stopTimer <= 0) {
          bus.state = 'moving';
          bus.currentStop = null;
          bus.nextStopIdx = (bus.nextStopIdx + 1) % bus.loop.stopEvents.length;
          this._refreshInteriorScreen(bus);
        }
        this._syncBusTransform(bus, map, Math.min(1, dt * 8));
        continue;
      }

      const nextEv = bus.loop.stopEvents[bus.nextStopIdx];
      let distToStop = nextEv.s - bus.dist;
      if (distToStop < -12) distToStop += bus.loop.totalLen;

      // Smooth deceleration approaching every bus stop
      const slowSpeed = bus.type === 'city' && map.isInsideOldCity(bus.pos.x, bus.pos.z)
        ? 8.8
        : bus.cruiseSpeed;
      let targetSpeed = slowSpeed;
      if (distToStop < 38) {
        const ratio = Math.max(0, distToStop / 38);
        targetSpeed = Math.min(targetSpeed, 1.4 + (slowSpeed - 1.4) * Math.sqrt(ratio));
      }

      // Yield politely if player car is directly ahead on the road (unless player is riding a bus)
      if (player && !playerRidingBus) {
        const pdx = player.pos.x - bus.pos.x;
        const pdz = player.pos.z - bus.pos.z;
        const pdSq = pdx * pdx + pdz * pdz;
        if (pdSq < 24 * 24 && pdSq > 0.1) {
          const pd = Math.sqrt(pdSq);
          const aheadDot = (pdx * bus.fwd.x + pdz * bus.fwd.z) / pd;
          const latDist = Math.abs(-pdx * bus.fwd.z + pdz * bus.fwd.x) / pd * pd;
          if (aheadDot > 0.72 && latDist < bus.meshData.halfW + 1.4) {
            const minGap = bus.meshData.halfL + 4.8;
            targetSpeed = pd <= minGap ? 0 : Math.min(targetSpeed, ((pd - minGap) / 14) * slowSpeed);
          }
        }
      }

      const braking = targetSpeed < bus.speed - 0.4;
      bus.speed = braking
        ? Math.max(targetSpeed, bus.speed - 4.4 * dt)
        : Math.min(targetSpeed, bus.speed + 2.4 * dt);
      bus.speed = Math.max(0, bus.speed);
      bus.meshData.taillightMat.color.copy(braking || bus.speed < 0.8 ? this.tailBrakeColor : this.tailNormalColor);

      const step = bus.speed * dt;
      if (distToStop <= step + 0.85 && distToStop >= -4) {
        // Arrived cleanly at sidewalk bus stop -> hold for EXACTLY 5.0 real seconds!
        bus.dist = nextEv.s;
        bus.speed = 0;
        bus.state = 'stopped';
        bus.stopTimer = bus.dwellDuration;
        bus.currentStop = nextEv;
        this._refreshInteriorScreen(bus);
      } else {
        bus.dist = (bus.dist + step) % bus.loop.totalLen;
      }

      this._syncBusTransform(bus, map, Math.min(1, dt * 10));

      // Solid OBB collision against player car when driving
      if (player && !playerRidingBus && Math.abs(player.pos.y - bus.pos.y) < 3.0) {
        const pFx = Math.sin(player.yaw);
        const pFz = Math.cos(player.yaw);
        const fLen = Math.hypot(bus.fwd.x, bus.fwd.z) || 1;
        const hit = testObb2D(
          { x: player.pos.x, z: player.pos.z, fx: pFx, fz: pFz, halfW: 0.96, halfL: 2.21, boundR: 2.41 },
          {
            x: bus.pos.x,
            z: bus.pos.z,
            fx: bus.fwd.x / fLen,
            fz: bus.fwd.z / fLen,
            halfW: bus.meshData.halfW,
            halfL: bus.meshData.halfL,
            boundR: bus.meshData.boundR
          }
        );
        if (hit) {
          player.pos.x += hit.nx * hit.overlap;
          player.pos.z += hit.nz * hit.overlap;
          if ((pFx * hit.nx + pFz * hit.nz) * player.speed < 0) player.speed *= 0.6;
          player.syncTransform();
        }
      }
    }
  }

  getStats() {
    return {
      stopCount: this.stops.length,
      routeCount: this.routes.length,
      activeBusCount: this.buses.length,
      cityBusCount: this.buses.filter((b) => b.type === 'city').length,
      expressBusCount: this.buses.filter((b) => b.type === 'express').length,
      optimizationReport: this.busGraph.optimizationReport,
      stoppedBusesNow: this.buses.filter((b) => b.state === 'stopped').map((b) => ({
        id: b.id,
        routeNumber: b.routeNumber,
        stop: b.currentStop?.stop?.name || null,
        remainingSec: Number(b.stopTimer.toFixed(1))
      }))
    };
  }
}
