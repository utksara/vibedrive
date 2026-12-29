// Always-Visible Static Pune City Minimap (bottom-left corner) with live GPS route path,
// 360° rotating player car arrow, traffic dots, and click-to-navigate landmark pins.

export class StaticPuneMinimap {
  constructor(canvas, map, onSelectLandmark) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.map = map;
    this.onSelectLandmark = onSelectLandmark;

    // Static North-Up bounding box covering Pune, all 3 highways, Sahyadri Tunnel & Lonavala Village!
    this.minX = -2050;
    this.maxX = 1280;
    this.minZ = -3020;
    this.maxZ = 1180;

    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = 236;
    this.height = 272;
    this.canvas.width = this.width * this.dpr;
    this.canvas.height = this.height * this.dpr;
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;

    this.landmarks = Object.values(map.nodes).filter((n) => n.landmark);
    this._bindClick();
  }

  worldToMap(wx, wz) {
    const pad = 18;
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

  render({ player, walker = null, isWalking = false, routePoints, activeTargetId, trafficVehicles, elapsed, accentColor = '#6fffe9' }) {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // 1. Clean nocturnal/slate map canvas backdrop
    ctx.fillStyle = 'rgba(9, 13, 24, 0.92)';
    ctx.fillRect(0, 0, this.width, this.height);

    // Subtle coordinate grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 6; i++) {
      const pos = (i / 6) * this.width;
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, this.height);
      ctx.moveTo(0, pos);
      ctx.lineTo(this.width, pos);
      ctx.stroke();
    }

    // 2. Static Pune topographic hill & urban zone shading
    // Western Sahyadri ridge
    const ridgeEdge = this.worldToMap(-435, 0).x;
    const ridgeGrad = ctx.createLinearGradient(0, 0, ridgeEdge, 0);
    ridgeGrad.addColorStop(0, 'rgba(58, 92, 64, 0.34)');
    ridgeGrad.addColorStop(1, 'rgba(58, 92, 64, 0.0)');
    ctx.fillStyle = ridgeGrad;
    ctx.fillRect(0, 0, ridgeEdge, this.height);

    // Central Vetal Tekdi hill contour
    const tekdi = this.worldToMap(0, -40);
    ctx.beginPath();
    ctx.arc(tekdi.x, tekdi.y, 28, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(72, 114, 76, 0.28)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(120, 178, 124, 0.26)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Green neighborhoods & Lonavala misty hill valley foliage tint
    for (const [gx, gz, gr] of [[470, 360, 22], [540, -740, 24], [-940, -940, 26], [-1360, -2250, 44]]) {
      const gp = this.worldToMap(gx, gz);
      ctx.beginPath();
      ctx.arc(gp.x, gp.y, gr, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(65, 130, 88, 0.22)';
      ctx.fill();
    }

    // Twin Lonavala Mountain Lakes (Tungarli Lake & Bhushi Lake) in crisp alpine turquoise!
    if (this.map.lakes) {
      const scaleX = (this.width - 36) / (this.maxX - this.minX);
      const scaleZ = (this.height - 36) / (this.maxZ - this.minZ);
      for (const lk of this.map.lakes) {
        const lp = this.worldToMap(lk.x, lk.z);
        ctx.beginPath();
        ctx.ellipse(lp.x, lp.y, Math.max(3, lk.rx * scaleX), Math.max(3, lk.rz * scaleZ), 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(56, 152, 186, 0.72)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(130, 218, 242, 0.55)';
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
    }

    // 3. Static Pune Road Network + 3 Golden 6-Lane Highways + Sahyadri Tunnel + Lonavala Village Roads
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
        ctx.setLineDash([3, 2.5]);
        ctx.strokeStyle = '#ff9f43';
        ctx.lineWidth = 4.2;
        ctx.stroke();
        ctx.restore();
      } else if (edge.style === 'highway' || edge.style === 'village_highway') {
        ctx.strokeStyle = edge.style === 'highway' ? 'rgba(244, 186, 86, 0.75)' : 'rgba(224, 186, 112, 0.65)';
        ctx.lineWidth = edge.style === 'highway' ? 3.8 : 3.0;
        ctx.stroke();
      } else if (edge.style === 'village_lane') {
        ctx.strokeStyle = 'rgba(155, 206, 180, 0.45)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(175, 188, 212, 0.34)';
        ctx.lineWidth = edge.width >= 17 ? 2.6 : 1.8;
        ctx.stroke();
      }
    }
    if (this.map.roundabouts) {
      for (const rb of this.map.roundabouts) {
        const rp = this.worldToMap(rb.x, rb.z);
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(175, 188, 212, 0.38)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, 1.6, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(42, 74, 52, 0.95)';
        ctx.fill();
      }
    }

    // 4. Live Dynamic GPS Navigation Route Line
    if (routePoints && routePoints.length >= 2) {
      ctx.beginPath();
      routePoints.forEach((pt, idx) => {
        const p = this.worldToMap(pt.x, pt.z);
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.strokeStyle = 'rgba(111, 255, 233, 0.26)';
      ctx.lineWidth = 7;
      ctx.stroke();

      ctx.strokeStyle = '#6fffe9';
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }

    // 5. Live Traffic Dots
    if (trafficVehicles) {
      for (const v of trafficVehicles) {
        const tp = this.worldToMap(v.pos.x, v.pos.z);
        ctx.fillStyle = v.isTruck ? 'rgba(255, 184, 86, 0.72)' : 'rgba(218, 226, 242, 0.45)';
        ctx.beginPath();
        ctx.arc(tp.x, tp.y, v.isTruck ? 2.1 : 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 6. All 6 Permanent Static Landmarks (always shown & clickable!)
    ctx.font = '600 8.5px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const lm of this.landmarks) {
      const p = this.worldToMap(lm.x, lm.z);
      const isActive = lm.id === activeTargetId;

      if (isActive) {
        const pulseR = 7.5 + Math.sin(elapsed * 4.0) * 2.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, pulseR, 0, Math.PI * 2);
        ctx.strokeStyle = lm.color || accentColor;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(p.x, p.y, isActive ? 4.6 : 3.5, 0, Math.PI * 2);
      ctx.fillStyle = lm.color || '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#090d18';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // Label placement avoiding edges
      const labelY = p.y > this.height - 20 ? p.y - 8 : p.y + 12;
      const labelX = Math.max(28, Math.min(this.width - 28, p.x));
      ctx.fillStyle = isActive ? '#ffffff' : 'rgba(225, 234, 248, 0.8)';
      ctx.fillText(lm.label, labelX, labelY);

      // Tiny blue 'P' parking icon at each landmark's dedicated parking lot
      const lot = this.map.parkingLotById?.[lm.id];
      if (lot) {
        const lp = this.worldToMap(lot.x, lot.z);
        ctx.fillStyle = '#1565c0';
        ctx.fillRect(lp.x - 3.2, lp.y - 3.2, 6.4, 6.4);
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 0.8;
        ctx.strokeRect(lp.x - 3.2, lp.y - 3.2, 6.4, 6.4);
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 5.5px Inter, system-ui, sans-serif';
        ctx.fillText('P', lp.x, lp.y + 2.0);
        ctx.font = '600 8.5px Inter, system-ui, sans-serif';
      }
    }

    // 7. Parked Car Marker (when walking) + Active Player Arrow (car or first-person walker)
    if (isWalking && player) {
      // Draw parked car badge clearly so player can always walk back to it!
      const carP = this.worldToMap(player.pos.x, player.pos.z);
      const pulseR = 6.5 + Math.sin(elapsed * 4.5) * 2.0;
      ctx.beginPath();
      ctx.arc(carP.x, carP.y, pulseR, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(242, 184, 102, 0.75)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#f2b866';
      ctx.fillRect(carP.x - 3.5, carP.y - 3.5, 7, 7);
      ctx.strokeStyle = '#090d18';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(carP.x - 3.5, carP.y - 3.5, 7, 7);
      ctx.fillStyle = '#ffd89b';
      ctx.font = '700 8px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CAR', carP.x, carP.y - 7);
    }

    const activeActor = isWalking && walker ? walker : player;
    if (activeActor) {
      const cp = this.worldToMap(activeActor.pos.x, activeActor.pos.z);
      const headingCanvasAngle = Math.atan2(Math.cos(activeActor.yaw), Math.sin(activeActor.yaw));

      ctx.save();
      ctx.translate(cp.x, cp.y);
      ctx.rotate(headingCanvasAngle);

      // Soft vision/headlight cone glow on map
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(14, -6);
      ctx.lineTo(14, 6);
      ctx.closePath();
      ctx.fillStyle = isWalking ? 'rgba(111, 255, 233, 0.28)' : 'rgba(255, 242, 200, 0.22)';
      ctx.fill();

      // Crisp directional arrow
      ctx.beginPath();
      ctx.moveTo(7.5, 0);
      ctx.lineTo(-5.5, -5.0);
      ctx.lineTo(-3.0, 0);
      ctx.lineTo(-5.5, 5.0);
      ctx.closePath();
      ctx.fillStyle = isWalking ? '#6fffe9' : '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#0b1020';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }

    // North indicator badge
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.font = '700 9px Inter, system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('N ↑', this.width - 8, 13);

    ctx.restore();
  }
}
