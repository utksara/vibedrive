// Articulated Stylized 3D Human Character + Smooth Step-Out / Step-In Car Animations +
// Toggleable Third-Person Walking View (watch your human step out & explore!) & First-Person Eye-Level POV.

import * as THREE from 'three';
import { WORLD_BOUNDS } from './map.js';
import { testObb2D } from './traffic.js';

export const NEAR_CAR_DISTANCE = 5.8; // Meters within which pressing Enter boards the car

const GRAVITY = 18.0; // m/s^2 realistic human gravity
const JUMP_VELOCITY = 7.25; // m/s -> ~1.46m peak jump height (clears car hoods, dais, planters, boulders!)
const AUTO_STEP_HEIGHT = 0.56; // Seamless automatic step-up height for stairs, curbs, roundabout kerbs
const MAX_CLIMB_HEIGHT = 2.25; // Max ledge height character can climb / mantle onto from feet

export class FirstPersonWalker {
  constructor(scene) {
    this.scene = scene;
    this.pos = new THREE.Vector3();
    this.yaw = 0; // Look / movement yaw; forward = (sin(yaw), 0, cos(yaw))
    this.pitch = 0.04;
    this.eyeHeight = 1.66;
    this.bobPhase = 0;
    this.walkCycle = 0;
    this.idleTime = 0;
    this.isMoving = false;

    // Vertical jump, gravity, ledge-mantle climbing & elevated surface support state
    this.vy = 0;
    this.isGrounded = true;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this._prevJumpDown = false;
    this.landSquash = 0;
    this.standingSurface = null;
    this.climbState = null; // { startPos, endPos, t, duration, surface }
    this.prayTimer = 0;
    this.prayDuration = 3.8;
    this.prayTargetYaw = 0;
    this.postureState = null; // { mode: 'sit' | 'lie', obj, standX, standY, standZ }
    this.liftState = null; // { startPos, endPos, endYaw, t, duration, goingUp, lastStep, onFloorTick, onComplete }

    // Camera view mode on foot: 'third_person' (watch human step out & walk!) | 'first_person' (human eye POV)
    this.viewMode = 'third_person';
    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.cameraInitialized = false;

    // Animated step-out / step-in car transitions
    this.animState = 'none'; // 'none' | 'exiting' | 'entering'
    this.animT = 0;
    this.animDuration = 1.05;
    this.animStartPos = new THREE.Vector3();
    this.animEndPos = new THREE.Vector3();
    this.animTargetYaw = 0;
    this.onEnterComplete = null;

    this._buildHumanMesh();
  }

  _buildHumanMesh() {
    this.group = new THREE.Group();
    this.group.visible = false;
    this.scene.add(this.group);

    // Clean, sculptural minimalist aesthetic colors harmonizing with Pune twilight & daylight
    const skinMat = new THREE.MeshStandardMaterial({ color: '#c68d65', roughness: 0.8 });
    const hairMat = new THREE.MeshStandardMaterial({ color: '#1f1c1b', roughness: 0.9 });
    const jacketMat = new THREE.MeshStandardMaterial({ color: '#4d635d', roughness: 0.9 }); // Sahyadri sage jacket — clean under headlights!
    const shirtMat = new THREE.MeshStandardMaterial({ color: '#c9bfb0', roughness: 0.85 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: '#272e3b', roughness: 0.9 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#b8b2a8', roughness: 0.82 });

    // Torso & head group (hidden in pure First-Person eye POV so it never clips camera!)
    this.upperBody = new THREE.Group();
    this.group.add(this.upperBody);

    // Legs (hip pivots at y = 0.84m)
    const legGeo = new THREE.BoxGeometry(0.16, 0.76, 0.18);
    const shoeGeo = new THREE.BoxGeometry(0.17, 0.11, 0.28);

    this.leftLegPivot = new THREE.Group();
    this.leftLegPivot.position.set(0.11, 0.84, 0);
    const lLeg = new THREE.Mesh(legGeo, pantsMat);
    lLeg.position.set(0, -0.38, 0);
    const lShoe = new THREE.Mesh(shoeGeo, shoeMat);
    lShoe.position.set(0, -0.78, 0.05);
    this.leftLegPivot.add(lLeg, lShoe);

    this.rightLegPivot = new THREE.Group();
    this.rightLegPivot.position.set(-0.11, 0.84, 0);
    const rLeg = new THREE.Mesh(legGeo, pantsMat);
    rLeg.position.set(0, -0.38, 0);
    const rShoe = new THREE.Mesh(shoeGeo, shoeMat);
    rShoe.position.set(0, -0.78, 0.05);
    this.rightLegPivot.add(rLeg, rShoe);

    this.group.add(this.leftLegPivot, this.rightLegPivot);

    // Torso (hips y=0.84 to shoulders y=1.42)
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.24), jacketMat);
    torso.position.set(0, 1.13, 0);
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.44, 0.255), shirtMat);
    collar.position.set(0, 1.15, 0.005);

    // Neck & Head (top of head ~1.76m, eye level ~1.66m)
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.1, 8), skinMat);
    neck.position.set(0, 1.45, 0);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.25), skinMat);
    head.position.set(0, 1.61, 0.01);
    const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.11, 0.27), hairMat);
    hairTop.position.set(0, 1.72, 0.0);
    const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.255, 0.2, 0.08), hairMat);
    hairBack.position.set(0, 1.63, -0.11);

    // Arms (shoulder pivots at y = 1.36m)
    const armGeo = new THREE.BoxGeometry(0.13, 0.54, 0.14);
    const handGeo = new THREE.BoxGeometry(0.11, 0.11, 0.12);

    this.leftArmPivot = new THREE.Group();
    this.leftArmPivot.position.set(0.28, 1.36, 0);
    const lArm = new THREE.Mesh(armGeo, jacketMat);
    lArm.position.set(0, -0.25, 0);
    const lHand = new THREE.Mesh(handGeo, skinMat);
    lHand.position.set(0, -0.56, 0);
    this.leftArmPivot.add(lArm, lHand);

    this.rightArmPivot = new THREE.Group();
    this.rightArmPivot.position.set(-0.28, 1.36, 0);
    const rArm = new THREE.Mesh(armGeo, jacketMat);
    rArm.position.set(0, -0.25, 0);
    const rHand = new THREE.Mesh(handGeo, skinMat);
    rHand.position.set(0, -0.56, 0);
    this.rightArmPivot.add(rArm, rHand);

    this.upperBody.add(torso, collar, neck, head, hairTop, hairBack, this.leftArmPivot, this.rightArmPivot);
  }

  setVisible(visible) {
    this.group.visible = visible;
  }

  toggleViewMode() {
    this.viewMode = this.viewMode === 'third_person' ? 'first_person' : 'third_person';
    this.cameraInitialized = false;
    this.upperBody.visible = this.viewMode !== 'first_person';
    return this.viewMode;
  }

  getViewModeLabel() {
    return this.viewMode === 'third_person' ? '3rd Person' : '1st Person';
  }

  // Start animated step-out sequence right from the car's driver door!
  startStepOutFromCar(car, map, lookAtPos = null) {
    const right = car.getRightVector();
    let sideSign = -1; // Driver's left side
    let endX = car.pos.x + right.x * sideSign * 2.7;
    let endZ = car.pos.z + right.z * sideSign * 2.7;

    if (this._hitsBuilding(endX, endZ, map)) {
      sideSign = 1;
      endX = car.pos.x + right.x * sideSign * 2.7;
      endZ = car.pos.z + right.z * sideSign * 2.7;
    }

    const startX = car.pos.x + right.x * sideSign * 0.95;
    const startZ = car.pos.z + right.z * sideSign * 0.95;
    const startY = map.getDriveSurfaceHeight(startX, startZ);
    const endY = map.getDriveSurfaceHeight(endX, endZ);

    this.animStartPos.set(startX, startY, startZ);
    this.animEndPos.set(endX, endY, endZ);
    this.animDoorSide = right.clone().multiplyScalar(sideSign);
    this.animCarFwd = car.getForwardVector();
    this.animCarPos = car.pos.clone();
    this.pos.copy(this.animStartPos);

    // Face outward while stepping out, then orient naturally toward landmark / scenic view
    this.yaw = Math.atan2(endX - startX, endZ - startZ);
    if (lookAtPos && Math.hypot(lookAtPos.x - endX, lookAtPos.z - endZ) > 1.5) {
      this.animTargetYaw = Math.atan2(lookAtPos.x - endX, lookAtPos.z - endZ);
    } else {
      this.animTargetYaw = car.yaw;
    }
    this.pitch = 0.05;

    // Default to 3rd Person so player clearly sees the human emerge from the car & walk!
    this.viewMode = 'third_person';
    this.upperBody.visible = true;
    this.group.visible = true;

    this.animState = 'exiting';
    this.animT = 0;
    this.animDuration = 1.0;
    this.bobPhase = 0;
    this.walkCycle = 0;
    this.isMoving = true;
    this.vy = 0;
    this.isGrounded = true;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this._prevJumpDown = false;
    this.landSquash = 0;
    this.standingSurface = null;
    this.climbState = null;
    this.cameraInitialized = false;
    this._syncMesh(0);
  }

  // Start animated step-back-into-car sequence when Enter is pressed near parked car!
  startStepIntoCar(car, map, onComplete) {
    const right = car.getRightVector();
    // Pick nearer door side to walk into
    const leftDoorX = car.pos.x - right.x * 1.05;
    const leftDoorZ = car.pos.z - right.z * 1.05;
    const rightDoorX = car.pos.x + right.x * 1.05;
    const rightDoorZ = car.pos.z + right.z * 1.05;

    const dLeft = Math.hypot(this.pos.x - leftDoorX, this.pos.z - leftDoorZ);
    const dRight = Math.hypot(this.pos.x - rightDoorX, this.pos.z - rightDoorZ);
    const doorX = dLeft <= dRight ? leftDoorX : rightDoorX;
    const doorZ = dLeft <= dRight ? leftDoorZ : rightDoorZ;
    const doorY = map.getDriveSurfaceHeight(doorX, doorZ);

    this.animStartPos.copy(this.pos);
    this.animEndPos.set(doorX, doorY, doorZ);
    this.animDoorSide = right.clone().multiplyScalar(dLeft <= dRight ? -1 : 1);
    this.animCarFwd = car.getForwardVector();
    this.animCarPos = car.pos.clone();
    this.yaw = Math.atan2(doorX - this.pos.x, doorZ - this.pos.z);
    this.animTargetYaw = this.yaw;
    this.animState = 'entering';
    this.animT = 0;
    this.animDuration = 0.72;
    this.vy = 0;
    this.isGrounded = true;
    this.climbState = null;
    this.standingSurface = null;
    this.onEnterComplete = onComplete;
    this.upperBody.visible = true;
    this.group.visible = true;
  }

  isAnimating() {
    return this.animState !== 'none' || Boolean(this.liftState);
  }

  isRidingLift() {
    return Boolean(this.liftState);
  }

  teleportToLiftFloor(targetX, targetY, targetZ, targetYaw) {
    this.animState = 'none';
    this.climbState = null;
    this.liftState = null;
    this.postureState = null;
    this.prayTimer = 0;
    this.group.rotation.set(0, targetYaw, 0);
    this.pos.set(targetX, targetY, targetZ);
    this.yaw = targetYaw;
    this.pitch = 0.02;
    this.vy = 0;
    this.isGrounded = true;
    this.standingSurface = null;
    this.isMoving = false;
    this.cameraInitialized = false;
    this._syncMesh(0);
    return true;
  }

  startLiftRide(targetX, targetY, targetZ, targetYaw, goingUp = true, onFloorTick = null, onComplete = null) {
    if (this.animState !== 'none' || this.climbState || this.liftState) return false;
    this.liftState = {
      startPos: this.pos.clone(),
      endPos: new THREE.Vector3(targetX, targetY, targetZ),
      endYaw: targetYaw,
      t: 0,
      duration: 1.85,
      goingUp,
      lastFloorShown: -1,
      onFloorTick,
      onComplete
    };
    this.vy = 0;
    this.isGrounded = true;
    this.standingSurface = null;
    this.prayTimer = 0;
    this.isMoving = false;
    return true;
  }

  isPraying() {
    return this.prayTimer > 0;
  }

  isInPosture() {
    return Boolean(this.postureState);
  }

  getPosture() {
    return this.postureState;
  }

  startPosture(obj) {
    if (!obj || this.animState !== 'none' || this.climbState || this.liftState) return false;
    const standX = obj.standX !== undefined ? obj.standX : this.pos.x;
    const standY = obj.standY !== undefined ? obj.standY : this.pos.y;
    const standZ = obj.standZ !== undefined ? obj.standZ : this.pos.z;
    this.postureState = {
      mode: obj.mode || 'sit',
      obj,
      seatYaw: obj.seatYaw || 0,
      standX,
      standY,
      standZ
    };
    this.pos.set(obj.seatX, obj.seatY, obj.seatZ);
    this.yaw = obj.seatYaw || 0;
    this.pitch = obj.mode === 'lie' ? 0.42 : 0.04;
    this.vy = 0;
    this.isGrounded = true;
    this.isMoving = false;
    this.prayTimer = 0;
    this.cameraInitialized = false;
    this._syncMesh(0);
    return true;
  }

  exitPosture() {
    if (!this.postureState) return false;
    const st = this.postureState;
    this.postureState = null;
    this.pos.set(st.standX, st.standY, st.standZ);
    this.pitch = 0.02;
    this.vy = 0;
    this.isGrounded = true;
    this.isMoving = false;
    this.group.rotation.set(0, this.yaw, 0);
    this.cameraInitialized = false;
    this._syncMesh(0);
    return true;
  }

  startPrayer(targetX, targetZ) {
    if (this.animState !== 'none' || this.climbState || this.postureState) return false;
    this.prayTargetYaw = Math.atan2(targetX - this.pos.x, targetZ - this.pos.z);
    this.prayTimer = this.prayDuration;
    this.isMoving = false;
    return true;
  }

  applyLookDelta(dx, dy, sensitivity = 0.0026) {
    this.yaw -= dx * sensitivity;
    this.pitch = Math.max(-0.85, Math.min(1.15, this.pitch - dy * sensitivity));
  }

  distanceToCar(car) {
    return Math.hypot(this.pos.x - car.pos.x, this.pos.z - car.pos.z);
  }

  isNearCar(car) {
    return this.distanceToCar(car) <= NEAR_CAR_DISTANCE && Math.abs(this.pos.y - car.pos.y) <= 3.6;
  }

  // Dynamic climbable 3D surfaces representing the player's own parked car (hood/trunk + cabin roof!)
  _getPlayerCarSurfaces(car) {
    if (!car) return null;
    const fx = Math.sin(car.yaw);
    const fz = Math.cos(car.yaw);
    return [
      {
        kind: 'obb',
        x: car.pos.x,
        z: car.pos.z,
        fx,
        fz,
        halfW: 0.94,
        halfL: 2.18,
        boundR: Math.hypot(0.94, 2.18),
        baseY: car.pos.y,
        topY: car.pos.y + 0.94,
        label: 'Player Car Hood',
        solidSides: true,
        climbable: true
      },
      {
        kind: 'obb',
        x: car.pos.x - fx * 0.25,
        z: car.pos.z - fz * 0.25,
        fx,
        fz,
        halfW: 0.78,
        halfL: 1.0,
        boundR: Math.hypot(0.78, 1.0),
        baseY: car.pos.y + 0.78,
        topY: car.pos.y + 1.45,
        label: 'Player Car Roof',
        solidSides: true,
        climbable: true
      }
    ];
  }

  _startClimb(ledge) {
    const dy = Math.max(0.4, ledge.targetY - this.pos.y);
    this.climbState = {
      startPos: this.pos.clone(),
      endPos: new THREE.Vector3(ledge.targetX, ledge.targetY, ledge.targetZ),
      t: 0,
      duration: Math.min(0.42, 0.22 + dy * 0.095),
      surface: ledge.surface
    };
    this.vy = 0;
    this.isGrounded = false;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.standingSurface = null;
  }

  _hitsBuilding(x, z, map) {
    const humanObb = { x, z, fx: 0, fz: 1, halfW: 0.42, halfL: 0.42, boundR: 0.6 };
    for (let i = 0; i < map.buildingColliders.length; i++) {
      if (map.buildingColliders[i].skipWalker) continue;
      if (testObb2D(humanObb, map.buildingColliders[i])) return true;
    }
    for (let i = 0; i < (map.roundabouts?.length || 0); i++) {
      const rb = map.roundabouts[i];
      if (Math.hypot(x - rb.x, z - rb.z) < 2.2) return true;
    }
    return false;
  }

  update(dt, map, car, input) {
    this.idleTime += dt;
    this.landSquash = Math.max(0, this.landSquash - dt * 6.5);

    // 1. Handle smooth scripted step-out / step-in car animations
    if (this.animState === 'exiting') {
      this.animT = Math.min(1, this.animT + dt / this.animDuration);
      const ease = this.animT * this.animT * (3 - 2 * this.animT);
      this.pos.lerpVectors(this.animStartPos, this.animEndPos, ease);
      this.pos.y = map.getDriveSurfaceHeight(this.pos.x, this.pos.z);

      // Smoothly turn toward scenic landmark during final half of stepping out
      if (this.animT > 0.45) {
        let diff = this.animTargetYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * Math.min(1, dt * 6.5);
      }

      this.isMoving = this.animT < 0.92;
      this.walkCycle += dt * 9.5;
      this._syncMesh(dt);

      if (this.animT >= 1) {
        this.animState = 'none';
        this.isMoving = false;
      }
      return;
    }

    if (this.animState === 'entering') {
      this.animT = Math.min(1, this.animT + dt / this.animDuration);
      const ease = this.animT * this.animT * (3 - 2 * this.animT);
      this.pos.lerpVectors(this.animStartPos, this.animEndPos, ease);
      this.isMoving = true;
      this.walkCycle += dt * 10.5;
      this._syncMesh(dt);

      if (this.animT >= 1) {
        this.animState = 'none';
        this.isMoving = false;
        this.group.visible = false;
        const cb = this.onEnterComplete;
        this.onEnterComplete = null;
        if (cb) cb();
      }
      return;
    }

    // 2. Smooth 3D surface climbing / ledge-mantling vault!
    const turnKey = (input.turnLeft ? 1 : 0) - (input.turnRight ? 1 : 0);
    if (turnKey !== 0) {
      this.yaw += turnKey * 1.95 * dt;
    }

    const jumpDown = Boolean(input.jump || input.brake);
    const jumpPressed = jumpDown && !this._prevJumpDown;
    this._prevJumpDown = jumpDown;

    if (this.climbState) {
      const c = this.climbState;
      c.t = Math.min(1, c.t + dt / c.duration);
      // Rise vertically first (sin ease) so feet cleanly clear the ledge corner before sliding onto top!
      const riseEase = Math.sin(c.t * Math.PI * 0.5);
      const horizEase = c.t * c.t * (3 - 2 * c.t);
      this.pos.x = c.startPos.x + (c.endPos.x - c.startPos.x) * horizEase;
      this.pos.z = c.startPos.z + (c.endPos.z - c.startPos.z) * horizEase;
      this.pos.y = c.startPos.y + (c.endPos.y - c.startPos.y) * riseEase;
      this.isMoving = true;
      this._syncMesh(dt);

      if (c.t >= 1) {
        this.pos.copy(c.endPos);
        this.vy = 0;
        this.isGrounded = true;
        this.standingSurface = c.surface;
        this.landSquash = 0.6;
        this.climbState = null;
      }
      return;
    }

    if (this.liftState) {
      const ls = this.liftState;
      ls.t = Math.min(1, ls.t + dt / ls.duration);
      const ease = ls.t * ls.t * (3 - 2 * ls.t);
      this.pos.lerpVectors(ls.startPos, ls.endPos, ease);
      const floorNum = ls.goingUp
        ? Math.min(6, Math.floor(ls.t * 6.99))
        : Math.max(0, 6 - Math.floor(ls.t * 6.99));
      if (floorNum !== ls.lastFloorShown) {
        ls.lastFloorShown = floorNum;
        if (ls.onFloorTick) ls.onFloorTick(floorNum);
      }
      this.isMoving = false;
      this.vy = 0;
      this._syncMesh(dt);
      if (ls.t >= 1) {
        this.pos.copy(ls.endPos);
        this.yaw = ls.endYaw;
        this.pitch = 0.02;
        this.vy = 0;
        this.isGrounded = true;
        this.cameraInitialized = false;
        const doneCb = ls.onComplete;
        this.liftState = null;
        this._syncMesh(0);
        if (doneCb) doneCb();
      }
      return;
    }

    if (this.postureState) {
      const movePressed =
        Boolean(input.forward || input.backward || input.strafeLeft || input.strafeRight || jumpPressed);
      if (movePressed) {
        this.exitPosture();
      } else {
        this.isMoving = false;
        this.vy = 0;
        this._syncMesh(dt);
        return;
      }
    }

    if (this.prayTimer > 0) {
      this.prayTimer = Math.max(0, this.prayTimer - dt);
      let diff = this.prayTargetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, dt * 6.0);
      this.isMoving = false;
      this._syncMesh(dt);
      return;
    }

    // 3. Normal free walking, jumping, air-control & surface climbing!
    const extraSurfaces = this._getPlayerCarSurfaces(car);
    const fwdX = Math.sin(this.yaw);
    const fwdZ = Math.cos(this.yaw);
    const rightX = -Math.cos(this.yaw);
    const rightZ = Math.sin(this.yaw);

    const moveFwd = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
    const moveSide = (input.strafeRight ? 1 : 0) - (input.strafeLeft ? 1 : 0);

    let vx = fwdX * moveFwd + rightX * moveSide;
    let vz = fwdZ * moveFwd + rightZ * moveSide;
    const len = Math.hypot(vx, vz);
    const hasMoveDir = len > 0.01;
    if (hasMoveDir) {
      vx /= len;
      vz /= len;
    }
    const probeDirX = hasMoveDir ? vx : fwdX;
    const probeDirZ = hasMoveDir ? vz : fwdZ;

    // Coyote time & jump input buffering for crisp, responsive jumping!
    if (this.isGrounded) {
      this.coyoteTimer = 0.12;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }
    if (jumpPressed) {
      this.jumpBufferTimer = 0.14;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    // Handle Space jump OR direct ledge climb/vault when standing against a climbable surface!
    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      // If facing / pressing toward a tall climbable ledge (e.g., car roof 1.45m, Hilltop deck 2.0m, pedestal 1.54m), vault straight up!
      const ledge = map.findClimbableLedgeAhead(
        this.pos.x,
        this.pos.z,
        probeDirX,
        probeDirZ,
        this.pos.y,
        0.58,
        MAX_CLIMB_HEIGHT,
        extraSurfaces
      );
      if (ledge && (moveFwd > 0 || ledge.dist <= 0.92)) {
        this._startClimb(ledge);
        this._syncMesh(dt);
        return;
      }

      // Standard athletic jump!
      this.vy = JUMP_VELOCITY;
      this.isGrounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.standingSurface = null;
    }

    // Mid-air ledge grab / mantle: while jumping toward a climbable ledge, automatically vault cleanly on top!
    if (!this.isGrounded && (hasMoveDir || jumpDown)) {
      const airLedge = map.findClimbableLedgeAhead(
        this.pos.x,
        this.pos.z,
        probeDirX,
        probeDirZ,
        this.pos.y,
        0.18,
        1.55,
        extraSurfaces
      );
      if (airLedge && this.vy < 4.8) {
        this._startClimb(airLedge);
        this._syncMesh(dt);
        return;
      }
    }

    const prevY = this.pos.y;
    const stepAllowance = this.isGrounded ? AUTO_STEP_HEIGHT : 0.34;
    let nextX = this.pos.x;
    let nextZ = this.pos.z;

    if (hasMoveDir) {
      this.isMoving = true;
      let moveSpeed = input.sprint ? 7.6 : 4.6;
      if (!this.isGrounded) moveSpeed *= 0.88; // Slight air-control damping

      nextX = this.pos.x + vx * moveSpeed * dt;
      nextZ = this.pos.z + vz * moveSpeed * dt;

      nextX = Math.max(WORLD_BOUNDS.minX + 45, Math.min(WORLD_BOUNDS.maxX - 45, nextX));
      nextZ = Math.max(WORLD_BOUNDS.minZ + 45, Math.min(WORLD_BOUNDS.maxZ - 45, nextZ));

      // Steep terrain slope check: allow climbing Pune hills (up to ~62 deg!) and jumping up even steeper ridges
      const nextGroundY = map.getDriveSurfaceHeight(nextX, nextZ);
      const stepDist = Math.hypot(nextX - this.pos.x, nextZ - this.pos.z);
      if (stepDist > 0.005) {
        const slope = (nextGroundY - this.pos.y) / stepDist;
        if (this.isGrounded && slope > 1.85 && nextGroundY > this.pos.y + AUTO_STEP_HEIGHT) {
          nextX = this.pos.x;
          nextZ = this.pos.z;
        } else if (!this.isGrounded && nextGroundY > this.pos.y + 0.65) {
          nextX = this.pos.x;
          nextZ = this.pos.z;
        } else if (this.isGrounded && slope > 0.65) {
          // Gentle natural uphill pacing on steep tekdi hills
          const uphillFactor = Math.max(0.55, 1 - (slope - 0.65) * 0.32);
          nextX = this.pos.x + (nextX - this.pos.x) * uphillFactor;
          nextZ = this.pos.z + (nextZ - this.pos.z) * uphillFactor;
        }
      }

      // Resolve horizontal collisions against tall solid buildings (skip climbable parked cars & walkable buildings!)
      // Use a realistic trim shoulder radius (0.28m) indoors inside Flat 601 (30x30 ft) for effortless room navigation!
      const homeZ = map.nodes.home?.z ?? 1460;
      const inCompactFlat =
        this.pos.y > 18.0 &&
        this.pos.x >= 32.2 &&
        this.pos.x <= 48.3 &&
        this.pos.z >= homeZ + 39.0 &&
        this.pos.z <= homeZ + 49.0;
      const bodyHalf = inCompactFlat ? 0.28 : 0.42;
      const humanObb = { x: nextX, z: nextZ, fx: 0, fz: 1, halfW: bodyHalf, halfL: bodyHalf, boundR: bodyHalf * 1.42 };
      for (let i = 0; i < map.buildingColliders.length; i++) {
        const b = map.buildingColliders[i];
        if (b.isClimbableCar || b.skipWalker) continue;
        const hit = testObb2D(humanObb, b);
        if (hit) {
          nextX += hit.nx * hit.overlap;
          nextZ += hit.nz * hit.overlap;
          humanObb.x = nextX;
          humanObb.z = nextZ;
        }
      }

      // Height-aware 3D side collision for climbable & solid surfaces (cars, decks, dais, roundabout monuments!)
      // Only blocks horizontally while feet are below `surf.topY - stepAllowance`; walk freely once on top!
      const resolveSurfaceSides = (list) => {
        if (!list) return;
        for (let i = 0; i < list.length; i++) {
          const s = list[i];
          if (s.solidSides === false) continue;
          if (this.pos.y >= s.topY - stepAllowance || this.pos.y + 1.72 <= s.baseY) continue;

          if (s.kind === 'cylinder') {
            const dx = nextX - s.x;
            const dz = nextZ - s.z;
            const minR = s.radius + 0.4;
            const dSq = dx * dx + dz * dz;
            if (dSq < minR * minR) {
              const dist = Math.sqrt(dSq) || 0.001;
              nextX = s.x + (dx / dist) * minR;
              nextZ = s.z + (dz / dist) * minR;
              humanObb.x = nextX;
              humanObb.z = nextZ;
            }
          } else {
            const hit = testObb2D(humanObb, s);
            if (hit) {
              nextX += hit.nx * hit.overlap;
              nextZ += hit.nz * hit.overlap;
              humanObb.x = nextX;
              humanObb.z = nextZ;
            }
          }
        }
      };

      resolveSurfaceSides(map.climbableSurfaces);
      resolveSurfaceSides(extraSurfaces);

      this.pos.x = nextX;
      this.pos.z = nextZ;

      if (this.isGrounded) {
        const cycleRate = input.sprint ? 12.2 : 8.4;
        this.walkCycle += dt * cycleRate;
        this.bobPhase += dt * cycleRate;
      }
    } else {
      this.isMoving = false;
    }

    // 4. Vertical gravity, auto-stepping up low surfaces, ledge walk-off & crisp landings!
    if (this.isGrounded) {
      const sup = map.getWalkableSupportAt(
        this.pos.x,
        this.pos.z,
        this.pos.y,
        AUTO_STEP_HEIGHT,
        extraSurfaces
      );
      if (sup.supportY >= this.pos.y - 0.42) {
        const targetY = sup.supportY;
        // Smooth silky step-up on stairs/curbs; instant grounding on flat surfaces
        this.pos.y += (targetY - this.pos.y) * Math.min(1, dt * 20);
        if (Math.abs(targetY - this.pos.y) < 0.008) this.pos.y = targetY;
        this.vy = 0;
        this.standingSurface = sup.surface;
      } else {
        // Stepped off an elevated surface (car roof, terrace deck, boulder, dais) -> fall with gravity!
        this.isGrounded = false;
        this.coyoteTimer = 0.12;
        this.standingSurface = null;
      }
    }

    if (!this.isGrounded) {
      this.vy -= GRAVITY * dt;
      this.pos.y += this.vy * dt;

      // Support check allows landing on any surface below the character's previous foot height
      const landSup = map.getWalkableSupportAt(
        this.pos.x,
        this.pos.z,
        Math.max(prevY, this.pos.y),
        0.34,
        extraSurfaces
      );
      if (this.vy <= 0 && this.pos.y <= landSup.supportY) {
        this.pos.y = landSup.supportY;
        this.vy = 0;
        this.isGrounded = true;
        this.standingSurface = landSup.surface;
        this.landSquash = 0.85;
      }
    }

    this._syncMesh(dt);
  }

  _syncMesh(dt) {
    const damp = dt > 0 ? Math.min(1, dt * 14) : 1;

    if (this.postureState) {
      const p = this.postureState;
      this.group.rotation.order = 'YXZ';
      if (p.mode === 'lie') {
        // Lying flat on back on the Queen mattress: head on South pillows, feet North, facing UP!
        this.group.position.set(this.pos.x, this.pos.y + 0.08, this.pos.z);
        this.group.rotation.set(-Math.PI / 2, p.seatYaw, 0);
        this.leftLegPivot.rotation.x = 0.04;
        this.rightLegPivot.rotation.x = -0.04;
        this.leftArmPivot.rotation.x = 0;
        this.rightArmPivot.rotation.x = 0;
        this.leftArmPivot.rotation.z = 0.16;
        this.rightArmPivot.rotation.z = -0.16;
        this.upperBody.rotation.x = 0;
        this.upperBody.position.y = Math.sin(this.idleTime * 1.8) * 0.008;
      } else {
        // Seated cleanly on Chair, Balcony Chair, Dining Chair, Study Chair, Garden Bench, or Couch!
        this.group.position.set(this.pos.x, this.pos.y - 0.38, this.pos.z);
        this.group.rotation.set(0, p.seatYaw, 0);
        this.leftLegPivot.rotation.x = -1.42;
        this.rightLegPivot.rotation.x = -1.42;
        this.leftArmPivot.rotation.x = -0.42;
        this.rightArmPivot.rotation.x = -0.42;
        this.leftArmPivot.rotation.z = 0.06;
        this.rightArmPivot.rotation.z = -0.06;
        this.upperBody.rotation.x = -0.05;
        this.upperBody.position.y = Math.sin(this.idleTime * 2.0) * 0.006;
      }
      return;
    }

    this.group.position.set(this.pos.x, this.pos.y, this.pos.z);
    this.group.rotation.set(0, this.yaw, 0);

    if (this.prayTimer > 0) {
      // Reverent Namaste (Anjali Mudra) folded-hands prayer pose with gentle head/torso bow!
      const bow = Math.sin(Math.min(1, (this.prayDuration - this.prayTimer) / 0.55) * Math.PI * 0.5) *
        Math.min(1, this.prayTimer / 0.55);
      this.leftArmPivot.rotation.x += (-1.18 * bow - this.leftArmPivot.rotation.x) * damp;
      this.rightArmPivot.rotation.x += (-1.18 * bow - this.rightArmPivot.rotation.x) * damp;
      this.leftArmPivot.rotation.z += (-0.38 * bow - this.leftArmPivot.rotation.z) * damp;
      this.rightArmPivot.rotation.z += (0.38 * bow - this.rightArmPivot.rotation.z) * damp;
      this.leftLegPivot.rotation.x += (0 - this.leftLegPivot.rotation.x) * damp;
      this.rightLegPivot.rotation.x += (0 - this.rightLegPivot.rotation.x) * damp;
      this.upperBody.rotation.x += (0.14 * bow - this.upperBody.rotation.x) * damp;
      this.upperBody.position.y = 0;
      return;
    }

    this.leftArmPivot.rotation.z += (0 - this.leftArmPivot.rotation.z) * damp;
    this.rightArmPivot.rotation.z += (0 - this.rightArmPivot.rotation.z) * damp;
    this.upperBody.rotation.x += (0 - this.upperBody.rotation.x) * damp;

    if (this.climbState) {
      // Athletic ledge-climbing / vaulting pose: arms reach up & push down, knees lift onto surface!
      const ct = this.climbState.t;
      const armReach = -2.1 + ct * 1.45;
      const lLegLift = -0.95 * (1 - ct * 0.65);
      const rLegLift = 0.45 * (1 - ct) - 0.25 * ct;
      this.leftArmPivot.rotation.x += (armReach - this.leftArmPivot.rotation.x) * damp;
      this.rightArmPivot.rotation.x += (armReach - 0.12 - this.rightArmPivot.rotation.x) * damp;
      this.leftLegPivot.rotation.x += (lLegLift - this.leftLegPivot.rotation.x) * damp;
      this.rightLegPivot.rotation.x += (rLegLift - this.rightLegPivot.rotation.x) * damp;
      this.upperBody.position.y = 0.04;
      return;
    }

    if (!this.isGrounded && this.animState === 'none') {
      // Expressive airborne jump pose (knees tucked on rise, arms lifted for balance!)
      const rising = this.vy > 0;
      const lLegT = rising ? -0.52 : -0.22;
      const rLegT = rising ? 0.38 : 0.16;
      const lArmT = rising ? -0.82 : -0.45;
      const rArmT = rising ? -0.68 : -0.35;
      this.leftLegPivot.rotation.x += (lLegT - this.leftLegPivot.rotation.x) * damp;
      this.rightLegPivot.rotation.x += (rLegT - this.rightLegPivot.rotation.x) * damp;
      this.leftArmPivot.rotation.x += (lArmT - this.leftArmPivot.rotation.x) * damp;
      this.rightArmPivot.rotation.x += (rArmT - this.rightArmPivot.rotation.x) * damp;
      this.upperBody.position.y = 0.03;
      return;
    }

    // Articulated limb swing animation while walking vs calm subtle breathing while idle
    const targetSwing = this.isMoving ? Math.sin(this.walkCycle) * 0.58 : 0;

    this.leftLegPivot.rotation.x += (targetSwing - this.leftLegPivot.rotation.x) * damp;
    this.rightLegPivot.rotation.x += (-targetSwing - this.rightLegPivot.rotation.x) * damp;
    this.leftArmPivot.rotation.x += (-targetSwing * 0.72 - this.leftArmPivot.rotation.x) * damp;
    this.rightArmPivot.rotation.x += (targetSwing * 0.72 - this.rightArmPivot.rotation.x) * damp;

    // Subtle vertical stride bounce + crisp knee absorb on jump landing
    const landDip = -this.landSquash * 0.09;
    const bounce = this.isMoving ? Math.abs(Math.sin(this.walkCycle)) * 0.045 : Math.sin(this.idleTime * 2.2) * 0.01;
    this.upperBody.position.y = bounce + landDip;
  }

  updateCamera(camera, dt) {
    const fwdX = Math.sin(this.yaw);
    const fwdZ = Math.cos(this.yaw);
    const cosP = Math.cos(this.pitch);

    if (this.viewMode === 'first_person' && this.animState === 'none') {
      // Immersive human eye-level first-person POV (adapts naturally when sitting or lying down!)
      if (this.postureState) {
        const p = this.postureState;
        if (p.mode === 'lie') {
          const headX = this.pos.x - Math.sin(p.seatYaw) * 1.38;
          const headZ = this.pos.z - Math.cos(p.seatYaw) * 1.38;
          const eyeY = this.pos.y + 0.32;
          camera.position.set(headX, eyeY, headZ);
          camera.lookAt(
            headX + fwdX * cosP * 20,
            eyeY + Math.sin(this.pitch) * 20,
            headZ + fwdZ * cosP * 20
          );
          return;
        }
        const eyeY = this.pos.y + 0.86;
        camera.position.set(this.pos.x, eyeY, this.pos.z);
        camera.lookAt(
          this.pos.x + fwdX * cosP * 20,
          eyeY + Math.sin(this.pitch) * 20,
          this.pos.z + fwdZ * cosP * 20
        );
        return;
      }
      const bobOffset = this.isMoving ? Math.sin(this.bobPhase) * 0.032 : 0;
      const eyeY = this.pos.y + this.eyeHeight + bobOffset;
      camera.position.set(this.pos.x, eyeY, this.pos.z);
      camera.lookAt(
        this.pos.x + fwdX * cosP * 20,
        eyeY + Math.sin(this.pitch) * 20,
        this.pos.z + fwdZ * cosP * 20
      );
      return;
    }

    // During step-out / step-in animations, frame cleanly from the open-door side so the car never blocks the human!
    let desiredPos;
    let desiredLook;
    if (this.animState !== 'none' && this.animDoorSide && this.animCarPos && this.animCarFwd) {
      desiredPos = this.animCarPos
        .clone()
        .addScaledVector(this.animDoorSide, 5.4)
        .addScaledVector(this.animCarFwd, -3.2)
        .add(new THREE.Vector3(0, 2.35, 0));
      desiredLook = new THREE.Vector3(this.pos.x, this.pos.y + 1.25, this.pos.z);
    } else {
      // Over-the-shoulder / 3rd-Person Human Explorer camera (tightens smoothly inside 30x30ft Flat 601!)
      const inHomeFlat =
        this.pos.y > 18.0 &&
        this.pos.x >= 32.2 &&
        this.pos.x <= 48.3 &&
        this.pos.z >= 699.0 &&
        this.pos.z <= 709.0;
      const onBalcony = inHomeFlat && this.pos.x > 45.4;
      const camDist = inHomeFlat ? (onBalcony ? 2.1 : 1.75) : 4.2;
      const camHeight = inHomeFlat ? 1.84 : 2.25;
      const rightX = -Math.cos(this.yaw);
      const rightZ = Math.sin(this.yaw);

      desiredPos = new THREE.Vector3(
        this.pos.x - fwdX * camDist + rightX * (inHomeFlat ? 0.22 : 0.55),
        this.pos.y + camHeight - Math.sin(this.pitch) * (inHomeFlat ? 0.72 : 1.4),
        this.pos.z - fwdZ * camDist + rightZ * (inHomeFlat ? 0.22 : 0.55)
      );
      if (inHomeFlat) {
        // Keep indoor 3rd-person camera cleanly inside Flat 601 (30x30ft) + lift lobby ceiling & walls
        desiredPos.x = Math.max(32.9, Math.min(onBalcony ? 47.65 : 45.55, desiredPos.x));
        desiredPos.z = Math.max(699.65, Math.min(708.35, desiredPos.z));
        desiredPos.y = Math.max(22.6, Math.min(24.95, desiredPos.y));
      }
      desiredLook = new THREE.Vector3(
        this.pos.x + fwdX * 14,
        this.pos.y + 1.52 + Math.sin(this.pitch) * 12,
        this.pos.z + fwdZ * 14
      );
    }

    if (!this.cameraInitialized) {
      this.camPos.copy(desiredPos);
      this.camLook.copy(desiredLook);
      this.cameraInitialized = true;
    } else {
      const smooth = 7.5;
      this.camPos.lerp(desiredPos, 1 - Math.exp(-smooth * dt));
      this.camLook.lerp(desiredLook, 1 - Math.exp(-smooth * dt));
    }

    camera.position.copy(this.camPos);
    camera.lookAt(this.camLook);
  }

  getCompassLabel() {
    const azDeg = (((Math.atan2(Math.sin(this.yaw), -Math.cos(this.yaw)) * 180) / Math.PI) + 360) % 360;
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return dirs[Math.round(azDeg / 45) % 8];
  }
}
