import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

/**
 * Rigged & Animated Custom Gummy Bear Model Configuration
 * Exported via Blender MCP with animations: Idle, Walk, Jump, Wave
 */
export const CUSTOM_AVATAR_CONFIG = {
  enabled: true,
  modelUrl: `${import.meta.env.BASE_URL}models/player.glb`,
  scale: 1.05,
  yOffset: 0.0,
  idleClip: 'Idle',
  walkClip: 'Walk',
  jumpClip: 'Jump',
  waveClip: 'Wave',
};

export const GUMMY_COLORS = [
  { id: 'strawberry', label: 'Strawberry', hex: '#ff6fa8' },
  { id: 'mint', label: 'Mint', hex: '#4ee0b8' },
  { id: 'lemon', label: 'Lemon', hex: '#ffd84d' },
  { id: 'blueberry', label: 'Blueberry', hex: '#5daeff' },
  { id: 'lavender', label: 'Lavender', hex: '#b685ff' },
  { id: 'peach', label: 'Peach', hex: '#ff9b5e' },
];

export const PHOTO_POSES = [
  { id: null, label: 'Normal', emoji: '🧍' },
  { id: 'Pose_Cheer', label: 'Hore!', emoji: '🎉' },
  { id: 'Pose_Wave', label: 'Sapa', emoji: '👋' },
  { id: 'Pose_Sit', label: 'Duduk', emoji: '🪑' },
  { id: 'Pose_Hero', label: 'Keren', emoji: '⭐' },
  { id: 'Pose_Shy', label: 'Imut', emoji: '💖' },
];

const gltfLoader = new GLTFLoader();
let cachedGltfPromise = null;
const tintedTextureCache = new Map();

// Shared ground shadow disc across all 25 players (saves GPU buffers & draw state)
const SHARED_SHADOW_GEO = new THREE.CircleGeometry(0.68, 16);
const SHARED_SHADOW_MAT = new THREE.MeshBasicMaterial({
  color: 0x8f4b6e,
  transparent: true,
  opacity: 0.24,
  depthWrite: false,
});

export function preloadPlayerModel() {
  if (!CUSTOM_AVATAR_CONFIG.enabled) return Promise.resolve(null);
  if (!cachedGltfPromise) {
    cachedGltfPromise = gltfLoader.loadAsync(CUSTOM_AVATAR_CONFIG.modelUrl).catch((err) => {
      console.warn('[AvatarFactory] Gagal memuat /models/player.glb:', err);
      cachedGltfPromise = null;
      return null;
    });
  }
  return cachedGltfPromise;
}

function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return [h, s, l];
}

function hslToRgb(h, s, l) {
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p, q, t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

/**
 * Recolors the gummy bear's base diffuse texture to the chosen pastel gummy flavor
 * while keeping the dark eyes/nose crisp and preserving glossy highlights!
 */
function getTintedGummyTexture(baseTexture, hexColor) {
  if (!baseTexture || !baseTexture.image) return baseTexture;
  const key = `${baseTexture.uuid}:${hexColor}`;
  if (tintedTextureCache.has(key)) {
    return tintedTextureCache.get(key);
  }

  const target = new THREE.Color(hexColor);
  const targetHsl = {};
  target.getHSL(targetHsl);

  const img = baseTexture.image;
  const w = img.width || 512;
  const h = img.height || 512;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const [, s, l] = rgbToHsl(r, g, b);

    // Keep dark eyes/nose/mouth crisp & untouched; recolor the pink gummy body
    if (l > 0.27 && s > 0.08) {
      const blendS = Math.min(1, s * 0.45 + targetHsl.s * 0.65);
      const blendL = Math.min(0.95, l * 0.72 + targetHsl.l * 0.30);
      const [nr, ng, nb] = hslToRgb(targetHsl.h, blendS, blendL);
      data[i] = nr;
      data[i + 1] = ng;
      data[i + 2] = nb;
    }
  }

  ctx.putImageData(imgData, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = baseTexture.flipY;
  tex.wrapS = baseTexture.wrapS;
  tex.wrapT = baseTexture.wrapT;
  tex.needsUpdate = true;

  tintedTextureCache.set(key, tex);
  return tex;
}

/**
 * Represents a rigged 3D Gummy Bear avatar (local or remote) with smooth
 * Idle, Walk, Jump, and Wave animations and dynamic gummy color tinting.
 */
export class PlayerAvatar {
  constructor(profile = {}, options = {}) {
    this.profile = {
      name: profile.name || 'Gummy Guest',
      color: profile.color || GUMMY_COLORS[0].hex,
    };
    this.castShadow = options.castShadow !== false;

    this.root = new THREE.Group();
    this.visual = new THREE.Group();
    this.root.add(this.visual);

    this.model = null;
    this.baseDiffuseMap = null;
    this.modelMaterials = [];
    this.mixer = null;
    this.actions = {};
    this.activeActionName = null;
    this.activePose = null;
    this.waveTimer = 0;
    this.isMoving = false;
    this.nameplateAnchorHeight = 2.38;

    // Shared soft ground shadow disc
    const shadowDisc = new THREE.Mesh(SHARED_SHADOW_GEO, SHARED_SHADOW_MAT);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.03;
    this.root.add(shadowDisc);

    this._attachRiggedModel();
  }

  async _attachRiggedModel() {
    const gltf = await preloadPlayerModel();
    if (!gltf) {
      this._buildFallbackPlaceholder();
      return;
    }

    while (this.visual.children.length > 0) {
      this.visual.remove(this.visual.children[0]);
    }

    // SkeletonUtils.clone preserves SkinnedMesh bone bindings for multiplayer clones!
    const model = SkeletonUtils.clone(gltf.scene);
    model.scale.setScalar(CUSTOM_AVATAR_CONFIG.scale);
    model.position.y = CUSTOM_AVATAR_CONFIG.yOffset;

    this.modelMaterials = [];
    model.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = this.castShadow;
        child.receiveShadow = false;
        if (child.material) {
          const clonedMat = child.material.clone();
          if (!this.baseDiffuseMap && clonedMat.map) {
            this.baseDiffuseMap = clonedMat.map;
          }
          // Give it a delicious candy sheen
          clonedMat.roughness = Math.min(clonedMat.roughness ?? 0.35, 0.32);
          clonedMat.metalness = 0.04;
          child.material = clonedMat;
          this.modelMaterials.push(clonedMat);
        }
      }
    });

    this.model = model;
    this.visual.add(model);
    this._applyColorTint();

    // Set up AnimationMixer & clips (Idle, Walk, Jump, Wave)
    if (gltf.animations && gltf.animations.length > 0) {
      this.mixer = new THREE.AnimationMixer(model);
      this.actions = {};
      for (const clip of gltf.animations) {
        const action = this.mixer.clipAction(clip);
        if (clip.name === CUSTOM_AVATAR_CONFIG.waveClip) {
          action.setLoop(THREE.LoopOnce, 1);
          action.clampWhenFinished = false;
        } else {
          action.setLoop(THREE.LoopRepeat, Infinity);
        }
        this.actions[clip.name] = action;
      }

      const idle = this.actions[CUSTOM_AVATAR_CONFIG.idleClip] || Object.values(this.actions)[0];
      if (idle) {
        idle.play();
        this.activeActionName = idle.getClip().name;
      }
    }
  }

  _buildFallbackPlaceholder() {
    const mat = new THREE.MeshStandardMaterial({ color: this.profile.color, roughness: 0.3 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 0.7, 8, 16), mat);
    body.position.y = 0.85;
    body.castShadow = true;
    this.visual.add(body);
    this.modelMaterials = [mat];
  }

  _applyColorTint() {
    if (!this.modelMaterials.length) return;
    for (const mat of this.modelMaterials) {
      if (this.baseDiffuseMap) {
        mat.map = getTintedGummyTexture(this.baseDiffuseMap, this.profile.color);
        mat.color.setHex(0xffffff);
        mat.needsUpdate = true;
      } else {
        mat.color.set(this.profile.color);
      }
    }
  }

  _switchAnimation(targetName, fadeDuration = 0.16) {
    if (!this.mixer || !this.actions[targetName]) return;
    if (this.activeActionName === targetName) return;

    const prev = this.activeActionName ? this.actions[this.activeActionName] : null;
    const next = this.actions[targetName];

    next.reset();
    next.setEffectiveTimeScale(targetName === CUSTOM_AVATAR_CONFIG.walkClip ? 1.35 : 1.0);
    next.setEffectiveWeight(1);
    next.play();

    if (prev && prev !== next) {
      prev.crossFadeTo(next, fadeDuration, true);
    }
    this.activeActionName = targetName;
  }

  updateProfile(newProfile) {
    this.profile = { ...this.profile, ...newProfile };
    this._applyColorTint();
  }

  setPose(poseName) {
    const normalized = poseName || null;
    if (this.activePose === normalized) return;
    this.activePose = normalized;
    if (this.activePose && this.actions[this.activePose]) {
      this._switchAnimation(this.activePose, 0.16);
    } else if (!this.activePose && this.actions[CUSTOM_AVATAR_CONFIG.idleClip]) {
      this._switchAnimation(CUSTOM_AVATAR_CONFIG.idleClip, 0.18);
    }
  }

  triggerWave() {
    this.waveTimer = 1.5;
    if (!this.activePose && this.actions[CUSTOM_AVATAR_CONFIG.waveClip]) {
      this._switchAnimation(CUSTOM_AVATAR_CONFIG.waveClip, 0.12);
    }
  }

  update(dt, isMoving, isAirborne = false) {
    this.isMoving = isMoving;

    if (this.waveTimer > 0) {
      this.waveTimer -= dt;
    }

    if (this.mixer) {
      if (this.activePose && this.actions[this.activePose]) {
        this._switchAnimation(this.activePose, 0.16);
      } else if (this.waveTimer > 0 && this.actions[CUSTOM_AVATAR_CONFIG.waveClip]) {
        this._switchAnimation(CUSTOM_AVATAR_CONFIG.waveClip, 0.12);
      } else if (isAirborne && this.actions[CUSTOM_AVATAR_CONFIG.jumpClip]) {
        this._switchAnimation(CUSTOM_AVATAR_CONFIG.jumpClip, 0.12);
      } else if (isMoving && this.actions[CUSTOM_AVATAR_CONFIG.walkClip]) {
        this._switchAnimation(CUSTOM_AVATAR_CONFIG.walkClip, 0.15);
      } else if (this.actions[CUSTOM_AVATAR_CONFIG.idleClip]) {
        this._switchAnimation(CUSTOM_AVATAR_CONFIG.idleClip, 0.18);
      }

      this.mixer.update(dt);
    }
  }
}
