// Always-Visible Static Pune City Minimap (bottom-left corner) backed by StaticLoader map data:
// Shows Neighbourhood ~500m straight-line polygons (including non-circular Old City),
// road network + 3 Highways + Sahyadri Tunnel + Lonavala Lakes, Sidewalk Bus Stops,
// live Maharashtra City/Express Buses, live GPS route, parked car & 360° player arrow.

export class StaticPuneMinimap {
  constructor(canvas, map, onSelectLandmark) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.map = map;
    this.onSelectLandmark = onSelectLandmark;

    // Static North-Up bounding box derived directly from StaticLoader WORLD_BOUNDS
    const b = map.bounds || { minX: -3100, maxX: 2350, minZ: -4050, maxZ: 2250 };
    this.minX = b.minX + 180;
    this.maxX = b.maxX - 120;
    this.minZ = b.minZ + 180;
    this.maxZ = b.maxZ - 140;

    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = 248;
    this.height = 286;
    this.canvas.width = this.width * this.dpr;
    this.canvas.height = this.height * this.dpr;
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;

    this.landmarks = Object.values(map.nodes).filter((n) => n.landmark);
    this._bindClick();
  }

  worldToMap(wx, wz) {
    const pad = 16;
    const usableW = this.width - pad * 2;
    const usableH = this.height - pad * 2;
    const nx = (wx - this.minX) / (this.maxX - this.minX);
    const nz = (wz - this.minZ) / (this.maxZ - this.minZ);
    return {
      x: pad + nx * usableW,
      y: pad + nz * usableH
    };
  }

  _bindClick() {
    this.canvas.addEventListener('click', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;

      let best = null;
      let bestDist = 26;
      for (const lm of this.landmarks) {
        const p = this.worldToMap(lm.x, lm.z);
        const d = Math.hypot(cx - p.x, cy - p.y);
        if (d < bestDist) {
          bestDist = d;
          best = lm;
        }
      }

      if (best && this.onSelectLandmark) {
        this.onSelectLandmark(best.id);
      }
    });
  }

  render({
    player,
    walker = null,
    ridingBus = null,
    isWalking = false,
    routePoints,
    activeTargetId,
    trafficVehicles,
    buses = null,
    busStops = null,
    elapsed,
    accentColor = '#6fffe9'
  }) {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // 1. Clean nocturnal/slate map backdrop
    ctx.fillStyle = 'rgba(9, 13, 24, 0.92)';
    ctx.fillRect(0, 0, this.width, this.height);

    // Subtle coordinate grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 6; i++) {
      const px = (i / 6) * this.width;
      const py = (i / 6) * this.height;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, this.height);
      ctx.moveTo(0, py);
      ctx.lineTo(this.width, py);
      ctx.stroke();
    }

    // 2. Static Neighbourhood ~500m Straight-Line Boundary Polygons (including non-circular Old City!)
    if (this.map.neighborhoods?.length) {
      for (const nh of this.map.neighborhoods) {
        if (!nh.boundary?.length) continue;
        ctx.beginPath();
        nh.boundary.forEach((pt, idx) => {
          const p = this.worldToMap(pt.x, pt.z);
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.closePath();
        ctx.fillStyle = nh.color || 'rgba(130, 160, 210, 0.08)';
        ctx.fill();
        ctx.strokeStyle = nh.strokeColor || 'rgba(200, 214, 235, 0.25)';
        ctx.lineWidth = nh.id === 'old_city' ? 1.45 : 0.75;
        ctx.stroke();
      }
      // Subtle Old City Heritage Zone badge inside polygon
      const oc = this.map.oldCityNeighborhood;
      if (oc) {
        const ocp = this.worldToMap(oc.center.x, oc.center.z + 360);
        ctx.fillStyle = 'rgba(255, 198, 138, 0.72)';
        ctx.font = '700 6.5px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('OLD CITY · BUS ONLY', ocp.x, ocp.y);
      }
    }

    // Central Parvati Hill contour
    const tekdi = this.worldToMap(0, -40);
    ctx.beginPath();
    ctx.arc(tekdi.x, tekdi.y, 13, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(72, 132, 78, 0.34)';
    ctx.fill();

    // Twin Lonavala Mountain Lakes
    if (this.map.lakes) {
      const scaleX = (this.width - 32) / (this.maxX - this.minX);
      const scaleZ = (this.height - 32) / (this.maxZ - this.minZ);
      for (const lk of this.map.lakes) {
        const lp = this.worldToMap(lk.x, lk.z);
        ctx.beginPath();
        ctx.ellipse(lp.x, lp.y, Math.max(2.5, lk.rx * scaleX), Math.max(2.5, lk.rz * scaleZ), 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(56, 152, 186, 0.76)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(130, 218, 242, 0.55)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }

    // 3. Static Road Network (Highways, Boulevards, Old City narrow bus lanes, Tunnel & Lonavala)
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const edge of this.map.edges) {
      ctx.beginPath();
      edge.samples.forEach((s, idx) => {
        const p = this.worldToMap(s.pos.x, s.pos.z);
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      if (edge.style === 'tunnel') {
        ctx.save();
        ctx.setLineDash([2.5, 2]);
        ctx.strokeStyle = '#ff9f43';
        ctx.lineWidth = 3.2;
        ctx.stroke();
        ctx.restore();
      } else if (edge.style === 'highway' || edge.style === 'village_highway') {
        ctx.strokeStyle = edge.style === 'highway' ? 'rgba(244, 186, 86, 0.75)' : 'rgba(224, 186, 112, 0.65)';
        ctx.lineWidth = edge.style === 'highway' ? 3.0 : 2.3;
        ctx.stroke();
      } else if (edge.style === 'old_city_lane') {
        ctx.strokeStyle = 'rgba(235, 160, 108, 0.52)';
        ctx.lineWidth = 1.45;
        ctx.stroke();
      } else if (edge.style === 'village_lane') {
        ctx.strokeStyle = 'rgba(155, 206, 180, 0.44)';
        ctx.lineWidth = 1.3;
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(175, 188, 212, 0.34)';
        ctx.lineWidth = edge.width >= 17 ? 2.1 : 1.5;
        ctx.stroke();
      }
    }

    // Sidewalk Bus Stops from Static Bus Graph
    if (this.map.busGraph?.stops) {
      for (const st of this.map.busGraph.stops) {
        const sp = this.worldToMap(st.x, st.z);
        ctx.fillStyle = st.kind === 'express' ? '#ff9b54' : '#e84855';
        ctx.fillRect(sp.x - 1.4, sp.y - 1.4, 2.8, 2.8);
      }
    }

    if (this.map.roundabouts) {
      for (const rb of this.map.roundabouts) {
        const rp = this.worldToMap(rb.x, rb.z);
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, 2.8, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(175, 188, 212, 0.42)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, 1.2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(42, 74, 52, 0.95)';
        ctx.fill();
      }
    }

    // 4. Live Dynamic GPS Route
    if (routePoints && routePoints.length >= 2) {
      ctx.beginPath();
      routePoints.forEach((pt, idx) => {
        const p = this.worldToMap(pt.x, pt.z);
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.strokeStyle = 'rgba(111, 255, 233, 0.25)';
      ctx.lineWidth = 5.5;
      ctx.stroke();
      ctx.strokeStyle = '#6fffe9';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    // 5. Live Traffic & Maharashtra Public Buses (PMPML Red & MSRTC Amber)
    if (trafficVehicles) {
      for (const v of trafficVehicles) {
        const tp = this.worldToMap(v.pos.x, v.pos.z);
        ctx.fillStyle = v.isTruck ? 'rgba(255, 184, 86, 0.6)' : 'rgba(218, 226, 242, 0.36)';
        ctx.beginPath();
        ctx.arc(tp.x, tp.y, v.isTruck ? 1.6 : 1.15, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (busStops) {
      ctx.fillStyle = '#5ce1e6';
      ctx.strokeStyle = '#09121e';
      ctx.lineWidth = 0.7;
      for (const st of busStops) {
        const sp = this.worldToMap(st.x, st.z);
        ctx.fillRect(sp.x - 1.7, sp.y - 1.7, 3.4, 3.4);
        ctx.strokeRect(sp.x - 1.7, sp.y - 1.7, 3.4, 3.4);
      }
    }
    if (buses) {
      for (const b of buses) {
        const bp = this.worldToMap(b.pos.x, b.pos.z);
        ctx.fillStyle = b.type === 'express' ? '#ffd166' : '#ff4d5a';
        ctx.beginPath();
        ctx.arc(bp.x, bp.y, b === ridingBus ? 3.2 : 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#090d18';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }

    // 6. All 7 Permanent Static Landmarks (always clickable!)
    ctx.font = '600 8px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const lm of this.landmarks) {
      const p = this.worldToMap(lm.x, lm.z);
      const isActive = lm.id === activeTargetId;

      if (isActive) {
        const pulseR = 6.8 + Math.sin(elapsed * 4.0) * 2.2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, pulseR, 0, Math.PI * 2);
        ctx.strokeStyle = lm.color || accentColor;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(p.x, p.y, isActive ? 4.2 : 3.2, 0, Math.PI * 2);
      ctx.fillStyle = lm.color || '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#090d18';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      const labelY = p.y > this.height - 18 ? p.y - 7 : p.y + 11;
      const labelX = Math.max(26, Math.min(this.width - 26, p.x));
      ctx.fillStyle = isActive ? '#ffffff' : 'rgba(225, 234, 248, 0.82)';
      ctx.fillText(lm.label, labelX, labelY);
    }

    // 7. Parked Car Marker (when walking or riding bus) + Active Player Arrow
    if ((isWalking || ridingBus) && player) {
      const carP = this.worldToMap(player.pos.x, player.pos.z);
      ctx.fillStyle = '#f2b866';
      ctx.fillRect(carP.x - 3, carP.y - 3, 6, 6);
      ctx.strokeStyle = '#090d18';
      ctx.lineWidth = 1.0;
      ctx.strokeRect(carP.x - 3, carP.y - 3, 6, 6);
    }

    const activeActor = ridingBus
      ? { pos: ridingBus.pos, yaw: ridingBus.yaw }
      : isWalking && walker
        ? walker
        : player;
    if (activeActor) {
      const cp = this.worldToMap(activeActor.pos.x, activeActor.pos.z);
      const headingCanvasAngle = Math.atan2(Math.cos(activeActor.yaw), Math.sin(activeActor.yaw));

      ctx.save();
      ctx.translate(cp.x, cp.y);
      ctx.rotate(headingCanvasAngle);

      ctx.beginPath();
      ctx.moveTo(7.2, 0);
      ctx.lineTo(-5.0, -4.6);
      ctx.lineTo(-2.6, 0);
      ctx.lineTo(-5.0, 4.6);
      ctx.closePath();
      ctx.fillStyle = ridingBus ? '#ffd166' : isWalking ? '#6fffe9' : '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#0b1020';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.restore();
    }

    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.font = '700 8.5px Inter, system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('N ↑', this.width - 8, 12);

    ctx.restore();
  }
}
