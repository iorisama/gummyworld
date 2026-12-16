import * as THREE from 'three';

/**
 * Helper to create a procedural spiral lollipop canvas texture.
 */
function createSpiralTexture(colorA, colorB) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = colorB;
  ctx.fillRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  ctx.strokeStyle = colorA;
  ctx.lineWidth = 18;
  ctx.lineCap = 'round';

  ctx.beginPath();
  for (let a = 0; a < Math.PI * 10; a += 0.1) {
    const r = a * 3.8;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (a === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Helper to create a candy-cane stripe texture.
 */
function createCandyCaneTexture(stripeColor = '#ff4f8b', baseColor = '#fff7fa') {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 128, 128);

  ctx.fillStyle = stripeColor;
  for (let i = -128; i < 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 16, 0);
    ctx.lineTo(i + 144, 128);
    ctx.lineTo(i + 128, 128);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Helper to create the high-res "Happy2ndAnnivGummy" banner texture.
 */
function createAnniversaryBannerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1536;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');

  // Candy pastel gradient background
  const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  grad.addColorStop(0, '#ff85b3');
  grad.addColorStop(0.5, '#c89bff');
  grad.addColorStop(1, '#7ce0ff');
  ctx.fillStyle = grad;

  // Rounded rectangle
  const r = 64;
  ctx.beginPath();
  ctx.moveTo(r, 14);
  ctx.lineTo(canvas.width - r, 14);
  ctx.quadraticCurveTo(canvas.width - 14, 14, canvas.width - 14, r);
  ctx.lineTo(canvas.width - 14, canvas.height - r);
  ctx.quadraticCurveTo(canvas.width - 14, canvas.height - 14, canvas.width - r, canvas.height - 14);
  ctx.lineTo(r, canvas.height - 14);
  ctx.quadraticCurveTo(14, canvas.height - 14, 14, canvas.height - r);
  ctx.lineTo(14, r);
  ctx.quadraticCurveTo(14, 14, r, 14);
  ctx.closePath();
  ctx.fill();

  // Cream icing border
  ctx.lineWidth = 18;
  ctx.strokeStyle = '#fff9f0';
  ctx.stroke();

  // Inner dashed sprinkle border
  ctx.save();
  ctx.setLineDash([18, 18]);
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.strokeRect(36, 36, canvas.width - 72, canvas.height - 72);
  ctx.restore();

  // Decorative sparkles & gummy dots
  const dotColors = ['#fff59d', '#ffebf5', '#b9f6ca', '#ffe082', '#ffffff'];
  for (let i = 0; i < 42; i++) {
    ctx.fillStyle = dotColors[i % dotColors.length];
    const x = 60 + ((i * 197) % (canvas.width - 120));
    const y = 55 + ((i * 73) % (canvas.height - 110));
    if (y > 105 && y < 275 && x > 140 && x < canvas.width - 140) continue;
    ctx.beginPath();
    ctx.arc(x, y, 5 + (i % 5) * 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtitle top badge
  ctx.font = '800 34px "Fredoka", "Nunito", "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff8c5';
  ctx.fillText('✨ CANDY KINGDOM CELEBRATION ✨', canvas.width / 2, 90);

  // Main Text: Happy2ndAnnivGummy
  const text = 'Happy2ndAnnivGummy';
  ctx.font = '900 108px "Fredoka", "Nunito", "Segoe UI", sans-serif';

  // Drop shadow
  ctx.fillStyle = 'rgba(130, 35, 95, 0.35)';
  ctx.fillText(text, canvas.width / 2 + 6, 222 + 8);

  // White candy outline
  ctx.lineWidth = 22;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ffffff';
  ctx.strokeText(text, canvas.width / 2, 222);

  // Vibrant candy text fill
  const textGrad = ctx.createLinearGradient(0, 150, 0, 275);
  textGrad.addColorStop(0, '#ff3d8b');
  textGrad.addColorStop(0.55, '#ff73b9');
  textGrad.addColorStop(1, '#ffa84c');
  ctx.fillStyle = textGrad;
  ctx.fillText(text, canvas.width / 2, 222);

  // Bottom hearts & stars
  ctx.font = '700 32px "Segoe UI", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('🍬  🎂  2ND ANNIVERSARY  🎂  🍬', canvas.width / 2, 318);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Helper to create the central plaza icing tile texture.
 */
function createPlazaTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#fff5f9';
  ctx.fillRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;

  // Concentric pastel rings
  const rings = [
    { r: 250, color: '#ffd6e8' },
    { r: 220, color: '#fff8fb' },
    { r: 175, color: '#d6f5ff' },
    { r: 145, color: '#fff5f9' },
    { r: 95, color: '#ffe5b4' },
    { r: 65, color: '#ff9ec7' },
  ];

  rings.forEach((ring) => {
    ctx.beginPath();
    ctx.arc(cx, cy, ring.r, 0, Math.PI * 2);
    ctx.fillStyle = ring.color;
    ctx.fill();
  });

  // Radial biscuit spokes
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 65, cy + Math.sin(a) * 65);
    ctx.lineTo(cx + Math.cos(a) * 250, cy + Math.sin(a) * 250);
    ctx.stroke();
  }

  // Center "2nd" emblem
  ctx.font = '900 54px "Fredoka", "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('2nd', cx, cy + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class CandyWorld {
  constructor(scene, isMobile = false) {
    this.scene = scene;
    this.isMobile = isMobile;
    this.colliders = []; // { x, z, r }
    this.clouds = [];
    this.balloons = [];
    this.floatingItems = [];
    this.bannerGroup = null;
    this.worldRadius = 36;

    this._setupSkyAndLights();
    this._buildTerrain();
    this._buildRiverAndBridge();
    this._buildAnniversaryStage();
    this._buildCandyCastle();
    this._buildCandyTreesAndProps();
    this._buildClouds();
  }

  _setupSkyAndLights() {
    // Pastel sky dome shader
    const skyGeo = new THREE.SphereGeometry(160, 32, 24);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        topColor: { value: new THREE.Color(0x9be2ff) },
        midColor: { value: new THREE.Color(0xffe1f2) },
        bottomColor: { value: new THREE.Color(0xfff4d9) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 bottomColor;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          vec3 col = h > 0.0
            ? mix(midColor, topColor, pow(h, 0.65))
            : mix(midColor, bottomColor, clamp(-h * 3.0, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));

    this.scene.fog = new THREE.FogExp2(0xffeaf4, 0.0085);

    // Warm dreamy lighting
    const hemiLight = new THREE.HemisphereLight(0xfff5fc, 0xc9f7df, 1.15);
    this.scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff4e0, 1.45);
    sunLight.position.set(28, 42, 24);
    sunLight.castShadow = true;
    const shadowSize = this.isMobile ? 1024 : 2048;
    sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 120;
    const d = 46;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    this.scene.add(sunLight);

    // Soft pink rim fill
    const fillLight = new THREE.DirectionalLight(0xffb5d8, 0.5);
    fillLight.position.set(-22, 18, -18);
    this.scene.add(fillLight);
  }

  _buildTerrain() {
    // Pastel mint-sugar ground
    const groundGeo = new THREE.CircleGeometry(90, 64);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0xc8f7dc,
      roughness: 0.9,
      metalness: 0.02,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Central Cookie & Icing Plaza
    const plazaGeo = new THREE.CylinderGeometry(15.5, 16, 0.16, 48);
    const plazaMat = new THREE.MeshStandardMaterial({
      map: createPlazaTexture(),
      roughness: 0.65,
      metalness: 0.05,
    });
    const plaza = new THREE.Mesh(plazaGeo, plazaMat);
    plaza.position.set(0, 0.02, 2);
    plaza.rotation.y = Math.PI / 2; // Align "2nd" upright facing the stage
    plaza.receiveShadow = true;
    this.scene.add(plaza);

    // Wafer-cookie stepping stones leading south from plaza to bridge & north to stage
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0xffd1e6,
      roughness: 0.55,
    });
    for (let z = 18; z <= 32; z += 2.6) {
      if (z > 19.5 && z < 26.5) continue; // bridge area
      const stone = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.25, 0.14, 16), stoneMat);
      stone.position.set(Math.sin(z) * 0.4, 0.04, z);
      stone.receiveShadow = true;
      this.scene.add(stone);
    }

    // Perimeter rolling candy hills (decorative border)
    const hillColors = [0xffc6e0, 0xd4f4ff, 0xfff0b8, 0xe1ccff, 0xb8f5d6];
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      const dist = 48 + (i % 3) * 5;
      const radius = 9 + (i % 4) * 3;
      const hill = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 20, 14),
        new THREE.MeshStandardMaterial({
          color: hillColors[i % hillColors.length],
          roughness: 0.85,
        })
      );
      hill.scale.set(1.2, 0.52, 1.2);
      const hx = Math.cos(angle) * dist;
      const hz = Math.sin(angle) * dist;
      hill.position.set(hx, -radius * 0.12, hz);
      hill.receiveShadow = true;
      this.scene.add(hill);

      // Register solid hill collider matching its ground footprint so players never clip into hills
      this.colliders.push({ x: hx, z: hz, r: radius * 1.18 });
    }
  }

  _buildRiverAndBridge() {
    // Shimmering Strawberry Milk River at z = 23
    const riverGeo = new THREE.BoxGeometry(92, 0.12, 6.2);
    const riverMat = new THREE.MeshStandardMaterial({
      color: 0xffa6cf,
      roughness: 0.15,
      metalness: 0.15,
      emissive: 0xff6fa8,
      emissiveIntensity: 0.12,
    });
    const river = new THREE.Mesh(riverGeo, riverMat);
    river.position.set(0, 0.04, 23);
    river.receiveShadow = true;
    this.scene.add(river);

    // Cream foam banks
    const bankMat = new THREE.MeshStandardMaterial({ color: 0xfff8f0, roughness: 0.8 });
    [-3.2, 3.2].forEach((offset) => {
      const bank = new THREE.Mesh(new THREE.BoxGeometry(92, 0.22, 0.7), bankMat);
      bank.position.set(0, 0.08, 23 + offset);
      bank.receiveShadow = true;
      this.scene.add(bank);
    });

    // Chocolate Wafer Bridge spanning x in [-3, 3], z in [19, 27]
    const bridgeGroup = new THREE.Group();
    const waferMat = new THREE.MeshStandardMaterial({ color: 0xd99b66, roughness: 0.65 });
    const icingMat = new THREE.MeshStandardMaterial({ color: 0xfff5fa, roughness: 0.5 });
    const caneMat = new THREE.MeshStandardMaterial({
      map: createCandyCaneTexture('#ff5e9c', '#ffffff'),
      roughness: 0.35,
    });

    // Arched planks
    const plankCount = 11;
    for (let i = 0; i < plankCount; i++) {
      const t = i / (plankCount - 1);
      const z = 19.2 + t * 7.6;
      const archY = Math.sin(t * Math.PI) * 0.85 + 0.18;
      const plank = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.24, 0.78), waferMat);
      plank.position.set(0, archY, z);
      plank.castShadow = true;
      plank.receiveShadow = true;
      bridgeGroup.add(plank);

      // Pink icing trim
      if (i % 2 === 0) {
        const trim = new THREE.Mesh(new THREE.BoxGeometry(5.75, 0.08, 0.2), icingMat);
        trim.position.set(0, archY + 0.12, z);
        bridgeGroup.add(trim);
      }
    }

    // Bridge Candy-Cane Posts
    [-2.7, 2.7].forEach((x) => {
      [19.5, 23, 26.5].forEach((z) => {
        const t = (z - 19.2) / 7.6;
        const y = Math.sin(t * Math.PI) * 0.85 + 0.2;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.5, 12), caneMat);
        post.position.set(x, y + 0.75, z);
        post.castShadow = true;
        bridgeGroup.add(post);

        const knob = new THREE.Mesh(
          new THREE.SphereGeometry(0.24, 12, 12),
          new THREE.MeshStandardMaterial({ color: 0xff7eb9, roughness: 0.3 })
        );
        knob.position.set(x, y + 1.55, z);
        bridgeGroup.add(knob);
      });
    });

    this.scene.add(bridgeGroup);
  }

  _buildAnniversaryStage() {
    // Hero centerpiece at (0, 0, -11): Frosted Birthday-Cake Stage + "Happy2ndAnnivGummy" Arch!
    const stageGroup = new THREE.Group();
    stageGroup.position.set(0, 0, -11);

    // Cake base cylinder (walkable!)
    const cakeBase = new THREE.Mesh(
      new THREE.CylinderGeometry(7.2, 7.6, 0.9, 40),
      new THREE.MeshStandardMaterial({ color: 0xffe4f0, roughness: 0.55 })
    );
    cakeBase.position.y = 0.45;
    cakeBase.castShadow = true;
    cakeBase.receiveShadow = true;
    stageGroup.add(cakeBase);

    // Cream frosting top layer
    const frostingTop = new THREE.Mesh(
      new THREE.CylinderGeometry(7.35, 7.35, 0.18, 40),
      new THREE.MeshStandardMaterial({ color: 0xfffafd, roughness: 0.4 })
    );
    frostingTop.position.y = 0.92;
    frostingTop.receiveShadow = true;
    stageGroup.add(frostingTop);

    // Decorative icing dollops around the cake rim
    const dollopMat = new THREE.MeshStandardMaterial({ color: 0xff8ec6, roughness: 0.35 });
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      // Leave front stairs opening
      if (Math.sin(a) > 0.75 && Math.abs(Math.cos(a)) < 0.45) continue;
      const dollop = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 12), dollopMat);
      dollop.position.set(Math.cos(a) * 7.1, 1.08, Math.sin(a) * 7.1);
      stageGroup.add(dollop);
    }

    // Front wafer steps leading onto the stage
    const stepMat = new THREE.MeshStandardMaterial({ color: 0xffc6df, roughness: 0.5 });
    const step1 = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.32, 1.4), stepMat);
    step1.position.set(0, 0.16, 7.9);
    step1.receiveShadow = true;
    stageGroup.add(step1);

    const step2 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.62, 1.1), stepMat);
    step2.position.set(0, 0.31, 7.1);
    step2.receiveShadow = true;
    stageGroup.add(step2);

    // Twin Candy-Cane Pillars holding the "Happy2ndAnnivGummy" Arch
    const caneTex = createCandyCaneTexture('#ff4f8b', '#ffffff');
    const pillarMat = new THREE.MeshStandardMaterial({ map: caneTex, roughness: 0.3 });

    [-6.1, 6.1].forEach((x) => {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 7.4, 18), pillarMat);
      pillar.position.set(x, 4.6, -1.6);
      pillar.castShadow = true;
      stageGroup.add(pillar);

      const topper = new THREE.Mesh(
        new THREE.SphereGeometry(0.7, 16, 16),
        new THREE.MeshStandardMaterial({
          color: 0xfff07c,
          emissive: 0xffc83d,
          emissiveIntensity: 0.35,
          roughness: 0.25,
        })
      );
      topper.position.set(x, 8.4, -1.6);
      stageGroup.add(topper);

      // Register pillar colliders in world coordinates
      this.colliders.push({ x, z: -12.6, r: 0.8 });
    });

    // Main Glowing "Happy2ndAnnivGummy" Banner (Double-sided with 3D beveled frame)
    const bannerGroup = new THREE.Group();
    bannerGroup.position.set(0, 7.6, -1.6);

    const bannerTex = createAnniversaryBannerTexture();
    const bannerFrame = new THREE.Mesh(
      new THREE.BoxGeometry(13.2, 3.4, 0.42),
      new THREE.MeshStandardMaterial({
        color: 0xfff5fa,
        roughness: 0.3,
        metalness: 0.1,
      })
    );
    bannerFrame.castShadow = true;
    bannerGroup.add(bannerFrame);

    const bannerFaceMat = new THREE.MeshStandardMaterial({
      map: bannerTex,
      roughness: 0.35,
      emissive: 0xffa6d8,
      emissiveMap: bannerTex,
      emissiveIntensity: 0.28,
    });

    const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(12.8, 3.15), bannerFaceMat);
    frontFace.position.z = 0.22;
    bannerGroup.add(frontFace);

    const backFace = new THREE.Mesh(new THREE.PlaneGeometry(12.8, 3.15), bannerFaceMat);
    backFace.position.z = -0.22;
    backFace.rotation.y = Math.PI;
    bannerGroup.add(backFace);

    // Stage spotlight glow
    const stageGlow = new THREE.PointLight(0xffb5e8, 3.5, 22);
    stageGlow.position.set(0, -1.5, 2.5);
    bannerGroup.add(stageGlow);

    stageGroup.add(bannerGroup);
    this.bannerGroup = bannerGroup;

    // Floating Pastel Balloon Clusters flanking the stage
    const balloonColors = [0xff6ea8, 0x7ae5ff, 0xffe46b, 0xc39bff, 0x7dffb3];
    const clusterOffsets = [
      { x: -6.8, z: 1.5 },
      { x: 6.8, z: 1.5 },
      { x: -4.8, z: -4.5 },
      { x: 4.8, z: -4.5 },
    ];
    clusterOffsets.forEach((cluster, cIdx) => {
      for (let i = 0; i < 3; i++) {
        const bGroup = new THREE.Group();
        const bx = cluster.x + (i - 1) * 0.65;
        const by = 4.2 + (i % 2) * 0.8 + (cIdx % 2) * 0.4;
        const bz = cluster.z + (i === 1 ? 0.35 : -0.2);

        const balloon = new THREE.Mesh(
          new THREE.SphereGeometry(0.62, 16, 16),
          new THREE.MeshStandardMaterial({
            color: balloonColors[(cIdx * 3 + i) % balloonColors.length],
            roughness: 0.18,
            metalness: 0.1,
          })
        );
        balloon.scale.set(0.92, 1.12, 0.92);
        balloon.castShadow = true;
        bGroup.add(balloon);

        const stringGeo = new THREE.CylinderGeometry(0.015, 0.015, by - 1.0, 6);
        const stringMesh = new THREE.Mesh(
          stringGeo,
          new THREE.MeshBasicMaterial({ color: 0xffffff })
        );
        stringMesh.position.y = -(by - 1.0) / 2 - 0.6;
        bGroup.add(stringMesh);

        bGroup.position.set(bx, by, bz);
        stageGroup.add(bGroup);
        this.balloons.push({
          mesh: bGroup,
          baseY: by,
          phase: Math.random() * Math.PI * 2,
          speed: 1.4 + Math.random() * 0.8,
        });
      }
    });

    // Giant Anniversary Gift Boxes near the stage
    const giftSpecs = [
      { x: -5.4, z: 4.2, s: 1.15, box: 0xff85b3, rib: 0xfff176 },
      { x: 5.5, z: 4.0, s: 1.3, box: 0x7ce0ff, rib: 0xff6ea8 },
      { x: 4.3, z: 5.1, s: 0.85, box: 0xc89bff, rib: 0xffffff },
    ];
    giftSpecs.forEach((g) => {
      const gift = this._createGiftBox(g.s, g.box, g.rib);
      gift.position.set(g.x, 1.0 + g.s * 0.5, g.z);
      gift.rotation.y = Math.random() * Math.PI;
      stageGroup.add(gift);
    });

    this.scene.add(stageGroup);
  }

  _createGiftBox(size, boxColor, ribbonColor) {
    const group = new THREE.Group();
    const boxMat = new THREE.MeshStandardMaterial({ color: boxColor, roughness: 0.45 });
    const ribMat = new THREE.MeshStandardMaterial({ color: ribbonColor, roughness: 0.35 });

    const box = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), boxMat);
    box.castShadow = true;
    box.receiveShadow = true;
    group.add(box);

    const rib1 = new THREE.Mesh(new THREE.BoxGeometry(size + 0.05, size + 0.05, size * 0.2), ribMat);
    const rib2 = new THREE.Mesh(new THREE.BoxGeometry(size * 0.2, size + 0.05, size + 0.05), ribMat);
    group.add(rib1, rib2);

    const bow1 = new THREE.Mesh(new THREE.TorusGeometry(size * 0.22, size * 0.06, 8, 16), ribMat);
    bow1.position.set(-size * 0.15, size * 0.58, 0);
    bow1.rotation.z = 0.4;
    const bow2 = bow1.clone();
    bow2.position.x = size * 0.15;
    bow2.rotation.z = -0.4;
    group.add(bow1, bow2);

    return group;
  }

  _buildCandyCastle() {
    // Majestic Pastel Candy Castle behind the stage at z = -29
    const castle = new THREE.Group();
    castle.position.set(0, 0, -29);

    const wallPink = new THREE.MeshStandardMaterial({ color: 0xffb8d9, roughness: 0.55 });
    const wallCream = new THREE.MeshStandardMaterial({ color: 0xfff5ec, roughness: 0.55 });
    const roofMint = new THREE.MeshStandardMaterial({ color: 0x8ef2d8, roughness: 0.4 });
    const roofLav = new THREE.MeshStandardMaterial({ color: 0xc8a2ff, roughness: 0.4 });
    const roofPeach = new THREE.MeshStandardMaterial({ color: 0xffb38a, roughness: 0.4 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd86b,
      roughness: 0.3,
      metalness: 0.35,
    });
    const windowMat = new THREE.MeshStandardMaterial({
      color: 0xfff6b8,
      emissive: 0xffdf78,
      emissiveIntensity: 0.65,
    });

    // Main central keep
    const mainKeep = new THREE.Mesh(new THREE.BoxGeometry(16, 11, 10), wallCream);
    mainKeep.position.y = 5.5;
    mainKeep.castShadow = true;
    mainKeep.receiveShadow = true;
    castle.add(mainKeep);

    // Upper central keep
    const upperKeep = new THREE.Mesh(new THREE.BoxGeometry(9.5, 6.5, 7.5), wallPink);
    upperKeep.position.y = 14;
    upperKeep.castShadow = true;
    castle.add(upperKeep);

    // Tall central spire (ice-cream cone roof!)
    const centerTower = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.9, 6, 20), wallCream);
    centerTower.position.y = 19.5;
    castle.add(centerTower);

    const centerRoof = new THREE.Mesh(new THREE.ConeGeometry(3.4, 7.2, 20), roofLav);
    centerRoof.position.y = 26;
    centerRoof.castShadow = true;
    castle.add(centerRoof);

    const cherry = new THREE.Mesh(
      new THREE.SphereGeometry(0.75, 16, 16),
      new THREE.MeshStandardMaterial({ color: 0xff3b6b, roughness: 0.2 })
    );
    cherry.position.y = 29.8;
    castle.add(cherry);

    // 4 Corner Towers
    const towerSpecs = [
      { x: -8.5, z: 4.5, h: 14, r: 2.4, roof: roofMint },
      { x: 8.5, z: 4.5, h: 14, r: 2.4, roof: roofMint },
      { x: -9.5, z: -4.2, h: 16.5, r: 2.6, roof: roofPeach },
      { x: 9.5, z: -4.2, h: 16.5, r: 2.6, roof: roofPeach },
    ];
    towerSpecs.forEach((t) => {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(t.r, t.r * 1.08, t.h, 18), wallPink);
      body.position.set(t.x, t.h / 2, t.z);
      body.castShadow = true;
      castle.add(body);

      const icingRing = new THREE.Mesh(
        new THREE.TorusGeometry(t.r + 0.1, 0.35, 10, 20),
        wallCream
      );
      icingRing.rotation.x = Math.PI / 2;
      icingRing.position.set(t.x, t.h, t.z);
      castle.add(icingRing);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(t.r + 0.7, 5.8, 18), t.roof);
      roof.position.set(t.x, t.h + 2.9, t.z);
      roof.castShadow = true;
      castle.add(roof);

      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.48, 12, 12), goldMat);
      finial.position.set(t.x, t.h + 6.0, t.z);
      castle.add(finial);
    });

    // Castle glowing windows
    [-4.2, 0, 4.2].forEach((x) => {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.2, 0.3), windowMat);
      win.position.set(x, 7.2, 5.05);
      castle.add(win);
    });
    [-2.4, 2.4].forEach((x) => {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.9, 0.3), windowMat);
      win.position.set(x, 14.5, 3.85);
      castle.add(win);
    });

    // Castle arched chocolate door
    const door = new THREE.Mesh(
      new THREE.CylinderGeometry(2.3, 2.3, 0.5, 18, 1, false, 0, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0x8b4c39, roughness: 0.6 })
    );
    door.rotation.z = Math.PI / 2;
    door.rotation.y = Math.PI / 2;
    door.position.set(0, 2.3, 5.1);
    castle.add(door);

    this.scene.add(castle);

    // Castle collision area
    this.colliders.push({ x: 0, z: -28.5, r: 11.5 });
  }

  _buildCandyTreesAndProps() {
    // 1. Giant Swirling Lollipop Trees
    const lolliSpots = [
      { x: -16, z: -8, c1: '#ff5c9c', c2: '#ffffff', h: 5.5 },
      { x: 16, z: -8, c1: '#56d8ff', c2: '#ffffff', h: 5.8 },
      { x: -20, z: 6, c1: '#b97aff', c2: '#fff7d6', h: 6.2 },
      { x: 20, z: 6, c1: '#ff9e4a', c2: '#ffffff', h: 5.4 },
      { x: -14, z: 16, c1: '#52e0a8', c2: '#ffffff', h: 4.8 },
      { x: 14, z: 16, c1: '#ff5c9c', c2: '#fff59d', h: 5.1 },
      { x: -24, z: -16, c1: '#ff7eb9', c2: '#ffffff', h: 6.5 },
      { x: 24, z: -16, c1: '#7afcff', c2: '#ffffff', h: 6.5 },
    ];

    const stickMat = new THREE.MeshStandardMaterial({ color: 0xfff8f0, roughness: 0.4 });
    lolliSpots.forEach((s) => {
      const tree = new THREE.Group();
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, s.h, 12), stickMat);
      stick.position.y = s.h / 2;
      stick.castShadow = true;
      tree.add(stick);

      const spiralTex = createSpiralTexture(s.c1, s.c2);
      const candyMat = new THREE.MeshStandardMaterial({
        map: spiralTex,
        roughness: 0.25,
        metalness: 0.05,
      });
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.58, 28), candyMat);
      disc.rotation.x = Math.PI / 2;
      disc.position.y = s.h + 1.4;
      disc.castShadow = true;
      tree.add(disc);

      tree.position.set(s.x, 0, s.z);
      tree.rotation.y = Math.atan2(-s.x, -s.z);
      this.scene.add(tree);
      this.colliders.push({ x: s.x, z: s.z, r: 0.85 });
    });

    // 2. Fluffy Cotton Candy Trees
    const cottonSpots = [
      { x: -22, z: -3, color: 0xffb5d8 },
      { x: 22, z: -3, color: 0xa6ecff },
      { x: -19, z: 14, color: 0xd9b8ff },
      { x: 19, z: 14, color: 0xffd2a6 },
      { x: -12, z: 31, color: 0xffb5d8 },
      { x: 12, z: 31, color: 0xa6ecff },
    ];
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0xc98860, roughness: 0.8 });

    cottonSpots.forEach((s) => {
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.46, 3.8, 10), trunkMat);
      trunk.position.y = 1.9;
      trunk.castShadow = true;
      tree.add(trunk);

      const puffMat = new THREE.MeshStandardMaterial({ color: s.color, roughness: 0.85 });
      const puffOffsets = [
        [0, 4.6, 0, 1.85],
        [-1.1, 3.9, 0.5, 1.35],
        [1.1, 4.0, -0.4, 1.4],
        [0.2, 4.1, 1.1, 1.25],
        [-0.3, 4.2, -1.0, 1.3],
      ];
      puffOffsets.forEach(([px, py, pz, r]) => {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 14), puffMat);
        puff.position.set(px, py, pz);
        puff.castShadow = true;
        tree.add(puff);
      });

      tree.position.set(s.x, 0, s.z);
      this.scene.add(tree);
      this.colliders.push({ x: s.x, z: s.z, r: 0.9 });
    });

    // 3. Cozy Gathering Spots: Giant Macarons & Frosted Donuts around the Plaza
    const macaronSpots = [
      { x: -10.5, z: 2, color: 0xff9ec7, cream: 0xfff8e7 },
      { x: -12.5, z: 4.5, color: 0x9ef0d6, cream: 0xfff8e7 },
      { x: 10.5, z: 2, color: 0xcbb0ff, cream: 0xfff5f9 },
      { x: 12.5, z: 4.5, color: 0xffe082, cream: 0xfff8f0 },
    ];
    macaronSpots.forEach((m) => {
      const mac = new THREE.Group();
      const shellMat = new THREE.MeshStandardMaterial({ color: m.color, roughness: 0.45 });
      const fillMat = new THREE.MeshStandardMaterial({ color: m.cream, roughness: 0.6 });

      const bottom = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.2, 0.45, 22), shellMat);
      bottom.position.y = 0.25;
      bottom.castShadow = true;
      mac.add(bottom);

      const cream = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.22, 0.32, 22), fillMat);
      cream.position.y = 0.6;
      mac.add(cream);

      const top = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.3, 0.45, 22), shellMat);
      top.position.y = 0.95;
      top.castShadow = true;
      mac.add(top);

      mac.position.set(m.x, 0, m.z);
      this.scene.add(mac);
      this.colliders.push({ x: m.x, z: m.z, r: 1.4 });
    });

    // Giant Sprinkled Donuts
    const donutSpots = [
      { x: -10.5, z: 11.5, glaze: 0xff70a6 },
      { x: 10.5, z: 11.5, glaze: 0x70d6ff },
    ];
    donutSpots.forEach((d) => {
      const donut = new THREE.Group();
      const dough = new THREE.Mesh(
        new THREE.TorusGeometry(1.5, 0.62, 16, 28),
        new THREE.MeshStandardMaterial({ color: 0xf2be85, roughness: 0.75 })
      );
      dough.rotation.x = Math.PI / 2;
      dough.position.y = 0.62;
      dough.castShadow = true;
      donut.add(dough);

      const glaze = new THREE.Mesh(
        new THREE.TorusGeometry(1.5, 0.56, 14, 28),
        new THREE.MeshStandardMaterial({ color: d.glaze, roughness: 0.25 })
      );
      glaze.rotation.x = Math.PI / 2;
      glaze.position.y = 0.74;
      donut.add(glaze);

      donut.position.set(d.x, 0, d.z);
      this.scene.add(donut);
      this.colliders.push({ x: d.x, z: d.z, r: 2.0 });
    });

    // 4. Candy-Cane Lampposts lining the plaza
    const lampMat = new THREE.MeshStandardMaterial({
      map: createCandyCaneTexture('#ff5e9c', '#ffffff'),
      roughness: 0.35,
    });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff9d6,
      emissive: 0xffe484,
      emissiveIntensity: 0.9,
    });

    const lampPositions = [
      [-8, -3],
      [8, -3],
      [-8, 12],
      [8, 12],
      [-5, 29],
      [5, 29],
    ];
    lampPositions.forEach(([x, z]) => {
      const lamp = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 4.4, 12), lampMat);
      pole.position.y = 2.2;
      pole.castShadow = true;
      lamp.add(pole);

      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 14), bulbMat);
      bulb.position.y = 4.55;
      lamp.add(bulb);

      lamp.position.set(x, 0, z);
      this.scene.add(lamp);
      this.colliders.push({ x, z, r: 0.45 });
    });
  }

  _buildClouds() {
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xfff8fc,
      roughness: 0.95,
      emissive: 0xffd6eb,
      emissiveIntensity: 0.12,
    });

    for (let i = 0; i < 14; i++) {
      const cloud = new THREE.Group();
      const puffs = 3 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const r = 2.2 + Math.random() * 1.8;
        const sphere = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 12), cloudMat);
        sphere.position.set((p - puffs / 2) * 2.4, Math.random() * 0.8, (Math.random() - 0.5) * 1.4);
        sphere.scale.set(1.25, 0.72, 1.0);
        cloud.add(sphere);
      }

      const angle = (i / 14) * Math.PI * 2;
      const dist = 28 + Math.random() * 42;
      cloud.position.set(Math.cos(angle) * dist, 24 + Math.random() * 12, Math.sin(angle) * dist);
      this.scene.add(cloud);
      this.clouds.push({
        mesh: cloud,
        speed: 0.5 + Math.random() * 0.7,
        baseX: cloud.position.x,
      });
    }
  }

  /**
   * Returns the walkable ground elevation at (x, z) — supports the Anniversary Stage & Wafer Bridge!
   */
  getGroundHeight(x, z) {
    let h = 0.08;

    // Anniversary Stage circle at (0, -11), radius ~7.2
    const dx = x;
    const dz = z + 11;
    const distStage = Math.hypot(dx, dz);
    if (distStage < 7.2) {
      h = Math.max(h, 1.01);
    } else if (Math.abs(x) < 2.3 && z >= -4.2 && z <= -2.3) {
      // Smooth front steps ramp
      const t = 1 - (z - -4.2) / 1.9;
      h = Math.max(h, 0.08 + Math.max(0, Math.min(1, t)) * 0.93);
    }

    // Wafer Bridge at x in [-2.7, 2.7], z in [19.2, 26.8]
    if (Math.abs(x) < 2.7 && z >= 19.2 && z <= 26.8) {
      const t = (z - 19.2) / 7.6;
      const bridgeY = Math.sin(t * Math.PI) * 0.85 + 0.3;
      h = Math.max(h, bridgeY);
    }

    return h;
  }

  /**
   * Resolves horizontal collision so players stay inside the Candy Kingdom and slide around solid props.
   */
  resolveCollision(pos, playerRadius = 0.6) {
    // Keep within kingdom boundary
    const distFromCenter = Math.hypot(pos.x, pos.z);
    if (distFromCenter > this.worldRadius) {
      const scale = this.worldRadius / distFromCenter;
      pos.x *= scale;
      pos.z *= scale;
    }

    // Keep players from walking into the strawberry milk river except on the bridge!
    if (pos.z > 19.8 && pos.z < 26.2 && Math.abs(pos.x) > 2.55) {
      if (pos.z < 23) pos.z = 19.8;
      else pos.z = 26.2;
    }

    // Circle colliders
    for (const c of this.colliders) {
      const dx = pos.x - c.x;
      const dz = pos.z - c.z;
      const dist = Math.hypot(dx, dz);
      const minDist = c.r + playerRadius;
      if (dist < minDist && dist > 0.0001) {
        const push = (minDist - dist) / dist;
        pos.x += dx * push;
        pos.z += dz * push;
      }
    }
  }

  update(dt, elapsed) {
    // Gentle hover on the Happy2ndAnnivGummy banner
    if (this.bannerGroup) {
      this.bannerGroup.position.y = 7.6 + Math.sin(elapsed * 1.6) * 0.16;
    }

    // Bobbing pastel balloons
    for (const b of this.balloons) {
      b.mesh.position.y = b.baseY + Math.sin(elapsed * b.speed + b.phase) * 0.22;
      b.mesh.rotation.z = Math.sin(elapsed * 0.9 + b.phase) * 0.06;
    }

    // Drifting cotton-candy clouds
    for (const c of this.clouds) {
      c.mesh.position.x += c.speed * dt;
      if (c.mesh.position.x > 85) c.mesh.position.x = -85;
    }
  }
}
