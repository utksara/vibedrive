// Maharashtra Public Bus System (PMPML City Buses & MSRTC Express Buses)
// Powered by StaticLoader + 4-Tier Multi-Resolution Loader + Shared Interior Pooling:
// - Pooled exterior geometries & materials (PMPML Red-White City & MSRTC Maroon-Cream Express)
// - SINGLE shared passenger cabin interior + SINGLE 512x144 Next-Stop LED canvas mounted strictly on the Tier-1 / ridden bus!
// - Tier 1 (<= 12m / riding): Full exterior + shared passenger cabin + live LED + Enter boarding/alighting interaction
// - Tier 2 (12–135m): Shared-geometry exterior bus + OBB collision (NO cabin interior, NO interaction)
// - Tier 3 (135–520m): Single 1-draw-call InstancedMesh 12-tri colored proxy box (M_approx)
// - Tier 0 (> 520m / OOV): Unloaded from 3D (lightweight schedule math + minimap dot only!)
// - Sidewalk Bus Shelters stream in Tier 2 (full + lazy cached bilingual sign) & Tier 3 (simple canopy proxy)

import * as THREE from 'three';
import { getCityLightDistribution } from './config.js';
import { staticLoader } from './loaders/staticLoader.js';
import { disposeThreeObject } from './loaders/multiResLoader.js';
import { testObb2D } from './traffic.js';

const DEV_FONT = '"Noto Sans Devanagari", "Nirmala UI", "Mangal", system-ui, sans-serif';

function markShared(obj) {
  if (obj) {
    obj.userData = obj.userData || {};
    obj.userData.shared = true;
  }
  return obj;
}

function createBusNumberTexture(routeNumber, isExpress) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 48;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#111418';
  ctx.fillRect(0, 0, 128, 48);
  ctx.strokeStyle = isExpress ? '#ff7b3b' : '#ffb830';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 124, 44);

  // Strictly numeric-only bus route number in bold amber/gold LED digits!
  ctx.fillStyle = isExpress ? '#ffd666' : '#ffbf38';
  ctx.font = '800 32px "JetBrains Mono", monospace, system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(routeNumber), 64, 26);

  const tex = markShared(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Front destination header board: shows numeric route number + live final stop (terminus)
function createBusFrontHeaderTexture(routeNumber, finalStopName, isExpress) {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 72;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#0e1116';
  ctx.fillRect(0, 0, 384, 72);
  ctx.strokeStyle = isExpress ? '#ff7b3b' : '#ffb830';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 380, 68);

  // Left numeric route badge
  ctx.fillStyle = isExpress ? '#8e1b26' : '#b8252e';
  ctx.fillRect(6, 6, 94, 60);
  ctx.fillStyle = '#ffd966';
  ctx.font = '800 36px "JetBrains Mono", monospace, system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(routeNumber), 53, 38);

  // Vertical divider
  ctx.fillStyle = isExpress ? '#ff7b3b' : '#ffb830';
  ctx.fillRect(102, 8, 3, 56);

  // Right final stop LED readout
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffab38';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText(isExpress ? 'EXPRESS TO · अंतिम थांबा' : 'FINAL STOP · अंतिम थांबा', 114, 20);

  ctx.fillStyle = '#ffe580';
  ctx.font = `800 26px ${DEV_FONT}`;
  const label = (finalStopName || 'PUNE').toUpperCase();
  ctx.fillText(label, 114, 48, 260);

  const tex = markShared(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const ROUTE_LINE_PALETTE = ['#ff5a5f', '#38d39f', '#4db8ff', '#ffc845', '#d07bff', '#ff8c42'];

// Bus Stand Route Map Poster: Pune road map with colored route lines + stop directory
function createBusStopRouteMapPosterTexture(stop, allRoutes, map) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');

  // Poster frame background
  ctx.fillStyle = '#101822';
  ctx.fillRect(0, 0, 512, 384);
  ctx.strokeStyle = '#d9c69e';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, 506, 378);

  // Top title bar
  ctx.fillStyle = stop.kind === 'express' ? '#7a1c28' : '#183a61';
  ctx.fillRect(5, 5, 502, 38);
  ctx.fillStyle = '#ffebaa';
  ctx.font = `700 15px ${DEV_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`ROUTE MAP · बस मार्ग नकाशा — ${(stop.name || '').toUpperCase()}`, 14, 24, 484);

  const servingNums = new Set((stop.routeNumbers || []).map(String));
  const servingRoutes = allRoutes.filter((r) => servingNums.has(String(r.routeNumber)));
  const hasExpress = servingRoutes.some((r) => r.type === 'express');

  // Left panel: Pune City Road Map with colored bus route overlays
  const mapX = 12;
  const mapY = 50;
  const mapW = 286;
  const mapH = 322;
  ctx.fillStyle = '#16222e';
  ctx.fillRect(mapX, mapY, mapW, mapH);
  ctx.strokeStyle = '#385068';
  ctx.lineWidth = 2;
  ctx.strokeRect(mapX, mapY, mapW, mapH);

  // Choose map projection bounds (zoom to Pune city unless Express route extends to Lonavala)
  let minX = -1320;
  let maxX = 1320;
  let minZ = -1320;
  let maxZ = 1580;
  if (hasExpress) {
    minX = -2550;
    maxX = 1380;
    minZ = -2900;
    maxZ = 1650;
  }
  const pad = 12;
  const scale = Math.min((mapW - pad * 2) / (maxX - minX), (mapH - pad * 2) / (maxZ - minZ));
  const offX = mapX + (mapW - (maxX - minX) * scale) * 0.5;
  const offY = mapY + (mapH - (maxZ - minZ) * scale) * 0.5;
  const toPx = (wx, wz) => [offX + (wx - minX) * scale, offY + (wz - minZ) * scale];

  ctx.save();
  ctx.beginPath();
  ctx.rect(mapX + 1, mapY + 1, mapW - 2, mapH - 2);
  ctx.clip();

  // Subtle Parvati Hill green marker & Old Town outline
  const [hx, hz] = toPx(0, 0);
  ctx.fillStyle = 'rgba(72, 138, 86, 0.34)';
  ctx.beginPath();
  ctx.arc(hx, hz, 210 * scale, 0, Math.PI * 2);
  ctx.fill();

  const oldCityNh = (map.neighborhoods || []).find((n) => n.id === 'old_city');
  if (oldCityNh?.polygon?.length) {
    ctx.strokeStyle = 'rgba(235, 190, 120, 0.42)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    oldCityNh.polygon.forEach(([px, pz], idx) => {
      const [sx, sy] = toPx(px, pz);
      if (idx === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.closePath();
    ctx.stroke();
  }

  // Draw all city roads as thin muted base network
  ctx.strokeStyle = 'rgba(150, 168, 188, 0.38)';
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const edge of map.edges || []) {
    if (!edge.samples?.length) continue;
    ctx.beginPath();
    for (let k = 0; k < edge.samples.length; k += 2) {
      const sm = edge.samples[k];
      const [sx, sy] = toPx(sm.pos.x, sm.pos.z);
      if (k === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    const last = edge.samples[edge.samples.length - 1];
    const [ex, ey] = toPx(last.pos.x, last.pos.z);
    ctx.lineTo(ex, ey);
    ctx.stroke();
  }

  // Draw colored lines directly along the roads for every bus route stopping here
  // Offset overlapping routes perpendicularly (transit-map parallel stripes) so NO route color hides another!
  servingRoutes.forEach((route, rIdx) => {
    const col = ROUTE_LINE_PALETTE[rIdx % ROUTE_LINE_PALETTE.length];
    const perpOffset = (rIdx - (servingRoutes.length - 1) * 0.5) * 3.0;
    const poly = [];
    const nids = route.nodeIds || [];
    for (let i = 0; i < nids.length - 1; i++) {
      const link = (map.adjacency?.[nids[i]] || []).find((l) => l.to === nids[i + 1]);
      if (!link?.edge?.samples?.length) continue;
      const samples = link.forward ? link.edge.samples : [...link.edge.samples].reverse();
      for (let k = 0; k < samples.length; k += 2) {
        const [sx, sy] = toPx(samples[k].pos.x, samples[k].pos.z);
        if (!poly.length || Math.hypot(sx - poly[poly.length - 1][0], sy - poly[poly.length - 1][1]) > 0.6) {
          poly.push([sx, sy]);
        }
      }
      const last = samples[samples.length - 1];
      const [ex, ey] = toPx(last.pos.x, last.pos.z);
      if (!poly.length || Math.hypot(ex - poly[poly.length - 1][0], ey - poly[poly.length - 1][1]) > 0.6) {
        poly.push([ex, ey]);
      }
    }

    if (poly.length >= 2) {
      const shifted = poly.map((pt, idx) => {
        const pPrev = poly[Math.max(0, idx - 1)];
        const pNext = poly[Math.min(poly.length - 1, idx + 1)];
        const dx = pNext[0] - pPrev[0];
        const dy = pNext[1] - pPrev[1];
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        return [pt[0] + nx * perpOffset, pt[1] + ny * perpOffset];
      });

      // Dark casing for crisp separation
      ctx.strokeStyle = 'rgba(10, 16, 24, 0.78)';
      ctx.lineWidth = 4.4;
      ctx.beginPath();
      shifted.forEach(([sx, sy], idx) => (idx === 0 ? ctx.moveTo(sx, sy) : ctx.lineTo(sx, sy)));
      ctx.stroke();

      // Vivid colored transit route line
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      shifted.forEach(([sx, sy], idx) => (idx === 0 ? ctx.moveTo(sx, sy) : ctx.lineTo(sx, sy)));
      ctx.stroke();
    }

    // Small white stop dots along this route
    ctx.fillStyle = '#ffffff';
    for (const sid of route.stopNodeIds || []) {
      const nd = map.nodes?.[sid];
      if (!nd) continue;
      const [sx, sy] = toPx(nd.x, nd.z);
      ctx.beginPath();
      ctx.arc(sx, sy, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // Highlight THIS bus stop ("YOU ARE HERE" gold ring + crimson pin)
  const [youX, youY] = toPx(stop.x, stop.z);
  ctx.fillStyle = 'rgba(255, 214, 70, 0.35)';
  ctx.beginPath();
  ctx.arc(youX, youY, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff3b30';
  ctx.strokeStyle = '#fff5d6';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(youX, youY, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffeb99';
  ctx.font = '800 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('YOU', youX, Math.max(mapY + 12, youY - 12));
  ctx.restore();

  // Right panel: Buses stopping here + their routes
  const rx = 308;
  ctx.fillStyle = '#9ec5e6';
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('BUSES STOPPING HERE', rx, 52);

  ctx.strokeStyle = '#2d445c';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(rx, 69);
  ctx.lineTo(498, 69);
  ctx.stroke();

  let cy = 76;
  const maxShow = Math.min(servingRoutes.length, 6);
  for (let i = 0; i < maxShow; i++) {
    const route = servingRoutes[i];
    const col = ROUTE_LINE_PALETTE[i % ROUTE_LINE_PALETTE.length];

    // Color-coded route badge
    ctx.fillStyle = col;
    ctx.fillRect(rx, cy, 40, 20);
    ctx.fillStyle = '#0e1319';
    ctx.font = '800 13px monospace, system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(route.routeNumber), rx + 20, cy + 10);

    // Agency / type pill
    ctx.textAlign = 'left';
    ctx.fillStyle = route.type === 'express' ? '#ffb480' : '#d6e4f0';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillText(route.type === 'express' ? 'MSRTC EXPRESS' : 'PMPML CITY', rx + 46, cy + 10);

    // Route terminus summary (Origin -> Final Stop) using human-readable stop names!
    const stopIds = route.stopNodeIds || route.nodeIds || [];
    const fmtStop = (id) => {
      const nd = map.nodes?.[id];
      return nd?.shortLabel || nd?.name || nd?.label || id;
    };
    const startNm = fmtStop(stopIds[0] || '');
    const endNm = fmtStop(stopIds[stopIds.length - 1] || '');
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillText(`${startNm} ↔ ${endNm}`, rx, cy + 29, 192);

    // Compact stops preview
    const midNames = stopIds
      .slice(1, -1)
      .map((id) => fmtStop(id))
      .slice(0, 3)
      .join(' · ');
    if (midNames) {
      ctx.fillStyle = '#9bb0c4';
      ctx.font = '500 10px system-ui, sans-serif';
      ctx.fillText(`via ${midNames}`, rx, cy + 43, 192);
      cy += 52;
    } else {
      cy += 42;
    }
    if (cy > 352) break;
  }

  const tex = markShared(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createInteriorNextStopDisplay() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext('2d');
  const tex = markShared(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const draw = ({ routeNumber, isExpress, nextStopName, nextStopMarathi }) => {
    ctx.fillStyle = '#0c1014';
    ctx.fillRect(0, 0, 512, 144);
    ctx.strokeStyle = isExpress ? '#d9534f' : '#e6a229';
    ctx.lineWidth = 5;
    ctx.strokeRect(5, 5, 502, 134);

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

  const nums = (stop.routeNumbers || []).join(' · ');
  ctx.fillStyle = '#7ce8ff';
  ctx.font = '800 24px monospace, system-ui';
  ctx.fillText(nums ? `BUS: ${nums}` : 'BUS STOP', 256, 166, 480);

  const tex = markShared(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// C1 Cubic Hermite helper for smooth bus merges into/out of roundabouts & terminal turns
function appendBusHermite(outPts, P0, T0, P1, T1, steps, map, scaleFactor = 0.48) {
  const chord = P0.distanceTo(P1);
  if (chord < 0.25) return;
  const m = chord * scaleFactor;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const t2 = t * t;
    const t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;
    const px = h00 * P0.x + h10 * m * T0.x + h01 * P1.x + h11 * m * T1.x;
    const pz = h00 * P0.z + h10 * m * T0.z + h01 * P1.z + h11 * m * T1.z;
    const py = map.getDriveSurfaceHeight(px, pz) + 0.04;
    outPts.push(new THREE.Vector3(px, py, pz));
  }
}

function sampleEdgeAtDist(edge, distFromStart, forward, laneOff, map) {
  const u = Math.max(0, Math.min(1, distFromStart / Math.max(1, edge.length)));
  const eu = forward ? u : 1 - u;
  const n = edge.samples.length;
  const fIdx = eu * (n - 1);
  const i0 = Math.min(n - 1, Math.floor(fIdx));
  const i1 = Math.min(n - 1, i0 + 1);
  const frac = fIdx - i0;
  const s0 = edge.samples[i0];
  const s1 = edge.samples[i1];

  const basePos = new THREE.Vector3().lerpVectors(s0.pos, s1.pos, frac);
  const tan = new THREE.Vector3().lerpVectors(s0.tan, s1.tan, frac);
  if (!forward) tan.negate();
  tan.y = 0;
  if (tan.lengthSq() < 1e-6) tan.set(0, 0, 1);
  else tan.normalize();

  const right = new THREE.Vector3().lerpVectors(s0.right, s1.right, frac);
  if (!forward) right.negate();
  right.y = 0;
  if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
  else right.normalize();

  const px = basePos.x + right.x * laneOff;
  const pz = basePos.z + right.z * laneOff;
  const py = map.getDriveSurfaceHeight(px, pz) + 0.04;
  return { pos: new THREE.Vector3(px, py, pz), tan };
}

// Build a continuous bidirectional arc-length loop polyline for a bus route + exact stop distances along the loop!
// Smoothly routes AROUND every Chauraha roundabout (clockwise Indian left-hand circulation) instead of cutting through islands!
function buildBidirectionalRouteLoop(route, map, stopByNodeId) {
  const stopNodeSet = new Set(route.stopNodeIds || route.nodeIds);
  const outboundNodes = route.nodeIds || [];
  const returnNodes = [...outboundNodes].reverse();

  const legs = [];
  const pushLegs = (seq, isReturn) => {
    for (let i = 0; i < seq.length - 1; i++) {
      const u = seq[i];
      const v = seq[i + 1];
      const link = (map.adjacency[u] || []).find((l) => l.to === v);
      if (!link) continue;
      const edge = link.edge;
      const laneOff = edge.width >= 22 ? -8.4 : edge.width <= 9.0 ? -1.85 : edge.width <= 11.5 ? -2.55 : -4.6;
      const rbU = map.roundaboutById?.[u] || null;
      const rbV = map.roundaboutById?.[v] || null;
      const trimStart = rbU ? Math.min(edge.length * 0.34, 22.5) : 0;
      const trimEnd = rbV ? Math.min(edge.length * 0.34, 22.5) : 0;

      const startFrame = sampleEdgeAtDist(edge, trimStart, link.forward, laneOff, map);
      const endFrame = sampleEdgeAtDist(edge, edge.length - trimEnd, link.forward, laneOff, map);
      const pts = [startFrame.pos.clone()];
      const samples = link.forward ? edge.samples : [...edge.samples].reverse();
      const totalSamples = samples.length;
      for (let k = 1; k < totalSamples - 1; k++) {
        const dAlong = (k / (totalSamples - 1)) * edge.length;
        if (dAlong <= trimStart + 1.2 || dAlong >= edge.length - trimEnd - 1.2) continue;
        const sm = samples[k];
        const rVec = link.forward ? sm.right : sm.right.clone().negate();
        const px = sm.pos.x + rVec.x * laneOff;
        const pz = sm.pos.z + rVec.z * laneOff;
        const py = map.getDriveSurfaceHeight(px, pz) + 0.04;
        pts.push(new THREE.Vector3(px, py, pz));
      }
      pts.push(endFrame.pos.clone());

      legs.push({
        u,
        v,
        edge,
        isReturn,
        isLastOfDir: i === seq.length - 2,
        pts,
        startPos: startFrame.pos,
        startTan: startFrame.tan,
        endPos: endFrame.pos,
        endTan: endFrame.tan
      });
    }
  };

  pushLegs(outboundNodes, false);
  const outboundLegCount = legs.length;
  pushLegs(returnNodes, true);

  const rawPts = [];
  const stopCandidates = [];
  let totalLen = 0;
  let outboundLen = 0;

  const pushPt = (p) => {
    if (rawPts.length > 0) {
      const d = p.distanceTo(rawPts[rawPts.length - 1]);
      if (d < 0.25) return;
      totalLen += d;
    }
    rawPts.push(p);
  };

  for (let idx = 0; idx < legs.length; idx++) {
    const leg = legs[idx];
    const nextLeg = legs[(idx + 1) % legs.length];
    const legStartIdx = rawPts.length;

    for (let k = 0; k < leg.pts.length; k++) pushPt(leg.pts[k]);
    const legEndIdx = Math.max(legStartIdx, rawPts.length - 1);

    // Record exact polyline search windows for stops at leg.u and (if terminus) leg.v
    // so we project the ACTUAL 3D bus shelter (stop.x, stop.z) directly onto the bus's lane!
    if (stopNodeSet.has(leg.u) && stopByNodeId.has(leg.u)) {
      stopCandidates.push({
        stop: stopByNodeId.get(leg.u),
        nodeId: leg.u,
        isReturn: leg.isReturn,
        minIdx: Math.max(0, legStartIdx - 18),
        maxIdx: legEndIdx
      });
    }
    if (leg.isLastOfDir && stopNodeSet.has(leg.v) && stopByNodeId.has(leg.v)) {
      stopCandidates.push({
        stop: stopByNodeId.get(leg.v),
        nodeId: leg.v,
        isReturn: leg.isReturn,
        minIdx: legStartIdx,
        maxIdx: legEndIdx + 18
      });
    }

    // Smooth junction / roundabout transition between leg.endPos and nextLeg.startPos at node leg.v
    const P0 = leg.endPos;
    const T0 = leg.endTan;
    const Pn = nextLeg.startPos;
    const Tn = nextLeg.startTan;
    const rb = map.roundaboutById?.[leg.v] || null;
    const transPts = [];

    if (rb) {
      // Clockwise circulatory arc around Chauraha island (keeping island on right, matching traffic.js!)
      const ringR = 13.6;
      const entryAngle = Math.atan2(P0.z - rb.z, P0.x - rb.x);
      const exitAngle = Math.atan2(Pn.z - rb.z, Pn.x - rb.x);
      let sweep = ((exitAngle - entryAngle) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      if (sweep < 0.2) sweep += Math.PI * 2;

      const ringPoint = (ang) => {
        const rx = rb.x + Math.cos(ang) * ringR;
        const rz = rb.z + Math.sin(ang) * ringR;
        return new THREE.Vector3(rx, map.getDriveSurfaceHeight(rx, rz) + 0.04, rz);
      };
      const ringTan = (ang) => new THREE.Vector3(-Math.sin(ang), 0, Math.cos(ang)).normalize();

      if (sweep < 0.85) {
        const midAng = entryAngle + sweep * 0.5;
        const pMid = ringPoint(midAng);
        const tMid = ringTan(midAng);
        appendBusHermite(transPts, P0, T0, pMid, tMid, 7, map, 0.45);
        appendBusHermite(transPts, pMid, tMid, Pn, Tn, 7, map, 0.45);
      } else {
        const leadAngle = Math.min(0.35, sweep * 0.25);
        const thetaIn = entryAngle + leadAngle;
        const thetaOut = entryAngle + sweep - leadAngle;
        const pIn = ringPoint(thetaIn);
        const tIn = ringTan(thetaIn);
        const pOut = ringPoint(thetaOut);
        const tOut = ringTan(thetaOut);
        appendBusHermite(transPts, P0, T0, pIn, tIn, 8, map, 0.45);
        const arcSpan = Math.max(0, thetaOut - thetaIn);
        if (arcSpan > 0.05) {
          const arcSteps = Math.max(4, Math.ceil((arcSpan * ringR) / 2.0));
          for (let k = 1; k <= arcSteps; k++) {
            transPts.push(ringPoint(thetaIn + (arcSpan * k) / arcSteps));
          }
        }
        appendBusHermite(transPts, pOut, tOut, Pn, Tn, 8, map, 0.45);
      }

      // Safety clamp: guarantee no sample ever enters within 11.8m of the roundabout island center
      for (const tp of transPts) {
        const dx = tp.x - rb.x;
        const dz = tp.z - rb.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.01 && d < 11.8) {
          tp.x = rb.x + (dx / d) * 11.8;
          tp.z = rb.z + (dz / d) * 11.8;
          tp.y = map.getDriveSurfaceHeight(tp.x, tp.z) + 0.04;
        }
      }
    } else if (P0.distanceTo(Pn) > 1.0) {
      appendBusHermite(transPts, P0, T0, Pn, Tn, 8, map, 0.42);
    }

    for (const tp of transPts) pushPt(tp);

    if (idx === outboundLegCount - 1) {
      outboundLen = totalLen;
    }
  }

  if (rawPts.length >= 2) {
    const closeD = rawPts[0].distanceTo(rawPts[rawPts.length - 1]);
    if (closeD > 0.5) {
      totalLen += closeD;
      rawPts.push(rawPts[0].clone());
    }
  }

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

  const stopIds = route.stopNodeIds || outboundNodes;
  const firstStop = stopByNodeId.get(stopIds[0]) || map.nodes?.[stopIds[0]];
  const lastStop = stopByNodeId.get(stopIds[stopIds.length - 1]) || map.nodes?.[stopIds[stopIds.length - 1]];

  // Project EVERY bus shelter's exact 3D position (checking both primary & opposite-sidewalk paired shelters)
  // onto the bus loop polyline and offset so the bus's front door aligns directly with its curbside shelter!
  const loopTotal = Math.max(20, acc);
  const stopEvents = [];
  for (const cand of stopCandidates) {
    const st = cand.stop;
    const loIdx = Math.max(0, Math.min(n - 1, cand.minIdx));
    const hiIdx = Math.max(loIdx, Math.min(n - 1, cand.maxIdx));
    let bestIdx = loIdx;
    let bestDSq = Infinity;
    const hasOpp = Number.isFinite(st.oppX) && Number.isFinite(st.oppZ);
    for (let i = loIdx; i <= hiIdx; i++) {
      const d1 = (rawPts[i].x - st.x) ** 2 + (rawPts[i].z - st.z) ** 2;
      const d2 = hasOpp ? (rawPts[i].x - st.oppX) ** 2 + (rawPts[i].z - st.oppZ) ** 2 : Infinity;
      const dSq = Math.min(d1, d2);
      if (dSq < bestDSq) {
        bestDSq = dSq;
        bestIdx = i;
      }
    }
    const doorOffsetM = route.type === 'express' ? 3.1 : 2.6;
    const s = Math.max(2.0, Math.min(loopTotal - 2.0, cum[bestIdx] - doorOffsetM));
    const dup = stopEvents.some((ev) => {
      const diff = Math.abs(ev.s - s);
      return Math.min(diff, loopTotal - diff) < 42;
    });
    if (!dup) {
      stopEvents.push({ s, stop: st, nodeId: cand.nodeId, isReturn: cand.isReturn });
    }
  }

  stopEvents.sort((a, b) => a.s - b.s);
  return {
    pts: rawPts,
    cum,
    tans,
    totalLen: loopTotal,
    outboundLen: outboundLen > 0 ? outboundLen : Math.max(10, loopTotal * 0.5),
    outboundTerminus: lastStop?.name || lastStop?.label || 'Pune',
    returnTerminus: firstStop?.name || firstStop?.label || 'Pune',
    stopEvents
  };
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

function buildExteriorTemplateGeos(isExpress) {
  const len = isExpress ? 11.4 : 10.2;
  const w = 2.48;
  const h = isExpress ? 3.22 : 3.08;
  const halfL = len * 0.5;
  const halfW = w * 0.5;
  const doorZCenter = halfL - 1.6;
  const doorW = 1.26;
  const rearLeftLen = (doorZCenter - doorW * 0.5) - (-halfL);
  const frontLeftLen = halfL - (doorZCenter + doorW * 0.5);
  const winH = h - 1.82;
  const winY = 1.56 + winH * 0.5;
  const wGeo = markShared(new THREE.CylinderGeometry(0.48, 0.48, 0.3, 12));
  wGeo.rotateZ(Math.PI / 2);

  return {
    len, w, h, halfL, halfW, doorZCenter, doorW, rearLeftLen, frontLeftLen, winH, winY,
    chassis: markShared(new THREE.BoxGeometry(w - 0.14, 0.28, len - 0.2)),
    floor: markShared(new THREE.BoxGeometry(w - 0.16, 0.08, len - 0.24)),
    lowerRight: markShared(new THREE.BoxGeometry(0.1, 0.92, len)),
    stripeRight: markShared(new THREE.BoxGeometry(0.12, 0.16, len + 0.02)),
    lowerLeftRear: markShared(new THREE.BoxGeometry(0.1, 0.92, rearLeftLen)),
    lowerLeftFront: markShared(new THREE.BoxGeometry(0.1, 0.92, frontLeftLen)),
    stripeLeftRear: markShared(new THREE.BoxGeometry(0.12, 0.16, rearLeftLen)),
    doorPanel: markShared(new THREE.BoxGeometry(0.08, 1.98, doorW - 0.06)),
    doorWindow: markShared(new THREE.BoxGeometry(0.1, 0.92, doorW - 0.24)),
    doorLower: markShared(new THREE.BoxGeometry(0.09, 0.82, doorW - 0.08)),
    frontLower: markShared(new THREE.BoxGeometry(w, 0.98, 0.14)),
    frontStripe: markShared(new THREE.BoxGeometry(w + 0.02, 0.16, 0.16)),
    frontHeader: markShared(new THREE.BoxGeometry(w, 0.46, 0.18)),
    frontGlass: markShared(new THREE.PlaneGeometry(w - 0.26, h - 1.92)),
    rearLower: markShared(new THREE.BoxGeometry(w, 1.12, 0.14)),
    rearUpper: markShared(new THREE.BoxGeometry(w, 0.44, 0.14)),
    rearGlass: markShared(new THREE.PlaneGeometry(w - 0.34, h - 2.08)),
    roof: markShared(new THREE.BoxGeometry(w, 0.14, len)),
    ceiling: markShared(new THREE.PlaneGeometry(w - 0.2, len - 0.3)),
    acPod: markShared(new THREE.BoxGeometry(1.55, 0.24, isExpress ? 3.8 : 2.6)),
    upperBeam: markShared(new THREE.BoxGeometry(0.1, 0.28, len)),
    pillar: markShared(new THREE.BoxGeometry(0.1, winH, 0.12)),
    sideGlassR: markShared(new THREE.PlaneGeometry(len - 0.4, winH - 0.08)),
    sideGlassL: markShared(new THREE.PlaneGeometry(rearLeftLen - 0.2, winH - 0.08)),
    frontNum: markShared(new THREE.PlaneGeometry(2.22, 0.38)),
    rearNum: markShared(new THREE.PlaneGeometry(0.85, 0.32)),
    wheel: wGeo,
    headlight: markShared(new THREE.BoxGeometry(0.42, 0.18, 0.08)),
    taillight: markShared(new THREE.BoxGeometry(0.46, 0.2, 0.08))
  };
}

export class MaharashtraBusSystem {
  constructor(scene, multiRes = null) {
    this.scene = scene;
    this.multiRes = multiRes;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.busGraph = staticLoader.loadBusRoutesGraph();
    this.stops = this.busGraph.stops || [];
    this.routes = this.busGraph.routes || [];
    this.stopByNodeId = new Map(this.stops.map((s) => [s.nodeId, s]));
    this.buses = [];
    this.ridingBus = null;
    this.cabinOwnerBus = null;
    this.lastShelterSignTone = '#edf2f7';

    this.routeNumMatCache = new Map();
    this.routeFrontMatCache = new Map();
    this.shelterSignMatCache = new Map();
    this.shelterMapMatCache = new Map();
    this.shelterSignMats = [];

    this._initSharedResources();
    this._initSharedPassengerCabin();

    this.tmpMat = new THREE.Matrix4();
    this.tmpQuat = new THREE.Quaternion();
    this.tmpRight = new THREE.Vector3();
    this.tmpUp = new THREE.Vector3();
    this.tmpDummy = new THREE.Object3D();
    this.t3ProxyMesh = null;
  }

  _initSharedResources() {
    this.sharedMats = {
      headlightMat: markShared(new THREE.MeshBasicMaterial({ color: '#c4ccd6' })),
      cabinLightMat: markShared(new THREE.MeshBasicMaterial({ color: '#fff3d4' })),
      tailNormalMat: markShared(new THREE.MeshBasicMaterial({ color: '#8f1a24' })),
      tailBrakeMat: markShared(new THREE.MeshBasicMaterial({ color: '#ff2233' })),
      cityBodyMat: markShared(new THREE.MeshStandardMaterial({ color: '#c92331', roughness: 0.58, metalness: 0.08 })),
      cityUpperMat: markShared(new THREE.MeshStandardMaterial({ color: '#f4f2ec', roughness: 0.62, metalness: 0.04 })),
      cityStripeMat: markShared(new THREE.MeshStandardMaterial({ color: '#f2b82e', roughness: 0.52, metalness: 0.1 })),
      expBodyMat: markShared(new THREE.MeshStandardMaterial({ color: '#8e1b26', roughness: 0.58, metalness: 0.08 })),
      expUpperMat: markShared(new THREE.MeshStandardMaterial({ color: '#f2e8d4', roughness: 0.62, metalness: 0.04 })),
      expStripeMat: markShared(new THREE.MeshStandardMaterial({ color: '#d9a432', roughness: 0.52, metalness: 0.1 })),
      interiorWallMat: markShared(new THREE.MeshStandardMaterial({ color: '#d8d4c8', roughness: 0.88, side: THREE.DoubleSide })),
      floorMat: markShared(new THREE.MeshStandardMaterial({ color: '#3b4048', roughness: 0.92 })),
      citySeatMat: markShared(new THREE.MeshStandardMaterial({ color: '#1f538c', roughness: 0.82 })),
      expSeatMat: markShared(new THREE.MeshStandardMaterial({ color: '#7a2530', roughness: 0.82 })),
      poleMat: markShared(new THREE.MeshStandardMaterial({ color: '#cfd6de', roughness: 0.35, metalness: 0.65 })),
      dashMat: markShared(new THREE.MeshStandardMaterial({ color: '#242932', roughness: 0.86 })),
      darkMat: markShared(new THREE.MeshStandardMaterial({ color: '#1b1e24', roughness: 0.92 })),
      glassMat: markShared(new THREE.MeshStandardMaterial({
        color: '#9ec5d8', transparent: true, opacity: 0.22, roughness: 0.14, metalness: 0.25, side: THREE.DoubleSide, depthWrite: false
      })),
      // Shared sidewalk bus shelter materials
      steelMat: markShared(new THREE.MeshStandardMaterial({ color: '#2b3b4e', roughness: 0.65, metalness: 0.25 })),
      cityRoofMat: markShared(new THREE.MeshStandardMaterial({ color: '#b82530', roughness: 0.62, metalness: 0.14 })),
      expRoofMat: markShared(new THREE.MeshStandardMaterial({ color: '#7a1c28', roughness: 0.62, metalness: 0.14 })),
      benchMat: markShared(new THREE.MeshStandardMaterial({ color: '#9aa4b0', roughness: 0.45, metalness: 0.4 })),
      panelGlassMat: markShared(new THREE.MeshStandardMaterial({ color: '#a8cadc', transparent: true, opacity: 0.32, roughness: 0.2, metalness: 0.2 }))
    };

    this.templates = {
      city: buildExteriorTemplateGeos(false),
      express: buildExteriorTemplateGeos(true)
    };

    this.shelterGeos = {
      post: markShared(new THREE.CylinderGeometry(0.06, 0.06, 2.75, 6)),
      roof: markShared(new THREE.BoxGeometry(4.8, 0.14, 1.95)),
      backGlass: markShared(new THREE.BoxGeometry(4.1, 1.65, 0.05)),
      benchSeat: markShared(new THREE.BoxGeometry(3.1, 0.08, 0.46)),
      benchLeg: markShared(new THREE.BoxGeometry(0.08, 0.52, 0.42)),
      signBack: markShared(new THREE.BoxGeometry(3.2, 1.15, 0.1)),
      signFace: markShared(new THREE.PlaneGeometry(3.12, 1.08)),
      mapFrame: markShared(new THREE.BoxGeometry(2.44, 1.82, 0.08)),
      mapFace: markShared(new THREE.PlaneGeometry(2.34, 1.72))
    };
  }

  // SINGLE pooled passenger cabin interior + SINGLE 512x144 Next-Stop LED board shared across ALL 39 buses!
  // Mounted ONLY on the single Tier-1 / player-ridden bus — eliminates 38 idle interiors & 38 idle LED canvases!
  _initSharedPassengerCabin() {
    const cg = new THREE.Group();
    const sm = this.sharedMats;

    // Front bulkhead (dashboard, steering wheel & overhead live Next-Stop LED screen) — anchored to bus front!
    this.cabinFrontGroup = new THREE.Group();
    const dash = new THREE.Mesh(markShared(new THREE.BoxGeometry(2.13, 0.72, 0.65)), sm.dashMat);
    dash.position.set(0, 1.06, -0.55);
    const wheelRim = new THREE.Mesh(markShared(new THREE.TorusGeometry(0.24, 0.03, 6, 14)), sm.darkMat);
    wheelRim.position.set(-0.62, 1.48, -0.92);
    wheelRim.rotation.x = 0.55;

    this.sharedInteriorDisplay = createInteriorNextStopDisplay();
    const displayHousing = new THREE.Mesh(markShared(new THREE.BoxGeometry(1.76, 0.52, 0.1)), sm.dashMat);
    displayHousing.position.set(0, -0.42, -0.42);
    const displayFace = new THREE.Mesh(
      markShared(new THREE.PlaneGeometry(1.66, 0.45)),
      markShared(new THREE.MeshBasicMaterial({ map: this.sharedInteriorDisplay.tex }))
    );
    displayFace.position.set(0, -0.42, -0.48);
    displayFace.rotation.y = Math.PI;
    this.cabinLedGroup = new THREE.Group();
    this.cabinLedGroup.add(displayHousing, displayFace);

    this.cabinFrontGroup.add(dash, wheelRim);
    cg.add(this.cabinFrontGroup, this.cabinLedGroup);

    // Passenger seat benches & rear grab poles (fits cleanly inside both 10.2m City & 11.4m Express buses!)
    this.cabinSeatMeshes = [];
    const seatBaseGeo = markShared(new THREE.BoxGeometry(0.76, 0.12, 0.48));
    const seatBackGeo = markShared(new THREE.BoxGeometry(0.76, 0.58, 0.1));
    const grabGeo = markShared(new THREE.CylinderGeometry(0.022, 0.022, 2.26, 6));
    for (let sz = -4.05; sz <= 2.45; sz += 1.08) {
      for (const sx of [-0.74, 0.74]) {
        const sb = new THREE.Mesh(seatBaseGeo, sm.citySeatMat);
        sb.position.set(sx, 1.08, sz);
        const bk = new THREE.Mesh(seatBackGeo, sm.citySeatMat);
        bk.position.set(sx, 1.42, sz - 0.22);
        cg.add(sb, bk);
        this.cabinSeatMeshes.push(sb, bk);
      }
      // Keep front sightline to overhead Next-Stop LED screen 100% unobstructed!
      if (Math.round(sz) % 2 === 0 && sz < 0.2) {
        const pole = new THREE.Mesh(grabGeo, sm.poleMat);
        pole.position.set(-0.32, 1.81, sz);
        cg.add(pole);
      }
    }

    this.cabinStrip = new THREE.Mesh(markShared(new THREE.BoxGeometry(0.18, 0.05, 8.0)), sm.cabinLightMat);
    this.cabinStrip.position.set(0, 2.96, -0.3);
    cg.add(this.cabinStrip);

    this.sharedCabinGroup = cg;
  }

  _attachSharedCabinTo(bus) {
    if (!bus || !bus.exterior) return;
    if (this.cabinOwnerBus === bus && this.sharedCabinGroup.parent === bus.exterior.group) {
      this._refreshInteriorScreen(bus);
      return;
    }
    if (this.sharedCabinGroup.parent) this.sharedCabinGroup.parent.remove(this.sharedCabinGroup);

    const isExp = bus.type === 'express';
    const tpl = this.templates[isExp ? 'express' : 'city'];
    const seatMat = isExp ? this.sharedMats.expSeatMat : this.sharedMats.citySeatMat;
    for (let i = 0; i < this.cabinSeatMeshes.length; i++) this.cabinSeatMeshes[i].material = seatMat;

    this.cabinFrontGroup.position.set(0, 0, tpl.halfL);
    this.cabinLedGroup.position.set(0, tpl.h, tpl.halfL);
    this.cabinStrip.position.set(0, tpl.h - 0.12, -0.3);

    bus.exterior.group.add(this.sharedCabinGroup);
    this.cabinOwnerBus = bus;
    this._refreshInteriorScreen(bus);
  }

  _detachSharedCabinFrom(bus) {
    if (this.cabinOwnerBus !== bus) return;
    if (this.sharedCabinGroup.parent) this.sharedCabinGroup.parent.remove(this.sharedCabinGroup);
    this.cabinOwnerBus = null;
  }

  _getRouteNumMat(routeNumber, isExpress) {
    const key = `${routeNumber}_${isExpress ? 'e' : 'c'}`;
    if (this.routeNumMatCache.has(key)) return this.routeNumMatCache.get(key);
    const tex = createBusNumberTexture(routeNumber, isExpress);
    const mat = markShared(new THREE.MeshBasicMaterial({ map: tex }));
    this.routeNumMatCache.set(key, mat);
    return mat;
  }

  _getRouteFrontMat(routeNumber, finalStopName, isExpress) {
    const key = `${routeNumber}_${isExpress ? 'e' : 'c'}_${finalStopName || ''}`;
    if (this.routeFrontMatCache.has(key)) return this.routeFrontMatCache.get(key);
    const tex = createBusFrontHeaderTexture(routeNumber, finalStopName, isExpress);
    const mat = markShared(new THREE.MeshBasicMaterial({ map: tex }));
    this.routeFrontMatCache.set(key, mat);
    return mat;
  }

  // Zero-allocation exterior bus shell built strictly from pooled shared geometries & materials!
  _buildExteriorBusShell(routeNumber, isExpress, finalStopName = 'Pune') {
    const tpl = this.templates[isExpress ? 'express' : 'city'];
    const sm = this.sharedMats;
    const bodyMat = isExpress ? sm.expBodyMat : sm.cityBodyMat;
    const upperMat = isExpress ? sm.expUpperMat : sm.cityUpperMat;
    const stripeMat = isExpress ? sm.expStripeMat : sm.cityStripeMat;

    const g = new THREE.Group();
    const chassis = new THREE.Mesh(tpl.chassis, sm.darkMat);
    chassis.position.set(0, 0.5, 0);
    const floor = new THREE.Mesh(tpl.floor, sm.floorMat);
    floor.position.set(0, 0.68, 0);

    const lowerRight = new THREE.Mesh(tpl.lowerRight, bodyMat);
    lowerRight.position.set(-tpl.halfW + 0.05, 1.1, 0);
    const stripeRight = new THREE.Mesh(tpl.stripeRight, stripeMat);
    stripeRight.position.set(-tpl.halfW + 0.05, 1.44, 0);

    const lowerLeftRear = new THREE.Mesh(tpl.lowerLeftRear, bodyMat);
    lowerLeftRear.position.set(tpl.halfW - 0.05, 1.1, -tpl.halfL + tpl.rearLeftLen * 0.5);
    const lowerLeftFront = new THREE.Mesh(tpl.lowerLeftFront, bodyMat);
    lowerLeftFront.position.set(tpl.halfW - 0.05, 1.1, tpl.halfL - tpl.frontLeftLen * 0.5);
    const stripeLeftRear = new THREE.Mesh(tpl.stripeLeftRear, stripeMat);
    stripeLeftRear.position.set(tpl.halfW - 0.05, 1.44, -tpl.halfL + tpl.rearLeftLen * 0.5);

    const doorPivot = new THREE.Group();
    doorPivot.position.set(tpl.halfW - 0.04, 1.64, tpl.doorZCenter);
    const doorPanel = new THREE.Mesh(tpl.doorPanel, upperMat);
    const doorWindow = new THREE.Mesh(tpl.doorWindow, sm.glassMat);
    doorWindow.position.y = 0.28;
    const doorLower = new THREE.Mesh(tpl.doorLower, bodyMat);
    doorLower.position.y = -0.58;
    doorPivot.add(doorPanel, doorWindow, doorLower);

    const frontLower = new THREE.Mesh(tpl.frontLower, bodyMat);
    frontLower.position.set(0, 1.12, tpl.halfL - 0.07);
    const frontStripe = new THREE.Mesh(tpl.frontStripe, stripeMat);
    frontStripe.position.set(0, 1.46, tpl.halfL - 0.07);
    const frontHeader = new THREE.Mesh(tpl.frontHeader, upperMat);
    frontHeader.position.set(0, tpl.h - 0.24, tpl.halfL - 0.09);
    const frontGlass = new THREE.Mesh(tpl.frontGlass, sm.glassMat);
    frontGlass.position.set(0, 1.6 + (tpl.h - 1.92) * 0.5, tpl.halfL - 0.02);

    const rearLower = new THREE.Mesh(tpl.rearLower, bodyMat);
    rearLower.position.set(0, 1.18, -tpl.halfL + 0.07);
    const rearUpper = new THREE.Mesh(tpl.rearUpper, upperMat);
    rearUpper.position.set(0, tpl.h - 0.24, -tpl.halfL + 0.07);
    const rearGlass = new THREE.Mesh(tpl.rearGlass, sm.glassMat);
    rearGlass.position.set(0, 1.72 + (tpl.h - 2.08) * 0.5, -tpl.halfL + 0.03);

    const roof = new THREE.Mesh(tpl.roof, upperMat);
    roof.position.set(0, tpl.h, 0);
    const ceiling = new THREE.Mesh(tpl.ceiling, sm.interiorWallMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, tpl.h - 0.09, 0);
    const acPod = new THREE.Mesh(tpl.acPod, upperMat);
    acPod.position.set(0, tpl.h + 0.16, -0.4);

    const upperBeamR = new THREE.Mesh(tpl.upperBeam, upperMat);
    upperBeamR.position.set(-tpl.halfW + 0.05, tpl.h - 0.18, 0);
    const upperBeamL = new THREE.Mesh(tpl.upperBeam, upperMat);
    upperBeamL.position.set(tpl.halfW - 0.05, tpl.h - 0.18, 0);

    for (let pz = -tpl.halfL + 0.15; pz <= tpl.halfL - 0.15; pz += 1.65) {
      const pR = new THREE.Mesh(tpl.pillar, upperMat);
      pR.position.set(-tpl.halfW + 0.05, tpl.winY, pz);
      g.add(pR);
      if (Math.abs(pz - tpl.doorZCenter) > tpl.doorW * 0.45) {
        const pL = new THREE.Mesh(tpl.pillar, upperMat);
        pL.position.set(tpl.halfW - 0.05, tpl.winY, pz);
        g.add(pL);
      }
    }

    const sideGlassR = new THREE.Mesh(tpl.sideGlassR, sm.glassMat);
    sideGlassR.position.set(-tpl.halfW + 0.04, tpl.winY, 0);
    sideGlassR.rotation.y = -Math.PI / 2;
    const sideGlassL = new THREE.Mesh(tpl.sideGlassL, sm.glassMat);
    sideGlassL.position.set(tpl.halfW - 0.04, tpl.winY, -tpl.halfL + tpl.rearLeftLen * 0.5);
    sideGlassL.rotation.y = Math.PI / 2;

    const numMat = this._getRouteNumMat(routeNumber, isExpress);
    const frontMat = this._getRouteFrontMat(routeNumber, finalStopName, isExpress);
    const frontNumBoard = new THREE.Mesh(tpl.frontNum, frontMat);
    frontNumBoard.position.set(0, tpl.h - 0.24, tpl.halfL + 0.02);
    const rearNumBoard = new THREE.Mesh(tpl.rearNum, numMat);
    rearNumBoard.position.set(0, tpl.h - 0.24, -tpl.halfL - 0.02);
    rearNumBoard.rotation.y = Math.PI;

    for (const [wx, wz] of [
      [-tpl.halfW + 0.08, tpl.halfL - 1.9], [tpl.halfW - 0.08, tpl.halfL - 1.9],
      [-tpl.halfW + 0.08, -tpl.halfL + 2.2], [tpl.halfW - 0.08, -tpl.halfL + 2.2]
    ]) {
      const wh = new THREE.Mesh(tpl.wheel, sm.darkMat);
      wh.position.set(wx, 0.48, wz);
      g.add(wh);
    }

    const hlL = new THREE.Mesh(tpl.headlight, sm.headlightMat);
    hlL.position.set(-0.78, 0.88, tpl.halfL + 0.01);
    const hlR = new THREE.Mesh(tpl.headlight, sm.headlightMat);
    hlR.position.set(0.78, 0.88, tpl.halfL + 0.01);

    const tlL = new THREE.Mesh(tpl.taillight, sm.tailNormalMat);
    tlL.position.set(-0.82, 0.94, -tpl.halfL - 0.01);
    const tlR = new THREE.Mesh(tpl.taillight, sm.tailNormalMat);
    tlR.position.set(0.82, 0.94, -tpl.halfL - 0.01);

    g.add(
      chassis, floor, lowerRight, stripeRight, lowerLeftRear, lowerLeftFront, stripeLeftRear,
      doorPivot, frontLower, frontStripe, frontHeader, frontGlass, rearLower, rearUpper, rearGlass,
      roof, ceiling, acPod, upperBeamR, upperBeamL, sideGlassR, sideGlassL,
      frontNumBoard, rearNumBoard, hlL, hlR, tlL, tlR
    );

    return {
      group: g,
      frontNumBoard,
      doorPivot,
      doorClosedZ: tpl.doorZCenter,
      doorOpenZ: tpl.doorZCenter - 1.02,
      tlL,
      tlR,
      halfW: tpl.halfW + 0.04,
      halfL: tpl.halfL + 0.04,
      height: tpl.h
    };
  }

  buildStaticSheltersAndFleet(map) {
    this._buildSidewalkBusShelters(map);
    this._spawnBusFleet(map);
  }

  _getShelterSignMat(stop) {
    if (this.shelterSignMatCache.has(stop.id)) return this.shelterSignMatCache.get(stop.id);
    const signTex = createBusStopSignTexture(stop);
    const signMat = markShared(new THREE.MeshBasicMaterial({ map: signTex, color: this.lastShelterSignTone }));
    this.shelterSignMatCache.set(stop.id, signMat);
    this.shelterSignMats.push(signMat);
    return signMat;
  }

  _getShelterMapMat(stop, map) {
    if (this.shelterMapMatCache.has(stop.id)) return this.shelterMapMatCache.get(stop.id);
    const mapTex = createBusStopRouteMapPosterTexture(stop, this.routes, map);
    const mapMat = markShared(new THREE.MeshBasicMaterial({ map: mapTex, color: this.lastShelterSignTone }));
    this.shelterMapMatCache.set(stop.id, mapMat);
    this.shelterSignMats.push(mapMat);
    return mapMat;
  }

  _buildSidewalkBusShelters(map) {
    const sm = this.sharedMats;
    const sgGeos = this.shelterGeos;

    const buildShelterAt = (stop, x, y, z, yaw, dataTier) => {
      const sg = new THREE.Group();
      sg.position.set(x, y, z);
      sg.rotation.y = yaw;
      const isExpOnly = stop.kind === 'express';

      // Tier 3 reduced approximation: roof canopy + 2 posts only (zero glass, zero bench, zero 512x192 sign canvas!)
      const postXs = dataTier === 2 ? [-2.1, 0, 2.1] : [-2.1, 2.1];
      for (const px of postXs) {
        const post = new THREE.Mesh(sgGeos.post, sm.steelMat);
        post.position.set(px, 1.38, -0.75);
        sg.add(post);
      }
      const roof = new THREE.Mesh(sgGeos.roof, isExpOnly ? sm.expRoofMat : sm.cityRoofMat);
      roof.position.set(0, 2.78, -0.05);
      roof.rotation.x = 0.06;
      sg.add(roof);

      if (dataTier === 3) return sg;

      // Tier 2 FULL detail: glass back, waiting bench, AND lazy-cached bilingual Marathi/English route sign!
      const backGlass = new THREE.Mesh(sgGeos.backGlass, sm.panelGlassMat);
      backGlass.position.set(0, 1.45, -0.75);
      const benchSeat = new THREE.Mesh(sgGeos.benchSeat, sm.benchMat);
      benchSeat.position.set(0, 0.52, -0.42);
      const benchLegL = new THREE.Mesh(sgGeos.benchLeg, sm.steelMat);
      benchLegL.position.set(-1.25, 0.26, -0.42);
      const benchLegR = new THREE.Mesh(sgGeos.benchLeg, sm.steelMat);
      benchLegR.position.set(1.25, 0.26, -0.42);

      const signMat = this._getShelterSignMat(stop);
      const signBack = new THREE.Mesh(sgGeos.signBack, sm.steelMat);
      signBack.position.set(0, 3.42, 0.65);
      const signF = new THREE.Mesh(sgGeos.signFace, signMat);
      signF.position.set(0, 3.42, 0.71);
      const signB = new THREE.Mesh(sgGeos.signFace, signMat);
      signB.position.set(0, 3.42, 0.59);
      signB.rotation.y = Math.PI;

      // Route Map Poster mounted on the shelter back panel showing Pune road map + colored routes stopping here!
      const mapMat = this._getShelterMapMat(stop, map);
      const mapFrame = new THREE.Mesh(sgGeos.mapFrame, sm.steelMat);
      mapFrame.position.set(0, 1.56, -0.71);
      const mapFaceF = new THREE.Mesh(sgGeos.mapFace, mapMat);
      mapFaceF.position.set(0, 1.56, -0.665);
      const mapFaceB = new THREE.Mesh(sgGeos.mapFace, mapMat);
      mapFaceB.position.set(0, 1.56, -0.755);
      mapFaceB.rotation.y = Math.PI;

      sg.add(backGlass, benchSeat, benchLegL, benchLegR, signBack, signF, signB, mapFrame, mapFaceF, mapFaceB);
      return sg;
    };

    const registerShelter = (id, stop, x, y, z, yaw) => {
      if (this.multiRes) {
        this.multiRes.register({
          id,
          kind: 'bus_shelter',
          x,
          y,
          z,
          radius: 3.0,
          hasInteraction: false,
          t2Radius: 240,
          t3Radius: 550,
          t4Radius: 550,
          parentGroup: this.group,
          onLoadData: (dataTier) => buildShelterAt(stop, x, y, z, yaw, dataTier),
          onUnloadData: (_t, obj) => disposeThreeObject(obj)
        });
      } else {
        this.group.add(buildShelterAt(stop, x, y, z, yaw, 2));
      }
    };

    for (const stop of this.stops) {
      stop.y = map.getDriveSurfaceHeight(stop.x, stop.z) + 0.22;
      registerShelter(`bus_shelter_${stop.id}`, stop, stop.x, stop.y, stop.z, stop.shelterYaw);

      // Paired opposite-sidewalk shelter with bench, shade roof, sign & route map poster for return-direction buses!
      if (Number.isFinite(stop.oppX) && Number.isFinite(stop.oppZ)) {
        const oppY = map.getDriveSurfaceHeight(stop.oppX, stop.oppZ) + 0.22;
        registerShelter(
          `bus_shelter_${stop.id}_opp`,
          stop,
          stop.oppX,
          oppY,
          stop.oppZ,
          Number.isFinite(stop.oppYaw) ? stop.oppYaw : stop.shelterYaw + Math.PI
        );
      }
    }
  }

  _spawnBusFleet(map) {
    let proxyCounter = 0;

    let routeIdx = 0;
    for (const route of this.routes) {
      const loop = buildBidirectionalRouteLoop(route, map, this.stopByNodeId);
      if (loop.pts.length < 2 || !loop.stopEvents.length) continue;

      const isExpress = route.type === 'express';
      const tpl = this.templates[isExpress ? 'express' : 'city'];
      const cruiseSpeed = isExpress ? 23.5 : 12.2;
      const estLoopSec = loop.totalLen / cruiseSpeed + loop.stopEvents.length * (route.stopDwellSec || 5.0);
      const busCount = Math.max(2, Math.min(isExpress ? 9 : 4, Math.round(estLoopSec / (route.headwayRealSec || 48))));
      const routePhase = (routeIdx++ * 53) % Math.max(100, loop.totalLen);

      for (let b = 0; b < busCount; b++) {
        let initDist = (routePhase + (b / busCount) * loop.totalLen) % loop.totalLen;
        // Ensure no two buses from different routes ever spawn overlapping at shared terminals!
        for (let attempt = 0; attempt < 10; attempt++) {
          const sp = sampleLoop(loop, initDist);
          const overlaps = this.buses.some((o) => Math.hypot(o.pos.x - sp.pos.x, o.pos.z - sp.pos.z) < 16);
          if (!overlaps) break;
          initDist = (initDist + 22) % loop.totalLen;
        }
        let nextStopIdx = loop.stopEvents.findIndex((se) => se.s > initDist + 8);
        if (nextStopIdx < 0) nextStopIdx = 0;

        const bus = {
          id: `bus_${route.routeNumber}_${b}`,
          routeNumber: route.routeNumber,
          type: route.type,
          agency: route.agency,
          route,
          loop,
          exterior: null,
          proxyIdx: proxyCounter++,
          proxyActive: false,
          interactionEnabled: false,
          dist: initDist,
          speed: cruiseSpeed * 0.7,
          cruiseSpeed,
          state: 'moving',
          stopTimer: 0,
          dwellDuration: route.stopDwellSec || 5.0,
          nextStopIdx,
          currentStop: null,
          doorOpenAmt: 0,
          isBraking: false,
          lateralOffset: 0,
          targetLateralOffset: 0,
          overtakeTimer: 0,
          pos: new THREE.Vector3(),
          fwd: new THREE.Vector3(0, 0, 1),
          yaw: 0,
          halfW: tpl.halfW + 0.04,
          halfL: tpl.halfL + 0.04,
          boundR: Math.hypot(tpl.halfW, tpl.halfL),
          height: tpl.h,
          len: tpl.len,
          loadable: null
        };

        this._syncBusTransform(bus, map, 1.0);

        if (this.multiRes) {
          bus.loadable = this.multiRes.register({
            id: bus.id,
            kind: 'bus',
            x: bus.pos.x,
            y: bus.pos.y,
            z: bus.pos.z,
            radius: 6.0,
            hasInteraction: true,
            t1Radius: 12,
            t2Radius: 135,
            t3Radius: 520,
            t4Radius: 520,
            parentGroup: this.group,
            onLoadData: (dataTier) => {
              if (dataTier === 2) {
                bus.proxyActive = false;
                const isRet = bus.dist >= bus.loop.outboundLen;
                const termName = isRet ? bus.loop.returnTerminus : bus.loop.outboundTerminus;
                bus.exterior = this._buildExteriorBusShell(bus.routeNumber, isExpress, termName);
                this._syncBusTransform(bus, map, 1.0);
                return bus.exterior.group;
              }
              if (dataTier === 3) {
                bus.proxyActive = true;
                return null;
              }
              return null;
            },
            onUnloadData: (oldTier, obj) => {
              bus.proxyActive = false;
              if (this.cabinOwnerBus === bus) this._detachSharedCabinFrom(bus);
              if (oldTier === 2) bus.exterior = null;
              if (obj) disposeThreeObject(obj);
            },
            onEnableInteraction: () => {
              bus.interactionEnabled = true;
              if (!this.ridingBus || this.ridingBus === bus) {
                this._attachSharedCabinTo(bus);
              }
            },
            onDisableInteraction: () => {
              bus.interactionEnabled = false;
              if (this.ridingBus !== bus) this._detachSharedCabinFrom(bus);
            }
          });
        } else {
          const isRet = bus.dist >= bus.loop.outboundLen;
          const termName = isRet ? bus.loop.returnTerminus : bus.loop.outboundTerminus;
          bus.exterior = this._buildExteriorBusShell(bus.routeNumber, isExpress, termName);
          this.group.add(bus.exterior.group);
          this._syncBusTransform(bus, map, 1.0);
        }

        this.buses.push(bus);
      }
    }

    // Single global InstancedMesh for ALL Tier-3 buses (135–520 m: 12-tri colored proxy box in 1 draw call!)
    if (this.buses.length) {
      const proxyGeo = markShared(new THREE.BoxGeometry(1, 1, 1));
      const proxyMat = markShared(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.72, metalness: 0.05 }));
      this.t3ProxyMesh = new THREE.InstancedMesh(proxyGeo, proxyMat, this.buses.length);
      this.t3ProxyMesh.frustumCulled = false;
      const cityCol = new THREE.Color('#c92331');
      const expCol = new THREE.Color('#8e1b26');
      const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
      for (const b of this.buses) {
        this.t3ProxyMesh.setColorAt(b.proxyIdx, b.type === 'express' ? expCol : cityCol);
        this.t3ProxyMesh.setMatrixAt(b.proxyIdx, zeroMat);
      }
      if (this.t3ProxyMesh.instanceColor) this.t3ProxyMesh.instanceColor.needsUpdate = true;
      this.t3ProxyMesh.instanceMatrix.needsUpdate = true;
      this.group.add(this.t3ProxyMesh);
    }
  }

  setRidingBus(bus) {
    if (this.ridingBus && this.ridingBus !== bus) {
      if (this.ridingBus.loadable) this.ridingBus.loadable.forcedTier = null;
      this._detachSharedCabinFrom(this.ridingBus);
    }
    this.ridingBus = bus || null;
    if (bus) {
      if (bus.loadable) {
        bus.loadable.forcedTier = 1;
        bus.loadable.applyTier(1);
      }
      this._attachSharedCabinTo(bus);
    }
  }

  _refreshInteriorScreen(bus) {
    if (this.cabinOwnerBus !== bus || !this.sharedInteriorDisplay) return;
    const ev = bus.state === 'stopped' && bus.currentStop
      ? bus.currentStop
      : bus.loop.stopEvents[bus.nextStopIdx];
    const st = ev?.stop;
    this.sharedInteriorDisplay.draw({
      routeNumber: bus.routeNumber,
      isExpress: bus.type === 'express',
      nextStopName: st?.name || 'Pune',
      nextStopMarathi: st?.marathiName || ''
    });
  }

  _syncBusTransform(bus, map, blend = 1.0) {
    const sample = sampleLoop(bus.loop, bus.dist);
    const rightX = -sample.tan.z;
    const rightZ = sample.tan.x;
    const lat = bus.lateralOffset || 0;
    const px = sample.pos.x + rightX * lat;
    const pz = sample.pos.z + rightZ * lat;
    const py = lat !== 0 ? map.getDriveSurfaceHeight(px, pz) + 0.04 : sample.pos.y;

    bus.pos.set(px, py, pz);
    bus.fwd.copy(sample.tan);
    bus.yaw = Math.atan2(sample.tan.x, sample.tan.z);

    if (bus.loadable) bus.loadable.setPosition(bus.pos.x, bus.pos.y, bus.pos.z);

    if (!bus.exterior) return;

    const gNorm = map.getNormalAt(px, pz);
    this.tmpRight.crossVectors(gNorm, sample.tan);
    if (this.tmpRight.lengthSq() < 1e-4) this.tmpRight.set(1, 0, 0);
    else this.tmpRight.normalize();
    this.tmpUp.crossVectors(sample.tan, this.tmpRight).normalize();

    this.tmpMat.makeBasis(this.tmpRight, this.tmpUp, sample.tan);
    this.tmpQuat.setFromRotationMatrix(this.tmpMat);

    bus.exterior.group.position.copy(bus.pos);
    if (blend >= 0.99) bus.exterior.group.quaternion.copy(this.tmpQuat);
    else bus.exterior.group.quaternion.slerp(this.tmpQuat, blend);

    // Smooth pneumatic passenger door slide
    const targetDoor = bus.state === 'stopped' ? 1 : 0;
    bus.doorOpenAmt += (targetDoor - bus.doorOpenAmt) * Math.min(1, blend * 1.4);
    bus.exterior.doorPivot.position.z =
      bus.exterior.doorClosedZ + (bus.doorOpenAmt || 0) * (bus.exterior.doorOpenZ - bus.exterior.doorClosedZ);
    bus.exterior.doorPivot.position.x = bus.exterior.halfW - 0.04 + (bus.doorOpenAmt || 0) * 0.14;

    // Swap front destination header board automatically between outbound & return terminus!
    if (bus.exterior.frontNumBoard) {
      const isRet = sample.d >= bus.loop.outboundLen;
      const termName = isRet ? bus.loop.returnTerminus : bus.loop.outboundTerminus;
      const wantMat = this._getRouteFrontMat(bus.routeNumber, termName, bus.type === 'express');
      if (bus.exterior.frontNumBoard.material !== wantMat) {
        bus.exterior.frontNumBoard.material = wantMat;
      }
    }

    // Update brake light shared material swap (zero per-bus materials!)
    const tlMat = bus.isBraking || bus.state === 'stopped' ? this.sharedMats.tailBrakeMat : this.sharedMats.tailNormalMat;
    if (bus.exterior.tlL.material !== tlMat) {
      bus.exterior.tlL.material = tlMat;
      bus.exterior.tlR.material = tlMat;
    }
  }

  applyTiming(timingId) {
    const dist = getCityLightDistribution(timingId);
    const on = dist.headlightsOn;
    this.sharedMats.headlightMat.color.set(on ? '#fff0c8' : '#b8c0cc');
    this.sharedMats.cabinLightMat.color.set(on ? '#fff2cc' : '#dad8d0');
    this.lastShelterSignTone = !dist.streetlightsOn ? '#edf2f7' : timingId === 'late_night' ? '#a6b6c8' : '#bccad8';
    for (const sm of this.shelterSignMats) sm.color.set(this.lastShelterSignTone);
  }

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
    const leftX = Math.cos(bus.yaw);
    const leftZ = -Math.sin(bus.yaw);
    const fwdX = Math.sin(bus.yaw);
    const fwdZ = Math.cos(bus.yaw);
    const ax = bus.pos.x + leftX * (bus.halfW + 1.35) + fwdX * (bus.halfL - 1.6);
    const az = bus.pos.z + leftZ * (bus.halfW + 1.35) + fwdZ * (bus.halfL - 1.6);
    const ay = map.getWalkableSupportAt(ax, az, bus.pos.y + 0.4).supportY;
    return { x: ax, y: ay, z: az, yaw: Math.atan2(leftX, leftZ) };
  }

  updateRidingCamera(bus, camera, lookYaw = 0, lookPitch = 0) {
    if (!bus) return;
    if (!bus.exterior && bus.loadable) {
      bus.loadable.forcedTier = 1;
      bus.loadable.applyTier(1);
    }
    if (!bus.exterior) return;
    const g = bus.exterior.group;
    g.updateMatrixWorld();
    const localEye = new THREE.Vector3(0.45, 2.04, 0.55);
    const worldEye = localEye.applyMatrix4(g.matrixWorld);
    camera.position.copy(worldEye);

    const viewYaw = bus.yaw + lookYaw;
    const viewPitch = Math.max(-0.45, Math.min(0.48, lookPitch));
    const lookDist = 18;
    camera.lookAt(
      worldEye.x + Math.sin(viewYaw) * Math.cos(viewPitch) * lookDist,
      worldEye.y + Math.sin(viewPitch) * lookDist,
      worldEye.z + Math.cos(viewYaw) * Math.cos(viewPitch) * lookDist
    );
  }

  update(dt, map, player, playerRidingBus = null, trafficVehicles = null) {
    const zeroMat = this.tmpMat.makeScale(0, 0, 0);
    let proxyUpdated = false;

    for (const bus of this.buses) {
      if (bus.state === 'stopped') {
        bus.stopTimer -= dt;
        bus.speed = 0;
        bus.isBraking = true;
        bus.targetLateralOffset = 0;
        bus.lateralOffset += (0 - bus.lateralOffset) * Math.min(1, dt * 3.0);
        if (bus.stopTimer <= 0) {
          bus.state = 'moving';
          bus.currentStop = null;
          bus.nextStopIdx = (bus.nextStopIdx + 1) % bus.loop.stopEvents.length;
          this._refreshInteriorScreen(bus);
        }
        this._syncBusTransform(bus, map, Math.min(1, dt * 8));
      } else {
        const nextEv = bus.loop.stopEvents[bus.nextStopIdx];
        let distToStop = nextEv.s - bus.dist;
        if (distToStop < -12) distToStop += bus.loop.totalLen;

        const inOldCity = map.isInsideOldCity(bus.pos.x, bus.pos.z);
        const slowSpeed = bus.type === 'city' && inOldCity
          ? 8.8
          : bus.cruiseSpeed;
        let targetSpeed = slowSpeed;
        if (distToStop < 38) {
          const ratio = Math.max(0, distToStop / 38);
          targetSpeed = Math.min(targetSpeed, 1.4 + (slowSpeed - 1.4) * Math.sqrt(ratio));
        }

        // Right vector in XZ (Indian left-hand traffic overtakes to the right, toward road center!)
        const fLen0 = Math.hypot(bus.fwd.x, bus.fwd.z) || 1;
        const fx = bus.fwd.x / fLen0;
        const fz = bus.fwd.z / fLen0;
        const rx = -fz;
        const rz = fx;

        // Gather nearby obstructions (other buses + AI traffic + player car) for collision avoidance & overtaking!
        let wantOvertake = false;
        let rightLaneBlocked = inOldCity || distToStop < 34;
        let origLaneOccupied = false;

        const checkObstacle = (ox, oy, oz, ofx, ofz, oHalfW, oHalfL, oSpeed, oId, isBus) => {
          if (Math.abs(oy - bus.pos.y) > 3.0) return;
          const dx = ox - bus.pos.x;
          const dz = oz - bus.pos.z;
          const dSq = dx * dx + dz * dz;
          if (dSq > 38 * 38 || dSq < 0.01) return;

          const fwdDist = dx * fx + dz * fz;
          const latSigned = dx * rx + dz * rz; // 0 = dead ahead in our current lane, +3.25 = right overtake lane
          const headingDot = fx * ofx + fz * ofz;

          // Check if our right overtaking lane is occupied or has oncoming traffic
          if (!rightLaneBlocked) {
            if (latSigned > 1.0 && latSigned < 5.4 && fwdDist > -12 && fwdDist < 34) {
              rightLaneBlocked = true;
            } else if (headingDot < -0.35 && latSigned > 0.6 && latSigned < 6.0 && fwdDist > 0 && fwdDist < 42) {
              rightLaneBlocked = true;
            }
          }

          // While overtaking, check if original left lane is still occupied beside us before merging back
          if (bus.lateralOffset > 0.6 && latSigned < -0.6 && latSigned > -5.2 && fwdDist > -(bus.halfL + oHalfL + 2.5) && fwdDist < bus.halfL + oHalfL + 4.0) {
            origLaneOccupied = true;
          }

          // Ahead in our current lane -> either overtake or brake smoothly so buses NEVER clip through each other!
          const latClear = bus.halfW + oHalfW + 0.65;
          if (fwdDist > 0 && Math.abs(latSigned) < latClear) {
            const minGap = bus.halfL + oHalfL + (isBus ? 4.2 : 3.6);
            if (headingDot > 0.35) {
              // Same-direction vehicle ahead
              if (fwdDist < minGap + 18 && (oSpeed < 1.8 || oSpeed < slowSpeed * 0.72) && !rightLaneBlocked && bus.lateralOffset < 1.2) {
                wantOvertake = true;
              } else if (fwdDist < minGap + 15) {
                const ratio = Math.max(0, (fwdDist - minGap) / 15);
                const followSpeed = fwdDist <= minGap ? 0 : oSpeed * 0.9 + (targetSpeed - oSpeed * 0.9) * ratio;
                targetSpeed = Math.min(targetSpeed, Math.max(0, followSpeed));
              }
            } else if (fwdDist < minGap + 10) {
              // Crossing / merging / head-on conflict at junction: deterministic tie-breaker prevents deadlock!
              const shouldYield = oSpeed > 1.0 || !isBus || bus.id > oId;
              if (shouldYield) {
                const ratio = Math.max(0, (fwdDist - minGap) / 10);
                targetSpeed = Math.min(targetSpeed, fwdDist <= minGap ? 0 : slowSpeed * ratio * 0.5);
              }
            }
          }
        };

        for (let j = 0; j < this.buses.length; j++) {
          const ob = this.buses[j];
          if (ob === bus) continue;
          const obFLen = Math.hypot(ob.fwd.x, ob.fwd.z) || 1;
          checkObstacle(ob.pos.x, ob.pos.y, ob.pos.z, ob.fwd.x / obFLen, ob.fwd.z / obFLen, ob.halfW, ob.halfL, ob.speed, ob.id, true);
        }

        if (trafficVehicles) {
          for (let j = 0; j < trafficVehicles.length; j++) {
            const tv = trafficVehicles[j];
            const tvFLen = Math.hypot(tv.fwd.x, tv.fwd.z) || 1;
            checkObstacle(tv.pos.x, tv.pos.y, tv.pos.z, tv.fwd.x / tvFLen, tv.fwd.z / tvFLen, tv.halfW, tv.halfL, tv.speed, tv.id, false);
          }
        }

        if (player && !playerRidingBus) {
          const pFx = Math.sin(player.yaw);
          const pFz = Math.cos(player.yaw);
          checkObstacle(player.pos.x, player.pos.y, player.pos.z, pFx, pFz, 0.96, 2.21, Math.abs(player.speed), 'player', false);
        }

        // Smooth overtaking lane-change controller
        if (wantOvertake && !rightLaneBlocked) {
          bus.targetLateralOffset = 3.25;
          bus.overtakeTimer = 2.6;
        } else if (bus.overtakeTimer > 0) {
          bus.overtakeTimer = Math.max(0, bus.overtakeTimer - dt);
          if (bus.overtakeTimer <= 0 && !origLaneOccupied) {
            bus.targetLateralOffset = 0;
          }
        } else if (!origLaneOccupied || distToStop < 34) {
          bus.targetLateralOffset = 0;
        }

        const latRate = Math.min(1, dt * 2.4);
        bus.lateralOffset += (bus.targetLateralOffset - bus.lateralOffset) * latRate;
        if (Math.abs(bus.lateralOffset) < 0.02 && bus.targetLateralOffset === 0) bus.lateralOffset = 0;

        const braking = targetSpeed < bus.speed - 0.4;
        bus.speed = braking
          ? Math.max(targetSpeed, bus.speed - 5.2 * dt)
          : Math.min(targetSpeed, bus.speed + 2.5 * dt);
        bus.speed = Math.max(0, bus.speed);
        bus.isBraking = braking || bus.speed < 0.8;

        const step = bus.speed * dt;
        if (distToStop <= step + 0.85 && distToStop >= -4) {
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

        // Hard OBB safety net against other buses: prevent ANY residual overlap!
        for (let j = 0; j < this.buses.length; j++) {
          const ob = this.buses[j];
          if (ob === bus || Math.abs(ob.pos.y - bus.pos.y) > 3.0) continue;
          const dx = ob.pos.x - bus.pos.x;
          const dz = ob.pos.z - bus.pos.z;
          const rSum = bus.boundR + ob.boundR;
          if (dx * dx + dz * dz >= rSum * rSum) continue;
          const obFLen = Math.hypot(ob.fwd.x, ob.fwd.z) || 1;
          const hit = testObb2D(
            { x: bus.pos.x, z: bus.pos.z, fx, fz, halfW: bus.halfW, halfL: bus.halfL, boundR: bus.boundR },
            { x: ob.pos.x, z: ob.pos.z, fx: ob.fwd.x / obFLen, fz: ob.fwd.z / obFLen, halfW: ob.halfW, halfL: ob.halfL, boundR: ob.boundR }
          );
          const fwdProj = dx * fx + dz * fz;
          if (hit && (fwdProj > 0.2 || (Math.abs(fwdProj) <= 0.2 && bus.id > ob.id))) {
            // Pull back cleanly behind the blocking bus & halt
            bus.dist = ((bus.dist - Math.min(step + hit.overlap + 0.4, 3.0)) % bus.loop.totalLen + bus.loop.totalLen) % bus.loop.totalLen;
            bus.speed = 0;
            bus.isBraking = true;
            this._syncBusTransform(bus, map, 1.0);
          }
        }

        // Solid OBB collision against player car ONLY when bus is in Tier 1/2 (nearby!)
        if (bus.exterior && player && !playerRidingBus && Math.abs(player.pos.y - bus.pos.y) < 3.0) {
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
              halfW: bus.halfW,
              halfL: bus.halfL,
              boundR: bus.boundR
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

      // Sync Tier-3 single-draw-call proxy instance matrix
      if (this.t3ProxyMesh) {
        if (bus.proxyActive) {
          this.tmpDummy.position.set(bus.pos.x, bus.pos.y + bus.height * 0.52, bus.pos.z);
          this.tmpDummy.rotation.set(0, bus.yaw, 0);
          this.tmpDummy.scale.set(2.48, bus.height, bus.len);
          this.tmpDummy.updateMatrix();
          this.t3ProxyMesh.setMatrixAt(bus.proxyIdx, this.tmpDummy.matrix);
        } else {
          this.t3ProxyMesh.setMatrixAt(bus.proxyIdx, zeroMat);
        }
        proxyUpdated = true;
      }
    }

    if (proxyUpdated && this.t3ProxyMesh) {
      this.t3ProxyMesh.instanceMatrix.needsUpdate = true;
    }
  }

  getStats() {
    return {
      stopCount: this.stops.length,
      routeCount: this.routes.length,
      activeBusCount: this.buses.length,
      cityBusCount: this.buses.filter((b) => b.type === 'city').length,
      expressBusCount: this.buses.filter((b) => b.type === 'express').length,
      mountedFullBuses: this.buses.filter((b) => Boolean(b.exterior)).length,
      proxyTier3Buses: this.buses.filter((b) => b.proxyActive).length,
      cabinOwnerBusId: this.cabinOwnerBus?.id || null,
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
