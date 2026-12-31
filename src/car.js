// True 3D Free-Driving Car Physics & Sculptural Aesthetic Car Model.
// Full 360° manual steering, U-turns, reverse turning, hill slope alignment, and
// smooth sliding building/boundary collisions — ZERO automatic steering tweaks!

import * as THREE from 'three';
import itemsListRaw from './items_list.yaml?raw';
import { CAR_PAINTS, getCityLightDistribution } from './config.js';
import { WORLD_BOUNDS } from './map.js';
import { testObb2D } from './traffic.js';

// Parse the `car:` -> `gears:` speed limit table directly from src/items_list.yaml
export function parseCarConfigFromYaml(yamlText = itemsListRaw) {
  const defaultGears = { 1: 20, 2: 40, 3: 60, 4: 80, 5: 120 };
  const parsedGears = {};
  let inCar = false;
  let inGears = false;

  for (const rawLine of yamlText.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const indent = rawLine.search(/\S/);
    if (indent === 0) {
      inCar = trimmed.toLowerCase().startsWith('car:');
      inGears = false;
      continue;
    }
    if (!inCar) continue;

    const m = trimmed.match(/^([a-zA-Z0-9_]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1];
    const valStr = m[2].trim();
    if (indent <= 2) {
      inGears = key === 'gears' && valStr === '';
      continue;
    }
    if (inGears) {
      const gNum = Number(key);
      const kmh = Number(valStr);
      if (Number.isInteger(gNum) && gNum >= 1 && Number.isFinite(kmh) && kmh > 0) {
        parsedGears[gNum] = kmh;
      }
    }
  }

  const gears = Object.keys(parsedGears).length ? parsedGears : defaultGears;
  const sortedGearNumbers = Object.keys(gears)
    .map(Number)
    .sort((a, b) => a - b);
  return {
    gears,
    minGear: sortedGearNumbers[0] || 1,
    maxGear: sortedGearNumbers[sortedGearNumbers.length - 1] || 5
  };
}

function createHeadlightRoadTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 512);

  for (const cx of [92, 164]) {
    const grad = ctx.createRadialGradient(cx, 465, 8, cx, 260, 240);
    grad.addColorStop(0, 'rgba(255, 240, 200, 0.72)');
    grad.addColorStop(0.32, 'rgba(255, 224, 168, 0.34)');
    grad.addColorStop(0.75, 'rgba(255, 210, 145, 0.08)');
    grad.addColorStop(1, 'rgba(255, 200, 130, 0)');
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - 12, 480);
    ctx.lineTo(cx - 88, 20);
    ctx.lineTo(cx + 88, 20);
    ctx.lineTo(cx + 12, 480);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const CAMERA_MODES = ['Chase', 'Low Cinematic', 'Cockpit', 'Scenic'];

function createDashClusterTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { canvas, ctx, tex };
}

function createVibeDriveStickerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 108;
  const ctx = canvas.getContext('2d');

  // Subtle, understated dark slate Pune bumper sticker beside the rear number plate
  const bg = ctx.createLinearGradient(0, 0, 384, 108);
  bg.addColorStop(0, '#1a1f2c');
  bg.addColorStop(1, '#2b2438');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 384, 108);

  ctx.strokeStyle = 'rgba(225, 206, 174, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 376, 100);

  ctx.fillStyle = '#e8dec9';
  ctx.font = '700 32px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('VIBEDRIVE · PUNE', 192, 54);

  ctx.fillStyle = '#bfa98a';
  ctx.font = '600 18px system-ui, -apple-system, sans-serif';
  ctx.fillText('SCENIC DRIVE · पुणे', 192, 84);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createNumberPlateTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 80;
  const ctx = canvas.getContext('2d');

  // Authentic Pune Maharashtra white HSRP number plate
  ctx.fillStyle = '#ebedf0';
  ctx.fillRect(0, 0, 320, 80);
  ctx.strokeStyle = '#1d2129';
  ctx.lineWidth = 5;
  ctx.strokeRect(3, 3, 314, 74);

  // Subtle blue IND strip on left edge
  ctx.fillStyle = '#1b4a9c';
  ctx.fillRect(6, 6, 32, 68);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('IND', 22, 56);

  ctx.fillStyle = '#161920';
  ctx.font = '800 36px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('MH 12 VD 0411', 178, 53);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class PlayerCar {
  constructor(scene, paintId = 'ivory') {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    // True 3D open-world kinematics (unrestricted 360° yaw, free left/right/U-turns!)
    this.pos = new THREE.Vector3(0, 0, 640);
    this.yaw = Math.PI; // Facing North (-Z): forward vector = (sin(yaw), 0, cos(yaw))
    this.speed = 0; // m/s (negative = reverse)
    this.carConfig = parseCarConfigFromYaml(itemsListRaw);
    this.gear = this.carConfig.minGear;
    this.steerInputSmooth = 0; // Progressive ramp in [-1, 1] so quick taps make tiny gentle corrections
    this.steerAngle = 0; // Actual front wheel lock angle in radians
    this.bodyRoll = 0;
    this.bodyPitch = 0;
    this.wheelSpin = 0;
    this.smoothNormal = new THREE.Vector3(0, 1, 0);
    this.isBraking = false;
    this.isReversing = false;
    this.reverseHoldTimer = 0;
    this.cruiseControl = false;
    this.cameraModeIndex = 0;
    this._dashUpdateAccum = 0;
    this._lastDashKey = '';

    // Smooth camera state + mouse sky-look
    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.cameraInitialized = false;
    this.lookYawOffset = 0;
    this.lookPitchOffset = 0;

    this._buildMesh(paintId);
    this._buildCockpitInterior();
  }

  _buildMesh(paintId) {
    const paint = CAR_PAINTS.find((p) => p.id === paintId) || CAR_PAINTS[0];
    this.bodyGroup = new THREE.Group();
    this.group.add(this.bodyGroup);

    this.paintMat = new THREE.MeshStandardMaterial({
      color: paint.hex,
      roughness: 0.64,
      metalness: 0.08
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#252830',
      roughness: 0.86,
      metalness: 0.04
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#192230',
      roughness: 0.48,
      metalness: 0.12
    });

    const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.54, 4.35), this.paintMat);
    lowerBody.position.set(0, 0.58, 0);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.2, 1.32), this.paintMat);
    hood.position.set(0, 0.87, 1.48);
    hood.rotation.x = 0.05;

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.54, 2.05), glassMat);
    cabin.position.set(0, 1.12, -0.22);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.08, 1.62), this.paintMat);
    roof.position.set(0, 1.4, -0.28);
    this.exteriorCabinGroup = new THREE.Group();
    this.exteriorCabinGroup.add(cabin, roof);

    const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.2, 4.42), trimMat);
    bumper.position.set(0, 0.34, 0);

    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.08, 0.26), this.paintMat);
    spoiler.position.set(0, 0.92, -2.06);
    spoiler.rotation.x = 0.16;

    const mirrorL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.18), this.paintMat);
    mirrorL.position.set(-1.02, 0.96, 0.52);
    const mirrorR = mirrorL.clone();
    mirrorR.position.x = 1.02;

    this.headlightMat = new THREE.MeshBasicMaterial({ color: '#fff3d4' });
    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.08), this.headlightMat);
    hlL.position.set(-0.62, 0.66, 2.18);
    const hlR = hlL.clone();
    hlR.position.x = 0.62;

    this.taillightMat = new THREE.MeshBasicMaterial({ color: '#c41e2e' });
    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.13, 0.08), this.taillightMat);
    tailBar.position.set(0, 0.7, -2.18);

    // Crisp white reverse lamps on rear tailbar (light up automatically when reversing!)
    this.reverseLightMat = new THREE.MeshBasicMaterial({ color: '#3b3e45' });
    const revL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 0.09), this.reverseLightMat);
    revL.position.set(-0.46, 0.69, -2.19);
    const revR = revL.clone();
    revR.position.x = 0.46;

    // Real dynamic headlight beam with smooth physical falloff (no blinding close-range glare on poles/dividers!)
    this.headlightSpot = new THREE.SpotLight('#ffe4b5', 0, 175, Math.PI * 0.36, 0.88, 1.42);
    this.headlightSpot.position.set(0, 0.98, 2.25);
    this.headlightTarget = new THREE.Object3D();
    this.headlightTarget.position.set(0, -0.25, 44);
    this.bodyGroup.add(this.headlightSpot, this.headlightTarget);
    this.headlightSpot.target = this.headlightTarget;

    const roadBeamGeo = new THREE.PlaneGeometry(8.5, 24);
    roadBeamGeo.rotateX(-Math.PI / 2);
    this.beamConeMat = new THREE.MeshBasicMaterial({
      map: createHeadlightRoadTexture(),
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2
    });
    const roadBeam = new THREE.Mesh(roadBeamGeo, this.beamConeMat);
    roadBeam.position.set(0, 0.12, 13.8);
    this.beamCones = [roadBeam];

    const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.26, 14);
    wheelGeo.rotateZ(Math.PI / 2);
    const tireMat = new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.9 });
    const hubGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.28, 10);
    hubGeo.rotateZ(Math.PI / 2);
    const hubMat = new THREE.MeshStandardMaterial({ color: '#9ba3ad', metalness: 0.18, roughness: 0.68 });

    this.frontWheelPivots = [];
    this.wheelMeshes = [];
    const wheelOffsets = [
      [-0.92, 0.34, 1.32, true],
      [0.92, 0.34, 1.32, true],
      [-0.92, 0.34, -1.32, false],
      [0.92, 0.34, -1.32, false]
    ];
    for (const [wx, wy, wz, isFront] of wheelOffsets) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, wy, wz);
      const wheel = new THREE.Group();
      wheel.add(new THREE.Mesh(wheelGeo, tireMat), new THREE.Mesh(hubGeo, hubMat));
      pivot.add(wheel);
      this.group.add(pivot);
      if (isFront) this.frontWheelPivots.push(pivot);
      this.wheelMeshes.push(wheel);
    }

    // Rear Pune MH-12 number plate + small understated "VIBEDRIVE · PUNE" sticker right beside it
    const plateTex = createNumberPlateTexture();
    const plateMat = new THREE.MeshStandardMaterial({
      map: plateTex,
      roughness: 0.72,
      metalness: 0.04
    });
    const rearPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.12), plateMat);
    rearPlate.position.set(0, 0.535, -2.184);
    rearPlate.rotation.y = Math.PI;

    const stickerTex = createVibeDriveStickerTexture();
    const stickerMat = new THREE.MeshStandardMaterial({
      map: stickerTex,
      emissiveMap: stickerTex,
      emissive: '#948b7e',
      emissiveIntensity: 0.06,
      roughness: 0.82,
      metalness: 0.02
    });
    const rearSticker = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.105), stickerMat);
    rearSticker.position.set(-0.50, 0.535, -2.184);
    rearSticker.rotation.y = Math.PI;

    this.bodyGroup.add(
      lowerBody,
      hood,
      this.exteriorCabinGroup,
      bumper,
      spoiler,
      mirrorL,
      mirrorR,
      hlL,
      hlR,
      tailBar,
      revL,
      revR,
      rearPlate,
      rearSticker,
      roadBeam
    );
  }

  // Detailed Right-Hand-Drive (Indian!) 3D Car Cockpit Interior shown when Camera Mode = 'Cockpit'
  // Local axes: +Z = Forward, +Y = Up, -X = Driver's RIGHT side, +X = Passenger LEFT side!
  _buildCockpitInterior() {
    this.cockpitGroup = new THREE.Group();
    this.cockpitGroup.visible = false;

    const dashMat = new THREE.MeshStandardMaterial({ color: '#1b1f27', roughness: 0.86, metalness: 0.08 });
    const softTrimMat = new THREE.MeshStandardMaterial({ color: '#2b313d', roughness: 0.78, metalness: 0.12 });
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#22262f', roughness: 0.82 });
    const leatherMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.68, metalness: 0.14 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: '#9ba5b3', roughness: 0.32, metalness: 0.65 });
    const accentTrimMat = new THREE.MeshStandardMaterial({ color: '#8f6b4b', roughness: 0.55, metalness: 0.2 });

    // 1. Sculpted full-width dashboard deck & lower knee bolster
    const dashTop = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.16, 0.56), dashMat);
    dashTop.position.set(0, 0.90, 0.64);
    const dashFrontLip = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.04, 0.08), accentTrimMat);
    dashFrontLip.position.set(0, 0.92, 0.36);
    const dashLower = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.32, 0.44), softTrimMat);
    dashLower.position.set(0, 0.68, 0.62);
    const centerConsole = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 1.15), softTrimMat);
    centerConsole.position.set(0.02, 0.68, 0.14);
    const doorR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.44, 1.45), softTrimMat);
    doorR.position.set(-0.82, 0.84, 0.05);
    const doorL = doorR.clone();
    doorL.position.x = 0.82;
    this.cockpitGroup.add(dashTop, dashFrontLip, dashLower, centerConsole, doorR, doorL);

    // 2. Driver Instrument Binnacle Hood (Right-Hand Drive: x = -0.36!) + Live Digital Speed/Gear Cluster
    const binnacle = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.17, 0.28), dashMat);
    binnacle.position.set(-0.36, 1.03, 0.56);
    this.dashCluster = createDashClusterTexture();
    this.dashClusterMat = new THREE.MeshBasicMaterial({ map: this.dashCluster.tex, color: '#d8e0eb' });
    const clusterScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.145), this.dashClusterMat);
    clusterScreen.position.set(-0.36, 1.02, 0.415);
    clusterScreen.rotation.y = Math.PI;
    clusterScreen.rotation.x = -0.14;
    this.cockpitGroup.add(binnacle, clusterScreen);

    // 3. Compact Sculpted 3D Dashboard Ganpati Idol (Bappa) fitted on dashboard center with dynamic outside-light shadow!
    const ganpatiIdol = this._buildDashboardGanpati();
    ganpatiIdol.position.set(0.02, 0.982, 0.58);
    ganpatiIdol.scale.setScalar(0.86);
    ganpatiIdol.rotation.y = Math.PI + 0.32; // Angled warmly toward the right-hand driver seat (-X, -Z)!
    this.ganpatiIdolGroup = ganpatiIdol;

    // Dynamic soft contact + directional cast shadow on the dashboard deck driven by real outside sun/moon/street light!
    const shCanvas = document.createElement('canvas');
    shCanvas.width = 64; shCanvas.height = 64;
    const shCtx = shCanvas.getContext('2d');
    const shGrad = shCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
    shGrad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
    shGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.34)');
    shGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    shCtx.fillStyle = shGrad;
    shCtx.fillRect(0, 0, 64, 64);
    const shTex = new THREE.CanvasTexture(shCanvas);
    this.ganpatiShadowMat = new THREE.MeshBasicMaterial({
      map: shTex,
      transparent: true,
      opacity: 0.45,
      depthWrite: false
    });
    this.ganpatiShadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.14), this.ganpatiShadowMat);
    this.ganpatiShadowMesh.rotation.x = -Math.PI / 2;
    this.ganpatiShadowMesh.position.set(0.02, 0.9835, 0.58);

    // Subtle ambient cabin fill (dimmed so outside directional sun/moon light drives real 3D highlight & shadow!)
    this.cabinDomeLight = new THREE.PointLight('#ffdfb0', 0.18, 1.4, 1.6);
    this.cabinDomeLight.position.set(-0.08, 1.38, 0.34);
    this.cockpitGroup.add(ganpatiIdol, this.ganpatiShadowMesh, this.cabinDomeLight);

    // 4. Right-Hand-Drive Steering Column & Live Rotating 3D Steering Wheel (x = -0.36)!
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.048, 0.3, 10), dashMat);
    column.rotation.x = Math.PI / 2 - 0.24;
    column.position.set(-0.36, 0.91, 0.44);
    this.cockpitGroup.add(column);

    this.steeringWheelMount = new THREE.Group();
    this.steeringWheelMount.position.set(-0.36, 0.945, 0.31);
    this.steeringWheelMount.rotation.x = -0.24;

    this.steeringWheelGroup = new THREE.Group();
    const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.018, 12, 32), leatherMat);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.056, 0.034, 16), leatherMat);
    hub.rotation.x = Math.PI / 2;
    const emblem = new THREE.Mesh(new THREE.RingGeometry(0.016, 0.024, 16), chromeMat);
    emblem.position.set(0, 0, -0.019);
    emblem.rotation.y = Math.PI;
    const spokeH = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.025, 0.018), softTrimMat);
    const spokeB = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.15, 0.018), softTrimMat);
    spokeB.position.set(0, -0.08, 0);
    const topMarker = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.024, 0.04), accentTrimMat);
    topMarker.position.set(0, 0.165, 0);
    this.steeringWheelGroup.add(wheelRim, hub, emblem, spokeH, spokeB, topMarker);

    this.steeringWheelMount.add(this.steeringWheelGroup);
    this.cockpitGroup.add(this.steeringWheelMount);

    // 5. Realistic Sloped A-Pillars, Roof Header Trim, Wipers & Interior Rear-View Mirror!
    const buildAPillar = (sideX) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.66, 0.075), pillarMat);
      p.position.set(sideX, 1.26, 0.52);
      p.rotation.x = -0.6;
      p.rotation.z = sideX > 0 ? 0.11 : -0.11;
      return p;
    };
    const aPillarR = buildAPillar(-0.77);
    const aPillarL = buildAPillar(0.77);
    const roofHeader = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.08, 0.34), pillarMat);
    roofHeader.position.set(0, 1.52, 0.24);
    const roofInner = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.06, 1.55), pillarMat);
    roofInner.position.set(0, 1.53, -0.45);

    const mirrorStem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.1, 6), leatherMat);
    mirrorStem.position.set(0.04, 1.47, 0.36);
    const mirrorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.054, 0.026), leatherMat);
    mirrorHousing.position.set(0.04, 1.41, 0.35);
    const mirrorGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(0.175, 0.044),
      new THREE.MeshStandardMaterial({ color: '#425166', roughness: 0.12, metalness: 0.72 })
    );
    mirrorGlass.position.set(0.04, 1.41, 0.335);
    mirrorGlass.rotation.y = Math.PI;

    const wiper1 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.016, 0.024), leatherMat);
    wiper1.position.set(-0.26, 0.99, 0.88);
    wiper1.rotation.y = 0.06;
    const wiper2 = wiper1.clone();
    wiper2.position.set(0.32, 0.99, 0.87);

    this.cockpitGroup.add(aPillarR, aPillarL, roofHeader, roofInner, mirrorStem, mirrorHousing, mirrorGlass, wiper1, wiper2);
    this.bodyGroup.add(this.cockpitGroup);
    this._renderDashCluster();
  }

  // Compact Real 3D Sculpted Dagdusheth-Inspired Ganpati Dashboard Idol (pure PBR materials lit by outside light!)
  _buildDashboardGanpati() {
    const g = new THREE.Group();

    const teakMat = new THREE.MeshStandardMaterial({ color: '#2b1812', roughness: 0.74, metalness: 0.05 });
    const velvetMat = new THREE.MeshStandardMaterial({ color: '#6e141e', roughness: 0.88, metalness: 0.02 });
    const brassGoldMat = new THREE.MeshStandardMaterial({ color: '#cfa03e', roughness: 0.38, metalness: 0.62 });
    const warmSkinMat = new THREE.MeshStandardMaterial({ color: '#d89b66', roughness: 0.56, metalness: 0.14 });
    const dhotiMat = new THREE.MeshStandardMaterial({ color: '#c94a1e', roughness: 0.74, metalness: 0.06 });
    const tilakMat = new THREE.MeshStandardMaterial({ color: '#b81d18', roughness: 0.65, metalness: 0.05 });
    const darkEyeMat = new THREE.MeshStandardMaterial({ color: '#1b1615', roughness: 0.4, metalness: 0.1 });

    // 1. Carved Teakwood, Crimson Velvet & Lotus-Rim Pedestal (Asana)
    const basePlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.064, 0.011, 20), teakMat);
    basePlinth.position.y = 0.0055;
    const goldTrim = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.0026, 8, 20), brassGoldMat);
    goldTrim.rotation.x = Math.PI / 2;
    goldTrim.position.y = 0.011;
    const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.051, 0.006, 18), velvetMat);
    cushion.position.y = 0.0135;
    g.add(basePlinth, goldTrim, cushion);

    // 2. Sculpted Seated Legs (Folded Padmasana Dhoti) & Rounded Belly + Golden Sacred Thread
    const foldedLegs = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.011, 10, 18), dhotiMat);
    foldedLegs.rotation.x = Math.PI / 2;
    foldedLegs.scale.set(1.18, 0.88, 1.0);
    foldedLegs.position.set(0, 0.024, 0.003);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.026, 16, 14), warmSkinMat);
    belly.scale.set(1.06, 0.96, 0.94);
    belly.position.set(0, 0.046, 0.003);

    const waistBand = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.0035, 8, 18), brassGoldMat);
    waistBand.rotation.x = Math.PI / 2;
    waistBand.position.set(0, 0.033, 0.003);

    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.021, 14, 12), warmSkinMat);
    chest.scale.set(1.15, 0.85, 0.88);
    chest.position.set(0, 0.064, 0.0);

    const necklace = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0024, 8, 16), brassGoldMat);
    necklace.rotation.x = Math.PI / 2 + 0.35;
    necklace.position.set(0, 0.069, 0.006);

    // 3. Sculpted Arms + Tiny Golden Modak in Left Palm
    const armGeo = new THREE.CapsuleGeometry(0.0058, 0.02, 6, 10);
    const armR = new THREE.Mesh(armGeo, warmSkinMat);
    armR.position.set(-0.027, 0.056, 0.009);
    armR.rotation.set(0.55, 0, 0.42);
    const armL = new THREE.Mesh(armGeo, warmSkinMat);
    armL.position.set(0.027, 0.053, 0.011);
    armL.rotation.set(0.68, 0, -0.38);
    const modak = new THREE.Mesh(new THREE.ConeGeometry(0.0052, 0.0085, 10), brassGoldMat);
    modak.position.set(0.026, 0.045, 0.022);

    // 4. Sculpted Head, Broad Elephant Ears, Smooth Curved Left-Turning Trunk & Eyes
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.021, 16, 14), warmSkinMat);
    head.scale.set(0.98, 1.04, 0.96);
    head.position.set(0, 0.089, 0.002);

    const earGeo = new THREE.SphereGeometry(0.018, 12, 10);
    const earL = new THREE.Mesh(earGeo, warmSkinMat);
    earL.scale.set(0.95, 1.15, 0.24);
    earL.position.set(0.024, 0.088, -0.004);
    earL.rotation.y = -0.38;
    const earR = new THREE.Mesh(earGeo, warmSkinMat);
    earR.scale.set(0.95, 1.15, 0.24);
    earR.position.set(-0.024, 0.088, -0.004);
    earR.rotation.y = 0.38;

    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.084, 0.017),
      new THREE.Vector3(0.001, 0.072, 0.026),
      new THREE.Vector3(0.005, 0.058, 0.027),
      new THREE.Vector3(0.014, 0.052, 0.024)
    ]);
    const trunk = new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 14, 0.0052, 10, false), warmSkinMat);
    const trunkTip = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 8, 8), warmSkinMat);
    trunkTip.position.set(0.014, 0.052, 0.024);

    const eyeGeo = new THREE.SphereGeometry(0.0022, 8, 8);
    const eyeL = new THREE.Mesh(eyeGeo, darkEyeMat);
    eyeL.position.set(0.0072, 0.091, 0.019);
    const eyeR = eyeL.clone();
    eyeR.position.x = -0.0072;
    const tilak = new THREE.Mesh(new THREE.BoxGeometry(0.0022, 0.0068, 0.002), tilakMat);
    tilak.position.set(0, 0.096, 0.0205);

    // 5. Iconic Tiered Golden Dagdusheth Mukut Crown + Ornate Brass Prabhaval Arch Halo!
    const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.0185, 0.012, 14), brassGoldMat);
    crownBase.position.set(0, 0.107, 0.001);
    const crownMid = new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.015, 0.014, 14), brassGoldMat);
    crownMid.position.set(0, 0.119, 0.001);
    const crownTip = new THREE.Mesh(new THREE.ConeGeometry(0.0095, 0.016, 12), brassGoldMat);
    crownTip.position.set(0, 0.133, 0.001);
    const crownJewel = new THREE.Mesh(new THREE.SphereGeometry(0.0032, 8, 8), tilakMat);
    crownJewel.position.set(0, 0.111, 0.0165);

    const haloArch = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.0032, 8, 22, Math.PI), brassGoldMat);
    haloArch.position.set(0, 0.088, -0.016);
    const haloPillarGeo = new THREE.CylinderGeometry(0.0028, 0.0034, 0.072, 8);
    const haloPL = new THREE.Mesh(haloPillarGeo, brassGoldMat);
    haloPL.position.set(0.044, 0.052, -0.016);
    const haloPR = haloPL.clone();
    haloPR.position.x = -0.044;

    g.add(
      foldedLegs, belly, waistBand, chest, necklace, armR, armL, modak,
      head, earL, earR, trunk, trunkTip, eyeL, eyeR, tilak,
      crownBase, crownMid, crownTip, crownJewel, haloArch, haloPL, haloPR
    );
    return g;
  }

  // Project outside directional sun/moon light onto dashboard plane so the 3D Ganpati idol's shadow shifts realistically!
  updateGanpatiShadow(sunLight) {
    if (!this.ganpatiShadowMesh || !this.cockpitGroup?.visible || !sunLight) return;
    const worldDir = sunLight.position.clone().normalize();
    // Transform world light vector into car's local dashboard frame (inverse of car yaw quaternion!)
    const invQuat = this.group.quaternion.clone().invert();
    const localLight = worldDir.applyQuaternion(invQuat);

    // Shadow casts opposite to incoming horizontal light direction, lengthening at low sun/moon angles!
    const elev = Math.max(0.22, Math.min(1.0, localLight.y));
    const stretch = Math.min(0.068, (0.042 / elev) * (1 - elev * 0.45));
    const offX = -localLight.x * stretch;
    const offZ = -localLight.z * stretch;

    this.ganpatiShadowMesh.position.set(0.02 + offX, 0.9835, 0.58 + offZ);
    const lenScale = 0.85 + (1 - elev) * 0.95;
    this.ganpatiShadowMesh.rotation.set(-Math.PI / 2, 0, Math.atan2(-localLight.x, -localLight.z));
    this.ganpatiShadowMesh.scale.set(0.88, lenScale, 1);

    const lightInt = sunLight.intensity || 0;
    this.ganpatiShadowMat.opacity = Math.max(0.14, Math.min(0.68, 0.16 + lightInt * 0.24));
    if (this.cabinDomeLight) {
      this.cabinDomeLight.intensity = lightInt < 0.6 ? 0.28 : 0.12;
    }
  }

  setInteriorView(active) {
    if (this.cockpitGroup) this.cockpitGroup.visible = Boolean(active);
    if (this.exteriorCabinGroup) this.exteriorCabinGroup.visible = !active;
  }

  _renderDashCluster() {
    if (!this.dashCluster) return;
    const speedKmh = this.getSpeedKmh();
    const gearLbl = this.getGearLabel();
    const maxKmh = this.getGearMaxKmh();
    const key = `${speedKmh}|${gearLbl}|${maxKmh}|${this.headlightsOn ? 1 : 0}|${this.isReversing ? 1 : 0}`;
    if (key === this._lastDashKey) return;
    this._lastDashKey = key;

    const { ctx, tex } = this.dashCluster;
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, 512, 192);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 504, 184);

    const cx = 132;
    const cy = 104;
    const r = 68;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 2.25);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 10;
    ctx.stroke();

    const frac = Math.min(1, speedKmh / 120);
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * frac));
    ctx.strokeStyle = this.isReversing ? '#ff6b6b' : '#6fffe9';
    ctx.lineWidth = 10;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '700 44px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${speedKmh}`, cx, cy + 12);
    ctx.fillStyle = '#9db0c9';
    ctx.font = '600 15px system-ui, -apple-system, sans-serif';
    ctx.fillText('KM/H', cx, cy + 36);

    ctx.fillStyle = this.isReversing ? '#ff7a7a' : '#f0a663';
    ctx.font = '800 58px system-ui, -apple-system, sans-serif';
    ctx.fillText(gearLbl, 366, 108);

    ctx.fillStyle = '#c5d2e3';
    ctx.font = '600 18px system-ui, -apple-system, sans-serif';
    ctx.fillText(this.isReversing ? 'REAR VIEW' : `MAX ${maxKmh} KM/H`, 366, 142);

    ctx.fillStyle = this.headlightsOn ? '#7cf7c0' : '#3a4252';
    ctx.beginPath();
    ctx.arc(256, 44, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = this.headlightsOn ? '#9cfad0' : '#586275';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText(this.headlightsOn ? 'LIGHTS ON' : 'DAY', 256, 70);

    tex.needsUpdate = true;
  }

  setPaint(paintId) {
    const paint = CAR_PAINTS.find((p) => p.id === paintId) || CAR_PAINTS[0];
    this.paintMat.color.set(paint.hex);
  }

  applyTiming(timingId) {
    const { headlightsOn: on } = getCityLightDistribution(timingId);
    const isNight = timingId === 'late_night';
    const isDark = isNight || timingId === 'early_morning' || timingId === 'dusk';

    this.headlightSpot.intensity = !on ? 0 : isNight ? 128 : isDark ? 92 : 26;
    this.beamConeMat.opacity = !on ? 0 : isNight ? 0.38 : isDark ? 0.28 : 0.1;
    for (const c of this.beamCones) c.visible = on;
    this.headlightMat.color.set(on ? '#fff6de' : '#c9c5bb');
    this.headlightsOn = on;
  }

  // Spawn at a world position facing a specific world yaw (radians, where forward = (sin(yaw), 0, cos(yaw)))
  placeAt(x, z, yaw, map) {
    const y = map.getDriveSurfaceHeight(x, z);
    this.pos.set(x, y, z);
    this.yaw = yaw;
    this.speed = 0;
    this.steerInputSmooth = 0;
    this.steerAngle = 0;
    this.bodyRoll = 0;
    this.bodyPitch = 0;
    this.cruiseControl = false;
    this.isReversing = false;
    this.reverseHoldTimer = 0;
    this.cameraInitialized = false;
    this.smoothNormal.copy(map.getNormalAt(x, z));
    if (this.steeringWheelGroup) this.steeringWheelGroup.rotation.z = 0;
    this._renderDashCluster();
    this.syncTransform();
  }

  getForwardVector() {
    return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }

  getRightVector() {
    // World right = forward x up = (-cos(yaw), 0, sin(yaw))? Let's verify:
    // forward = (sin y, 0, cos y), up = (0, 1, 0)
    // forward x up = (0 - cos y, 0, sin y - 0) = (-cos y, 0, sin y).
    // Check yaw = PI (facing -Z North): forward = (0, 0, -1), right = (+1, 0, 0) = East! Exact!
    return new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
  }

  cycleCamera() {
    this.cameraModeIndex = (this.cameraModeIndex + 1) % CAMERA_MODES.length;
    return CAMERA_MODES[this.cameraModeIndex];
  }

  getCameraModeName() {
    return CAMERA_MODES[this.cameraModeIndex];
  }

  getGearMaxKmh(gear = this.gear) {
    return this.carConfig.gears[gear] || 20;
  }

  getGearLabel() {
    if (this.speed < -0.35) return 'R';
    return `G${this.gear}`;
  }

  setGear(g) {
    const clamped = Math.max(this.carConfig.minGear, Math.min(this.carConfig.maxGear, Math.round(g)));
    this.gear = clamped;
    return { gear: this.gear, maxKmh: this.getGearMaxKmh() };
  }

  shiftGearUp() {
    const prev = this.gear;
    this.gear = Math.min(this.carConfig.maxGear, this.gear + 1);
    return { changed: this.gear !== prev, gear: this.gear, maxKmh: this.getGearMaxKmh() };
  }

  shiftGearDown() {
    const prev = this.gear;
    this.gear = Math.max(this.carConfig.minGear, this.gear - 1);
    return { changed: this.gear !== prev, gear: this.gear, maxKmh: this.getGearMaxKmh() };
  }

  update(dt, map, input, allowControl = true) {
    const accel = allowControl && input.forward ? 1 : 0;
    const brake = allowControl && input.backward ? 1 : 0;
    const handbrake = allowControl && input.brake ? 1 : 0;
    // Left = +1 (counter-clockwise yaw increases), Right = -1 (clockwise yaw decreases)
    const steerInput = allowControl ? (input.left ? 1 : 0) - (input.right ? 1 : 0) : 0;

    if (brake || handbrake) {
      this.cruiseControl = false;
    }

    const onRoad = map.getRoadDistanceAt(this.pos.x, this.pos.z) < 18;
    // Speed cap driven directly by current gear from src/items_list.yaml (`car.gears`)!
    const gearMaxMs = this.getGearMaxKmh() / 3.6;
    const maxSpeed = onRoad ? gearMaxMs : Math.min(gearMaxMs, 15.0);
    const maxReverse = -9.5;
    const cruiseTarget = Math.min(16.7, maxSpeed); // Respects current gear speed limit!

    // Longitudinal acceleration / braking / reverse / gear engine-braking
    let targetAccel = 0;
    if (accel) {
      if (this.speed < -0.5) {
        targetAccel = 22.0; // Brake out of reverse smoothly
      } else if (this.speed > maxSpeed + 0.05) {
        // Above current gear limit (e.g. after downshifting): gentle engine braking back to gear limit!
        targetAccel = -9.5;
      } else {
        const speedRatio = Math.max(0, this.speed / Math.max(1, maxSpeed));
        const basePull = this.gear <= 2 ? 11.5 : this.gear <= 4 ? 12.2 : 13.0;
        targetAccel = basePull * (1 - speedRatio * 0.58);
      }
    } else if (brake) {
      if (this.speed > 0.6) {
        targetAccel = -20.0; // Crisp braking
      } else {
        targetAccel = -7.5; // Smooth reverse for 3-point turns & parking!
      }
    } else if (handbrake) {
      targetAccel = -24.0 * Math.sign(this.speed);
    } else if (this.cruiseControl && allowControl) {
      const err = cruiseTarget - this.speed;
      targetAccel = Math.max(-7, Math.min(6, err * 1.4));
    } else {
      const drag = onRoad ? 0.24 : 0.72;
      const engineOverspeedBrake = this.speed > maxSpeed + 0.1 ? -7.5 : 0;
      targetAccel = -this.speed * drag - Math.sign(this.speed) * 0.55 + engineOverspeedBrake;
      if (Math.abs(this.speed) < 0.14) {
        this.speed = 0;
        targetAccel = 0;
      }
    }

    const nextSpeed = this.speed + targetAccel * dt;
    // Allow smooth engine-braking down to gear limit when downshifting, but NEVER accelerate past maxSpeed!
    if (this.speed <= maxSpeed + 0.05) {
      this.speed = Math.max(maxReverse, Math.min(maxSpeed, nextSpeed));
    } else {
      this.speed = Math.max(maxSpeed, nextSpeed);
    }
    if (handbrake && Math.abs(this.speed) < 0.45) this.speed = 0;

    // Automatic Rear-View state while reversing (with smooth 0.4s hold to prevent flicker during 3-point turns!)
    if (this.speed < -0.25 || (brake && this.speed <= 0.15)) {
      this.isReversing = true;
      this.reverseHoldTimer = 0.42;
    } else if (this.speed > 0.35 || accel) {
      this.isReversing = false;
      this.reverseHoldTimer = 0;
    } else if (this.reverseHoldTimer > 0) {
      this.reverseHoldTimer = Math.max(0, this.reverseHoldTimer - dt);
      if (this.reverseHoldTimer <= 0) this.isReversing = false;
    }
    if (this.reverseLightMat) {
      this.reverseLightMat.color.set(this.isReversing ? '#ffffff' : '#3b3e45');
    }

    // Progressive keyboard steering: gentle ~3-5° micro-taps at cruising speed, smooth full lock when held!
    // ZERO automatic heading pull toward any road spline!
    const speedMag = Math.abs(this.speed);
    if (steerInput !== 0) {
      const rampRate = Math.sign(steerInput) !== Math.sign(this.steerInputSmooth) && this.steerInputSmooth !== 0 ? 6.0 : 2.6;
      this.steerInputSmooth += steerInput * rampRate * dt;
      this.steerInputSmooth = Math.max(-1, Math.min(1, this.steerInputSmooth));
    } else {
      // Crisp self-centering of the steering wheel on release (stops turning immediately without overshoot!)
      const returnStep = 6.8 * dt;
      if (Math.abs(this.steerInputSmooth) <= returnStep) {
        this.steerInputSmooth = 0;
      } else {
        this.steerInputSmooth -= Math.sign(this.steerInputSmooth) * returnStep;
      }
    }

    // Non-linear fine-control curve: short taps give delicate lane nudges, holding gives full intersection/U-turn
    const sAbs = Math.abs(this.steerInputSmooth);
    const curvedSteer = Math.sign(this.steerInputSmooth) * (0.45 * sAbs + 0.55 * sAbs * sAbs);

    // Speed-sensitive max wheel lock: ~26° at slow U-turn speed, ~10° at 50 km/h, ~5.5° at 95 km/h
    const maxSteerLock = 0.46 / (1 + speedMag * 0.085 + speedMag * speedMag * 0.0022);
    this.steerAngle = curvedSteer * maxSteerLock;

    // Authentic Ackermann bicycle kinematics: yawRate = (v / wheelbase) * tan(steerAngle)
    const wheelbase = 2.95;
    if (speedMag > 0.05 && Math.abs(this.steerAngle) > 0.0005) {
      const handbrakeTurnBoost = handbrake && speedMag > 5 ? 1.45 : 1.0;
      const yawRate = (this.speed / wheelbase) * Math.tan(this.steerAngle) * handbrakeTurnBoost;
      this.yaw += yawRate * dt;
    }

    // Move freely in true 3D world X/Z space
    const fwdX = Math.sin(this.yaw);
    const fwdZ = Math.cos(this.yaw);
    let nextX = this.pos.x + fwdX * this.speed * dt;
    let nextZ = this.pos.z + fwdZ * this.speed * dt;

    // Keep smoothly inside open-world Pune + Lonavala map bounds
    const minX = WORLD_BOUNDS.minX + 55;
    const maxX = WORLD_BOUNDS.maxX - 55;
    const minZ = WORLD_BOUNDS.minZ + 55;
    const maxZ = WORLD_BOUNDS.maxZ - 55;
    if (nextX < minX || nextX > maxX) {
      nextX = Math.max(minX, Math.min(maxX, nextX));
      this.speed *= 0.6;
    }
    if (nextZ < minZ || nextZ > maxZ) {
      nextZ = Math.max(minZ, Math.min(maxZ, nextZ));
      this.speed *= 0.6;
    }

    // Prevent outside private cars from entering Old City restricted narrow Peth streets
    // (Parvati Hill summit & access road remain open for cars; Old City streets are City Buses & Walkers only!)
    this.oldCityBlockedNotice = false;
    if (map.isOldCityCarRestrictedAt && map.isOldCityCarRestrictedAt(nextX, nextZ)) {
      if (!map.isOldCityCarRestrictedAt(this.pos.x, this.pos.z)) {
        nextX = this.pos.x;
        nextZ = this.pos.z;
        this.speed *= -0.18;
        this.oldCityBlockedNotice = true;
      }
    }

    // Prevent climbing impossibly vertical cliff walls (> 36° off-road slope) while allowing hills & plazas
    const curY = this.pos.y;
    const nextY = map.getDriveSurfaceHeight(nextX, nextZ);
    const stepHoriz = Math.hypot(nextX - this.pos.x, nextZ - this.pos.z);
    if (!onRoad && stepHoriz > 0.02 && (nextY - curY) / stepHoriz > 0.68) {
      // Softly slide along steep cliff face
      nextX = this.pos.x;
      nextZ = this.pos.z;
      this.speed *= 0.45;
    }

    // Exact OBB-vs-OBB collision against 10–24 floor Pune buildings (matches exact rotated footprints!)
    const playerObb = {
      x: nextX,
      z: nextZ,
      fx: fwdX,
      fz: fwdZ,
      halfW: 0.96,
      halfL: 2.21,
      boundR: 2.41
    };
    for (let i = 0; i < map.buildingColliders.length; i++) {
      const b = map.buildingColliders[i];
      const hit = testObb2D(playerObb, b);
      if (hit) {
        nextX += hit.nx * hit.overlap;
        nextZ += hit.nz * hit.overlap;
        playerObb.x = nextX;
        playerObb.z = nextZ;
        const velIntoWall = (fwdX * hit.nx + fwdZ * hit.nz) * this.speed;
        if (velIntoWall < 0) this.speed *= 0.65;
      }
    }

    // Exact OBB-vs-Circle collision against Indian Roundabout (Chauraha) concrete islands
    const rightX = -fwdZ;
    const rightZ = fwdX;
    for (let i = 0; i < (map.roundabouts?.length || 0); i++) {
      const rb = map.roundabouts[i];
      const dx = rb.x - nextX;
      const dz = rb.z - nextZ;
      const maxCheck = rb.islandRadius + 2.5;
      if (dx * dx + dz * dz > maxCheck * maxCheck) continue;

      const localR = dx * rightX + dz * rightZ;
      const localF = dx * fwdX + dz * fwdZ;
      const clampedR = Math.max(-0.96, Math.min(0.96, localR));
      const clampedF = Math.max(-2.21, Math.min(2.21, localF));
      const diffR = localR - clampedR;
      const diffF = localF - clampedF;
      const distSq = diffR * diffR + diffF * diffF;

      if (distSq < rb.islandRadius * rb.islandRadius) {
        const dist = Math.sqrt(distSq);
        let nx, nz, overlap;
        if (dist > 1e-4) {
          // Push car outward away from island center along exact closest-point normal
          const inv = 1 / dist;
          const nLocalR = -diffR * inv;
          const nLocalF = -diffF * inv;
          nx = rightX * nLocalR + fwdX * nLocalF;
          nz = rightZ * nLocalR + fwdZ * nLocalF;
          overlap = rb.islandRadius - dist;
        } else {
          const cDist = Math.hypot(dx, dz) || 1;
          nx = -dx / cDist;
          nz = -dz / cDist;
          overlap = rb.islandRadius;
        }
        nextX += nx * overlap;
        nextZ += nz * overlap;
        const velIntoKerb = (fwdX * nx + fwdZ * nz) * this.speed;
        if (velIntoKerb < 0) this.speed *= 0.62;
      }
    }

    this.pos.x = nextX;
    this.pos.z = nextZ;
    const targetY = map.getDriveSurfaceHeight(nextX, nextZ);
    this.pos.y += (targetY - this.pos.y) * Math.min(1, dt * 16);

    // Smooth ground slope normal alignment
    const groundNorm = map.getNormalAt(nextX, nextZ);
    this.smoothNormal.lerp(groundNorm, Math.min(1, dt * 8)).normalize();

    // Suspension roll & pitch
    const targetRoll = this.steerAngle * Math.min(1, speedMag / 14) * 0.1;
    const targetPitch = Math.max(-0.04, Math.min(0.04, -targetAccel * 0.0022));
    this.bodyRoll += (targetRoll - this.bodyRoll) * Math.min(1, dt * 7);
    this.bodyPitch += (targetPitch - this.bodyPitch) * Math.min(1, dt * 6);
    this.bodyGroup.rotation.z = this.bodyRoll;
    this.bodyGroup.rotation.x = this.bodyPitch;

    // Spin & turn visual wheels
    this.wheelSpin += (this.speed / 0.34) * dt;
    for (const p of this.frontWheelPivots) p.rotation.y = this.steerAngle * 0.9;
    for (const w of this.wheelMeshes) w.rotation.x = this.wheelSpin;

    // Brake light response
    this.isBraking = (brake && this.speed > 0.2) || (handbrake && speedMag > 0.2);
    if (this.isBraking) {
      this.taillightMat.color.set('#ff2a38');
    } else {
      this.taillightMat.color.set(this.headlightsOn ? '#c91b2b' : '#7a1922');
    }

    // Rotate live interior steering wheel & refresh digital instrument cluster
    if (this.steeringWheelGroup) {
      this.steeringWheelGroup.rotation.z = -this.steerInputSmooth * 2.1;
    }
    this._dashUpdateAccum += dt;
    if (this._dashUpdateAccum >= 0.08) {
      this._dashUpdateAccum = 0;
      this._renderDashCluster();
    }

    this.syncTransform();
  }

  syncTransform() {
    this.group.position.set(this.pos.x, this.pos.y + 0.06, this.pos.z);

    const up = this.smoothNormal.clone();
    const flatFwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    // Project forward onto slope plane
    const fwd = flatFwd.clone().addScaledVector(up, -flatFwd.dot(up)).normalize();
    const right = new THREE.Vector3().crossVectors(up, fwd).normalize();
    const trueUp = new THREE.Vector3().crossVectors(fwd, right).normalize();

    const basis = new THREE.Matrix4().makeBasis(right, trueUp, fwd);
    this.group.quaternion.setFromRotationMatrix(basis);
  }

  updateCamera(camera, dt) {
    const fwd = this.getForwardVector();
    const right = this.getRightVector();
    const carPos = this.group.position;
    const mode = this.cameraModeIndex;
    const speedBoost = Math.min(1.6, Math.abs(this.speed) * 0.045);

    // Show detailed Right-Hand-Drive cockpit interior ONLY when in forward Cockpit view!
    const inForwardCockpit = mode === 2 && !this.isReversing;
    this.setInteriorView(inForwardCockpit);

    let desiredPos;
    let desiredLook;
    let rigidMount = false;

    if (this.isReversing) {
      if (mode === 2) {
        // Cockpit Rear-View Reverse Camera mounted on rear trunk looking cleanly behind the rear bumper!
        this.group.updateMatrixWorld(true);
        const rearLocalPos = new THREE.Vector3(0, 1.12, -2.14);
        const rearLocalLook = new THREE.Vector3(0, 0.22, -24.0);
        desiredPos = this.bodyGroup.localToWorld(rearLocalPos);
        desiredLook = this.bodyGroup.localToWorld(rearLocalLook);
        rigidMount = true;
      } else {
        // Exterior Rear-View Reverse Camera: positioned ahead of hood looking cleanly backward over the car & rear path!
        desiredPos = carPos
          .clone()
          .addScaledVector(fwd, 8.6)
          .add(new THREE.Vector3(0, 3.25, 0));
        desiredLook = carPos
          .clone()
          .addScaledVector(fwd, -26)
          .add(new THREE.Vector3(0, 1.4, 0));
      }
    } else if (mode === 0) {
      // Chase camera: trails smoothly behind true car heading during 90° turns & 180° U-turns
      desiredPos = carPos
        .clone()
        .addScaledVector(fwd, -(8.8 + speedBoost))
        .add(new THREE.Vector3(0, 3.0, 0))
        .addScaledVector(right, -this.steerAngle * 0.8);
      desiredLook = carPos
        .clone()
        .addScaledVector(fwd, 30)
        .add(new THREE.Vector3(0, 4.8, 0));
    } else if (mode === 1) {
      // Low Cinematic
      desiredPos = carPos
        .clone()
        .addScaledVector(fwd, -(7.4 + speedBoost * 0.7))
        .add(new THREE.Vector3(0, 1.8, 0))
        .addScaledVector(right, 0.7);
      desiredLook = carPos
        .clone()
        .addScaledVector(fwd, 36)
        .add(new THREE.Vector3(0, 7.2, 0));
    } else if (mode === 2) {
      // Realistic Right-Hand-Drive Inside-Car Driver POV (natural seat distance behind steering wheel & wide windshield!)
      this.group.updateMatrixWorld(true);
      const eyeLocal = new THREE.Vector3(-0.34, 1.28, -0.19);
      const lookLocal = new THREE.Vector3(-0.26, 1.15, 40.0);
      desiredPos = this.bodyGroup.localToWorld(eyeLocal);
      desiredLook = this.bodyGroup.localToWorld(lookLocal);
      rigidMount = true;
    } else {
      // Scenic wide overview
      desiredPos = carPos
        .clone()
        .addScaledVector(fwd, -13.5)
        .add(new THREE.Vector3(0, 6.2, 0))
        .addScaledVector(right, -3.0);
      desiredLook = carPos
        .clone()
        .addScaledVector(fwd, 26)
        .add(new THREE.Vector3(0, 3.8, 0));
    }

    // Optional mouse drag look around (supports looking high overhead to admire Moon & stars!)
    if (Math.abs(this.lookYawOffset) > 0.001 || Math.abs(this.lookPitchOffset) > 0.001) {
      const toLook = desiredLook.clone().sub(desiredPos);
      const dist = toLook.length();
      toLook.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.lookYawOffset);
      const horizDir = new THREE.Vector3(toLook.x, 0, toLook.z).normalize();
      const pitchAxis = new THREE.Vector3().crossVectors(horizDir, new THREE.Vector3(0, 1, 0)).normalize();
      toLook.applyAxisAngle(pitchAxis, this.lookPitchOffset).setLength(dist);
      desiredLook = desiredPos.clone().add(toLook);
    }

    if (!this.cameraInitialized || rigidMount) {
      // Rigidly mount Cockpit & Rear-View Reverse Camera directly to the car body (zero speed-lag clipping!)
      this.camPos.copy(desiredPos);
      this.camLook.copy(desiredLook);
      this.cameraInitialized = true;
    } else {
      const posSmooth = this.isReversing ? 8.2 : 6.2;
      const lookSmooth = this.isReversing ? 11.0 : 8.5;
      this.camPos.lerp(desiredPos, 1 - Math.exp(-posSmooth * dt));
      this.camLook.lerp(desiredLook, 1 - Math.exp(-lookSmooth * dt));
    }

    camera.position.copy(this.camPos);
    camera.lookAt(this.camLook);
  }

  getSpeedKmh() {
    return Math.round(Math.abs(this.speed) * 3.6);
  }

  getCompassLabel() {
    // forward = (sin(yaw), 0, cos(yaw)); North = -Z (yaw = PI), East = +X (yaw = PI/2), South = +Z (yaw = 0), West = -X (yaw = 3PI/2)
    const azDeg = (((Math.atan2(Math.sin(this.yaw), -Math.cos(this.yaw)) * 180) / Math.PI) + 360) % 360;
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return dirs[Math.round(azDeg / 45) % 8];
  }
}
