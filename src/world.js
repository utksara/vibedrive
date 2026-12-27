// Unified Static Open-World Pune 3D World Builder:
// - Builds ONE permanent 2.7km x 2.7km static Pune city with all 6 landmarks simultaneously!
// - Sculpted Western Sahyadri ridge + central Vetal Tekdi + NW Waterfall Ghat canyon
// - Interconnected 4-lane Pune boulevards, smooth intersection pads, medians, streetlights
// - Hundreds of 10–24 floor Pune towers with glowing windows & aviation beacons + AABB colliders
// - Live 3D glowing GPS route guide ribbon on the road & glowing beacon pillar at active target!

import * as THREE from 'three';
import { WORLD_HALF_SIZE } from './map.js';
import { TIMINGS } from './config.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createRoadTexture(hasMedian = true) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#252830';
  ctx.fillRect(0, 0, 512, 512);

  const rand = mulberry32(9001 + (hasMedian ? 1 : 2));
  for (let i = 0; i < 12000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const v = 28 + Math.floor(rand() * 22);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Pune yellow-black outer kerb markers
  for (let y = 0; y < 512; y += 64) {
    ctx.fillStyle = (y / 64) % 2 === 0 ? '#d9a42a' : '#1b1d22';
    ctx.fillRect(0, y, 12, 64);
    ctx.fillRect(500, y, 12, 64);
  }

  // Outer solid white edge stripes
  ctx.fillStyle = '#d8dce3';
  ctx.fillRect(20, 0, 6, 512);
  ctx.fillRect(486, 0, 6, 512);

  if (hasMedian) {
    ctx.fillStyle = '#d7a53e';
    ctx.fillRect(228, 0, 6, 512);
    ctx.fillRect(278, 0, 6, 512);
    ctx.fillStyle = '#3b4048';
    ctx.fillRect(234, 0, 44, 512);
    ctx.fillStyle = '#e5e9f0';
    for (let y = 24; y < 512; y += 128) {
      ctx.fillRect(132, y, 6, 68);
      ctx.fillRect(374, y, 6, 68);
    }
  } else {
    // Center double dashed yellow line (easy to turn & U-turn cleanly!)
    ctx.fillStyle = '#e0b044';
    for (let y = 20; y < 512; y += 96) {
      ctx.fillRect(249, y, 5, 52);
      ctx.fillRect(258, y, 5, 52);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBuildingMaterialSet() {
  const styles = [
    {
      wallBase: '#d8c8b4',
      band: '#b87255',
      balcony: '#524943',
      frame: '#7d7066',
      winOff: '#2e3a47',
      litColors: ['#ffd48a', '#ffe7b8', '#ffbd69', '#cfe6ff'],
      litProb: 0.44
    },
    {
      wallBase: '#8793a3',
      band: '#586475',
      balcony: '#344052',
      frame: '#495566',
      winOff: '#233245',
      litColors: ['#d7ecff', '#ffe2ad', '#b8deff', '#fff0cf'],
      litProb: 0.5
    },
    {
      wallBase: '#dfd7ca',
      band: '#c2b09a',
      balcony: '#665f59',
      frame: '#92877c',
      winOff: '#303b48',
      litColors: ['#ffd68c', '#ffe9bc', '#ffbe73', '#e0f0ff'],
      litProb: 0.42
    },
    {
      wallBase: '#6f737d',
      band: '#a47353',
      balcony: '#2f323b',
      frame: '#4a4e57',
      winOff: '#1f2836',
      litColors: ['#ffcf82', '#ffe4ad', '#ffaa5a', '#d2e8ff'],
      litProb: 0.46
    }
  ];

  return styles.map((style, sIdx) => {
    const diffCanvas = document.createElement('canvas');
    diffCanvas.width = 512;
    diffCanvas.height = 1024;
    const dCtx = diffCanvas.getContext('2d');

    const emisCanvas = document.createElement('canvas');
    emisCanvas.width = 512;
    emisCanvas.height = 1024;
    const eCtx = emisCanvas.getContext('2d');

    dCtx.fillStyle = style.wallBase;
    dCtx.fillRect(0, 0, 512, 1024);
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, 512, 1024);

    const rand = mulberry32(4100 + sIdx * 317);
    const floors = 24;
    const cols = 6;
    const floorH = 1024 / floors;
    const colW = 512 / cols;

    for (let f = 0; f < floors; f++) {
      const y = f * floorH;
      dCtx.fillStyle = style.band;
      dCtx.fillRect(0, y, 512, 6);
      if (f % 4 === 0) {
        dCtx.fillStyle = style.frame;
        dCtx.fillRect(0, y + 6, 512, 3);
      }

      for (let c = 0; c < cols; c++) {
        const x = c * colW;
        const padX = 11;
        const padY = 9;
        const w = colW - padX * 2;
        const h = floorH - padY - 6;

        dCtx.fillStyle = style.balcony;
        dCtx.fillRect(x + padX - 2, y + padY - 1, w + 4, h + 2);
        dCtx.fillStyle = style.winOff;
        dCtx.fillRect(x + padX, y + padY, w, h * 0.72);
        dCtx.fillStyle = style.frame;
        dCtx.fillRect(x + padX - 1, y + padY + h * 0.74, w + 2, 3);

        if (rand() < style.litProb) {
          const litCol = style.litColors[Math.floor(rand() * style.litColors.length)];
          const brightness = 0.55 + rand() * 0.45;
          eCtx.globalAlpha = brightness;
          eCtx.fillStyle = litCol;
          eCtx.fillRect(x + padX + 2, y + padY + 2, w - 4, h * 0.68);
          eCtx.globalAlpha = brightness * 0.3;
          eCtx.fillRect(x + padX, y + padY + h * 0.74, w, h * 0.24);
          eCtx.globalAlpha = 1.0;
        }
      }
    }

    const diffTex = new THREE.CanvasTexture(diffCanvas);
    diffTex.wrapS = THREE.RepeatWrapping;
    diffTex.wrapT = THREE.RepeatWrapping;
    diffTex.colorSpace = THREE.SRGBColorSpace;
    diffTex.anisotropy = 4;

    const emisTex = new THREE.CanvasTexture(emisCanvas);
    emisTex.wrapS = THREE.RepeatWrapping;
    emisTex.wrapT = THREE.RepeatWrapping;
    emisTex.colorSpace = THREE.SRGBColorSpace;

    return new THREE.MeshStandardMaterial({
      map: diffTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: emisTex,
      emissiveIntensity: 0.0,
      roughness: sIdx === 1 ? 0.38 : 0.76,
      metalness: sIdx === 1 ? 0.28 : 0.06
    });
  });
}

function createSignTexture(topLine, bottomLine, bgColor = '#14583c') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#f2f5f0';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 140);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  ctx.fillText(topLine, 256, 70, 464);

  ctx.fillStyle = '#d9f0df';
  ctx.font = '600 21px system-ui, -apple-system, sans-serif';
  ctx.fillText(bottomLine, 256, 116, 464);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMistTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(235, 248, 255, 0.72)');
  g.addColorStop(0.5, 'rgba(210, 238, 252, 0.28)');
  g.addColorStop(1, 'rgba(210, 238, 252, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGlowDiscTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(255, 184, 96, 0.62)');
  g.addColorStop(0.45, 'rgba(255, 168, 76, 0.2)');
  g.addColorStop(1, 'rgba(255, 150, 50, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const WATERFALL_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const WATERFALL_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform vec3 uWaterTint;
  uniform vec3 uFoamTint;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    float edgeMask = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
    vec2 flow1 = vec2(vUv.x * 9.0, vUv.y * 5.0 + uTime * 1.45);
    vec2 flow2 = vec2(vUv.x * 18.0 + 3.1, vUv.y * 9.0 + uTime * 2.2);
    float n1 = noise(flow1);
    float n2 = noise(flow2);
    float streaks = smoothstep(0.28, 0.78, n1 * 0.62 + n2 * 0.38);
    float baseFoam = smoothstep(0.25, 0.0, vUv.y) * 0.85;
    float lipFoam = smoothstep(0.86, 1.0, vUv.y) * 0.45;
    float foam = clamp(streaks * 0.8 + baseFoam + lipFoam, 0.0, 1.0);
    vec3 col = mix(uWaterTint, uFoamTint, foam);
    float alpha = edgeMask * (0.62 + 0.35 * foam);
    if (alpha < 0.04) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

export class PuneWorld {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    scene.add(this.root);

    this.roadTexBoulevard = createRoadTexture(true);
    this.roadTexTwoWay = createRoadTexture(false);
    this.buildingMaterials = createBuildingMaterialSet();
    this.glowDiscTexture = createGlowDiscTexture();
    this.mistTexture = createMistTexture();

    this.lampBulbMat = new THREE.MeshBasicMaterial({ color: '#ffba66' });
    this.lampPoolMat = new THREE.MeshBasicMaterial({
      map: this.glowDiscTexture,
      transparent: true,
      opacity: 0.25,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1
    });
    this.beaconMat = new THREE.MeshBasicMaterial({ color: '#ff2b3a' });
    this.warmLightMat = new THREE.MeshBasicMaterial({ color: '#ffd58a' });

    this.animatedWaterfalls = [];
    this.mistParticles = null;
    this.targetRings = {}; // landmarkId -> { ring, pillar }
    this.gpsLineMesh = null;
    this.distantRidgeMat = null;
  }

  buildStaticWorld(map, timingId) {
    this.map = map;
    map.buildingColliders = [];
    const rand = mulberry32(20261227);

    this._buildTerrainMesh(map);
    this._buildDistantSahyadriRing();
    this._buildRoadNetwork(map);
    this._buildPuneHighRises(map, rand);
    this._buildStreetlights(map);
    this._buildCityAndHillTrees(map, rand);
    this._buildAllSixPermanentLandmarks(map, rand);
    this._init3DGpsRibbon();

    this.applyTiming(timingId);
  }

  // 1. Continuous 2.7km x 2.7km Sculpted Static Pune Terrain Mesh
  _buildTerrainMesh(map) {
    const segs = 200;
    const size = WORLD_HALF_SIZE * 2;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    const colBasalt = new THREE.Color('#423d3a');
    const colGrassOlive = new THREE.Color('#5a6b43');
    const colLushGreen = new THREE.Color('#355e38');
    const colWarmEarth = new THREE.Color('#6a5d4a');
    const colUrban = new THREE.Color('#494c4f');
    const c = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = map.getHeightAt(x, z);
      const roadD = map.getRoadDistanceAt(x, z);
      // Slight -0.18m offset directly under asphalt to prevent any z-fighting
      pos.setY(i, roadD < 13 ? h - 0.18 : h);

      const inGreenZone =
        Math.hypot(x - 470, z - 360) < 260 ||
        Math.hypot(x - 540, z - -740) < 280 ||
        Math.hypot(x - -940, z - -940) < 380;

      if (h > 10) {
        const rockBand = (h % 18) / 18;
        c.copy(inGreenZone ? colLushGreen : colGrassOlive);
        if (rockBand > 0.52) c.lerp(colBasalt, 0.56);
      } else if (inGreenZone) {
        c.copy(colLushGreen).lerp(colGrassOlive, 0.3);
      } else if (x > -420 && x < 720 && z > -680 && z < 700) {
        c.copy(colUrban).lerp(colWarmEarth, 0.22);
      } else {
        c.copy(colGrassOlive).lerp(colWarmEarth, 0.35);
      }
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const terrain = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.02 })
    );
    this.root.add(terrain);

    // Wide horizon skirt below terrain
    const skirt = new THREE.Mesh(
      new THREE.PlaneGeometry(7600, 7600),
      new THREE.MeshStandardMaterial({ color: '#262b28', roughness: 0.98 })
    );
    skirt.rotation.x = -Math.PI / 2;
    skirt.position.y = -18;
    this.root.add(skirt);
  }

  // 2. Distant 360° Sahyadri Mountain Silhouette Ring
  _buildDistantSahyadriRing() {
    const segs = 128;
    const radius = 2350;
    const positions = [];
    const indices = [];
    for (let i = 0; i <= segs; i++) {
      const ang = (i / segs) * Math.PI * 2;
      const x = Math.cos(ang) * radius;
      const z = Math.sin(ang) * radius;
      const ridge = 85 + Math.sin(ang * 5 + 0.6) * 55 + Math.cos(ang * 11 - 1.2) * 32 + Math.sin(ang * 23) * 16;
      const h = Math.min(215, Math.max(45, ridge));
      positions.push(x, -30, z, x, h, z);
      if (i < segs) {
        const idx = i * 2;
        indices.push(idx, idx + 2, idx + 1, idx + 1, idx + 2, idx + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    this.distantRidgeMat = new THREE.MeshBasicMaterial({ color: '#2a334a', side: THREE.DoubleSide });
    this.root.add(new THREE.Mesh(geo, this.distantRidgeMat));
  }

  // 3. Interconnected Pune Road Ribbons + Smooth Intersection Pads
  _buildRoadNetwork(map) {
    const matBoulevard = new THREE.MeshStandardMaterial({
      map: this.roadTexBoulevard,
      roughness: 0.72,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1
    });
    const matTwoWay = new THREE.MeshStandardMaterial({
      map: this.roadTexTwoWay,
      roughness: 0.74,
      metalness: 0.07,
      polygonOffset: true,
      polygonOffsetFactor: -1
    });
    const junctionMat = new THREE.MeshStandardMaterial({
      color: '#252830',
      roughness: 0.76,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: -2
    });

    // Build asphalt ribbon for every road edge
    for (const edge of map.edges) {
      const samples = edge.samples;
      const halfW = edge.width * 0.5;
      const positions = [];
      const normals = [];
      const uvs = [];
      const indices = [];

      for (let i = 0; i < samples.length; i++) {
        const s = samples[i];
        const vCoord = s.s / 18.0;
        const left = s.pos.clone().addScaledVector(s.right, -halfW);
        const right = s.pos.clone().addScaledVector(s.right, halfW);
        positions.push(left.x, left.y + 0.05, left.z, right.x, right.y + 0.05, right.z);
        normals.push(0, 1, 0, 0, 1, 0);
        uvs.push(0, vCoord, 1, vCoord);
        if (i < samples.length - 1) {
          const idx = i * 2;
          indices.push(idx, idx + 1, idx + 2, idx + 1, idx + 3, idx + 2);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);

      this.root.add(new THREE.Mesh(geo, edge.median ? matBoulevard : matTwoWay));
    }

    // Smooth circular asphalt pads at every intersection & landmark plaza (seamless left/right/U-turns!)
    for (const id of Object.keys(map.nodes)) {
      const nd = map.nodes[id];
      const rad = nd.landmark ? 26 : 16;
      const pad = new THREE.Mesh(new THREE.CircleGeometry(rad, 28), junctionMat);
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(nd.x, nd.y + 0.07, nd.z);
      this.root.add(pad);

      // Subtle roundabout painted circle at major 4-way intersections
      if (!nd.landmark && (map.adjacency[id]?.length || 0) >= 3) {
        const mark = new THREE.Mesh(
          new THREE.RingGeometry(4.2, 4.7, 24),
          new THREE.MeshBasicMaterial({ color: '#d9a42a', side: THREE.DoubleSide })
        );
        mark.rotation.x = -Math.PI / 2;
        mark.position.set(nd.x, nd.y + 0.09, nd.z);
        this.root.add(mark);
      }
    }
  }

  // 4. Hundreds of 10–24 Floor Pune High-Rise Residential & IT Towers across City Blocks
  _buildPuneHighRises(map, rand) {
    const towers = [];
    const landmarks = Object.values(map.nodes).filter((n) => n.landmark);

    // City grid covering Central, Eastern, Northern & Southern Pune skyline blocks
    // (explicitly leaves Western Sahyadri ridge x < -395 & Central Vetal Tekdi summit open!)
    const step = 48;
    for (let x = -395; x <= 740; x += step) {
      for (let z = -820; z <= 700; z += step) {
        const jx = x + (rand() - 0.5) * 18;
        const jz = z + (rand() - 0.5) * 18;

        // Keep completely clear of all roads & intersection pads
        if (map.getRoadDistanceAt(jx, jz) < 25) continue;

        // Keep central Vetal Tekdi hilltop & slopes natural (buildings hug the base of the hill!)
        const distTekdi = Math.hypot(jx - 0, jz - -40);
        if (distTekdi < 225) continue;

        // Keep green neighborhoods leafy & lower-density right around the two cafes
        const nearCafe1 = Math.hypot(jx - 470, jz - 360) < 120;
        const nearCafe2 = Math.hypot(jx - 540, jz - -740) < 130;
        if (nearCafe1 || nearCafe2) continue;

        // Keep clear of all 6 landmark plazas
        if (landmarks.some((lm) => Math.hypot(jx - lm.x, jz - lm.z) < 58)) continue;

        const baseY = map.getHeightAt(jx, jz);
        if (baseY > 16) continue; // Keep hills natural!

        // Higher density along Pune's main high-rise corridors (East of West Blvd & around Tekdi!)
        const keepProb = jx < 560 && z > -640 && z < 600 ? 0.68 : 0.42;
        if (rand() > keepProb) continue;

        const floors = 10 + Math.floor(rand() * 15); // Strictly 10 to 24 floors!
        const h = floors * 3.25;
        const w = 14 + rand() * 13;
        const d = 14 + rand() * 13;

        towers.push({
          x: jx,
          y: baseY,
          z: jz,
          w,
          h,
          d,
          rotY: (Math.floor(rand() * 4) * Math.PI) / 2 + (rand() - 0.5) * 0.08,
          styleIdx: Math.floor(rand() * this.buildingMaterials.length),
          hasBeacon: floors >= 18
        });

        // Register solid AABB collider for true 3D free driving
        map.buildingColliders.push({
          minX: jx - w * 0.52,
          maxX: jx + w * 0.52,
          minZ: jz - d * 0.52,
          maxZ: jz + d * 0.52
        });
      }
    }

    const grouped = this.buildingMaterials.map(() => []);
    const rooftops = [];
    const beacons = [];
    for (const t of towers) {
      grouped[t.styleIdx].push(t);
      rooftops.push({ x: t.x, y: t.y + t.h + 2.2, z: t.z, w: t.w * 0.42, h: 4.4, d: t.d * 0.42, rotY: t.rotY });
      if (t.hasBeacon) beacons.push(new THREE.Vector3(t.x, t.y + t.h + 5.2, t.z));
    }

    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const dummy = new THREE.Object3D();

    grouped.forEach((list, styleIdx) => {
      if (!list.length) return;
      const inst = new THREE.InstancedMesh(boxGeo, this.buildingMaterials[styleIdx], list.length);
      list.forEach((t, idx) => {
        const totalH = t.h + 12;
        dummy.position.set(t.x, t.y + t.h * 0.5 - 6, t.z);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.set(t.w, totalH, t.d);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      this.root.add(inst);
    });

    if (rooftops.length) {
      const roofMat = new THREE.MeshStandardMaterial({ color: '#585d66', roughness: 0.88 });
      const roofInst = new THREE.InstancedMesh(boxGeo, roofMat, rooftops.length);
      rooftops.forEach((r, idx) => {
        dummy.position.set(r.x, r.y, r.z);
        dummy.rotation.set(0, r.rotY, 0);
        dummy.scale.set(r.w, r.h, r.d);
        dummy.updateMatrix();
        roofInst.setMatrixAt(idx, dummy.matrix);
      });
      roofInst.instanceMatrix.needsUpdate = true;
      this.root.add(roofInst);
    }

    if (beacons.length) {
      const bGeo = new THREE.SphereGeometry(0.68, 8, 8);
      const bInst = new THREE.InstancedMesh(bGeo, this.beaconMat, beacons.length);
      beacons.forEach((p, idx) => {
        dummy.position.copy(p);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bInst.setMatrixAt(idx, dummy.matrix);
      });
      bInst.instanceMatrix.needsUpdate = true;
      this.beaconMesh = bInst;
      this.root.add(bInst);
    }
  }

  // 5. Roadside Streetlights & Subtle Warm Asphalt Pools along All Roads
  _buildStreetlights(map) {
    const poles = [];
    const bulbs = [];
    const pools = [];

    for (const edge of map.edges) {
      const spacing = edge.style === 'ghat_road' ? 7 : 5; // Every ~50–70m along road
      for (let i = 3; i < edge.samples.length - 3; i += spacing) {
        const s = edge.samples[i];
        const side = i % 2 === 0 ? 1 : -1;
        const lat = side * (edge.width * 0.5 + 1.4);
        const base = s.pos.clone().addScaledVector(s.right, lat);
        const yaw = Math.atan2(s.flatTan.x, s.flatTan.z);
        poles.push({ pos: base, yaw, side });

        const bulbPos = s.pos.clone().addScaledVector(s.right, side * (edge.width * 0.5 - 1.2)).add(new THREE.Vector3(0, 8.6, 0));
        bulbs.push(bulbPos);
        pools.push(s.pos.clone().addScaledVector(s.right, side * (edge.width * 0.35)).add(new THREE.Vector3(0, 0.12, 0)));
      }
    }

    const dummy = new THREE.Object3D();
    if (poles.length) {
      const poleMat = new THREE.MeshStandardMaterial({ color: '#4c525e', metalness: 0.45, roughness: 0.55 });
      const shaftGeo = new THREE.CylinderGeometry(0.11, 0.16, 8.8, 6);
      const armGeo = new THREE.BoxGeometry(2.8, 0.14, 0.14);
      const shaftInst = new THREE.InstancedMesh(shaftGeo, poleMat, poles.length);
      const armInst = new THREE.InstancedMesh(armGeo, poleMat, poles.length);

      poles.forEach((p, idx) => {
        dummy.position.set(p.pos.x, p.pos.y + 4.4, p.pos.z);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        shaftInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(p.pos.x - Math.cos(p.yaw) * p.side * 1.2, p.pos.y + 8.75, p.pos.z + Math.sin(p.yaw) * p.side * 1.2);
        dummy.updateMatrix();
        armInst.setMatrixAt(idx, dummy.matrix);
      });
      shaftInst.instanceMatrix.needsUpdate = true;
      armInst.instanceMatrix.needsUpdate = true;
      this.root.add(shaftInst, armInst);
    }

    if (bulbs.length) {
      const bInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.85, 0.22, 0.42), this.lampBulbMat, bulbs.length);
      bulbs.forEach((b, idx) => {
        dummy.position.copy(b);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bInst.setMatrixAt(idx, dummy.matrix);
      });
      bInst.instanceMatrix.needsUpdate = true;
      this.lampBulbMesh = bInst;
      this.root.add(bInst);
    }

    if (pools.length) {
      const pInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(7.5, 7.5), this.lampPoolMat, pools.length);
      pools.forEach((p, idx) => {
        dummy.position.copy(p);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pInst.setMatrixAt(idx, dummy.matrix);
      });
      pInst.instanceMatrix.needsUpdate = true;
      this.lampPoolMesh = pInst;
      this.root.add(pInst);
    }
  }

  // 6. Pune Rain Trees, Flowering Gulmohars & Sahyadri Hillside Foliage
  _buildCityAndHillTrees(map, rand) {
    const trunks = [];
    const greenCrowns = [];
    const gulmoharCrowns = [];

    // Roadside avenue trees along every edge
    for (const edge of map.edges) {
      const isGreen = edge.style === 'green_lane' || edge.style === 'ghat_road' || edge.style === 'tekdi_climb';
      const step = isGreen ? 2 : 3;
      for (let i = 2; i < edge.samples.length - 2; i += step) {
        const s = edge.samples[i];
        for (const side of [-1, 1]) {
          if (rand() > (isGreen ? 0.78 : 0.42)) continue;
          const lat = side * (edge.width * 0.5 + 4.5 + rand() * 6.5);
          const wp = s.pos.clone().addScaledVector(s.right, lat);
          if (map.getRoadDistanceAt(wp.x, wp.z) < 12.5) continue;
          const y = map.getHeightAt(wp.x, wp.z);
          const h = (isGreen ? 5.6 : 4.6) + rand() * 3.4;
          const crownR = (isGreen ? 4.0 : 3.0) + rand() * 2.0;
          const isGulmohar = rand() < (isGreen ? 0.24 : 0.15);

          trunks.push({ x: wp.x, y: y + h * 0.45, z: wp.z, h, r: 0.3 });
          const target = isGulmohar ? gulmoharCrowns : greenCrowns;
          target.push({ x: wp.x, y: y + h + crownR * 0.18, z: wp.z, r: crownR, flat: 0.62 });
          target.push({
            x: wp.x + (rand() - 0.5) * crownR * 0.75,
            y: y + h + crownR * 0.05,
            z: wp.z + (rand() - 0.5) * crownR * 0.75,
            r: crownR * 0.7,
            flat: 0.58
          });
        }
      }
    }

    // Scattered hillside canopy trees on Vetal Tekdi & Western Sahyadri slopes
    for (let i = 0; i < 420; i++) {
      const x = (rand() - 0.5) * 2300;
      const z = (rand() - 0.5) * 2300;
      if (map.getRoadDistanceAt(x, z) < 18) continue;
      const y = map.getHeightAt(x, z);
      const inGreen =
        y > 7 ||
        Math.hypot(x - 470, z - 360) < 220 ||
        Math.hypot(x - 540, z - -740) < 240;
      if (!inGreen) continue;
      const h = 4.2 + rand() * 3.5;
      const r = 3.0 + rand() * 2.4;
      trunks.push({ x, y: y + h * 0.4, z, h, r: 0.28 });
      greenCrowns.push({ x, y: y + h, z, r, flat: 0.68 });
    }

    const dummy = new THREE.Object3D();
    if (trunks.length) {
      const inst = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.7, 1.1, 1, 6),
        new THREE.MeshStandardMaterial({ color: '#4d3d31', roughness: 0.95 }),
        trunks.length
      );
      trunks.forEach((t, i) => {
        dummy.position.set(t.x, t.y, t.z);
        dummy.rotation.set(0, i * 0.7, 0);
        dummy.scale.set(t.r, t.h, t.r);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      this.root.add(inst);
    }

    const crownGeo = new THREE.IcosahedronGeometry(1, 1);
    if (greenCrowns.length) {
      const inst = new THREE.InstancedMesh(
        crownGeo,
        new THREE.MeshStandardMaterial({ color: '#335a38', roughness: 0.9 }),
        greenCrowns.length
      );
      greenCrowns.forEach((c, i) => {
        dummy.position.set(c.x, c.y, c.z);
        dummy.rotation.set(0, i * 1.3, 0);
        dummy.scale.set(c.r, c.r * c.flat, c.r);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      this.root.add(inst);
    }

    if (gulmoharCrowns.length) {
      const inst = new THREE.InstancedMesh(
        crownGeo,
        new THREE.MeshStandardMaterial({ color: '#c84b34', roughness: 0.85 }),
        gulmoharCrowns.length
      );
      gulmoharCrowns.forEach((c, i) => {
        dummy.position.set(c.x, c.y, c.z);
        dummy.rotation.set(0, i * 2.1, 0);
        dummy.scale.set(c.r * 1.15, c.r * 0.52, c.r * 1.15);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      this.root.add(inst);
    }
  }

  // 7. Build ALL 6 Permanent Static Landmarks simultaneously!
  _buildAllSixPermanentLandmarks(map, rand) {
    this._buildHomeLandmark(map.nodes.home);
    this._buildHilltopRestaurant(map.nodes.hilltop_restaurant);
    this._buildSahyadriWaterfall(map.nodes.waterfall);
    this._buildGreenCafe(map.nodes.cafe_nearby, false, rand);
    this._buildGreenCafe(map.nodes.cafe_opposite, true, rand);
    this._buildLocalHillOverlook(map.nodes.local_hill);

    // Add glowing arrival ring + soft tall sky-beacon pillar at each of the 6 landmarks
    for (const id of ['home', 'hilltop_restaurant', 'waterfall', 'cafe_nearby', 'cafe_opposite', 'local_hill']) {
      const nd = map.nodes[id];
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(8.0, 9.5, 40),
        new THREE.MeshBasicMaterial({
          color: nd.color || '#72e0c8',
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(nd.x, nd.y + 0.16, nd.z);

      // Subtle translucent vertical sky marker pillar visible from across Pune!
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 2.2, 130, 14, 1, true),
        new THREE.MeshBasicMaterial({
          color: nd.color || '#72e0c8',
          transparent: true,
          opacity: 0.14,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
      pillar.position.set(nd.x, nd.y + 65, nd.z);

      this.root.add(ring, pillar);
      this.targetRings[id] = { ring, pillar };
    }
  }

  _buildHomeLandmark(nd) {
    const g = new THREE.Group();
    g.position.set(nd.x, nd.y, nd.z);

    const stoneMat = new THREE.MeshStandardMaterial({ color: '#d8cbb8', roughness: 0.8 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#6b4938', roughness: 0.7 });

    const pL = new THREE.Mesh(new THREE.BoxGeometry(2.2, 7.5, 2.2), stoneMat);
    pL.position.set(-12.5, 3.75, 14);
    const pR = pL.clone();
    pR.position.x = 12.5;
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(27.5, 1.8, 2.4), trimMat);
    lintel.position.set(0, 8.1, 14);

    const signTex = createSignTexture('HOME · SAHYADRI HEIGHTS', 'PUNE RESIDENCE', '#2f4552');
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissiveMap: signTex,
      emissive: new THREE.Color('#ffe8c4'),
      emissiveIntensity: 0.35
    });
    const signF = new THREE.Mesh(new THREE.BoxGeometry(9.6, 2.2, 0.3), signMat);
    signF.position.set(0, 8.2, 12.7);
    signF.rotation.y = Math.PI;
    const signB = signF.clone();
    signB.position.z = 15.3;
    signB.rotation.y = 0;

    const l1 = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 10), this.warmLightMat);
    l1.position.set(-12.5, 8.0, 12.6);
    const l2 = l1.clone();
    l2.position.x = 12.5;

    g.add(pL, pR, lintel, signF, signB, l1, l2);
    this.root.add(g);
  }

  _buildHilltopRestaurant(nd) {
    const g = new THREE.Group();
    g.position.set(nd.x, nd.y, nd.z);
    g.rotation.y = Math.PI * 0.45; // Faces East overlooking Pune skyline!

    const timber = new THREE.MeshStandardMaterial({ color: '#5c3c28', roughness: 0.82 });
    const stone = new THREE.MeshStandardMaterial({ color: '#8f8477', roughness: 0.9 });
    const glassGlow = new THREE.MeshBasicMaterial({ color: '#ffcf7a' });

    const deck = new THREE.Mesh(new THREE.BoxGeometry(30, 2.2, 22), stone);
    deck.position.set(0, 0.9, -28);
    const hall = new THREE.Mesh(new THREE.BoxGeometry(16, 6.2, 11), timber);
    hall.position.set(0, 5.0, -33);
    const glassFront = new THREE.Mesh(new THREE.PlaneGeometry(13.6, 3.8), glassGlow);
    glassFront.position.set(0, 4.6, -27.4);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(18.5, 0.7, 13.5), new THREE.MeshStandardMaterial({ color: '#3b2b23' }));
    roof.position.set(0, 8.3, -33);

    for (let x = -11; x <= 11; x += 5.5) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 5.2, 6), timber);
      post.position.set(x, 4.4, -19);
      g.add(post);
      for (let z = -26; z <= -19; z += 2.2) {
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 6), this.warmLightMat);
        bulb.position.set(x, 6.6 - Math.sin((z + 26) * 0.4) * 0.4, z);
        g.add(bulb);
      }
    }

    const signTex = createSignTexture('SAHYADRI TERRACE', 'HILLTOP RESTAURANT · PUNE', '#4a2b20');
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(8.8, 2.0, 0.25),
      new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: '#ffdaa0', emissiveIntensity: 0.45 })
    );
    sign.position.set(0, 9.6, -27.2);
    g.add(deck, hall, glassFront, roof, sign);
    this.root.add(g);
  }

  _buildSahyadriWaterfall(nd) {
    const g = new THREE.Group();
    g.position.set(nd.x, nd.y, nd.z);
    g.rotation.y = Math.PI * 0.75; // Faces Southeast toward approaching ghat road!

    const cliffMat = new THREE.MeshStandardMaterial({ color: '#3b3c39', roughness: 0.95 });
    const darkRockMat = new THREE.MeshStandardMaterial({ color: '#2b2d2b', roughness: 0.96 });
    const mossMat = new THREE.MeshStandardMaterial({ color: '#2f5838', roughness: 0.92 });

    const rockClusters = [
      { pos: [0, 16, 56], scale: [26, 24, 14], mat: cliffMat },
      { pos: [-10, 32, 58], scale: [24, 24, 14], mat: darkRockMat },
      { pos: [10, 34, 58], scale: [25, 22, 14], mat: cliffMat },
      { pos: [0, 48, 60], scale: [30, 18, 14], mat: mossMat },
      { pos: [-35, 19, 44], scale: [20, 26, 16], mat: mossMat },
      { pos: [-26, 33, 52], scale: [17, 20, 14], mat: cliffMat },
      { pos: [35, 18, 45], scale: [20, 24, 16], mat: mossMat },
      { pos: [27, 31, 52], scale: [17, 19, 14], mat: darkRockMat },
      { pos: [-18, 2.5, 30], scale: [6.2, 4.0, 5.0], mat: darkRockMat },
      { pos: [18, 2.8, 30], scale: [6.8, 4.4, 5.2], mat: cliffMat }
    ];
    const rockGeo = new THREE.DodecahedronGeometry(1, 1);
    rockClusters.forEach((rc, i) => {
      const m = new THREE.Mesh(rockGeo, rc.mat);
      m.position.set(...rc.pos);
      m.scale.set(...rc.scale);
      m.rotation.set(i * 0.4, i * 0.9, i * 0.2);
      g.add(m);
    });

    const wfUniforms = {
      uTime: { value: 0 },
      uWaterTint: { value: new THREE.Color('#52b8cf') },
      uFoamTint: { value: new THREE.Color('#eefaff') }
    };
    const wfMat = new THREE.ShaderMaterial({
      vertexShader: WATERFALL_VERTEX,
      fragmentShader: WATERFALL_FRAGMENT,
      uniforms: wfUniforms,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.animatedWaterfalls.push(wfUniforms);

    const mainSheet = new THREE.Mesh(new THREE.PlaneGeometry(17, 46), wfMat);
    mainSheet.position.set(0, 23, 38.5);
    mainSheet.rotation.y = Math.PI;
    const upperSheet = new THREE.Mesh(new THREE.PlaneGeometry(13, 20), wfMat);
    upperSheet.position.set(1.5, 48, 42.5);
    upperSheet.rotation.y = Math.PI;
    const sideSheet = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 36), wfMat);
    sideSheet.position.set(-12.5, 18, 39.2);
    sideSheet.rotation.y = Math.PI;
    g.add(mainSheet, upperSheet, sideSheet);

    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(22, 28),
      new THREE.MeshStandardMaterial({
        color: '#2e808a',
        emissive: '#14444d',
        emissiveIntensity: 0.45,
        roughness: 0.16,
        metalness: 0.35
      })
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, 0.2, 27);
    g.add(pool);

    const mistCount = 65;
    const mistPositions = new Float32Array(mistCount * 3);
    for (let i = 0; i < mistCount; i++) {
      mistPositions[i * 3] = (Math.random() - 0.5) * 24;
      mistPositions[i * 3 + 1] = Math.random() * 14;
      mistPositions[i * 3 + 2] = 32 + (Math.random() - 0.5) * 8;
    }
    const mistGeo = new THREE.BufferGeometry();
    mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPositions, 3));
    const mist = new THREE.Points(
      mistGeo,
      new THREE.PointsMaterial({
        map: this.mistTexture,
        color: '#e5f7ff',
        size: 7.5,
        transparent: true,
        opacity: 0.42,
        depthWrite: false
      })
    );
    this.mistParticles = mist;
    g.add(mist);

    this.root.add(g);
  }

  _buildGreenCafe(nd, isBotanicalOpposite) {
    const g = new THREE.Group();
    g.position.set(nd.x, nd.y, nd.z);

    const brickMat = new THREE.MeshStandardMaterial({
      color: isBotanicalOpposite ? '#c9d6c8' : '#a85a43',
      roughness: 0.85
    });
    const glassGlow = new THREE.MeshBasicMaterial({ color: '#ffda94' });

    const body = new THREE.Mesh(new THREE.BoxGeometry(16, 5.6, 11), brickMat);
    body.position.set(24, 2.8, -14);
    const windowPanel = new THREE.Mesh(new THREE.PlaneGeometry(13.2, 3.6), glassGlow);
    windowPanel.position.set(24, 2.9, -8.42);
    const roof = new THREE.Mesh(
      isBotanicalOpposite
        ? new THREE.CylinderGeometry(5.6, 5.6, 16, 12, 1, false, 0, Math.PI)
        : new THREE.BoxGeometry(18, 0.7, 13),
      new THREE.MeshStandardMaterial({
        color: isBotanicalOpposite ? '#9ec9ba' : '#3d4c3e',
        roughness: isBotanicalOpposite ? 0.25 : 0.85,
        transparent: isBotanicalOpposite,
        opacity: isBotanicalOpposite ? 0.78 : 1.0
      })
    );
    if (isBotanicalOpposite) {
      roof.rotation.z = Math.PI / 2;
      roof.position.set(24, 5.6, -14);
    } else {
      roof.position.set(24, 5.9, -14);
    }

    for (let i = 0; i < 14; i++) {
      const t = i / 13;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.19, 6, 6), this.warmLightMat);
      bulb.position.set(14 + t * 20, 5.2 - Math.sin(t * Math.PI) * 0.7, -6 + Math.sin(i) * 2.5);
      g.add(bulb);
    }

    const title = isBotanicalOpposite ? 'GLASSHOUSE BOTANICAL' : 'BANYAN COURTYARD CAFE';
    const sub = isBotanicalOpposite ? 'GREEN NEIGHBORHOOD · FAR SIDE' : 'GREEN NEIGHBORHOOD · NEARBY';
    const signTex = createSignTexture(title, sub, '#244a38');
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(8.8, 2.0, 0.25),
      new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: '#ffebb8', emissiveIntensity: 0.42 })
    );
    sign.position.set(24, 7.6, -8.4);

    g.add(body, windowPanel, roof, sign);
    this.root.add(g);
  }

  _buildLocalHillOverlook(nd) {
    const g = new THREE.Group();
    g.position.set(nd.x, nd.y, nd.z);

    const stone = new THREE.MeshStandardMaterial({ color: '#998e7f', roughness: 0.88 });
    const domeMat = new THREE.MeshStandardMaterial({ color: '#c4a682', roughness: 0.78 });

    const dais = new THREE.Mesh(new THREE.CylinderGeometry(14, 16, 1.2, 24), stone);
    dais.position.set(0, 0.4, -26);
    g.add(dais);

    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 5.2, 8), stone);
      pillar.position.set(Math.cos(ang) * 4.8, 3.6, -26 + Math.sin(ang) * 4.8);
      g.add(pillar);
    }
    const dome = new THREE.Mesh(new THREE.SphereGeometry(5.4, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), domeMat);
    dome.position.set(0, 6.0, -26);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 10), this.warmLightMat);
    orb.position.set(0, 5.2, -26);

    const signTex = createSignTexture('VETAL TEKDI OVERLOOK', '360° PUNE CITY VIEW', '#333b54');
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(8.2, 1.9, 0.25),
      new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: '#ffdca8', emissiveIntensity: 0.4 })
    );
    sign.position.set(0, 4.2, -16);
    g.add(dome, orb, sign);
    this.root.add(g);
  }

  // 8. Live 3D Glowing GPS Route Ribbon floating subtly on the asphalt
  _init3DGpsRibbon() {
    this.gpsMat = new THREE.MeshBasicMaterial({
      color: '#6fffe9',
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
      depthWrite: false
    });
  }

  updateGpsRibbon(points, visible = true) {
    if (this.gpsLineMesh) {
      this.root.remove(this.gpsLineMesh);
      this.gpsLineMesh.geometry.dispose();
      this.gpsLineMesh = null;
    }
    if (!visible || !points || points.length < 2) return;

    const positions = [];
    const indices = [];
    const halfW = 0.45;
    const up = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const prev = points[Math.max(0, i - 1)];
      const next = points[Math.min(points.length - 1, i + 1)];
      const dir = new THREE.Vector3().subVectors(next, prev);
      dir.y = 0;
      if (dir.lengthSq() < 1e-4) dir.set(0, 0, -1);
      dir.normalize();
      const right = new THREE.Vector3().crossVectors(dir, up).normalize();

      const l = p.clone().addScaledVector(right, -halfW);
      const r = p.clone().addScaledVector(right, halfW);
      positions.push(l.x, p.y + 0.18, l.z, r.x, p.y + 0.18, r.z);

      if (i < points.length - 1) {
        const idx = i * 2;
        indices.push(idx, idx + 1, idx + 2, idx + 1, idx + 3, idx + 2);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    this.gpsLineMesh = new THREE.Mesh(geo, this.gpsMat);
    this.root.add(this.gpsLineMesh);
  }

  applyTiming(timingId) {
    const cfg = TIMINGS[timingId].lights;
    for (const mat of this.buildingMaterials) {
      mat.emissiveIntensity = cfg.windowGlow;
      mat.color.set(cfg.buildingTint);
    }

    const on = cfg.streetlightsOn;
    this.lampBulbMat.color.set(on ? cfg.streetlightColor : '#666b72');
    if (this.lampPoolMesh) this.lampPoolMesh.visible = on;
    this.lampPoolMat.opacity = timingId === 'late_night' ? 0.34 : timingId === 'dusk' ? 0.26 : 0.2;
    if (this.beaconMesh) this.beaconMesh.visible = on;

    if (this.distantRidgeMat) {
      this.distantRidgeMat.color.set(TIMINGS[timingId].fog.color).multiplyScalar(0.78);
    }

    for (const wf of this.animatedWaterfalls) {
      if (timingId === 'late_night' || timingId === 'early_morning') {
        wf.uWaterTint.value.set('#2b5c78');
        wf.uFoamTint.value.set('#9ec6de');
      } else if (timingId === 'dusk') {
        wf.uWaterTint.value.set('#5a5b88');
        wf.uFoamTint.value.set('#e8c4d4');
      } else if (timingId === 'pre_evening') {
        wf.uWaterTint.value.set('#588ea0');
        wf.uFoamTint.value.set('#ffe5c4');
      } else {
        wf.uWaterTint.value.set('#46a8bd');
        wf.uFoamTint.value.set('#edfaff');
      }
    }
  }

  update(dt, elapsed, activeTargetId) {
    for (const wf of this.animatedWaterfalls) wf.uTime.value = elapsed;

    if (this.mistParticles) {
      const posAttr = this.mistParticles.geometry.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        let y = posAttr.getY(i) + dt * 2.1;
        if (y > 14) y = 0.2;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;
    }

    for (const [id, entry] of Object.entries(this.targetRings)) {
      const isTarget = id === activeTargetId;
      entry.ring.visible = isTarget;
      entry.pillar.visible = isTarget;
      if (isTarget) {
        const s = 1 + Math.sin(elapsed * 3.0) * 0.08;
        entry.ring.scale.set(s, s, 1);
      }
    }

    if (this.beaconMesh && this.beaconMesh.visible) {
      const pulse = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(elapsed * 2.4));
      this.beaconMat.color.setRGB(pulse, 0.12 * pulse, 0.18 * pulse);
    }
  }
}
