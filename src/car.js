// True 3D Free-Driving Car Physics & Sculptural Aesthetic Car Model.
// Full 360° manual steering, U-turns, reverse turning, hill slope alignment, and
// smooth sliding building/boundary collisions — ZERO automatic steering tweaks!

import * as THREE from 'three';
import { CAR_PAINTS, getCityLightDistribution } from './config.js';
import { WORLD_HALF_SIZE } from './map.js';
import { testObb2D } from './traffic.js';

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

export const CAMERA_MODES = ['Chase', 'Low Cinematic', 'Bonnet', 'Scenic'];

export class PlayerCar {
  constructor(scene, paintId = 'ivory') {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    // True 3D open-world kinematics (unrestricted 360° yaw, free left/right/U-turns!)
    this.pos = new THREE.Vector3(0, 0, 640);
    this.yaw = Math.PI; // Facing North (-Z): forward vector = (sin(yaw), 0, cos(yaw))
    this.speed = 0; // m/s (negative = reverse)
    this.steerInputSmooth = 0; // Progressive ramp in [-1, 1] so quick taps make tiny gentle corrections
    this.steerAngle = 0; // Actual front wheel lock angle in radians
    this.bodyRoll = 0;
    this.bodyPitch = 0;
    this.wheelSpin = 0;
    this.smoothNormal = new THREE.Vector3(0, 1, 0);
    this.isBraking = false;
    this.cruiseControl = false;
    this.cameraModeIndex = 0;

    // Smooth camera state + mouse sky-look
    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.cameraInitialized = false;
    this.lookYawOffset = 0;
    this.lookPitchOffset = 0;

    this._buildMesh(paintId);
  }

  _buildMesh(paintId) {
    const paint = CAR_PAINTS.find((p) => p.id === paintId) || CAR_PAINTS[0];
    this.bodyGroup = new THREE.Group();
    this.group.add(this.bodyGroup);

    this.paintMat = new THREE.MeshStandardMaterial({
      color: paint.hex,
      roughness: 0.34,
      metalness: 0.25
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#252830',
      roughness: 0.68,
      metalness: 0.2
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#192230',
      roughness: 0.14,
      metalness: 0.55
    });

    const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.54, 4.35), this.paintMat);
    lowerBody.position.set(0, 0.58, 0);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.2, 1.55), this.paintMat);
    hood.position.set(0, 0.88, 1.25);
    hood.rotation.x = 0.06;

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.54, 2.05), glassMat);
    cabin.position.set(0, 1.12, -0.22);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.08, 1.62), this.paintMat);
    roof.position.set(0, 1.4, -0.28);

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

    // Real dynamic headlight beam + ground-hugging asphalt projection pool
    this.headlightSpot = new THREE.SpotLight('#ffe7be', 0, 135, Math.PI * 0.32, 0.7, 1.25);
    this.headlightSpot.position.set(0, 0.9, 2.2);
    this.headlightTarget = new THREE.Object3D();
    this.headlightTarget.position.set(0, -0.3, 38);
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
    const hubMat = new THREE.MeshStandardMaterial({ color: '#9ba3ad', metalness: 0.6, roughness: 0.35 });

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

    this.bodyGroup.add(
      lowerBody,
      hood,
      cabin,
      roof,
      bumper,
      spoiler,
      mirrorL,
      mirrorR,
      hlL,
      hlR,
      tailBar,
      roadBeam
    );
  }

  setPaint(paintId) {
    const paint = CAR_PAINTS.find((p) => p.id === paintId) || CAR_PAINTS[0];
    this.paintMat.color.set(paint.hex);
  }

  applyTiming(timingId) {
    const { headlightsOn: on } = getCityLightDistribution(timingId);
    const isNight = timingId === 'late_night';
    const isDark = isNight || timingId === 'early_morning' || timingId === 'dusk';

    this.headlightSpot.intensity = !on ? 0 : isNight ? 185 : isDark ? 120 : 38;
    this.beamConeMat.opacity = !on ? 0 : isNight ? 0.52 : isDark ? 0.36 : 0.14;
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
    this.cameraInitialized = false;
    this.smoothNormal.copy(map.getNormalAt(x, z));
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

  update(dt, map, input, allowControl = true) {
    const accel = allowControl && input.forward ? 1 : 0;
    const brake = allowControl && input.backward ? 1 : 0;
    const handbrake = allowControl && input.brake ? 1 : 0;
    // Left = +1 (counter-clockwise yaw increases), Right = -1 (clockwise yaw decreases)
    const steerInput = allowControl ? (input.left ? 1 : 0) - (input.right ? 1 : 0) : 0;

    if (brake || handbrake) {
      this.cruiseControl = false;
    }

    const onRoad = map.getRoadDistanceAt(this.pos.x, this.pos.z) < 15;
    const maxSpeed = onRoad ? 28.5 : 14.5; // ~102 km/h on asphalt, softer grip off-road
    const maxReverse = -9.5;
    const cruiseTarget = 16.7; // ~60 km/h speed hold (manual steering!)

    // Longitudinal acceleration / braking / reverse
    let targetAccel = 0;
    if (accel) {
      if (this.speed < -0.5) {
        targetAccel = 22.0; // Brake out of reverse smoothly
      } else {
        const speedRatio = Math.max(0, this.speed / maxSpeed);
        targetAccel = 12.0 * (1 - speedRatio * 0.7);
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
      targetAccel = Math.max(-6, Math.min(6, err * 1.4));
    } else {
      const drag = onRoad ? 0.24 : 0.72;
      targetAccel = -this.speed * drag - Math.sign(this.speed) * 0.55;
      if (Math.abs(this.speed) < 0.14) {
        this.speed = 0;
        targetAccel = 0;
      }
    }

    this.speed = Math.max(maxReverse, Math.min(maxSpeed, this.speed + targetAccel * dt));
    if (handbrake && Math.abs(this.speed) < 0.45) this.speed = 0;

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

    // Keep smoothly inside open-world map bounds
    const maxCoord = WORLD_HALF_SIZE - 55;
    if (nextX < -maxCoord || nextX > maxCoord) {
      nextX = Math.max(-maxCoord, Math.min(maxCoord, nextX));
      this.speed *= 0.6;
    }
    if (nextZ < -maxCoord || nextZ > maxCoord) {
      nextZ = Math.max(-maxCoord, Math.min(maxCoord, nextZ));
      this.speed *= 0.6;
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

    // Exact OBB-vs-AABB collision against 10–24 floor Pune buildings (matches exact car footprint!)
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
      const bHalfW = (b.maxX - b.minX) * 0.5;
      const bHalfL = (b.maxZ - b.minZ) * 0.5;
      const bx = (b.minX + b.maxX) * 0.5;
      const bz = (b.minZ + b.maxZ) * 0.5;
      const hit = testObb2D(playerObb, {
        x: bx,
        z: bz,
        fx: 0,
        fz: 1,
        halfW: bHalfW,
        halfL: bHalfL,
        boundR: Math.hypot(bHalfW, bHalfL)
      });
      if (hit) {
        nextX += hit.nx * hit.overlap;
        nextZ += hit.nz * hit.overlap;
        playerObb.x = nextX;
        playerObb.z = nextZ;
        const velIntoWall = (fwdX * hit.nx + fwdZ * hit.nz) * this.speed;
        if (velIntoWall < 0) this.speed *= 0.65;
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

    let desiredPos;
    let desiredLook;

    if (mode === 0) {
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
      // Bonnet / Hood view — rigidly mounted on the car ahead of the windshield (zero speed-lag clipping into cabin!)
      const up = this.smoothNormal.clone();
      const trueFwd = fwd.clone().addScaledVector(up, -fwd.dot(up)).normalize();
      desiredPos = carPos
        .clone()
        .addScaledVector(trueFwd, 1.18)
        .addScaledVector(up, 1.42);
      desiredLook = desiredPos
        .clone()
        .addScaledVector(trueFwd, 40)
        .addScaledVector(up, 1.8);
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

    // Optional mouse drag / Q-E look around
    if (Math.abs(this.lookYawOffset) > 0.001 || Math.abs(this.lookPitchOffset) > 0.001) {
      const toLook = desiredLook.clone().sub(desiredPos);
      const dist = toLook.length();
      toLook.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.lookYawOffset);
      toLook.y += Math.sin(this.lookPitchOffset) * dist;
      desiredLook = desiredPos.clone().add(toLook);
    }

    if (!this.cameraInitialized || mode === 2) {
      // Bonnet view is rigidly attached to the vehicle so it never lags backward into the cabin at high speed
      this.camPos.copy(desiredPos);
      this.camLook.copy(desiredLook);
      this.cameraInitialized = true;
    } else {
      const posSmooth = 6.2;
      const lookSmooth = 8.5;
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
