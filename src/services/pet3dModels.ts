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
  legFL?: THREE.Object3D;
  legFR?: THREE.Object3D;
  legBL?: THREE.Object3D;
  legBR?: THREE.Object3D;
  haloRing: THREE.Object3D;
  starOrbitGroup: THREE.Object3D;
  accessoryMountHead: THREE.Group;
  accessoryMountNeck: THREE.Group;
  accessoryMountEyes: THREE.Group;
  allMaterials: THREE.MeshStandardMaterial[];
  baseY: number;
}

// ===== 程序化高清手绘纹理生成（零外部网络请求，纯离线秒级渲染） =====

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

/**
 * 温暖治愈吉卜力风草地纹理（嫩绿草坪 + 阳光暖斑 + 细腻水彩草绒笔触）
 */
function createMeadowGrassTexture(mode: 'meadow' | 'cozy' | 'starry'): THREE.CanvasTexture {
  return createCanvasTexture((ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const grad = ctx.createRadialGradient(cx, cy, w * 0.06, cx, cy, w * 0.52);
    if (mode === 'starry') {
      // 月光静谧薄荷绿草地（饱满深邃治愈绿）
      grad.addColorStop(0, '#5FA375');
      grad.addColorStop(0.58, '#478A5F');
      grad.addColorStop(1, '#336B49');
    } else if (mode === 'cozy') {
      // 暖阳午后向阳青草坪（丰润吉卜力草绿）
      grad.addColorStop(0, '#96CE5E');
      grad.addColorStop(0.58, '#78B946');
      grad.addColorStop(1, '#5D9B35');
    } else {
      // 春野清新嫩绿草坪
      grad.addColorStop(0, '#8AD85D');
      grad.addColorStop(0.58, '#6BBE45');
      grad.addColorStop(1, '#509D33');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 柔和草坡斑驳光斑（模拟吉卜力手绘水彩质感）
    for (let i = 0; i < 65; i++) {
      const px = Math.random() * w;
      const py = Math.random() * h;
      const r = 16 + Math.random() * 34;
      ctx.fillStyle =
        i % 3 === 0
          ? mode === 'starry'
            ? 'rgba(176, 232, 186, 0.14)'
            : 'rgba(220, 248, 152, 0.22)'
          : mode === 'starry'
          ? 'rgba(35, 78, 56, 0.14)'
          : 'rgba(72, 134, 42, 0.13)';
      ctx.beginPath();
      ctx.ellipse(px, py, r, r * 0.72, Math.random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // 细腻小草笔触绒感
    for (let i = 0; i < 1600; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const len = 4 + Math.random() * 7;
      ctx.strokeStyle =
        Math.random() > 0.48
          ? mode === 'starry'
            ? 'rgba(182, 238, 190, 0.20)'
            : 'rgba(218, 250, 146, 0.28)'
          : mode === 'starry'
          ? 'rgba(32, 72, 52, 0.22)'
          : 'rgba(66, 125, 38, 0.22)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (Math.random() - 0.5) * 3.5, y - len);
      ctx.stroke();
    }
  }, 512, 512);
}

/**
 * 暖陶土/森系泥土岩层侧边纹理（配绿草地形成完整浮岛感）
 */
function createWarmSoilTexture(isStarry: boolean): THREE.CanvasTexture {
  return createCanvasTexture((ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    if (isStarry) {
      grad.addColorStop(0, '#785E4C');
      grad.addColorStop(0.55, '#644C3D');
      grad.addColorStop(1, '#4C392D');
    } else {
      grad.addColorStop(0, '#B58962');
      grad.addColorStop(0.55, '#9C714C');
      grad.addColorStop(1, '#7D5739');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 232, 200, 0.10)' : 'rgba(60, 36, 20, 0.14)';
      ctx.beginPath();
      ctx.ellipse(
        Math.random() * w,
        Math.random() * h,
        8 + Math.random() * 18,
        3 + Math.random() * 6,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  }, 256, 128);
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

function createDaisy3D(registry: THREE.MeshStandardMaterial[], scale = 1): THREE.Group {
  const g = new THREE.Group();
  const petalMat = makeMat(registry, { color: 0xfffdf5, roughness: 0.5 });
  const centerMat = makeMat(registry, { color: 0xfbbf24, roughness: 0.42 });
  const leafMat = makeMat(registry, { color: 0x67b863, roughness: 0.58 });

  const center = new THREE.Mesh(new THREE.SphereGeometry(0.046, 14, 12), centerMat);
  center.scale.set(1, 1, 0.58);
  g.add(center);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const petal = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), petalMat);
    petal.scale.set(1.42, 0.62, 0.36);
    petal.position.set(Math.cos(a) * 0.076, Math.sin(a) * 0.076, -0.006);
    petal.rotation.z = a;
    g.add(petal);
  }

  for (let i = 0; i < 2; i++) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), leafMat);
    leaf.scale.set(1.5, 0.58, 0.28);
    leaf.position.set(i === 0 ? -0.075 : 0.055, -0.085, -0.018);
    leaf.rotation.z = i === 0 ? 0.55 : -0.45;
    g.add(leaf);
  }

  g.scale.setScalar(scale);
  return g;
}

// =========================================================================
// 极端异常时的轻量柴犬程序化兜底模型（正常全部使用 public/pets3d/shiba.glb）
// =========================================================================
export function buildPet3DRig(_species: PetSpecies): Pet3DRig {
  const mats: THREE.MeshStandardMaterial[] = [];
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const furMat = makeMat(mats, { color: 0xd98a47, roughness: 0.78 });
  const creamMat = makeMat(mats, { color: 0xfff5e4, roughness: 0.82 });
  const collarMat = makeMat(mats, { color: 0xc92c25, roughness: 0.55 });
  const darkMat = makeMat(mats, { color: 0x241914, roughness: 0.18 });

  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 20), furMat);
  torso.scale.set(0.95, 0.92, 1.18);
  torso.position.set(0, 0.52, -0.04);
  torso.castShadow = true;
  bodyGroup.add(torso);

  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 16), creamMat);
  chest.position.set(0, 0.52, 0.28);
  bodyGroup.add(chest);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.052, 12, 24), collarMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.62, 0.26);
  bodyGroup.add(collar);

  const makeLeg = (x: number, y: number, z: number) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.10, 0.24, 8, 12), furMat);
    l.position.y = -0.18;
    g.add(l);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), creamMat);
    p.scale.set(1, 0.75, 1.18);
    p.position.set(0, -0.36, 0.04);
    g.add(p);
    return g;
  };
  const legFL = makeLeg(0.21, 0.44, 0.28);
  const legFR = makeLeg(-0.21, 0.44, 0.28);
  const legBL = makeLeg(0.24, 0.34, -0.24);
  const legBR = makeLeg(-0.24, 0.34, -0.24);
  bodyGroup.add(legFL, legFR, legBL, legBR);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.96, 0.32);
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.40, 26, 22), furMat);
  head.scale.set(1.06, 0.96, 0.98);
  head.castShadow = true;
  headGroup.add(head);

  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.20, 18, 14), creamMat);
  muzzle.scale.set(1.15, 0.84, 0.95);
  muzzle.position.set(0, -0.09, 0.30);
  headGroup.add(muzzle);

  const leftEar = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.28, 14), furMat);
  leftEar.position.set(0.22, 0.34, 0.02);
  leftEar.rotation.z = -0.24;
  const rightEar = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.28, 14), furMat);
  rightEar.position.set(-0.22, 0.34, 0.02);
  rightEar.rotation.z = 0.24;
  headGroup.add(leftEar, rightEar);

  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 12), darkMat);
  leftEye.position.set(0.14, 0.04, 0.34);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 12), darkMat);
  rightEye.position.set(-0.14, 0.04, 0.34);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), darkMat);
  nose.position.set(0, -0.04, 0.46);
  headGroup.add(leftEye, rightEye, nose);

  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, 0.56, -0.46);
  const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.28, 8, 12), furMat);
  tail.position.set(0, 0.18, -0.08);
  tail.rotation.x = -0.5;
  tailGroup.add(tail);
  bodyGroup.add(tailGroup);

  const accessoryMountHead = new THREE.Group();
  accessoryMountHead.position.set(0, 0.42, 0.04);
  headGroup.add(accessoryMountHead);

  const accessoryMountEyes = new THREE.Group();
  accessoryMountEyes.position.set(0, 0.04, 0.38);
  headGroup.add(accessoryMountEyes);

  const accessoryMountNeck = new THREE.Group();
  accessoryMountNeck.position.set(0, 0.58, 0.54);
  bodyGroup.add(accessoryMountNeck);

  const haloRing = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.036, 14, 36),
    makeMat(mats, { color: 0xfde047, emissive: 0xfacc15, emissiveIntensity: 0.65, roughness: 0.2, metalness: 0.5 })
  );
  ring.rotation.x = Math.PI / 2;
  haloRing.add(ring);
  haloRing.position.set(0, 1.62, 0.2);
  haloRing.visible = false;
  root.add(haloRing);

  const starOrbitGroup = new THREE.Group();
  starOrbitGroup.visible = false;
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
    legFL,
    legFR,
    legBL,
    legBR,
    haloRing,
    starOrbitGroup,
    accessoryMountHead,
    accessoryMountNeck,
    accessoryMountEyes,
    allMaterials: mats,
    baseY: 0.0,
  };
}

// =========================================================================
// 真 · 3D 穿戴配饰（根据 shiba.glb 真实顶点点云 1mm 级表面实测对齐，零悬空零穿模！）
// shiba.glb 顶点实测基准（Bone_Head 世界位置 = (0, 0.720, 0.340)）：
// - MountHead 世界 = (0, 1.300, 0.372)；真实头顶中线毛发表面 = (0, 1.276, 0.408) -> 相对偏移 (0, -0.026, +0.036)
// - 左耳根前侧毛发坡面 = (0.185, 1.215, 0.540) -> 相对 MountHead 偏移 (+0.185, -0.085, +0.168)
// - MountEyes 世界 = (0, 1.010, 0.721)；眼球前表面 Z≈0.710，鼻梁凸起 Z≈0.854(在 Y=0.977)
//   -> 墨镜镜框放在相对 MountEyes (0, +0.012, +0.052) 处，既稳架眼眶前方又完美避开鼻梁！
// - MountNeck 世界 = (0, 0.570, 0.602)；红项圈最前点 (0, 0.570, 0.582)、下沿 (0, 0.498, 0.517)
//   -> 招财金铃挂在 (0, -0.052, +0.014) 处，完整饱满垂挂于红丝巾项圈正前方！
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
      emissiveIntensity: 0.24,
      roughness: 0.22,
      metalness: 0.8,
    });
    const velvetMat = makeMat(mats, { color: 0xb91c1c, roughness: 0.75 });
    const gemRed = makeMat(mats, { color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 0.2, roughness: 0.14, metalness: 0.25 });

    // 底部金圈 + 红色丝绒内衬（更精致有质感）
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.134, 0.082, 24), goldMat);
    base.position.y = 0.041;
    g.add(base);

    const cushion = new THREE.Mesh(new THREE.SphereGeometry(0.118, 16, 12), velvetMat);
    cushion.scale.set(1, 0.65, 1);
    cushion.position.y = 0.055;
    g.add(cushion);

    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + Math.PI / 10;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.105, 10), goldMat);
      tip.position.set(Math.cos(a) * 0.122, 0.122, Math.sin(a) * 0.122);
      g.add(tip);
      const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), goldMat);
      pearl.position.set(Math.cos(a) * 0.122, 0.178, Math.sin(a) * 0.122);
      g.add(pearl);
    }

    const frontGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), gemRed);
    frontGem.position.set(0, 0.046, 0.144);
    g.add(frontGem);

    // 严丝合缝坐落在双耳正中头顶毛发表面 (0, 1.276, 0.408)
    g.position.set(0, -0.032, 0.036);
    g.rotation.x = 0.08;
    g.scale.setScalar(0.88);
    rig.accessoryMountHead.add(g);
    return;
  }

  if (accId === 'ribbon') {
    const g = new THREE.Group();
    const bowMat = makeMat(mats, { color: 0xfb7185, roughness: 0.48 });
    const centerMat = makeMat(mats, { color: 0xe11d48, roughness: 0.42 });

    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.046, 14, 12), centerMat);
    knot.scale.set(1.05, 0.92, 0.82);
    g.add(knot);

    for (const side of [-1, 1]) {
      // 立体饱满蝴蝶结双翼
      const wing = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), bowMat);
      wing.scale.set(1.28, 0.85, 0.48);
      wing.position.set(side * 0.086, 0.012, 0);
      wing.rotation.z = side * 0.18;
      g.add(wing);

      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.105, 0.014), bowMat);
      tail.position.set(side * 0.038, -0.068, -0.008);
      tail.rotation.z = side * 0.28;
      g.add(tail);
    }

    // 精准平贴在左耳根前侧毛发弧面上，既立体醒目又绝不插进脑袋
    g.position.set(0.168, -0.064, 0.148);
    g.rotation.set(-0.34, 0.36, -0.24);
    g.scale.setScalar(0.92);
    rig.accessoryMountHead.add(g);
    return;
  }

  if (accId === 'flower') {
    const daisy = createDaisy3D(mats, 1.04);
    // 精准平贴在左耳根前额斜坡表面，正侧视角都饱满不悬空！
    daisy.position.set(0.148, -0.060, 0.180);
    daisy.rotation.set(-0.38, 0.30, -0.15);
    rig.accessoryMountHead.add(daisy);
    return;
  }

  if (accId === 'bell') {
    // 挂在原装红项圈正前方下沿，饱满立体绝不陷进脖子
    const g = new THREE.Group();
    const goldMat = makeMat(mats, {
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.2,
      roughness: 0.18,
      metalness: 0.88,
    });
    const darkSlotMat = makeMat(mats, { color: 0x78350f, roughness: 0.72 });
    const cordMat = makeMat(mats, { color: 0xdc2626, roughness: 0.52 });

    // 金色小扣环 + 红绳蝴蝶结
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.009, 8, 16), goldMat);
    loop.position.set(0, 0.082, -0.008);
    g.add(loop);

    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 10), cordMat);
    knot.position.set(0, 0.098, -0.018);
    g.add(knot);

    // 饱满招财金铃铛本体 + 腰带纹 + 下方铃声开口
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.082, 22, 18), goldMat);
    g.add(bell);

    const band = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.012, 10, 24), goldMat);
    band.rotation.x = Math.PI / 2;
    g.add(band);

    const slot = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), darkSlotMat);
    slot.position.set(0, -0.062, 0.048);
    slot.scale.set(1.35, 0.65, 0.55);
    g.add(slot);

    // 紧贴红项圈前方 (0, 0.57, 0.582) 下垂至 (0, 0.515, 0.618)，正面侧视都清晰透亮
    g.position.set(0, -0.056, 0.018);
    rig.accessoryMountNeck.add(g);
    return;
  }

  if (accId === 'glasses') {
    const g = new THREE.Group();
    const frameMat = makeMat(mats, { color: 0x1e1b4b, roughness: 0.24, metalness: 0.58 });
    const rimGoldMat = makeMat(mats, { color: 0xfbbf24, roughness: 0.25, metalness: 0.78 });
    const lensMat = makeMat(mats, {
      color: 0x1e293b,
      emissive: 0x4f46e5,
      emissiveIntensity: 0.28,
      roughness: 0.06,
      metalness: 0.88,
    });

    // 严格对齐 shiba.glb 双瞳间距 ±0.125，略微前推避开凸起鼻梁，酷飒不穿模！
    for (const side of [-1, 1]) {
      // 圆润飞行员复古框 + 炫酷反光镜片
      const outerFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.020, 22), frameMat);
      outerFrame.rotation.x = Math.PI / 2;
      outerFrame.scale.set(1.12, 0.90, 1);
      outerFrame.position.set(side * 0.132, 0, 0);
      g.add(outerFrame);

      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.024, 20), lensMat);
      lens.rotation.x = Math.PI / 2;
      lens.scale.set(1.12, 0.90, 1);
      lens.position.set(side * 0.132, 0, 0.002);
      g.add(lens);

      // 镜片高光斜条
      const shine = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.012, 0.006), rimGoldMat);
      shine.position.set(side * 0.132 - 0.018, 0.024, 0.015);
      shine.rotation.z = 0.65;
      g.add(shine);

      // 向耳后自然延伸的双侧镜腿（沿脸颊外侧微张）
      const temple = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.020, 0.28), frameMat);
      temple.position.set(side * 0.228, 0.024, -0.135);
      temple.rotation.y = side * 0.12;
      g.add(temple);
    }

    // 向上微拱金色鼻梁双桥，优雅跨过毛茸茸鼻梁上方
    const bridgeCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-0.055, 0.022, 0.005),
      new THREE.Vector3(0, 0.046, 0.018),
      new THREE.Vector3(0.055, 0.022, 0.005)
    );
    const bridge = new THREE.Mesh(new THREE.TubeGeometry(bridgeCurve, 12, 0.011, 8, false), rimGoldMat);
    g.add(bridge);

    // 精准架在双眼前方 (MountEyes 世界 Z=0.721 -> 镜片在 Z≈0.775，完美悬浮贴合不吞脸！)
    g.position.set(0, 0.010, 0.054);
    rig.accessoryMountEyes.add(g);
  }
}

// =========================================================================
// 立体治愈系绿草地小山坡浮岛底座（彻底告别塑料蓝紫盘，所有主题都是生动草地！）
// =========================================================================
export function buildIslandBase3D(roomTheme: PetRoomThemeId): THREE.Group {
  const g = new THREE.Group();
  const hour = new Date().getHours();
  const effective: 'meadow' | 'cozy' | 'starry' =
    roomTheme === 'auto'
      ? hour >= 19 || hour < 6
        ? 'starry'
        : hour >= 6 && hour < 12
        ? 'meadow'
        : 'cozy'
      : roomTheme;

  const isStarry = effective === 'starry';
  const grassTex = createMeadowGrassTexture(effective);
  const soilTex = createWarmSoilTexture(isStarry);

  const grassMat = new THREE.MeshStandardMaterial({
    map: grassTex,
    roughness: 0.88,
    metalness: 0.0,
  });

  const soilMat = new THREE.MeshStandardMaterial({
    map: soilTex,
    roughness: 0.92,
    metalness: 0.0,
  });

  // 1. 有机圆润的厚草皮顶盖（严格逆序：从底部中心 → 外垂草唇 → 顶部平坦草坪中心，确保法线100%朝外朝上！）
  const grassProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.001, -0.155),
    new THREE.Vector2(1.08, -0.155),
    new THREE.Vector2(1.16, -0.165),
    new THREE.Vector2(1.22, -0.115),
    new THREE.Vector2(1.19, -0.055),
    new THREE.Vector2(1.06, -0.012),
    new THREE.Vector2(0.84, 0.0),
    new THREE.Vector2(0.001, 0.0),
  ];
  const grassCapGeo = new THREE.LatheGeometry(grassProfile, 52);
  // 为顶盖重新投射平面 XZ UV，使水彩草地笔触均匀铺展无拉伸！
  const posAttr = grassCapGeo.attributes.position;
  const uvArr = new Float32Array(posAttr.count * 2);
  for (let i = 0; i < posAttr.count; i++) {
    const px = posAttr.getX(i);
    const pz = posAttr.getZ(i);
    uvArr[i * 2] = px / 2.5 + 0.5;
    uvArr[i * 2 + 1] = pz / 2.5 + 0.5;
  }
  grassCapGeo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  grassCapGeo.computeVertexNormals();

  const grassCap = new THREE.Mesh(grassCapGeo, grassMat);
  grassCap.receiveShadow = true;
  g.add(grassCap);

  // 2. 下方温暖泥土浮岛底托（同样由底到顶逆序，法线朝外呈现立体厚实暖棕土坡！）
  const soilProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.001, -0.40),
    new THREE.Vector2(0.76, -0.39),
    new THREE.Vector2(0.96, -0.33),
    new THREE.Vector2(1.09, -0.23),
    new THREE.Vector2(1.13, -0.14),
    new THREE.Vector2(0.001, -0.14),
  ];
  const soilGeo = new THREE.LatheGeometry(soilProfile, 44);
  soilGeo.computeVertexNormals();
  const soilMesh = new THREE.Mesh(soilGeo, soilMat);
  soilMesh.receiveShadow = true;
  g.add(soilMesh);

  // 3. 外圈 14 簇立体弯曲 3D 嫩绿草叶丛（加粗增高更具手办茂密感，避开小柴脚下与正前方食盆位）
  const bladeMatLight = new THREE.MeshStandardMaterial({
    color: isStarry ? 0x67b87d : effective === 'cozy' ? 0x86cc4e : 0x72cc4a,
    roughness: 0.72,
  });
  const bladeMatDeep = new THREE.MeshStandardMaterial({
    color: isStarry ? 0x3f8456 : 0x4b9733,
    roughness: 0.78,
  });
  const bladeGeo = new THREE.ConeGeometry(0.032, 0.20, 5);
  bladeGeo.translate(0, 0.10, 0);

  const tuftSpecs: Array<[number, number, number]> = [
    // [角度 rad, 半径, 缩放]（0 = +X, PI/2 = +Z 前方，避开 PI/2 ± 0.42 食盆位）
    [0.15, 0.92, 1.05],
    [0.52, 0.98, 0.88],
    [0.92, 0.88, 0.95],
    [2.22, 0.90, 0.98],
    [2.62, 0.98, 0.86],
    [3.02, 0.92, 1.08],
    [3.48, 0.86, 0.95],
    [3.92, 0.96, 1.12],
    [4.38, 0.88, 0.92],
    [4.82, 0.98, 1.04],
    [5.28, 0.90, 0.90],
    [5.72, 0.96, 1.02],
    [-0.18, 0.78, 0.82],
    [3.28, 0.80, 0.80],
  ];

  tuftSpecs.forEach(([angle, r, sc], idx) => {
    const tuft = new THREE.Group();
    const cx = Math.cos(angle) * r;
    const cz = Math.sin(angle) * r;
    tuft.position.set(cx, -0.015, cz);
    tuft.rotation.y = angle + idx * 0.7;

    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(bladeGeo, b === 1 ? bladeMatLight : bladeMatDeep);
      blade.scale.set(
        sc * (0.85 + b * 0.12),
        sc * (0.72 + (b === 1 ? 0.35 : b * 0.12)),
        sc * 0.65
      );
      blade.position.set((b - 1) * 0.026, 0, (b % 2) * 0.018);
      blade.rotation.z = (b - 1) * 0.32;
      blade.rotation.x = (b === 1 ? -0.12 : 0.18);
      tuft.add(blade);
    }
    g.add(tuft);
  });

  // 4. 点缀 5 朵立体小白雏菊 / 暖黄野花（手办治愈感灵魂！）
  const flowerMats: THREE.MeshStandardMaterial[] = [];
  const flowerSpots: Array<[number, number, number, number]> = [
    [0.34, 0.90, 0.78, 0xfffdf5],
    [2.78, 0.92, 0.82, 0xfffdf5],
    [3.72, 0.88, 0.72, 0xfef08a],
    [5.05, 0.92, 0.76, 0xfffdf5],
    [5.95, 0.84, 0.66, 0xfde68a],
  ];
  const stemMat = new THREE.MeshStandardMaterial({ color: isStarry ? 0x4b9464 : 0x55a63e, roughness: 0.7 });

  flowerSpots.forEach(([a, r, sc, petalCol], i) => {
    const fg = new THREE.Group();
    fg.position.set(Math.cos(a) * r, -0.01, Math.sin(a) * r);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.012, 0.11 * sc, 6), stemMat);
    stem.position.y = 0.05 * sc;
    fg.add(stem);

    const blossom = createDaisy3D(flowerMats, 0.72 * sc);
    // 调整花瓣颜色区分白雏菊和暖黄小野花
    blossom.traverse((c) => {
      const m = c as THREE.Mesh;
      if (m.isMesh && m.material instanceof THREE.MeshStandardMaterial && m.material.color.getHex() === 0xfffdf5) {
        m.material.color.setHex(petalCol);
      }
    });
    blossom.position.y = 0.105 * sc;
    blossom.rotation.x = -Math.PI / 2 + 0.22;
    blossom.rotation.z = i * 1.1;
    fg.add(blossom);

    g.add(fg);
  });

  // 5. 3 颗圆润浅暖灰小鹅卵石（增加地面生态层次）
  const pebbleMat = new THREE.MeshStandardMaterial({
    color: isStarry ? 0x9aa9b8 : 0xd6cfc2,
    roughness: 0.82,
  });
  [
    [0.74, 0.82, 0.068],
    [2.44, 0.84, 0.056],
    [4.56, 0.84, 0.062],
  ].forEach(([a, r, sz], idx) => {
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(sz, 1), pebbleMat);
    stone.scale.set(1.25, 0.56, 0.92);
    stone.position.set(Math.cos(a) * r, 0.008, Math.sin(a) * r);
    stone.rotation.y = idx * 1.4;
    stone.receiveShadow = true;
    g.add(stone);
  });

  // 6. 星夜模式额外添几颗暖黄微光萤火虫浮在草丛上方，绝美治愈！
  if (isStarry) {
    const fireflyMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 1.1,
      roughness: 0.2,
    });
    [
      [0.42, 0.94, 0.24],
      [2.65, 0.92, 0.30],
      [4.10, 0.88, 0.22],
      [5.55, 0.90, 0.28],
    ].forEach(([a, r, y]) => {
      const ff = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), fireflyMat);
      ff.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      g.add(ff);
    });
  }

  return g;
}
