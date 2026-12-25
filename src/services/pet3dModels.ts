import * as THREE from 'three';
import {
  PetAccessoryId,
  PetRoomThemeId,
  PetSpecies,
} from '../types/ledger';

export interface Pet3DRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftEye: THREE.Object3D;
  rightEye: THREE.Object3D;
  leftEar?: THREE.Object3D;
  rightEar?: THREE.Object3D;
  tailGroup?: THREE.Object3D;
  leftWing?: THREE.Object3D;
  rightWing?: THREE.Object3D;
  frontLeftPaw?: THREE.Object3D;
  frontRightPaw?: THREE.Object3D;
  haloRing: THREE.Object3D;
  starOrbitGroup: THREE.Object3D;
  accessoryMountHead: THREE.Group;
  accessoryMountNeck: THREE.Group;
  accessoryMountEyes: THREE.Group;
  allMaterials: THREE.MeshStandardMaterial[];
  baseY: number;
}

// ===== 程序化高清绒毛/条纹纹理生成（零外部网络请求，纯离线秒级渲染） =====

function createCanvasTexture(
  drawFn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  w = 256,
  h = 256
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) drawFn(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function addSoftFurGrain(ctx: CanvasRenderingContext2D, w: number, h: number, alpha = 0.045) {
  for (let i = 0; i < 1400; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(120,75,40,${alpha * 0.85})`;
    ctx.fillRect(x, y, 2, 4);
  }
}

function createGingerTabbyTexture(): THREE.CanvasTexture {
  return createCanvasTexture((ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#E9974A');
    grad.addColorStop(0.55, '#F2AE63');
    grad.addColorStop(1, '#F8CE96');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 柔和虎斑暗橘条纹
    ctx.strokeStyle = 'rgba(182, 92, 28, 0.55)';
    ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      ctx.lineWidth = 7 + (i % 3) * 3;
      ctx.beginPath();
      const y = 20 + i * 26;
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.3, y - 10, w * 0.7, y + 12, w, y - 2);
      ctx.stroke();
    }
    addSoftFurGrain(ctx, w, h, 0.05);
  });
}

function createGoldenPuppyTexture(): THREE.CanvasTexture {
  return createCanvasTexture((ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#F5CE86');
    grad.addColorStop(0.5, '#F9DC9E');
    grad.addColorStop(1, '#FBE9BE');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(217, 152, 68, 0.16)';
    for (let i = 0; i < 45; i++) {
      ctx.beginPath();
      ctx.ellipse(
        Math.random() * w,
        Math.random() * h,
        14 + Math.random() * 18,
        6 + Math.random() * 8,
        Math.random() * Math.PI,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    addSoftFurGrain(ctx, w, h, 0.055);
  });
}

function createBunnyFurTexture(): THREE.CanvasTexture {
  return createCanvasTexture((ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#FFFDF9');
    grad.addColorStop(0.65, '#FCF6EC');
    grad.addColorStop(1, '#F5E9DA');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    addSoftFurGrain(ctx, w, h, 0.035);
  });
}

function createDragonSkinTexture(): THREE.CanvasTexture {
  return createCanvasTexture((ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#A5D497');
    grad.addColorStop(0.6, '#92C785');
    grad.addColorStop(1, '#7BB570');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 设定图上的手绘感柔和浅绿/深绿圆鳞小斑点
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(218, 245, 200, 0.35)' : 'rgba(84, 138, 76, 0.24)';
      ctx.beginPath();
      ctx.ellipse(
        Math.random() * w,
        Math.random() * h,
        6 + Math.random() * 8,
        4 + Math.random() * 6,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  });
}

function createDragonBellyTexture(): THREE.CanvasTexture {
  return createCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#F8F1CE';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(186, 174, 118, 0.55)';
    ctx.lineWidth = 4;
    for (let y = 26; y < h; y += 34) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.quadraticCurveTo(w / 2, y + 10, w, y);
      ctx.stroke();
    }
  });
}

function createScarfKnitTexture(): THREE.CanvasTexture {
  return createCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#9BC294';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(72, 108, 68, 0.42)';
    ctx.lineWidth = 4;
    for (let x = -h; x < w + h; x += 18) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + h, h);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(225, 242, 214, 0.45)';
    ctx.lineWidth = 2;
    for (let y = 12; y < h; y += 22) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  });
}

// ===== 通用精细部件构建辅助 =====

function makeMat(
  registry: THREE.MeshStandardMaterial[],
  params: THREE.MeshStandardMaterialParameters
): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    roughness: 0.72,
    metalness: 0.04,
    ...params,
  });
  registry.push(m);
  return m;
}

function createGlossyEye(
  registry: THREE.MeshStandardMaterial[],
  radius = 0.092,
  irisColor = 0x2a1c15
): THREE.Group {
  const g = new THREE.Group();
  const eyeBall = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 22, 18),
    makeMat(registry, { color: irisColor, roughness: 0.12, metalness: 0.1 })
  );
  eyeBall.scale.set(1, 1.08, 0.78);
  g.add(eyeBall);

  // 主高光大白点
  const hl1 = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.34, 12, 12),
    makeMat(registry, { color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.05 })
  );
  hl1.position.set(-radius * 0.28, radius * 0.3, radius * 0.65);
  g.add(hl1);

  // 副高光小白点
  const hl2 = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.16, 10, 10),
    makeMat(registry, { color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.25, roughness: 0.05 })
  );
  hl2.position.set(radius * 0.24, -radius * 0.22, radius * 0.7);
  g.add(hl2);

  return g;
}

function createBlushCheek(registry: THREE.MeshStandardMaterial[], color = 0xf497a3): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 16, 12),
    makeMat(registry, {
      color,
      roughness: 0.85,
      transparent: true,
      opacity: 0.55,
    })
  );
  m.scale.set(1.25, 0.72, 0.35);
  return m;
}

function createSmileCurve(
  registry: THREE.MeshStandardMaterial[],
  isCatW = true,
  color = 0x4b2e22
): THREE.Group {
  const g = new THREE.Group();
  const mat = makeMat(registry, { color, roughness: 0.45 });
  if (isCatW) {
    const leftCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-0.09, 0.01, 0),
      new THREE.Vector3(-0.045, -0.045, 0.015),
      new THREE.Vector3(0, 0.005, 0.01)
    );
    const rightCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, 0.005, 0.01),
      new THREE.Vector3(0.045, -0.045, 0.015),
      new THREE.Vector3(0.09, 0.01, 0)
    );
    g.add(new THREE.Mesh(new THREE.TubeGeometry(leftCurve, 12, 0.013, 8, false), mat));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(rightCurve, 12, 0.013, 8, false), mat));
  } else {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-0.12, 0.02, 0),
      new THREE.Vector3(0, -0.055, 0.02),
      new THREE.Vector3(0.12, 0.02, 0)
    );
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.014, 8, false), mat));
  }
  return g;
}

function createAngelHalo(registry: THREE.MeshStandardMaterial[]): THREE.Group {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.036, 14, 36),
    makeMat(registry, {
      color: 0xfde047,
      emissive: 0xfacc15,
      emissiveIntensity: 0.65,
      roughness: 0.2,
      metalness: 0.5,
    })
  );
  ring.rotation.x = Math.PI / 2;
  g.add(ring);
  g.visible = false;
  return g;
}

function createStarOrbit(registry: THREE.MeshStandardMaterial[]): THREE.Group {
  const g = new THREE.Group();
  const starMat = makeMat(registry, {
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.5,
    roughness: 0.25,
    metalness: 0.4,
  });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), starMat);
    star.position.set(Math.cos(a) * 0.92, 0.65 + (i % 2) * 0.14, Math.sin(a) * 0.92);
    g.add(star);
  }
  g.visible = false;
  return g;
}

function createDaisy3D(registry: THREE.MeshStandardMaterial[], scale = 1): THREE.Group {
  const g = new THREE.Group();
  const petalMat = makeMat(registry, { color: 0xfffbeb, roughness: 0.55 });
  const centerMat = makeMat(registry, { color: 0xfbbf24, roughness: 0.45 });
  const leafMat = makeMat(registry, { color: 0x7cb97c, roughness: 0.6 });

  const center = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 12), centerMat);
  center.scale.set(1, 1, 0.6);
  g.add(center);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const petal = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), petalMat);
    petal.scale.set(1.45, 0.62, 0.4);
    petal.position.set(Math.cos(a) * 0.088, Math.sin(a) * 0.088, -0.008);
    petal.rotation.z = a;
    g.add(petal);
  }

  for (let i = 0; i < 2; i++) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), leafMat);
    leaf.scale.set(1.5, 0.6, 0.3);
    leaf.position.set(i === 0 ? -0.09 : 0.06, -0.1, -0.02);
    leaf.rotation.z = i === 0 ? 0.6 : -0.5;
    g.add(leaf);
  }

  g.scale.setScalar(scale);
  return g;
}

// =========================================================================
// 1. 奶橘小猫（严格对照设定图：暖橘虎斑、白胸毛、4只小白袜、抬右前爪、粉鼻大眼、翘尾）
// =========================================================================
function buildGingerCat3D(): Pet3DRig {
  const mats: THREE.MeshStandardMaterial[] = [];
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const tabbyMat = makeMat(mats, { map: createGingerTabbyTexture(), roughness: 0.78 });
  const whiteFurMat = makeMat(mats, { color: 0xfffaf3, roughness: 0.8 });
  const pinkMat = makeMat(mats, { color: 0xf5a3ad, roughness: 0.62 });
  const whiskerMat = makeMat(mats, { color: 0x6b4b38, roughness: 0.5 });

  // 圆润猫身
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.46, 28, 24), tabbyMat);
  torso.scale.set(0.95, 0.92, 1.28);
  torso.position.set(0, 0.56, -0.04);
  torso.castShadow = true;
  bodyGroup.add(torso);

  // 雪白蓬松胸毛与肚皮
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.35, 24, 20), whiteFurMat);
  chest.scale.set(0.95, 1.05, 0.85);
  chest.position.set(0, 0.57, 0.3);
  bodyGroup.add(chest);

  // 四条腿 + 设定图标志性“小白袜”爪子（右前爪俏皮好奇抬起！）
  const buildCatLeg = (x: number, y: number, z: number, lifted = false) => {
    const legG = new THREE.Group();
    legG.position.set(x, y, z);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.24, 10, 16), tabbyMat);
    upper.position.y = -0.14;
    upper.castShadow = true;
    legG.add(upper);

    const sock = new THREE.Mesh(new THREE.SphereGeometry(0.12, 18, 14), whiteFurMat);
    sock.scale.set(0.98, 0.82, 1.15);
    sock.position.set(0, -0.32, 0.04);
    sock.castShadow = true;
    legG.add(sock);

    if (lifted) {
      legG.rotation.x = -0.78;
      legG.rotation.z = -0.15;
    }
    return legG;
  };

  const frontLeftPaw = buildCatLeg(-0.22, 0.44, 0.34, false);
  const frontRightPaw = buildCatLeg(0.22, 0.46, 0.34, true); // 好奇抬爪！
  const backLeftPaw = buildCatLeg(-0.24, 0.44, -0.34, false);
  const backRightPaw = buildCatLeg(0.24, 0.44, -0.34, false);
  bodyGroup.add(frontLeftPaw, frontRightPaw, backLeftPaw, backRightPaw);

  // 翘起弯曲的大橘尾巴（白尾尖）
  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, 0.66, -0.56);
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.04, 0.14, -0.24),
    new THREE.Vector3(0.14, 0.48, -0.34),
    new THREE.Vector3(0.1, 0.78, -0.24),
  ]);
  const tailMesh = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 24, 0.088, 14, false), tabbyMat);
  tailMesh.castShadow = true;
  tailGroup.add(tailMesh);
  const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 14), whiteFurMat);
  tailTip.position.set(0.1, 0.78, -0.24);
  tailGroup.add(tailTip);
  bodyGroup.add(tailGroup);

  // 头部
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.06, 0.36);
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.45, 32, 26), tabbyMat);
  head.scale.set(1.12, 0.96, 0.98);
  head.castShadow = true;
  headGroup.add(head);

  // 雪白脸颊嘴套
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.22, 22, 18), whiteFurMat);
  muzzle.scale.set(1.22, 0.85, 0.75);
  muzzle.position.set(0, -0.1, 0.34);
  headGroup.add(muzzle);

  // 双层尖尖猫耳
  const buildCatEar = (side: -1 | 1) => {
    const eg = new THREE.Group();
    eg.position.set(side * 0.32, 0.34, 0.02);
    eg.rotation.z = -side * 0.28;
    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.34, 18), tabbyMat);
    outer.scale.set(1, 1, 0.65);
    outer.position.y = 0.14;
    outer.castShadow = true;
    eg.add(outer);

    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.22, 14), pinkMat);
    inner.scale.set(1, 1, 0.45);
    inner.position.set(0, 0.11, 0.045);
    eg.add(inner);
    return eg;
  };
  const leftEar = buildCatEar(-1);
  const rightEar = buildCatEar(1);
  headGroup.add(leftEar, rightEar);

  // 大而晶亮的琥珀黑猫眼
  const leftEye = createGlossyEye(mats, 0.092, 0x2c1e12);
  leftEye.position.set(-0.18, 0.04, 0.38);
  const rightEye = createGlossyEye(mats, 0.092, 0x2c1e12);
  rightEye.position.set(0.18, 0.04, 0.38);
  headGroup.add(leftEye, rightEye);

  // 腮红 + 粉嫩小鼻头 + W 猫嘴 + 胡须
  const blushL = createBlushCheek(mats, 0xf89ba6);
  blushL.position.set(-0.31, -0.07, 0.32);
  const blushR = createBlushCheek(mats, 0xf89ba6);
  blushR.position.set(0.31, -0.07, 0.32);
  headGroup.add(blushL, blushR);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.048, 14, 12), pinkMat);
  nose.scale.set(1.25, 0.85, 0.7);
  nose.position.set(0, -0.055, 0.475);
  headGroup.add(nose);

  const smile = createSmileCurve(mats, true);
  smile.position.set(0, -0.115, 0.465);
  headGroup.add(smile);

  for (const side of [-1, 1]) {
    for (let i = -1; i <= 1; i++) {
      const wMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.004, 0.24, 6), whiskerMat);
      wMesh.rotation.z = Math.PI / 2 + side * (i * 0.15);
      wMesh.rotation.y = -side * 0.22;
      wMesh.position.set(side * 0.28, -0.09 + i * 0.035, 0.41);
      headGroup.add(wMesh);
    }
  }

  // 配饰挂载点 + 复活光环 + Lv.10 星环
  const accessoryMountHead = new THREE.Group();
  accessoryMountHead.position.set(0, 0.44, 0.04);
  headGroup.add(accessoryMountHead);

  const accessoryMountEyes = new THREE.Group();
  accessoryMountEyes.position.set(0, 0.04, 0.44);
  headGroup.add(accessoryMountEyes);

  const accessoryMountNeck = new THREE.Group();
  accessoryMountNeck.position.set(0, 0.78, 0.34);
  bodyGroup.add(accessoryMountNeck);

  const haloRing = createAngelHalo(mats);
  haloRing.position.set(0, 1.72, 0.28);
  root.add(haloRing);

  const starOrbitGroup = createStarOrbit(mats);
  root.add(starOrbitGroup);

  return {
    root,
    bodyGroup,
    headGroup,
    leftEye,
    rightEye,
    leftEar,
    rightEar,
    tailGroup,
    frontLeftPaw,
    frontRightPaw,
    haloRing,
    starOrbitGroup,
    accessoryMountHead,
    accessoryMountNeck,
    accessoryMountEyes,
    allMaterials: mats,
    baseY: 0.02,
  };
}

// =========================================================================
// 2. 蓬松金毛幼犬（对照设定图：奶油金蓬松毛、柔软垂耳、油亮黑鼻、微笑粉舌、摇摆羽毛尾）
// =========================================================================
function buildGoldenPuppy3D(): Pet3DRig {
  const mats: THREE.MeshStandardMaterial[] = [];
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const goldenMat = makeMat(mats, { map: createGoldenPuppyTexture(), roughness: 0.84 });
  const earMat = makeMat(mats, { color: 0xe3a857, roughness: 0.82 });
  const creamMat = makeMat(mats, { color: 0xfff5dc, roughness: 0.84 });
  const darkNoseMat = makeMat(mats, { color: 0x221b18, roughness: 0.2, metalness: 0.12 });
  const tongueMat = makeMat(mats, { color: 0xf47b8c, roughness: 0.5 });

  // 敦实温暖的幼犬身体
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.49, 28, 24), goldenMat);
  torso.scale.set(0.98, 0.92, 1.32);
  torso.position.set(0, 0.56, -0.05);
  torso.castShadow = true;
  bodyGroup.add(torso);

  // 蓬松浅奶油胸毛围脖感
  const fluffChest = new THREE.Mesh(new THREE.SphereGeometry(0.36, 22, 18), creamMat);
  fluffChest.scale.set(1.06, 1.0, 0.82);
  fluffChest.position.set(0, 0.58, 0.33);
  bodyGroup.add(fluffChest);

  // 四条肉乎乎幼犬小粗腿
  const buildDogLeg = (x: number, y: number, z: number) => {
    const lg = new THREE.Group();
    lg.position.set(x, y, z);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.125, 0.24, 10, 16), goldenMat);
    leg.position.y = -0.15;
    leg.castShadow = true;
    lg.add(leg);
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.14, 18, 14), creamMat);
    paw.scale.set(1.02, 0.78, 1.18);
    paw.position.set(0, -0.32, 0.04);
    paw.castShadow = true;
    lg.add(paw);
    return lg;
  };
  const frontLeftPaw = buildDogLeg(-0.24, 0.44, 0.34);
  const frontRightPaw = buildDogLeg(0.24, 0.44, 0.34);
  const backLeftPaw = buildDogLeg(-0.25, 0.44, -0.36);
  const backRightPaw = buildDogLeg(0.25, 0.44, -0.36);
  bodyGroup.add(frontLeftPaw, frontRightPaw, backLeftPaw, backRightPaw);

  // 欢快摇摆的羽毛大尾巴
  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, 0.68, -0.6);
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.18, -0.22),
    new THREE.Vector3(0, 0.48, -0.3),
    new THREE.Vector3(0, 0.74, -0.18),
  ]);
  const tailMesh = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 20, 0.1, 14, false), goldenMat);
  tailMesh.castShadow = true;
  tailGroup.add(tailMesh);
  const tailPlume = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), creamMat);
  tailPlume.scale.set(0.85, 1.35, 1.1);
  tailPlume.position.set(0, 0.62, -0.24);
  tailGroup.add(tailPlume);
  bodyGroup.add(tailGroup);

  // 圆润毛绒狗头
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.04, 0.38);
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.46, 30, 26), goldenMat);
  head.scale.set(1.08, 0.98, 1.0);
  head.castShadow = true;
  headGroup.add(head);

  // 突出可爱的狗狗吻部
  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.23, 22, 18), creamMat);
  snout.scale.set(1.15, 0.86, 1.05);
  snout.position.set(0, -0.11, 0.36);
  headGroup.add(snout);

  // 招牌垂耳（Expressive floppy ears）
  const buildFloppyEar = (side: -1 | 1) => {
    const eg = new THREE.Group();
    eg.position.set(side * 0.4, 0.2, 0.04);
    const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.32, 10, 16), earMat);
    ear.scale.set(0.55, 1.0, 1.15);
    ear.position.set(side * 0.06, -0.18, 0.03);
    ear.rotation.z = side * 0.22;
    ear.rotation.x = 0.1;
    ear.castShadow = true;
    eg.add(ear);
    return eg;
  };
  const leftEar = buildFloppyEar(-1);
  const rightEar = buildFloppyEar(1);
  headGroup.add(leftEar, rightEar);

  // 温柔水汪汪大眼 + 油亮黑鼻头 + 暖心微笑与微吐粉舌
  const leftEye = createGlossyEye(mats, 0.086, 0x261a14);
  leftEye.position.set(-0.17, 0.07, 0.385);
  const rightEye = createGlossyEye(mats, 0.086, 0x261a14);
  rightEye.position.set(0.17, 0.07, 0.385);
  headGroup.add(leftEye, rightEye);

  const blushL = createBlushCheek(mats, 0xf7a49e);
  blushL.position.set(-0.3, -0.05, 0.33);
  const blushR = createBlushCheek(mats, 0xf7a49e);
  blushR.position.set(0.3, -0.05, 0.33);
  headGroup.add(blushL, blushR);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.075, 18, 14), darkNoseMat);
  nose.scale.set(1.25, 0.85, 0.88);
  nose.position.set(0, -0.03, 0.56);
  headGroup.add(nose);

  const smile = createSmileCurve(mats, true);
  smile.position.set(0, -0.12, 0.52);
  headGroup.add(smile);

  const tongue = new THREE.Mesh(new THREE.SphereGeometry(0.062, 14, 12), tongueMat);
  tongue.scale.set(0.95, 1.2, 0.45);
  tongue.position.set(0, -0.185, 0.51);
  tongue.rotation.x = 0.25;
  headGroup.add(tongue);

  const accessoryMountHead = new THREE.Group();
  accessoryMountHead.position.set(0, 0.45, 0.04);
  headGroup.add(accessoryMountHead);

  const accessoryMountEyes = new THREE.Group();
  accessoryMountEyes.position.set(0, 0.07, 0.45);
  headGroup.add(accessoryMountEyes);

  const accessoryMountNeck = new THREE.Group();
  accessoryMountNeck.position.set(0, 0.74, 0.37);
  bodyGroup.add(accessoryMountNeck);

  const haloRing = createAngelHalo(mats);
  haloRing.position.set(0, 1.7, 0.3);
  root.add(haloRing);

  const starOrbitGroup = createStarOrbit(mats);
  root.add(starOrbitGroup);

  return {
    root,
    bodyGroup,
    headGroup,
    leftEye,
    rightEye,
    leftEar,
    rightEar,
    tailGroup,
    frontLeftPaw,
    frontRightPaw,
    haloRing,
    starOrbitGroup,
    accessoryMountHead,
    accessoryMountNeck,
    accessoryMountEyes,
    allMaterials: mats,
    baseY: 0.02,
  };
}

// =========================================================================
// 3. 软耳奶兔（对照设定图：一立一软折长耳、雏菊发夹、薄荷绿针织围巾、手捧蒲公英、毛球尾）
// =========================================================================
function buildFloppyBunny3D(): Pet3DRig {
  const mats: THREE.MeshStandardMaterial[] = [];
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const furMat = makeMat(mats, { map: createBunnyFurTexture(), roughness: 0.82 });
  const pinkBellyMat = makeMat(mats, { color: 0xfce0e4, roughness: 0.82 });
  const innerEarMat = makeMat(mats, { color: 0xf8b9c2, roughness: 0.7 });
  const scarfMat = makeMat(mats, { map: createScarfKnitTexture(), roughness: 0.86 });
  const stemMat = makeMat(mats, { color: 0x6ba668, roughness: 0.65 });
  const dandelionMat = makeMat(mats, { color: 0xfffdf2, roughness: 0.9 });

  // 站立圆滚滚奶兔身体
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.45, 28, 24), furMat);
  torso.scale.set(0.96, 1.2, 0.94);
  torso.position.set(0, 0.58, 0);
  torso.castShadow = true;
  bodyGroup.add(torso);

  // 粉嫩小肚皮
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.32, 22, 18), pinkBellyMat);
  belly.scale.set(0.88, 1.15, 0.6);
  belly.position.set(0, 0.54, 0.25);
  bodyGroup.add(belly);

  // 两只圆胖兔脚
  for (const side of [-1, 1]) {
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 14), furMat);
    foot.scale.set(0.9, 0.58, 1.45);
    foot.position.set(side * 0.2, 0.1, 0.14);
    foot.castShadow = true;
    bodyGroup.add(foot);
  }

  // 两只抱在胸前的小手 + 手握白色毛绒蒲公英（设定图核心细节！）
  const frontLeftPaw = new THREE.Group();
  frontLeftPaw.position.set(-0.26, 0.68, 0.28);
  const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.2, 10, 14), furMat);
  armL.rotation.z = -0.9;
  armL.rotation.x = 0.45;
  frontLeftPaw.add(armL);
  bodyGroup.add(frontLeftPaw);

  const frontRightPaw = new THREE.Group();
  frontRightPaw.position.set(0.26, 0.68, 0.28);
  const armR = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.2, 10, 14), furMat);
  armR.rotation.z = 0.9;
  armR.rotation.x = 0.45;
  frontRightPaw.add(armR);

  // 蒲公英茎与毛绒花球
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.46, 8), stemMat);
  stem.position.set(0.05, 0.12, 0.14);
  stem.rotation.z = -0.22;
  frontRightPaw.add(stem);
  const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.095, 1), dandelionMat);
  puff.position.set(0.1, 0.35, 0.14);
  frontRightPaw.add(puff);
  bodyGroup.add(frontRightPaw);

  // 脖子上的立体薄荷绿针织围巾 + 飘逸围巾尾
  const scarfWrap = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.095, 16, 32), scarfMat);
  scarfWrap.rotation.x = Math.PI / 2;
  scarfWrap.position.set(0, 0.94, 0.04);
  scarfWrap.castShadow = true;
  bodyGroup.add(scarfWrap);

  const scarfTail1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.05), scarfMat);
  scarfTail1.position.set(-0.34, 0.84, 0.08);
  scarfTail1.rotation.z = -0.58;
  bodyGroup.add(scarfTail1);

  const scarfTail2 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.28, 0.05), scarfMat);
  scarfTail2.position.set(-0.36, 0.72, 0.02);
  scarfTail2.rotation.z = -0.82;
  bodyGroup.add(scarfTail2);

  // 圆滚滚毛球尾
  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, 0.34, -0.44);
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 16), furMat);
  pom.castShadow = true;
  tailGroup.add(pom);
  bodyGroup.add(tailGroup);

  // 圆润兔头
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.24, 0.04);
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.43, 30, 26), furMat);
  head.scale.set(1.06, 0.98, 0.98);
  head.castShadow = true;
  headGroup.add(head);

  // 左耳：高高竖起 + 耳旁小雏菊发夹
  const leftEar = new THREE.Group();
  leftEar.position.set(-0.2, 0.34, -0.02);
  leftEar.rotation.z = 0.26;
  const earLOut = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.44, 12, 16), furMat);
  earLOut.scale.set(0.95, 1, 0.55);
  earLOut.position.y = 0.28;
  earLOut.castShadow = true;
  leftEar.add(earLOut);
  const earLIn = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.34, 10, 14), innerEarMat);
  earLIn.scale.set(0.9, 1, 0.35);
  earLIn.position.set(0, 0.26, 0.042);
  leftEar.add(earLIn);
  headGroup.add(leftEar);

  // 原生小雏菊发夹（严格还原设定图！）
  const nativeDaisy = createDaisy3D(mats, 0.95);
  nativeDaisy.position.set(-0.34, 0.25, 0.24);
  nativeDaisy.rotation.y = -0.35;
  headGroup.add(nativeDaisy);

  // 右耳：软软弯折（Soft floppy ear！）
  const rightEar = new THREE.Group();
  rightEar.position.set(0.2, 0.34, -0.02);
  const earRBase = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.24, 12, 16), furMat);
  earRBase.scale.set(0.95, 1, 0.55);
  earRBase.position.set(0.04, 0.16, 0);
  earRBase.rotation.z = -0.22;
  earRBase.castShadow = true;
  rightEar.add(earRBase);

  const earRTip = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.26, 12, 16), furMat);
  earRTip.scale.set(0.95, 1, 0.52);
  earRTip.position.set(0.24, 0.24, 0.05);
  earRTip.rotation.z = -1.28;
  earRTip.rotation.x = 0.25;
  earRTip.castShadow = true;
  rightEar.add(earRTip);

  const earRTipIn = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.18, 10, 12), innerEarMat);
  earRTipIn.scale.set(0.9, 1, 0.3);
  earRTipIn.position.set(0.24, 0.22, 0.09);
  earRTipIn.rotation.z = -1.28;
  earRTipIn.rotation.x = 0.25;
  rightEar.add(earRTipIn);
  headGroup.add(rightEar);

  // 眼睛 + 粉红大腮红 + 小红鼻 + 微笑嘴
  const leftEye = createGlossyEye(mats, 0.084, 0x2b1d17);
  leftEye.position.set(-0.16, 0.03, 0.375);
  const rightEye = createGlossyEye(mats, 0.084, 0x2b1d17);
  rightEye.position.set(0.16, 0.03, 0.375);
  headGroup.add(leftEye, rightEye);

  const blushL = createBlushCheek(mats, 0xf89ba6);
  blushL.position.set(-0.28, -0.07, 0.33);
  const blushR = createBlushCheek(mats, 0xf89ba6);
  blushR.position.set(0.28, -0.07, 0.33);
  headGroup.add(blushL, blushR);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 12), innerEarMat);
  nose.scale.set(1.25, 0.85, 0.75);
  nose.position.set(0, -0.05, 0.435);
  headGroup.add(nose);

  const smile = createSmileCurve(mats, true);
  smile.position.set(0, -0.105, 0.425);
  headGroup.add(smile);

  const accessoryMountHead = new THREE.Group();
  accessoryMountHead.position.set(0, 0.43, 0.04);
  headGroup.add(accessoryMountHead);

  const accessoryMountEyes = new THREE.Group();
  accessoryMountEyes.position.set(0, 0.03, 0.43);
  headGroup.add(accessoryMountEyes);

  const accessoryMountNeck = new THREE.Group();
  accessoryMountNeck.position.set(0, 0.92, 0.35);
  bodyGroup.add(accessoryMountNeck);

  const haloRing = createAngelHalo(mats);
  haloRing.position.set(0, 2.02, 0);
  root.add(haloRing);

  const starOrbitGroup = createStarOrbit(mats);
  root.add(starOrbitGroup);

  return {
    root,
    bodyGroup,
    headGroup,
    leftEye,
    rightEye,
    leftEar,
    rightEar,
    tailGroup,
    frontLeftPaw,
    frontRightPaw,
    haloRing,
    starOrbitGroup,
    accessoryMountHead,
    accessoryMountNeck,
    accessoryMountEyes,
    allMaterials: mats,
    baseY: 0.02,
  };
}

// =========================================================================
// 4. 奶绿小萌龙（对照设定图：圆肚腹甲、奶油弯曲小龙角、背脊小棘、会扇动的小龙翼、软萌大尾）
// =========================================================================
function buildLittleDragon3D(): Pet3DRig {
  const mats: THREE.MeshStandardMaterial[] = [];
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinMat = makeMat(mats, { map: createDragonSkinTexture(), roughness: 0.72 });
  const bellyMat = makeMat(mats, { map: createDragonBellyTexture(), roughness: 0.78 });
  const hornMat = makeMat(mats, { color: 0xe9dcb9, roughness: 0.62 });
  const wingMembraneMat = makeMat(mats, {
    color: 0xf4edca,
    roughness: 0.6,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
  });
  const spineMat = makeMat(mats, { color: 0x699f62, roughness: 0.68 });
  const clawMat = makeMat(mats, { color: 0xf6eed8, roughness: 0.55 });

  // 圆滚滚 Chubby tummy 龙身
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.5, 28, 24), skinMat);
  torso.scale.set(0.98, 1.15, 0.96);
  torso.position.set(0, 0.62, 0);
  torso.castShadow = true;
  bodyGroup.add(torso);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.4, 24, 20), bellyMat);
  belly.scale.set(0.86, 1.05, 0.65);
  belly.position.set(0, 0.58, 0.28);
  bodyGroup.add(belly);

  // 敦实小龙脚 + 三趾小白爪
  for (const side of [-1, 1]) {
    const legG = new THREE.Group();
    legG.position.set(side * 0.25, 0.16, 0.08);
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 14), skinMat);
    foot.scale.set(0.95, 0.72, 1.35);
    foot.castShadow = true;
    legG.add(foot);
    for (let t = -1; t <= 1; t++) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.09, 10), clawMat);
      claw.rotation.x = Math.PI / 2;
      claw.position.set(t * 0.055, -0.04, 0.21);
      legG.add(claw);
    }
    bodyGroup.add(legG);
  }

  // 两只短萌前爪
  const frontLeftPaw = new THREE.Group();
  frontLeftPaw.position.set(-0.34, 0.72, 0.26);
  const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.2, 10, 14), skinMat);
  armL.rotation.z = -0.68;
  armL.rotation.x = 0.5;
  frontLeftPaw.add(armL);
  bodyGroup.add(frontLeftPaw);

  const frontRightPaw = new THREE.Group();
  frontRightPaw.position.set(0.34, 0.72, 0.26);
  const armR = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.2, 10, 14), skinMat);
  armR.rotation.z = 0.68;
  armR.rotation.x = 0.5;
  frontRightPaw.add(armR);
  bodyGroup.add(frontRightPaw);

  // 粗壮软萌大龙尾 + 背脊小棘（Soft tail）
  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, 0.34, -0.36);
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.08, 0),
    new THREE.Vector3(-0.08, -0.08, -0.34),
    new THREE.Vector3(-0.22, -0.1, -0.68),
    new THREE.Vector3(-0.32, 0.04, -0.88),
  ]);
  const tailTube = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 22, 0.145, 14, false), skinMat);
  tailTube.scale.set(1, 0.92, 1);
  tailTube.castShadow = true;
  tailGroup.add(tailTube);

  const tailTip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 12), skinMat);
  tailTip.position.set(-0.35, 0.09, -0.94);
  tailTip.rotation.x = -1.2;
  tailTip.rotation.z = 0.3;
  tailGroup.add(tailTip);

  // 尾巴上的可爱背脊小棘
  for (let i = 0; i < 4; i++) {
    const pt = tailCurve.getPoint(0.2 + i * 0.22);
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.055 - i * 0.008, 0.11, 10), spineMat);
    spike.position.set(pt.x, pt.y + 0.13, pt.z);
    spike.rotation.x = -0.3;
    tailGroup.add(spike);
  }
  bodyGroup.add(tailGroup);

  // 一对可扑腾扇动的小龙翼（Tiny wings）
  const buildDragonWing = (side: -1 | 1) => {
    const wg = new THREE.Group();
    wg.position.set(side * 0.32, 0.86, -0.22);

    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.quadraticCurveTo(side * 0.28, 0.28, side * 0.56, 0.16);
    wingShape.quadraticCurveTo(side * 0.44, -0.05, side * 0.42, -0.22);
    wingShape.quadraticCurveTo(side * 0.26, -0.12, side * 0.2, -0.25);
    wingShape.quadraticCurveTo(side * 0.1, -0.14, 0, -0.16);
    wingShape.closePath();

    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.025,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 2,
    });
    const wingMesh = new THREE.Mesh(wingGeo, wingMembraneMat);
    wingMesh.castShadow = true;
    wg.add(wingMesh);

    // 翼骨绿边
    const boneCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, 0, 0.015),
      new THREE.Vector3(side * 0.28, 0.26, 0.015),
      new THREE.Vector3(side * 0.56, 0.16, 0.015)
    );
    const bone = new THREE.Mesh(new THREE.TubeGeometry(boneCurve, 12, 0.032, 8, false), skinMat);
    wg.add(bone);

    wg.rotation.y = -side * 0.42;
    return wg;
  };
  const leftWing = buildDragonWing(-1);
  const rightWing = buildDragonWing(1);
  bodyGroup.add(leftWing, rightWing);

  // 头部
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.3, 0.1);
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.46, 30, 26), skinMat);
  head.scale.set(1.04, 0.98, 1.06);
  head.castShadow = true;
  headGroup.add(head);

  // 可爱圆润小龙吻部
  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.25, 22, 18), skinMat);
  snout.scale.set(1.18, 0.82, 0.95);
  snout.position.set(0, -0.09, 0.34);
  headGroup.add(snout);

  // 两个可爱小鼻孔
  const nostrilMat = makeMat(mats, { color: 0x4b7444, roughness: 0.6 });
  for (const side of [-1, 1]) {
    const n = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), nostrilMat);
    n.position.set(side * 0.08, -0.04, 0.555);
    headGroup.add(n);
  }

  // 一对奶油色弯曲小龙角 + 精灵小龙耳 + 头顶小棘
  for (const side of [-1, 1]) {
    const hornCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(side * 0.2, 0.34, 0.02),
      new THREE.Vector3(side * 0.32, 0.52, -0.04),
      new THREE.Vector3(side * 0.26, 0.64, -0.14)
    );
    const horn = new THREE.Mesh(new THREE.TubeGeometry(hornCurve, 14, 0.055, 10, false), hornMat);
    horn.castShadow = true;
    headGroup.add(horn);
    const hornTip = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.1, 10), hornMat);
    hornTip.position.set(side * 0.25, 0.66, -0.16);
    hornTip.rotation.x = -0.5;
    headGroup.add(hornTip);
  }

  const buildDragonEar = (side: -1 | 1) => {
    const eg = new THREE.Group();
    eg.position.set(side * 0.4, 0.14, -0.04);
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 12), skinMat);
    ear.scale.set(0.9, 1, 0.48);
    ear.rotation.z = -side * 1.15;
    ear.position.x = side * 0.1;
    eg.add(ear);
    return eg;
  };
  const leftEar = buildDragonEar(-1);
  const rightEar = buildDragonEar(1);
  headGroup.add(leftEar, rightEar);

  // 头顶中央 2 颗小萌棘
  for (let i = 0; i < 2; i++) {
    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.12, 10), spineMat);
    crest.position.set(0, 0.44 - i * 0.05, 0.05 - i * 0.18);
    crest.rotation.x = -0.25 * i;
    headGroup.add(crest);
  }

  // 圆溜溜大眼 + 粉嫩腮红 + 温柔龙微笑
  const leftEye = createGlossyEye(mats, 0.095, 0x241913);
  leftEye.position.set(-0.19, 0.07, 0.39);
  const rightEye = createGlossyEye(mats, 0.095, 0x241913);
  rightEye.position.set(0.19, 0.07, 0.39);
  headGroup.add(leftEye, rightEye);

  const blushL = createBlushCheek(mats, 0xf698a4);
  blushL.position.set(-0.32, -0.05, 0.34);
  const blushR = createBlushCheek(mats, 0xf698a4);
  blushR.position.set(0.32, -0.05, 0.34);
  headGroup.add(blushL, blushR);

  const smile = createSmileCurve(mats, false, 0x3b5835);
  smile.position.set(0, -0.14, 0.51);
  headGroup.add(smile);

  const accessoryMountHead = new THREE.Group();
  accessoryMountHead.position.set(0, 0.47, 0.06);
  headGroup.add(accessoryMountHead);

  const accessoryMountEyes = new THREE.Group();
  accessoryMountEyes.position.set(0, 0.07, 0.45);
  headGroup.add(accessoryMountEyes);

  const accessoryMountNeck = new THREE.Group();
  accessoryMountNeck.position.set(0, 0.96, 0.36);
  bodyGroup.add(accessoryMountNeck);

  const haloRing = createAngelHalo(mats);
  haloRing.position.set(0, 2.02, 0.06);
  root.add(haloRing);

  const starOrbitGroup = createStarOrbit(mats);
  root.add(starOrbitGroup);

  return {
    root,
    bodyGroup,
    headGroup,
    leftEye,
    rightEye,
    leftEar,
    rightEar,
    tailGroup,
    leftWing,
    rightWing,
    frontLeftPaw,
    frontRightPaw,
    haloRing,
    starOrbitGroup,
    accessoryMountHead,
    accessoryMountNeck,
    accessoryMountEyes,
    allMaterials: mats,
    baseY: 0.02,
  };
}

export function buildPet3DRig(species: PetSpecies): Pet3DRig {
  switch (species) {
    case 'shiba':
      return buildGoldenPuppy3D();
    case 'bunny':
      return buildFloppyBunny3D();
    case 'dragon':
      return buildLittleDragon3D();
    case 'cat':
    default:
      return buildGingerCat3D();
  }
}

// =========================================================================
// 真 · 3D 穿戴配饰（严格按 shiba.glb 真实骨骼与 Mesh 坐标 0 误差校准，不浮空不穿模）
// shiba.glb 实测参考：
// - Bone_Head(0, 0.72, 0.34) 下：
//   - Bone_EarL/R = (±0.20, 0.433, 0.027)
//   - EyeL/R 中心 = (±0.118, 0.2865, 0.331)，眼球前表面 Z ≈ 0.369
//   - MountHead = (0, 0.580, 0.032) -> 相对真实头顶毛发表面偏高约 0.115
//   - MountEyes = (0, 0.290, 0.381) -> 位于双眼中心前表面约 0.012 处
// - MountNeck = (0, 0.570, 0.602) -> 紧邻小柴原装红色丝巾项圈前结 (Y≈0.52, Z≈0.58)
// =========================================================================
export function attachAccessory3D(rig: Pet3DRig, accId: PetAccessoryId): void {
  rig.accessoryMountHead.clear();
  rig.accessoryMountNeck.clear();
  rig.accessoryMountEyes.clear();
  if (accId === 'none') return;

  const mats = rig.allMaterials;

  if (accId === 'crown') {
    const g = new THREE.Group();
    const goldMat = makeMat(mats, {
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.22,
      roughness: 0.24,
      metalness: 0.78,
    });
    const gemRed = makeMat(mats, { color: 0xf43f5e, roughness: 0.15, metalness: 0.2 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.132, 0.085, 22), goldMat);
    base.position.y = 0.042;
    g.add(base);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.115, 10), goldMat);
      tip.position.set(Math.cos(a) * 0.122, 0.125, Math.sin(a) * 0.122);
      g.add(tip);
      const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), goldMat);
      pearl.position.set(Math.cos(a) * 0.122, 0.185, Math.sin(a) * 0.122);
      g.add(pearl);
    }
    const frontGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), gemRed);
    frontGem.position.set(0, 0.052, 0.145);
    g.add(frontGem);
    // 稳稳扣在双耳正中的毛茸茸头顶，微微向前倾贴合颅骨弧度
    g.position.set(0, -0.118, 0.045);
    g.rotation.x = 0.10;
    g.scale.setScalar(0.86);
    rig.accessoryMountHead.add(g);
    return;
  }

  if (accId === 'ribbon') {
    const g = new THREE.Group();
    const bowMat = makeMat(mats, { color: 0xfb7185, roughness: 0.52 });
    const centerMat = makeMat(mats, { color: 0xf43f5e, roughness: 0.45 });
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 12), centerMat);
    knot.scale.set(1.0, 0.9, 0.85);
    g.add(knot);
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.18, 14), bowMat);
      wing.scale.set(1, 1, 0.44);
      wing.rotation.z = side * (Math.PI / 2);
      wing.position.set(side * 0.098, 0.015, 0);
      g.add(wing);
      // 飘带小尾巴
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.11, 0.014), bowMat);
      tail.position.set(side * 0.042, -0.072, -0.008);
      tail.rotation.z = side * 0.28;
      g.add(tail);
    }
    // 俏皮别在左耳根前外侧贴合毛发，不遮挡眼睛也不浮空
    g.position.set(0.155, -0.115, 0.135);
    g.rotation.set(0.12, 0.42, -0.32);
    g.scale.setScalar(0.84);
    rig.accessoryMountHead.add(g);
    return;
  }

  if (accId === 'flower') {
    const daisy = createDaisy3D(mats, 0.98);
    // 精准别在柴犬左耳根前侧毛发处，紧贴头轮廓
    daisy.position.set(0.175, -0.135, 0.145);
    daisy.rotation.set(0.14, 0.48, -0.22);
    rig.accessoryMountHead.add(daisy);
    return;
  }

  if (accId === 'bell') {
    // 小柴模型自带精致红丝巾项圈，此处直接把招财金铃铛挂在红项圈前下结处，彻底消除双项圈穿模！
    const g = new THREE.Group();
    const goldMat = makeMat(mats, {
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.18,
      roughness: 0.2,
      metalness: 0.85,
    });
    const darkSlotMat = makeMat(mats, { color: 0x78350f, roughness: 0.7 });
    const cordMat = makeMat(mats, { color: 0xdc2626, roughness: 0.55 });

    // 扣在原装红项圈上的小金挂环 + 红绳结
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.008, 8, 16), goldMat);
    loop.position.set(0, 0.068, 0);
    g.add(loop);

    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), cordMat);
    knot.position.set(0, 0.088, -0.01);
    g.add(knot);

    // 饱满立体招财金铃铛本体 + 腰线 + 铃口
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.072, 20, 18), goldMat);
    bell.position.set(0, 0, 0);
    g.add(bell);

    const band = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.011, 8, 22), goldMat);
    band.rotation.x = Math.PI / 2;
    g.add(band);

    const slot = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), darkSlotMat);
    slot.position.set(0, -0.058, 0.036);
    slot.scale.set(1.3, 0.65, 0.5);
    g.add(slot);

    // 精准贴合原装红项圈正前方下沿（MountNeck 在 0, 0.57, 0.602）
    g.position.set(0, -0.055, -0.018);
    rig.accessoryMountNeck.add(g);
    return;
  }

  if (accId === 'glasses') {
    const g = new THREE.Group();
    const frameMat = makeMat(mats, { color: 0x1e1b4b, roughness: 0.25, metalness: 0.55 });
    const lensMat = makeMat(mats, {
      color: 0x312e81,
      emissive: 0x4f46e5,
      emissiveIntensity: 0.22,
      roughness: 0.08,
      metalness: 0.85,
    });
    // 严格对齐 shiba.glb 真实双瞳间距 ±0.118，贴脸并带双侧 3D 镜腿延伸到耳边
    for (const side of [-1, 1]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.168, 0.106, 0.024), frameMat);
      frame.position.set(side * 0.118, 0, 0.008);
      g.add(frame);

      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.138, 0.082, 0.028), lensMat);
      lens.position.set(side * 0.118, 0, 0.010);
      g.add(lens);

      // 延伸向耳侧的镜腿
      const temple = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.020, 0.24), frameMat);
      temple.position.set(side * 0.198, 0.022, -0.105);
      temple.rotation.y = side * -0.08;
      g.add(temple);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.022, 0.022), frameMat);
    bridge.position.set(0, 0.018, 0.010);
    g.add(bridge);

    g.position.set(0, -0.004, -0.004);
    rig.accessoryMountEyes.add(g);
  }
}

// =========================================================================
// 3D 盲盒浮岛底座（随暖杏书房 / 春野草地 / 星夜窗台切换风格）
// =========================================================================
export function buildIslandBase3D(roomTheme: PetRoomThemeId): THREE.Group {
  const g = new THREE.Group();
  const hour = new Date().getHours();
  const effective: PetRoomThemeId =
    roomTheme === 'auto'
      ? hour >= 19 || hour < 6
        ? 'starry'
        : hour >= 6 && hour < 12
        ? 'meadow'
        : 'cozy'
      : roomTheme;

  const topColor =
    effective === 'starry' ? 0x3b4275 : effective === 'meadow' ? 0x9bd18b : 0xf2dfc4;
  const sideColor =
    effective === 'starry' ? 0x242952 : effective === 'meadow' ? 0xc49c74 : 0xdcb992;

  const topDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(1.12, 1.16, 0.14, 42),
    new THREE.MeshStandardMaterial({ color: topColor, roughness: 0.88 })
  );
  topDisc.position.y = -0.07;
  topDisc.receiveShadow = true;
  g.add(topDisc);

  const bottomDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(1.14, 0.94, 0.22, 42),
    new THREE.MeshStandardMaterial({ color: sideColor, roughness: 0.85 })
  );
  bottomDisc.position.y = -0.24;
  bottomDisc.receiveShadow = true;
  g.add(bottomDisc);

  // 底座边缘点缀 3D 小草簇与小鹅卵石 / 星光晶石
  const decoColor = effective === 'starry' ? 0x818cf8 : 0x7cb86f;
  const decoMat = new THREE.MeshStandardMaterial({
    color: decoColor,
    roughness: 0.7,
    emissive: effective === 'starry' ? 0x4f46e5 : 0x000000,
    emissiveIntensity: effective === 'starry' ? 0.3 : 0,
  });

  const angles = [0.6, 1.45, 2.55, 3.85, 5.1];
  angles.forEach((a, idx) => {
    const r = 0.86 + (idx % 2) * 0.1;
    const tuft = new THREE.Mesh(
      effective === 'starry'
        ? new THREE.OctahedronGeometry(0.075, 0)
        : new THREE.ConeGeometry(0.055, 0.16, 8),
      decoMat
    );
    tuft.position.set(Math.cos(a) * r, 0.05, Math.sin(a) * r);
    tuft.rotation.z = (idx % 2 === 0 ? 1 : -1) * 0.2;
    g.add(tuft);
  });

  return g;
}
