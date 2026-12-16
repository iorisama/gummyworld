import './styles/main.css';
import * as THREE from 'three';
import { CandyWorld } from './game/CandyWorld.js';
import { FireworksSystem } from './game/FireworksSystem.js';
import {
  PlayerAvatar,
  GUMMY_COLORS,
  PHOTO_POSES,
  preloadPlayerModel,
} from './game/AvatarFactory.js';
import { PlayerController } from './game/PlayerController.js';
import { NetworkManager } from './network/NetworkManager.js';

// Preload the rigged Gummy Bear GLB immediately on page load
preloadPlayerModel();

// =========================================================================
// 1. PROFILE STATE (MUST BE SET UP BEFORE ENTERING THE WORLD)
// =========================================================================
const savedProfile = (() => {
  try {
    return JSON.parse(localStorage.getItem('gummyland_profile') || 'null');
  } catch {
    return null;
  }
})();

function generateRoomCode() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const all = letters + digits;
  // Guarantee at least 1 letter and 1 number in the 5-char alphanumeric code
  const chars = [
    letters[Math.floor(Math.random() * letters.length)],
    digits[Math.floor(Math.random() * digits.length)],
    all[Math.floor(Math.random() * all.length)],
    all[Math.floor(Math.random() * all.length)],
    all[Math.floor(Math.random() * all.length)],
  ];
  for (let i = chars.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

function normalizeRoomCodeInput(raw) {
  return String(raw || '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 5);
}

// Never expose or read room codes / shortcuts in the URL!
if (window.location.search || window.location.hash) {
  try {
    window.history.replaceState(null, '', window.location.pathname);
  } catch {
    // ignore
  }
}

let currentRoomCode = '';

function sanitizePlayerName(raw) {
  return String(raw || '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 15);
}

let currentProfile = {
  name: sanitizePlayerName(savedProfile?.name || ''),
  color: savedProfile?.color || GUMMY_COLORS[0].hex,
};

let hasEnteredWorld = false;
let isPhotoMode = false;

// =========================================================================
// 2. LIVE 3D PREVIEW STAGE FOR THE SETUP SCREEN
// =========================================================================
const previewContainer = document.getElementById('avatar-preview-container');
const previewScene = new THREE.Scene();
const previewCamera = new THREE.PerspectiveCamera(36, 1, 0.1, 40);
previewCamera.position.set(0, 1.35, 3.7);
previewCamera.lookAt(0, 0.98, 0);

const previewRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
previewRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
previewRenderer.toneMapping = THREE.ACESFilmicToneMapping;
previewRenderer.toneMappingExposure = 1.08;
previewContainer.appendChild(previewRenderer.domElement);

previewScene.add(new THREE.HemisphereLight(0xffffff, 0xffd6eb, 1.35));
const previewKeyLight = new THREE.DirectionalLight(0xfff4e6, 1.5);
previewKeyLight.position.set(3, 5, 4);
previewScene.add(previewKeyLight);
const previewRimLight = new THREE.DirectionalLight(0x9be2ff, 0.7);
previewRimLight.position.set(-3, 3, -3);
previewScene.add(previewRimLight);

// Cute frosted candy pedestal under the preview gummy bear
const pedestal = new THREE.Mesh(
  new THREE.CylinderGeometry(0.88, 0.96, 0.22, 32),
  new THREE.MeshStandardMaterial({ color: 0xfff7fb, roughness: 0.45 })
);
pedestal.position.y = -0.11;
previewScene.add(pedestal);

const previewAvatar = new PlayerAvatar(currentProfile);
previewScene.add(previewAvatar.root);

function resizePreview() {
  const w = previewContainer.clientWidth || 300;
  const h = previewContainer.clientHeight || 290;
  previewCamera.aspect = w / h;
  previewCamera.updateProjectionMatrix();
  previewRenderer.setSize(w, h);
}
resizePreview();

// =========================================================================
// 3. MAIN 3D CANDY KINGDOM WORLD (ACTIVATED ONLY AFTER SETUP)
// =========================================================================
const worldContainer = document.getElementById('canvas-container');
const overlayLayer = document.getElementById('overlay-layer');

let scene = null;
let camera = null;
let renderer = null;
let world = null;
let fireworks = null;
let localAvatar = null;
let controller = null;
let localTag = null;
let network = null;

// Map of remote players: id -> { avatar, targetPos, targetRotY, moving, tag }
const remotePlayers = new Map();

const chatMessagesEl = document.getElementById('chat-messages');
const onlineCountEl = document.getElementById('online-count');
const connectionLabelEl = document.getElementById('connection-label');
const statusDotEl = document.querySelector('#connection-pill .status-dot');

function createPlayerTag(name, color) {
  const wrap = document.createElement('div');
  wrap.className = 'player-tag-wrap';

  const bubble = document.createElement('div');
  bubble.className = 'chat-bubble hidden';

  const plate = document.createElement('div');
  plate.className = 'nameplate';

  const dot = document.createElement('span');
  dot.className = 'nameplate-dot';
  dot.style.background = color;

  const nameSpan = document.createElement('span');
  nameSpan.textContent = name;

  plate.append(dot, nameSpan);
  wrap.append(bubble, plate);
  overlayLayer.appendChild(wrap);

  return { wrap, bubble, dot, nameSpan, bubbleTimer: null };
}

function showChatBubble(tagObj, text) {
  if (!tagObj) return;
  tagObj.bubble.textContent = text;
  tagObj.bubble.classList.remove('hidden');
  tagObj.bubble.style.animation = 'none';
  void tagObj.bubble.offsetHeight;
  tagObj.bubble.style.animation = '';

  if (tagObj.bubbleTimer) clearTimeout(tagObj.bubbleTimer);
  tagObj.bubbleTimer = setTimeout(() => {
    tagObj.bubble.classList.add('hidden');
  }, 5500);
}

function appendChatMessage(msg) {
  const div = document.createElement('div');
  div.className = 'chat-msg';

  const author = document.createElement('span');
  author.className = 'chat-author';
  author.style.color = msg.color || '#ff5ca8';
  author.textContent = `${msg.name}:`;

  const body = document.createElement('span');
  body.textContent = msg.text;

  div.append(author, body);
  chatMessagesEl.appendChild(div);
  chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;

  if (chatPanel.classList.contains('chat-closed')) {
    unreadChatCount += 1;
    chatUnreadBadge.textContent = unreadChatCount > 9 ? '9+' : String(unreadChatCount);
    chatUnreadBadge.classList.remove('hidden');
  }
}

function appendSystemMessage(text) {
  const div = document.createElement('div');
  div.className = 'chat-msg system';
  div.textContent = text;
  chatMessagesEl.appendChild(div);
  chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
}

function getResponsiveFov() {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  return aspect < 0.78 ? 65 : 56;
}

function initializeCandyWorld() {
  const isMobileDevice = detectMobileOrTouch();
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(
    getResponsiveFov(),
    window.innerWidth / window.innerHeight,
    0.1,
    260
  );

  renderer = new THREE.WebGLRenderer({ antialias: !isMobileDevice, powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobileDevice ? 1.5 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = isMobileDevice ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  worldContainer.appendChild(renderer.domElement);

  world = new CandyWorld(scene, isMobileDevice);
  fireworks = new FireworksSystem(scene, isMobileDevice);

  localAvatar = new PlayerAvatar(currentProfile, { castShadow: true });
  scene.add(localAvatar.root);

  controller = new PlayerController(localAvatar, world, camera, renderer.domElement);
  controller.inputEnabled = true;

  localTag = createPlayerTag(currentProfile.name, currentProfile.color);

  // Welcome firework celebration!
  setTimeout(() => fireworks.launchFirework(new THREE.Vector3(0, 17, -13)), 700);

  network = new NetworkManager({
    onStatus(mode, label) {
      connectionLabelEl.textContent = label;
      if (mode === 'p2p-vercel') {
        statusDotEl.classList.add('p2p');
      } else {
        statusDotEl.classList.remove('p2p');
      }
    },
    onJoined(roomCode) {
      // Confirmed room exists (or created) -> reveal the 3D Candy Kingdom!
      currentRoomCode = roomCode;
      hudRoomCodeEl.textContent = currentRoomCode;
      localAvatar.updateProfile(currentProfile);
      localTag.nameSpan.textContent = currentProfile.name;
      localTag.dot.style.background = currentProfile.color;
      btnJoinRoom.textContent = 'Join Room';
      btnCreateRoom.disabled = false;
      updateRoomInputValidation();

      roomFullAlert.classList.add('hidden');
      roomModal.classList.add('hidden');
      setupScreen.classList.add('hidden');
      worldContainer.classList.remove('world-hidden');
      hudElements.forEach((el) => el.classList.remove('hidden'));
      setChatOpen(false);
      controller.inputEnabled = true;

      appendSystemMessage(`🎂 Selamat datang di Ruang ${currentRoomCode}! Happy2ndAnnivGummy! 🍬`);
      showWelcomeGuide();
    },
    onRoomNotFound(roomCode) {
      controller.inputEnabled = false;
      hudElements.forEach((el) => el.classList.add('hidden'));
      worldContainer.classList.add('world-hidden');
      btnJoinRoom.textContent = 'Join Room';
      btnCreateRoom.disabled = false;
      updateRoomInputValidation();
      roomFullAlert.textContent = `Ruang ${roomCode} tidak ditemukan! Pastikan kode 5 digit benar dari temanmu, atau klik "Create Room" untuk membuat ruangan baru.`;
      roomFullAlert.classList.remove('hidden');
      roomModal.classList.remove('hidden');
    },
    onRoomFull(roomCode, maxPlayers) {
      controller.inputEnabled = false;
      hudElements.forEach((el) => el.classList.add('hidden'));
      worldContainer.classList.add('world-hidden');
      btnJoinRoom.textContent = 'Join Room';
      btnCreateRoom.disabled = false;
      updateRoomInputValidation();
      roomFullAlert.textContent = `Ruang ${roomCode} sudah penuh (maksimal ${maxPlayers} pemain). Silakan buat ruangan baru atau masukkan kode ruangan lain!`;
      roomFullAlert.classList.remove('hidden');
      roomModal.classList.remove('hidden');
    },
    onPlayerCountChange(count) {
      onlineCountEl.textContent = String(count);
    },
    onPlayerJoin(p) {
      if (remotePlayers.has(p.id)) return;
      // On mobile, skip real-time shadow casting for remote players (they keep shared ground shadow discs!)
      const avatar = new PlayerAvatar(p, { castShadow: !isMobileDevice });
      avatar.root.position.set(p.x ?? 0, p.y ?? 0.08, p.z ?? 8);
      avatar.root.rotation.y = p.rotY ?? Math.PI;
      if (p.pose) avatar.setPose(p.pose);
      scene.add(avatar.root);

      const tag = createPlayerTag(p.name, p.color);
      remotePlayers.set(p.id, {
        id: p.id,
        avatar,
        targetPos: new THREE.Vector3(p.x ?? 0, p.y ?? 0.08, p.z ?? 8),
        targetRotY: p.rotY ?? Math.PI,
        moving: false,
        tag,
      });
    },
    onPlayerMove(state) {
      const rp = remotePlayers.get(state.id);
      if (!rp) return;
      rp.targetPos.set(state.x, state.y, state.z);
      rp.targetRotY = state.rotY;
      rp.moving = Boolean(state.moving);
      rp.avatar.setPose(state.pose || null);
    },
    onPlayerUpdate(p) {
      const rp = remotePlayers.get(p.id);
      if (!rp) return;
      rp.avatar.updateProfile(p);
      rp.tag.nameSpan.textContent = p.name;
      rp.tag.dot.style.background = p.color;
    },
    onPlayerLeave(id) {
      const rp = remotePlayers.get(id);
      if (!rp) return;
      scene.remove(rp.avatar.root);
      rp.tag.wrap.remove();
      remotePlayers.delete(id);
    },
    onChatMessage(msg, isHistory) {
      appendChatMessage(msg);
      if (isHistory) return;
      if (msg.playerId === network.selfId) {
        showChatBubble(localTag, msg.text);
      } else {
        const rp = remotePlayers.get(msg.playerId);
        if (rp) showChatBubble(rp.tag, msg.text);
      }
    },
    onSystemMessage(text) {
      appendSystemMessage(text);
    },
    onEmote({ playerId, type }) {
      const isSelf = playerId === network.selfId;
      const avatar = isSelf ? localAvatar : remotePlayers.get(playerId)?.avatar;
      const tag = isSelf ? localTag : remotePlayers.get(playerId)?.tag;
      if (!avatar) return;

      const fxPos = avatar.root.position.clone().add(new THREE.Vector3(0, 1.8, 0));
      if (type === 'heart') {
        fireworks.spawnHearts(fxPos, 12);
        showChatBubble(tag, '❤️❤️❤️');
      } else if (type === 'confetti') {
        fireworks.spawnConfetti(fxPos, 32);
        showChatBubble(tag, '🎉 Happy2ndAnnivGummy!');
      } else if (type === 'wave') {
        avatar.triggerWave();
        showChatBubble(tag, '👋 Halo semuanya!');
      }
    },
    onFireworks({ by }) {
      fireworks.launchCelebrationShow();
      appendSystemMessage(`🎆 ${by} menyalakan kembang api Happy2ndAnnivGummy!`);
    },
  });
}

// =========================================================================
// 4. SETUP SCREEN LOGIC (REQUIRED NAME + COLOR BEFORE ENTERING WORLD)
// =========================================================================
const setupScreen = document.getElementById('setup-screen');
const joinForm = document.getElementById('join-form');
const joinSubmitBtn = document.getElementById('join-submit-btn');
const cancelEditBtn = document.getElementById('cancel-edit-btn');
const playerNameInput = document.getElementById('player-name');
const nameErrorEl = document.getElementById('name-error');

// Step 2: Create Room / Join Room elements
const roomModal = document.getElementById('room-modal');
const roomPlayerGreeting = document.getElementById('room-player-greeting');
const roomFullAlert = document.getElementById('room-full-alert');
const btnCreateRoom = document.getElementById('btn-create-room');
const joinRoomForm = document.getElementById('join-room-form');
const roomCodeInput = document.getElementById('room-code-input');
const btnJoinRoom = document.getElementById('btn-join-room');
const roomErrorEl = document.getElementById('room-error');
const btnBackToSetup = document.getElementById('btn-back-to-setup');

const hudRoomCodeEl = document.getElementById('hud-room-code');
const roomCodePill = document.getElementById('room-code-pill');
const welcomeGuide = document.getElementById('welcome-guide');
const btnCloseGuide = document.getElementById('btn-close-guide');
let guideAutoHideTimer = null;

function showWelcomeGuide() {
  welcomeGuide.classList.remove('hidden');
  if (guideAutoHideTimer) clearTimeout(guideAutoHideTimer);
  guideAutoHideTimer = setTimeout(() => {
    welcomeGuide.classList.add('hidden');
  }, 12000);
}

btnCloseGuide.addEventListener('click', () => {
  welcomeGuide.classList.add('hidden');
  if (guideAutoHideTimer) clearTimeout(guideAutoHideTimer);
});
const colorPicker = document.getElementById('color-picker');
const customColorInput = document.getElementById('custom-color-input');
const selectedColorName = document.getElementById('selected-color-name');
const previewNameLabel = document.getElementById('preview-name-label');
const previewColorDot = document.getElementById('preview-color-dot');
const hudElements = document.querySelectorAll('.hud-element');

playerNameInput.value = currentProfile.name;
roomCodeInput.value = currentRoomCode;
customColorInput.value = currentProfile.color;

async function copyTextToClipboard(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through to legacy textarea copy
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

function updateSetupValidation(e) {
  // Avoid mutating input.value during active mobile IME composition (prevents Android/iOS keyboard wipe)
  const isComposing = Boolean(e?.isComposing);
  const raw = playerNameInput.value;
  const cleanName = sanitizePlayerName(raw);
  if (!isComposing && /[^a-zA-Z0-9]/.test(raw)) {
    playerNameInput.value = cleanName;
  }
  const isNameValid = cleanName.length >= 2 && cleanName.length <= 15;
  const isColorValid = /^#[0-9a-fA-F]{6}$/.test(currentProfile.color);

  previewNameLabel.textContent = cleanName || 'Nama Kamu';
  previewColorDot.style.background = currentProfile.color;

  if (isNameValid) {
    nameErrorEl.textContent = `✓ Nama siap digunakan! (${cleanName.length}/15)`;
    nameErrorEl.classList.add('ok');
  } else {
    nameErrorEl.textContent = 'Hanya huruf & angka, 2–15 karakter (tanpa spasi/simbol/emoji).';
    nameErrorEl.classList.remove('ok');
  }

  joinSubmitBtn.disabled = !(isNameValid && isColorValid);
}

function updateRoomInputValidation(e) {
  // Do NOT overwrite input.value just for case conversion (CSS handles visual uppercase!)
  // Overwriting during mobile IME composition causes Android/iOS keyboards to erase typed letters.
  const isComposing = Boolean(e?.isComposing);
  const raw = roomCodeInput.value;
  const cleanCode = normalizeRoomCodeInput(raw);
  if (!isComposing && /[^a-zA-Z0-9]/.test(raw)) {
    roomCodeInput.value = raw.replace(/[^a-zA-Z0-9]/g, '').slice(0, 5);
  }
  const isValid = cleanCode.length === 5;
  btnJoinRoom.disabled = !isValid;

  if (isValid) {
    roomErrorEl.textContent = `✓ Siap gabung ke Ruang ${cleanCode} (tidak sensitif huruf besar/kecil).`;
    roomErrorEl.classList.add('ok');
  } else {
    roomErrorEl.textContent = `Masukkan tepat 5 karakter huruf & angka (${cleanCode.length}/5).`;
    roomErrorEl.classList.remove('ok');
  }
}

roomCodeInput.addEventListener('input', updateRoomInputValidation);
roomCodeInput.addEventListener('compositionend', updateRoomInputValidation);
updateRoomInputValidation();

function enterWorldWithRoom(code, action = 'create') {
  currentRoomCode = normalizeRoomCodeInput(code);
  roomFullAlert.classList.add('hidden');

  if (!hasEnteredWorld) {
    hasEnteredWorld = true;
    initializeCandyWorld();
  }
  controller.inputEnabled = false;

  if (action === 'join') {
    btnJoinRoom.disabled = true;
    btnJoinRoom.textContent = 'Mencari...';
    btnCreateRoom.disabled = true;
  } else {
    btnCreateRoom.disabled = true;
  }

  network.connect(
    currentProfile,
    {
      x: controller.position.x,
      y: controller.position.y,
      z: controller.position.z,
      rotY: controller.rotationY,
      moving: false,
      pose: null,
    },
    currentRoomCode,
    action
  );
}

btnCreateRoom.addEventListener('click', () => {
  const freshCode = generateRoomCode();
  enterWorldWithRoom(freshCode, 'create');
});

joinRoomForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const cleanCode = normalizeRoomCodeInput(roomCodeInput.value);
  if (cleanCode.length !== 5) {
    updateRoomInputValidation();
    roomCodeInput.focus();
    return;
  }
  enterWorldWithRoom(cleanCode, 'join');
});

btnBackToSetup.addEventListener('click', () => {
  roomModal.classList.add('hidden');
  setupScreen.classList.remove('hidden');
  resizePreview();
});

roomCodePill.addEventListener('click', async () => {
  if (!currentRoomCode) return;
  await copyTextToClipboard(currentRoomCode);
  hudRoomCodeEl.textContent = 'Tersalin!';
  roomCodePill.classList.add('copied');
  appendSystemMessage(`🔑 Kode ruangan ${currentRoomCode} berhasil disalin!`);
  setTimeout(() => {
    hudRoomCodeEl.textContent = currentRoomCode;
    roomCodePill.classList.remove('copied');
  }, 1800);
});

function selectColor(hex, label = null) {
  currentProfile.color = hex;
  customColorInput.value = hex;
  const preset = GUMMY_COLORS.find((c) => c.hex.toLowerCase() === hex.toLowerCase());
  selectedColorName.textContent = label || preset?.label || hex.toUpperCase();
  previewAvatar.updateProfile(currentProfile);
  renderColorSwatches();
  updateSetupValidation();
}

function renderColorSwatches() {
  colorPicker.innerHTML = '';
  GUMMY_COLORS.forEach((c) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `color-swatch ${currentProfile.color.toLowerCase() === c.hex.toLowerCase() ? 'active' : ''}`;
    btn.style.background = c.hex;
    btn.title = c.label;
    btn.setAttribute('aria-label', c.label);
    btn.onclick = () => selectColor(c.hex, c.label);
    colorPicker.appendChild(btn);
  });
}

playerNameInput.addEventListener('input', updateSetupValidation);
playerNameInput.addEventListener('compositionend', updateSetupValidation);
customColorInput.addEventListener('input', (e) => {
  selectColor(e.target.value, 'Warna Kustom');
});

renderColorSwatches();
selectColor(currentProfile.color);
updateSetupValidation();

joinForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const cleanName = sanitizePlayerName(playerNameInput.value);
  if (cleanName.length < 2) {
    updateSetupValidation();
    return;
  }

  currentProfile.name = cleanName;
  try {
    localStorage.setItem('gummyland_profile', JSON.stringify(currentProfile));
  } catch {
    // ignore storage errors
  }

  if (!hasEnteredWorld) {
    // Step 2: Ask player to Create Room or Join Room!
    setupScreen.classList.add('hidden');
    roomPlayerGreeting.textContent = currentProfile.name;
    roomFullAlert.classList.add('hidden');
    roomModal.classList.remove('hidden');
    updateRoomInputValidation();
  } else {
    setupScreen.classList.add('hidden');
    localAvatar.updateProfile(currentProfile);
    localTag.nameSpan.textContent = currentProfile.name;
    localTag.dot.style.background = currentProfile.color;
    controller.inputEnabled = true;
    network.sendProfileUpdate(currentProfile);
  }
});

// Re-open setup screen anytime from HUD to edit name/color
document.getElementById('btn-customize').addEventListener('click', () => {
  if (!hasEnteredWorld) return;
  controller.inputEnabled = false;
  setupScreen.classList.add('overlay-mode');
  joinSubmitBtn.textContent = '✨ Simpan Perubahan';
  cancelEditBtn.classList.remove('hidden');
  setupScreen.classList.remove('hidden');
  resizePreview();
  updateSetupValidation();
});

cancelEditBtn.addEventListener('click', () => {
  setupScreen.classList.add('hidden');
  if (controller) controller.inputEnabled = true;
});

// =========================================================================
// 5. UI: CHAT, EMOTES, FIREWORKS, STAGE TELEPORT & PHOTO MODE
// =========================================================================
const chatForm = document.getElementById('chat-form');
const chatInput = document.getElementById('chat-input');
const chatPanel = document.getElementById('chat-panel');
const btnToggleChat = document.getElementById('btn-toggle-chat');
const mobileChatBtn = document.getElementById('mobile-chat-btn');
const chatUnreadBadge = document.getElementById('chat-unread-badge');
const btnTouchToggle = document.getElementById('btn-touch-toggle');

let unreadChatCount = 0;

function detectMobileOrTouch() {
  const uaMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(
    navigator.userAgent
  );
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  const touchCapable = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  return uaMobile || coarse || (touchCapable && window.innerWidth <= 1180);
}

let touchControlsEnabled = detectMobileOrTouch();

function applyTouchControlsState() {
  document.body.classList.toggle('touch-controls-on', touchControlsEnabled);
  btnTouchToggle.classList.toggle('active', touchControlsEnabled);
}

applyTouchControlsState();

btnTouchToggle.addEventListener('click', () => {
  touchControlsEnabled = !touchControlsEnabled;
  applyTouchControlsState();
});

// Chat starts closed on ALL devices when entering the world!
function setChatOpen(open) {
  chatPanel.classList.toggle('chat-closed', !open);
  chatPanel.classList.remove('minimized');
  btnToggleChat.textContent = '✕';
  if (open) {
    unreadChatCount = 0;
    chatUnreadBadge.classList.add('hidden');
    chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
  }
}

setChatOpen(false);

mobileChatBtn.addEventListener('click', () => {
  const isClosed = chatPanel.classList.contains('chat-closed');
  setChatOpen(isClosed);
});

chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!network) return;
  const text = chatInput.value.trim();
  if (!text) return;
  network.sendChat(text);
  chatInput.value = '';
  chatInput.blur();
});

btnToggleChat.addEventListener('click', () => {
  setChatOpen(false);
});

let lastEmoteTime = 0;
let lastFireworksTime = 0;

function triggerEmoteSafe(type) {
  const now = performance.now();
  if (!network || now - lastEmoteTime < 900) return;
  lastEmoteTime = now;
  network.sendEmote(type);
}

function triggerFireworksSafe() {
  const now = performance.now();
  if (!network || now - lastFireworksTime < 2500) return;
  lastFireworksTime = now;
  network.sendFireworks();
}

document.querySelectorAll('[data-emote]').forEach((btn) => {
  btn.addEventListener('click', () => triggerEmoteSafe(btn.dataset.emote));
});

document.getElementById('btn-fireworks').addEventListener('click', triggerFireworksSafe);

document.getElementById('btn-stage').addEventListener('click', () => {
  if (!controller || !fireworks) return;
  controller.teleportToStage();
  fireworks.spawnConfetti(controller.position.clone().add(new THREE.Vector3(0, 1.5, 0)), 22);
});

window.addEventListener('keydown', (e) => {
  if (!hasEnteredWorld || !setupScreen.classList.contains('hidden')) return;

  if (e.key === 'Enter' && document.activeElement !== chatInput) {
    e.preventDefault();
    setChatOpen(true);
    chatInput.focus();
    return;
  }

  if (e.key === 'Escape' && document.activeElement === chatInput) {
    chatInput.blur();
    return;
  }

  if (document.activeElement === chatInput) return;

  if (e.key === '1') triggerEmoteSafe('heart');
  else if (e.key === '2') triggerEmoteSafe('confetti');
  else if (e.key === '3') triggerEmoteSafe('wave');
  else if (e.key === '4') triggerFireworksSafe();
  else if (e.key === '5') controller?.teleportToStage();
});

const btnPhotoMode = document.getElementById('btn-photo-mode');
const btnExitPhoto = document.getElementById('btn-exit-photo');
const photoModeUi = document.getElementById('photo-mode-ui');
const photoPoseDock = document.getElementById('photo-pose-dock');
const btnCamUp = document.getElementById('btn-cam-up');
const btnCamDown = document.getElementById('btn-cam-down');

let selectedPhotoPose = null;

function renderPhotoPoseDock() {
  photoPoseDock.innerHTML = '';
  PHOTO_POSES.forEach((pose) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `pose-btn ${selectedPhotoPose === pose.id ? 'active' : ''}`;
    btn.dataset.pose = pose.id || 'normal';
    btn.innerHTML = `<span class="pose-emoji">${pose.emoji}</span><span class="pose-label">${pose.label}</span>`;
    btn.addEventListener('click', () => {
      selectedPhotoPose = pose.id;
      localAvatar?.setPose(selectedPhotoPose);
      renderPhotoPoseDock();
      // Immediately broadcast pose change to all other players
      if (network && controller) {
        network.sendMove({
          x: Number(controller.position.x.toFixed(3)),
          y: Number(controller.position.y.toFixed(3)),
          z: Number(controller.position.z.toFixed(3)),
          rotY: Number(controller.rotationY.toFixed(3)),
          moving: false,
          pose: selectedPhotoPose,
        });
      }
    });
    photoPoseDock.appendChild(btn);
  });
}

renderPhotoPoseDock();

function bindHoldButton(el, val) {
  const start = (e) => {
    e.stopPropagation();
    e.preventDefault();
    controller?.setVerticalInput(val);
  };
  const stop = (e) => {
    e.stopPropagation();
    controller?.setVerticalInput(0);
  };
  el.addEventListener('pointerdown', start);
  el.addEventListener('pointerup', stop);
  el.addEventListener('pointercancel', stop);
  el.addEventListener('pointerleave', stop);
}

bindHoldButton(btnCamUp, 1);
bindHoldButton(btnCamDown, -1);

function setPhotoMode(active) {
  isPhotoMode = active;
  document.body.classList.toggle('photo-mode', active);
  hudElements.forEach((el) => {
    if (el.id === 'mobile-controls') {
      // Keep mobile joystick available in Photo Mode on touch devices
      el.classList.toggle('hidden', false);
    } else {
      el.classList.toggle('hidden', active);
    }
  });
  photoModeUi.classList.toggle('hidden', !active);

  if (controller) {
    controller.setPhotoCameraMode(active);
  }

  if (!active) {
    // Exiting Photo Mode immediately releases the pose & returns to normal player mode!
    selectedPhotoPose = null;
    localAvatar?.setPose(null);
    renderPhotoPoseDock();
    if (network && controller) {
      network.sendMove({
        x: Number(controller.position.x.toFixed(3)),
        y: Number(controller.position.y.toFixed(3)),
        z: Number(controller.position.z.toFixed(3)),
        rotY: Number(controller.rotationY.toFixed(3)),
        moving: false,
        pose: null,
      });
    }
  }
}

btnPhotoMode.addEventListener('click', () => setPhotoMode(true));
btnExitPhoto.addEventListener('click', () => setPhotoMode(false));

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && isPhotoMode) {
    setPhotoMode(false);
  }
});

// =========================================================================
// 6. VIRTUAL JOYSTICK & JUMP (MULTI-TOUCH POINTER EVENTS)
// =========================================================================
const joystickZone = document.getElementById('joystick-zone');
const joystickKnob = document.getElementById('joystick-knob');
const mobileJumpBtn = document.getElementById('mobile-jump-btn');

let joyPointerId = null;

function getJoyMaxRadius() {
  return Math.max(30, (joystickZone.clientWidth || 110) * 0.36);
}

function updateJoystickFromPoint(clientX, clientY) {
  const rect = joystickZone.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const maxR = getJoyMaxRadius();
  let dx = clientX - cx;
  let dy = clientY - cy;
  const dist = Math.hypot(dx, dy);
  if (dist > maxR) {
    dx = (dx / dist) * maxR;
    dy = (dy / dist) * maxR;
  }
  joystickKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  controller?.setJoystick(dx / maxR, dy / maxR);
}

function resetJoystick() {
  joyPointerId = null;
  joystickKnob.style.transform = 'translate(-50%, -50%)';
  controller?.setJoystick(0, 0);
}

joystickZone.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  if (joyPointerId !== null) return;
  joyPointerId = e.pointerId;
  joystickZone.setPointerCapture?.(e.pointerId);
  updateJoystickFromPoint(e.clientX, e.clientY);
});

joystickZone.addEventListener('pointermove', (e) => {
  if (e.pointerId !== joyPointerId) return;
  e.stopPropagation();
  updateJoystickFromPoint(e.clientX, e.clientY);
});

joystickZone.addEventListener('pointerup', (e) => {
  if (e.pointerId !== joyPointerId) return;
  e.stopPropagation();
  resetJoystick();
});

joystickZone.addEventListener('pointercancel', (e) => {
  if (e.pointerId !== joyPointerId) return;
  resetJoystick();
});

mobileJumpBtn.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  e.preventDefault();
  controller?.jump();
});

// =========================================================================
// 7. ANIMATION & RENDER LOOP
// =========================================================================
const projVec = new THREE.Vector3();

function updateTagScreenPosition(avatar, tagObj) {
  // Nameplates stay visible even in Photo Mode!
  if (!hasEnteredWorld || !camera) {
    tagObj.wrap.style.display = 'none';
    return;
  }

  projVec.copy(avatar.root.position);
  projVec.y += avatar.nameplateAnchorHeight;
  projVec.project(camera);

  if (projVec.z > 1) {
    tagObj.wrap.style.display = 'none';
    return;
  }

  const x = (projVec.x * 0.5 + 0.5) * window.innerWidth;
  const y = (-projVec.y * 0.5 + 0.5) * window.innerHeight;
  tagObj.wrap.style.display = 'flex';
  tagObj.wrap.style.left = `${x}px`;
  tagObj.wrap.style.top = `${y}px`;
}

const clock = new THREE.Clock();
let syncAccum = 0;
let keepAliveAccum = 0;
let lastSentKey = '';

function animate() {
  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  // Render live 3D preview whenever the setup screen is visible
  if (!setupScreen.classList.contains('hidden')) {
    previewAvatar.root.rotation.y = Math.sin(elapsed * 0.75) * 0.55;
    previewAvatar.update(dt, false, false);
    previewRenderer.render(previewScene, previewCamera);
  }

  // Render main Candy Kingdom World once player has entered
  if (hasEnteredWorld && renderer && scene && camera) {
    world.update(dt, elapsed);
    fireworks.update(dt);
    controller.update(dt);

    for (const rp of remotePlayers.values()) {
      rp.avatar.root.position.lerp(rp.targetPos, Math.min(1, dt * 11));
      let diff = rp.targetRotY - rp.avatar.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      rp.avatar.root.rotation.y += diff * Math.min(1, dt * 12);
      rp.avatar.update(dt, rp.moving, false);
      updateTagScreenPosition(rp.avatar, rp.tag);
    }

    updateTagScreenPosition(localAvatar, localTag);

    // Delta-aware network sync: only transmit when moving/changed (or 1.5s keepalive)
    syncAccum += dt;
    keepAliveAccum += dt;
    if (syncAccum >= 0.06 && network) {
      syncAccum = 0;
      const packet = {
        x: Number(controller.position.x.toFixed(2)),
        y: Number(controller.position.y.toFixed(2)),
        z: Number(controller.position.z.toFixed(2)),
        rotY: Number(controller.rotationY.toFixed(2)),
        moving: controller.isMoving,
        pose: localAvatar?.activePose || null,
      };
      const key = `${packet.x},${packet.y},${packet.z},${packet.rotY},${packet.moving ? 1 : 0},${packet.pose || ''}`;
      if (key !== lastSentKey || keepAliveAccum >= 1.5) {
        lastSentKey = key;
        keepAliveAccum = 0;
        network.sendMove(packet);
      }
    }

    renderer.render(scene, camera);
  }
}

animate();

window.addEventListener('resize', () => {
  resizePreview();
  if (camera && renderer) {
    camera.fov = getResponsiveFov();
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
});
