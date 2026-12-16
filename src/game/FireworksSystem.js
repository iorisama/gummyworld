import * as THREE from 'three';

const PASTEL_COLORS = [
  0xff7eb9, // Strawberry pink
  0x7afcff, // Mint cyan
  0xfff740, // Lemon yellow
  0xc5a3ff, // Lavender
  0xffb347, // Peach orange
  0x8affc1, // Pistachio
  0xffffff, // Sugar white
];

const MAX_ACTIVE_BURSTS = 4;
const MAX_ACTIVE_CONFETTI = 6;

function createHeartGeometry() {
  const heartShape = new THREE.Shape();
  heartShape.moveTo(0, 0.1);
  heartShape.bezierCurveTo(0, 0.22, -0.18, 0.22, -0.18, 0.08);
  heartShape.bezierCurveTo(-0.18, -0.05, 0, -0.16, 0, -0.22);
  heartShape.bezierCurveTo(0, -0.16, 0.18, -0.05, 0.18, 0.08);
  heartShape.bezierCurveTo(0.18, 0.22, 0, 0.22, 0, 0.1);
  return new THREE.ShapeGeometry(heartShape, 6);
}

/**
 * Performance-optimized Fireworks, Confetti & Heart FX system.
 * - Uses ONE shared PointLight (never triggers WebGL shader recompilation!)
 * - Caps simultaneous bursts & confetti groups so 25 players spamming FX stays silky smooth
 * - Reuses shared geometries across all bursts
 */
export class FireworksSystem {
  constructor(scene, isMobile = false) {
    this.scene = scene;
    this.isMobile = isMobile;
    this.bursts = [];
    this.confetti = [];

    this.particleGeo = new THREE.SphereGeometry(0.14, 5, 5);
    this.confettiGeo = new THREE.PlaneGeometry(0.22, 0.14);
    this.heartGeo = createHeartGeometry();

    // Single reusable sky flash light (zero dynamic light count explosion!)
    this.flashLight = new THREE.PointLight(0xffb5e8, 0, 32);
    this.flashLight.position.set(0, 17, -13);
    this.scene.add(this.flashLight);
    this.flashIntensity = 0;
  }

  _disposeBurst(index) {
    const b = this.bursts[index];
    if (!b) return;
    b.materials.forEach((m) => m.dispose());
    this.scene.remove(b.group);
    this.bursts.splice(index, 1);
  }

  _disposeConfetti(index) {
    const c = this.confetti[index];
    if (!c) return;
    c.materials.forEach((m) => m.dispose());
    this.scene.remove(c.group);
    this.confetti.splice(index, 1);
  }

  /**
   * Launch a celebratory 3D firework burst in the sky.
   */
  launchFirework(origin = null) {
    // Enforce strict burst cap so 25 players can never tank frame rate
    while (this.bursts.length >= MAX_ACTIVE_BURSTS) {
      this._disposeBurst(0);
    }

    const pos = origin
      ? origin.clone()
      : new THREE.Vector3(
          (Math.random() - 0.5) * 18,
          14 + Math.random() * 6,
          -12 + (Math.random() - 0.5) * 8
        );

    const primaryColor = PASTEL_COLORS[Math.floor(Math.random() * PASTEL_COLORS.length)];
    const secondaryColor = PASTEL_COLORS[Math.floor(Math.random() * PASTEL_COLORS.length)];
    const count = this.isMobile ? 24 : 36;

    // Only 2 shared materials per burst instead of 36+ individual materials!
    const matA = new THREE.MeshBasicMaterial({ color: primaryColor, transparent: true, opacity: 1 });
    const matB = new THREE.MeshBasicMaterial({ color: secondaryColor, transparent: true, opacity: 1 });

    const group = new THREE.Group();
    group.position.copy(pos);

    const particles = [];
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, i % 2 === 0 ? matA : matB);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 4.5 + Math.random() * 5.0;

      const vel = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.cos(phi) * speed + 1.5,
        Math.sin(phi) * Math.sin(theta) * speed
      );

      group.add(mesh);
      particles.push({ mesh, vel });
    }

    // Pulse the single shared sky light
    this.flashLight.position.copy(pos);
    this.flashLight.color.setHex(primaryColor);
    this.flashIntensity = 5.5;

    this.scene.add(group);
    this.bursts.push({
      group,
      particles,
      materials: [matA, matB],
      age: 0,
      maxAge: 1.55 + Math.random() * 0.35,
    });
  }

  /**
   * Launch a celebratory barrage of fireworks over the Happy2ndAnnivGummy monument.
   */
  launchCelebrationShow() {
    const spots = this.isMobile
      ? [
          new THREE.Vector3(-6, 15.5, -13),
          new THREE.Vector3(0, 18.0, -14),
          new THREE.Vector3(6, 15.5, -13),
        ]
      : [
          new THREE.Vector3(-7, 15.5, -13),
          new THREE.Vector3(0, 18.5, -14),
          new THREE.Vector3(7, 15.5, -13),
          new THREE.Vector3(0, 16.5, -11),
        ];

    spots.forEach((spot, idx) => {
      setTimeout(() => this.launchFirework(spot), idx * 260);
    });
  }

  /**
   * Spawn a burst of colorful confetti at a world position.
   */
  spawnConfetti(position, count = 22) {
    while (this.confetti.length >= MAX_ACTIVE_CONFETTI) {
      this._disposeConfetti(0);
    }

    const actualCount = this.isMobile ? Math.min(14, count) : Math.min(24, count);
    const group = new THREE.Group();
    group.position.copy(position);

    // Share 4 palette materials per confetti burst instead of 24+
    const mats = [0, 1, 2, 3].map((idx) => {
      const color = PASTEL_COLORS[(idx + Math.floor(Math.random() * PASTEL_COLORS.length)) % PASTEL_COLORS.length];
      return new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 1,
      });
    });

    const pieces = [];
    for (let i = 0; i < actualCount; i++) {
      const mesh = new THREE.Mesh(this.confettiGeo, mats[i % mats.length]);
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.4 + Math.random() * 3.2;

      const vel = new THREE.Vector3(
        Math.cos(angle) * speed,
        3.4 + Math.random() * 3.2,
        Math.sin(angle) * speed
      );
      const spin = new THREE.Vector3(
        (Math.random() - 0.5) * 9,
        (Math.random() - 0.5) * 9,
        (Math.random() - 0.5) * 9
      );

      group.add(mesh);
      pieces.push({ mesh, vel, spin });
    }

    this.scene.add(group);
    this.confetti.push({
      group,
      pieces,
      materials: mats,
      age: 0,
      maxAge: 1.9,
      gravity: 7.5,
    });
  }

  /**
   * Spawn floating pastel hearts at a world position.
   */
  spawnHearts(position, count = 8) {
    while (this.confetti.length >= MAX_ACTIVE_CONFETTI) {
      this._disposeConfetti(0);
    }

    const actualCount = this.isMobile ? 6 : Math.min(10, count);
    const group = new THREE.Group();
    group.position.copy(position);

    const matA = new THREE.MeshBasicMaterial({ color: 0xff4d8d, side: THREE.DoubleSide, transparent: true, opacity: 1 });
    const matB = new THREE.MeshBasicMaterial({ color: 0xff9ec7, side: THREE.DoubleSide, transparent: true, opacity: 1 });

    const pieces = [];
    for (let i = 0; i < actualCount; i++) {
      const mesh = new THREE.Mesh(this.heartGeo, i % 2 === 0 ? matA : matB);
      mesh.position.set(
        (Math.random() - 0.5) * 1.1,
        Math.random() * 0.45,
        (Math.random() - 0.5) * 1.1
      );
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 1.0,
        1.8 + Math.random() * 1.3,
        (Math.random() - 0.5) * 1.0
      );
      const spin = new THREE.Vector3(0, (Math.random() - 0.5) * 4, 0);
      group.add(mesh);
      pieces.push({ mesh, vel, spin });
    }

    this.scene.add(group);
    this.confetti.push({
      group,
      pieces,
      materials: [matA, matB],
      age: 0,
      maxAge: 1.65,
      gravity: -0.4,
    });
  }

  update(dt) {
    // Decay single shared firework sky flash
    if (this.flashIntensity > 0.01) {
      this.flashIntensity = Math.max(0, this.flashIntensity - dt * 4.2);
      this.flashLight.intensity = this.flashIntensity;
    } else if (this.flashLight.intensity !== 0) {
      this.flashLight.intensity = 0;
    }

    // Update fireworks
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.age += dt;
      const progress = b.age / b.maxAge;

      if (progress >= 1) {
        this._disposeBurst(i);
        continue;
      }

      const fade = Math.max(0, 1 - progress * progress);
      b.materials.forEach((m) => (m.opacity = fade));
      const scale = Math.max(0.12, 1 - progress * 0.6);

      for (const p of b.particles) {
        p.vel.y -= 5.8 * dt;
        p.vel.multiplyScalar(0.985);
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.scale.setScalar(scale);
      }
    }

    // Update confetti & hearts
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i];
      c.age += dt;
      const progress = c.age / c.maxAge;

      if (progress >= 1) {
        this._disposeConfetti(i);
        continue;
      }

      const fade = progress > 0.65 ? Math.max(0, 1 - (progress - 0.65) / 0.35) : 1;
      c.materials.forEach((m) => (m.opacity = fade));

      for (const p of c.pieces) {
        p.vel.y -= c.gravity * dt;
        p.vel.x *= 0.98;
        p.vel.z *= 0.98;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.x += p.spin.x * dt;
        p.mesh.rotation.y += p.spin.y * dt;
        p.mesh.rotation.z += p.spin.z * dt;
      }
    }
  }
}
