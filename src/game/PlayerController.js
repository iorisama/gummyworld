import * as THREE from 'three';

export class PlayerController {
  constructor(avatar, world, camera, domElement) {
    this.avatar = avatar;
    this.world = world;
    this.camera = camera;
    this.domElement = domElement;

    // Spread spawn across the central plaza so up to 25 players don't stack on 1 point
    const spawnAngle = Math.random() * Math.PI * 2;
    const spawnRadius = 3.5 + Math.random() * 7.0;
    this.position = new THREE.Vector3(
      Math.cos(spawnAngle) * spawnRadius,
      0.08,
      3.5 + Math.sin(spawnAngle) * (spawnRadius * 0.7)
    );
    this.world.resolveCollision(this.position, 0.62);
    this.position.y = this.world.getGroundHeight(this.position.x, this.position.z);
    this.rotationY = Math.atan2(-this.position.x, -11 - this.position.z); // face the monument!
    this.velocityY = 0;
    this.isGrounded = true;
    this.isMoving = false;
    this.inputEnabled = false;

    this.moveSpeed = 7.6;
    this.jumpForce = 8.4;
    this.gravity = 21.0;

    // Third-person orbit camera state
    this.cameraYaw = 0; // behind player looking toward -Z
    this.cameraPitch = 0.34;
    this.cameraDistance = 10.5;
    this.activeOrbitPointerId = null;
    this.lastPointer = { x: 0, y: 0 };
    this.activeTouches = new Map();
    this.lastPinchDist = null;

    // Keyboard & virtual joystick state
    this.keys = new Set();
    this.joystickVector = { x: 0, y: 0 };

    // Free-roam Photo Mode camera state
    this.photoCameraMode = false;
    this.freeCamPos = new THREE.Vector3();
    this.freeCamYaw = 0;
    this.freeCamPitch = -0.2;
    this.freeCamSpeed = 9.5;
    this.verticalInput = 0;

    this._bindEvents();
    this.avatar.root.position.copy(this.position);
    this.avatar.root.rotation.y = this.rotationY;
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (!this.inputEnabled) return;
      if (this._isTypingInInput(e.target)) return;
      this.keys.add(e.code);
      if (e.code === 'Space') {
        e.preventDefault();
        if (!this.photoCameraMode) {
          this.jump();
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.activeOrbitPointerId = null;
      this.activeTouches.clear();
      this.lastPinchDist = null;
    });

    // Multi-touch safe orbit camera + pinch-to-zoom on the 3D canvas
    this.domElement.addEventListener('pointerdown', (e) => {
      this.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activeTouches.size === 1) {
        this.activeOrbitPointerId = e.pointerId;
        this.lastPointer.x = e.clientX;
        this.lastPointer.y = e.clientY;
      } else if (this.activeTouches.size === 2) {
        this.activeOrbitPointerId = null;
        this.lastPinchDist = this._getPinchDistance();
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (this.activeTouches.has(e.pointerId)) {
        this.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      if (this.activeTouches.size === 2) {
        const dist = this._getPinchDistance();
        if (this.lastPinchDist !== null && dist > 0) {
          const delta = this.lastPinchDist - dist;
          this.cameraDistance = THREE.MathUtils.clamp(
            this.cameraDistance + delta * 0.03,
            5.5,
            20
          );
        }
        this.lastPinchDist = dist;
        return;
      }

      if (this.activeOrbitPointerId !== e.pointerId) return;
      const dx = e.clientX - this.lastPointer.x;
      const dy = e.clientY - this.lastPointer.y;
      this.lastPointer.x = e.clientX;
      this.lastPointer.y = e.clientY;

      if (this.photoCameraMode) {
        this.freeCamYaw -= dx * 0.0055;
        this.freeCamPitch = THREE.MathUtils.clamp(this.freeCamPitch - dy * 0.005, -1.35, 1.35);
      } else {
        this.cameraYaw -= dx * 0.0068;
        this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + dy * 0.0058, 0.12, 1.12);
      }
    });

    const endPointer = (e) => {
      this.activeTouches.delete(e.pointerId);
      if (this.activeOrbitPointerId === e.pointerId) {
        this.activeOrbitPointerId = null;
      }
      if (this.activeTouches.size < 2) {
        this.lastPinchDist = null;
      }
    };

    window.addEventListener('pointerup', endPointer);
    window.addEventListener('pointercancel', endPointer);

    this.domElement.addEventListener(
      'wheel',
      (e) => {
        this.cameraDistance = THREE.MathUtils.clamp(
          this.cameraDistance + e.deltaY * 0.006,
          5.5,
          20
        );
      },
      { passive: true }
    );
  }

  _getPinchDistance() {
    const pts = Array.from(this.activeTouches.values());
    if (pts.length < 2) return 0;
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }

  _isTypingInInput(el) {
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable;
  }

  setJoystick(x, y) {
    this.joystickVector.x = x;
    this.joystickVector.y = y;
  }

  setVerticalInput(val) {
    this.verticalInput = val;
  }

  /**
   * Toggle free-roam Photo Mode camera without moving the player character.
   */
  setPhotoCameraMode(enabled) {
    if (this.photoCameraMode === enabled) return;
    this.photoCameraMode = enabled;
    this.verticalInput = 0;

    if (enabled) {
      this.isMoving = false;
      this.freeCamPos.copy(this.camera.position);
      const forward = new THREE.Vector3();
      this.camera.getWorldDirection(forward);
      this.freeCamYaw = Math.atan2(-forward.x, -forward.z);
      this.freeCamPitch = Math.asin(THREE.MathUtils.clamp(forward.y, -0.98, 0.98));
    }
  }

  jump() {
    if (!this.inputEnabled || this.photoCameraMode) return;
    if (this.isGrounded) {
      this.velocityY = this.jumpForce;
      this.isGrounded = false;
    }
  }

  /**
   * Teleport player smoothly to a scenic spot (e.g., front of the Happy2ndAnnivGummy stage).
   */
  teleportToStage() {
    this.position.set(0, 1.05, -8.5);
    this.rotationY = 0; // face south toward camera for a group photo!
    this.velocityY = 0;
  }

  update(dt) {
    // -----------------------------------------------------------------
    // PHOTO MODE: Free-roam camera (player stays posed in place!)
    // -----------------------------------------------------------------
    if (this.photoCameraMode) {
      this.isMoving = false;
      this.avatar.update(dt, false, false);

      let moveX = 0;
      let moveZ = 0;
      let moveY = this.verticalInput;

      if (this.inputEnabled) {
        if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
        if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;
        if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
        if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
        if (this.keys.has('KeyE') || this.keys.has('Space')) moveY += 1;
        if (this.keys.has('KeyQ') || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) moveY -= 1;

        if (Math.abs(this.joystickVector.x) > 0.05 || Math.abs(this.joystickVector.y) > 0.05) {
          moveX += this.joystickVector.x;
          moveZ += this.joystickVector.y;
        }
      }

      const len = Math.hypot(moveX, moveZ);
      if (len > 1) {
        moveX /= len;
        moveZ /= len;
      }

      // Apply camera orientation (YXZ Euler for smooth FPS/free-roam look)
      const euler = new THREE.Euler(this.freeCamPitch, this.freeCamYaw, 0, 'YXZ');
      this.camera.quaternion.setFromEuler(euler);

      const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);

      this.freeCamPos.addScaledVector(forward, -moveZ * this.freeCamSpeed * dt);
      this.freeCamPos.addScaledVector(right, moveX * this.freeCamSpeed * dt);
      this.freeCamPos.y += moveY * (this.freeCamSpeed * 0.75) * dt;

      // Clamp free camera strictly within the main Candy Kingdom environment
      // (in front of the castle, inside the lollipop/cotton-candy ring, and above ground/stage)
      this.freeCamPos.x = THREE.MathUtils.clamp(this.freeCamPos.x, -24, 24);
      this.freeCamPos.z = THREE.MathUtils.clamp(this.freeCamPos.z, -21, 31);

      const minCamY = this.world.getGroundHeight(this.freeCamPos.x, this.freeCamPos.z) + 1.05;
      this.freeCamPos.y = THREE.MathUtils.clamp(this.freeCamPos.y, minCamY, 16.5);

      this.camera.position.lerp(this.freeCamPos, Math.min(1, dt * 14));
      return;
    }

    // -----------------------------------------------------------------
    // NORMAL PLAYER MODE
    // -----------------------------------------------------------------
    let inputX = 0;
    let inputZ = 0;

    if (this.inputEnabled) {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputZ -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputZ += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputX -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputX += 1;

      if (Math.abs(this.joystickVector.x) > 0.05 || Math.abs(this.joystickVector.y) > 0.05) {
        inputX += this.joystickVector.x;
        inputZ += this.joystickVector.y;
      }
    }

    const inputLen = Math.hypot(inputX, inputZ);
    this.isMoving = inputLen > 0.05;

    if (this.isMoving) {
      inputX /= Math.max(1, inputLen);
      inputZ /= Math.max(1, inputLen);

      // Move relative to camera yaw
      const sin = Math.sin(this.cameraYaw);
      const cos = Math.cos(this.cameraYaw);
      const moveX = inputX * cos + inputZ * sin;
      const moveZ = -inputX * sin + inputZ * cos;

      this.position.x += moveX * this.moveSpeed * dt;
      this.position.z += moveZ * this.moveSpeed * dt;

      // Smoothly rotate character toward movement direction
      const targetRot = Math.atan2(moveX, moveZ);
      let diff = targetRot - this.rotationY;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.rotationY += diff * Math.min(1, dt * 12);
    }

    // Collisions
    this.world.resolveCollision(this.position, 0.62);

    // Vertical physics + stage/bridge ground elevation
    const groundY = this.world.getGroundHeight(this.position.x, this.position.z);
    if (!this.isGrounded || this.position.y > groundY + 0.05) {
      this.velocityY -= this.gravity * dt;
      this.position.y += this.velocityY * dt;
      if (this.position.y <= groundY) {
        this.position.y = groundY;
        this.velocityY = 0;
        this.isGrounded = true;
      }
    } else {
      this.position.y = THREE.MathUtils.lerp(this.position.y, groundY, Math.min(1, dt * 18));
      this.isGrounded = true;
    }

    // Apply transform to avatar
    this.avatar.root.position.copy(this.position);
    this.avatar.root.rotation.y = this.rotationY;
    this.avatar.update(dt, this.isMoving, !this.isGrounded);

    // Smooth 3rd-person camera follow
    const targetLook = new THREE.Vector3(
      this.position.x,
      this.position.y + 1.65,
      this.position.z
    );
    const camOffset = new THREE.Vector3(
      Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch) * this.cameraDistance,
      Math.sin(this.cameraPitch) * this.cameraDistance,
      Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch) * this.cameraDistance
    );
    const desiredCamPos = targetLook.clone().add(camOffset);
    desiredCamPos.y = Math.max(desiredCamPos.y, 1.2);

    this.camera.position.lerp(desiredCamPos, Math.min(1, dt * 9));
    this.camera.lookAt(targetLook);
  }
}
