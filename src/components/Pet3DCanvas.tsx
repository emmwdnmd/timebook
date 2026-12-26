import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RotateCcw } from 'lucide-react';
import {
  PetAccessoryId,
  PetMoodState,
  PetRoomThemeId,
  PetSpecies,
} from '../types/ledger';
import {
  attachAccessory3D,
  buildIslandBase3D,
  buildPet3DRig,
  Pet3DRig,
} from '../services/pet3dModels';
import { PetAvatar, PetPoseOverride } from './PetAvatar';

interface Pet3DCanvasProps {
  isActive?: boolean;
  species: PetSpecies;
  mood: PetMoodState;
  poseOverride: PetPoseOverride;
  actionNonce: number;
  accessory: PetAccessoryId;
  roomTheme: PetRoomThemeId;
  level: number;
  stageHeight?: number;
  topRightSlot?: React.ReactNode;
  onTap: () => void;
  onRubPet?: () => void;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
  kind: 'star' | 'heart' | 'crumb' | 'sleep';
}

const SHIBA_GLB_URL = './pets3d/shiba.glb';

const _tmpEuler = new THREE.Euler();
const _tmpQuat = new THREE.Quaternion();

/**
 * 基于骨骼初始四元数安全叠加局部欧拉旋转，绝不破坏 Rest Pose 朝向
 */
function applyBoneDelta(obj: THREE.Object3D | undefined, rx: number, ry: number, rz: number) {
  if (!obj) return;
  const baseQ = obj.userData.baseQuat as THREE.Quaternion | undefined;
  if (baseQ) {
    _tmpEuler.set(rx, ry, rz, 'XYZ');
    _tmpQuat.setFromEuler(_tmpEuler);
    obj.quaternion.copy(baseQ).multiply(_tmpQuat);
  } else {
    obj.rotation.set(
      (obj.userData.baseRotX ?? 0) + rx,
      (obj.userData.baseRotY ?? 0) + ry,
      (obj.userData.baseRotZ ?? 0) + rz
    );
  }
}

function disposeObjectTree(obj: THREE.Object3D) {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        const sm = m as THREE.MeshStandardMaterial;
        if (sm.map) sm.map.dispose();
        m.dispose();
      });
    }
  });
}

/**
 * 构造 3D 立体粉红爱心几何体（摸头抚摸专属特效！）
 */
function createHeartGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0.025);
  s.bezierCurveTo(0, 0.055, -0.048, 0.072, -0.055, 0.032);
  s.bezierCurveTo(-0.062, -0.008, -0.015, -0.038, 0, -0.062);
  s.bezierCurveTo(0.015, -0.038, 0.062, -0.008, 0.055, 0.032);
  s.bezierCurveTo(0.048, 0.072, 0, 0.055, 0, 0.025);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 3,
    curveSegments: 10,
  });
  geo.center();
  return geo;
}

/**
 * 构造 3D 陶瓷小狗食盆 + 香脆狗粮 + 立体小白肉骨头（干饭动画专属道具！）
 */
function buildFoodBowl3D(): { group: THREE.Group; boneGroup: THREE.Group } {
  const group = new THREE.Group();

  // 奶油白陶瓷碗身
  const ceramicMat = new THREE.MeshStandardMaterial({
    color: 0xfff8ee,
    roughness: 0.24,
    metalness: 0.05,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xd93829, // 与小柴红项圈呼应的暖绯红边！
    roughness: 0.3,
    metalness: 0.06,
  });
  const kibbleMat = new THREE.MeshStandardMaterial({
    color: 0x8b4d24,
    roughness: 0.82,
  });
  const boneMat = new THREE.MeshStandardMaterial({
    color: 0xfff6e5,
    roughness: 0.42,
  });

  const outerBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.37, 0.17, 24), ceramicMat);
  outerBowl.position.y = 0.085;
  outerBowl.castShadow = true;
  outerBowl.receiveShadow = true;
  group.add(outerBowl);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.315, 0.028, 12, 28), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.165;
  group.add(rim);

  // 碗内狗粮底堆 + 14 颗立体香脆狗粮粒
  const foodBed = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 20), kibbleMat);
  foodBed.position.y = 0.13;
  group.add(foodBed);

  const kibbleGeo = new THREE.DodecahedronGeometry(0.036, 0);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + (i % 3) * 0.25;
    const rad = i < 5 ? 0.08 : 0.18;
    const kb = new THREE.Mesh(kibbleGeo, kibbleMat);
    kb.position.set(Math.cos(a) * rad, 0.158 + (i % 2) * 0.015, Math.sin(a) * rad);
    kb.scale.set(1.1, 0.72, 0.95);
    kb.rotation.set(i * 0.7, i * 1.1, 0);
    group.add(kb);
  }

  // 居中立一根超萌小白肉骨头（啃食时会晃动变小！）
  const boneGroup = new THREE.Group();
  boneGroup.position.set(0, 0.20, 0);
  boneGroup.rotation.set(0.18, 0.4, 0.12);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.030, 0.22, 12), boneMat);
  shaft.rotation.z = Math.PI / 2;
  boneGroup.add(shaft);

  const knobGeo = new THREE.SphereGeometry(0.042, 12, 10);
  [
    [-0.11, 0.025, 0],
    [-0.11, -0.025, 0],
    [0.11, 0.025, 0],
    [0.11, -0.025, 0],
  ].forEach(([x, y, z]) => {
    const k = new THREE.Mesh(knobGeo, boneMat);
    k.position.set(x, y, z);
    boneGroup.add(k);
  });

  group.add(boneGroup);
  group.position.set(0, 0.0, 0.95);
  group.scale.setScalar(0.0001);
  group.visible = false;
  return { group, boneGroup };
}

/**
 * 构造 3D 弹跳亮黄网球（逗球玩耍专属道具！）
 */
function buildToyBall3D(): THREE.Group {
  const g = new THREE.Group();
  const ballMat = new THREE.MeshStandardMaterial({
    color: 0xd9f932,
    emissive: 0x84cc16,
    emissiveIntensity: 0.18,
    roughness: 0.52,
  });
  const seamMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.4,
  });
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.145, 20, 16), ballMat);
  sphere.castShadow = true;
  g.add(sphere);

  const seam1 = new THREE.Mesh(new THREE.TorusGeometry(0.144, 0.011, 8, 28), seamMat);
  seam1.rotation.y = Math.PI / 4;
  g.add(seam1);
  const seam2 = new THREE.Mesh(new THREE.TorusGeometry(0.144, 0.011, 8, 28), seamMat);
  seam2.rotation.x = Math.PI / 2;
  seam2.rotation.y = -Math.PI / 4;
  g.add(seam2);

  g.visible = false;
  return g;
}

/**
 * 将 Blender 导出的带柔性骨骼柴犬 GLB 装配为标准可动画 Pet3DRig
 */
function wrapShibaGltfAsRig(gltfScene: THREE.Group): Pet3DRig {
  const root = new THREE.Group();
  root.add(gltfScene);

  // 自动缩放到手办展示黄金高度并让四只脚掌精准贴地 y=0
  gltfScene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(gltfScene);
  const size = new THREE.Vector3();
  box.getSize(size);

  const targetHeight = 1.44;
  const scaleFactor = size.y > 0.01 ? targetHeight / size.y : 1.0;
  gltfScene.scale.setScalar(scaleFactor);
  gltfScene.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(gltfScene);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);
  gltfScene.position.set(-scaledCenter.x, -scaledBox.min.y, -scaledCenter.z);

  const allMaterials: THREE.MeshStandardMaterial[] = [];
  gltfScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      // 蒙皮网格关闭视锥体错误裁剪，防止跳高/转圈时闪烁
      if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
        mesh.frustumCulled = false;
      }
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        const sm = m as THREE.MeshStandardMaterial;
        if (sm && sm.isMeshStandardMaterial) {
          sm.roughness = Math.min(0.72, Math.max(0.55, sm.roughness));
          sm.envMapIntensity = 0.62;
          allMaterials.push(sm);
        }
      });
    }
  });

  const findByPrefix = (names: string[]): THREE.Object3D | undefined => {
    for (const prefix of names) {
      let found: THREE.Object3D | undefined;
      gltfScene.traverse((o) => {
        if (!found && (o.name === prefix || o.name.startsWith(prefix + '.'))) {
          found = o;
        }
      });
      if (found) return found;
    }
    return undefined;
  };

  const bodyGroup = (findByPrefix(['Bone_Root', 'Body', 'ShibaRig']) as THREE.Group) || gltfScene;
  const headGroup = (findByPrefix(['Bone_Head', 'Head']) as THREE.Group) || new THREE.Group();
  const leftEye = findByPrefix(['EyeL']) || new THREE.Group();
  const rightEye = findByPrefix(['EyeR']) || new THREE.Group();
  const leftEar = findByPrefix(['Bone_EarL', 'EarL']);
  const rightEar = findByPrefix(['Bone_EarR', 'EarR']);
  const tailGroup = findByPrefix(['Bone_Tail', 'Tail']);
  const legFL = findByPrefix(['Bone_LegFL', 'LegFL']);
  const legFR = findByPrefix(['Bone_LegFR', 'LegFR']);
  const legBL = findByPrefix(['Bone_LegBL', 'LegBL']);
  const legBR = findByPrefix(['Bone_LegBR', 'LegBR']);

  const mountHeadAnchor = findByPrefix(['MountHead']);
  const mountEyesAnchor = findByPrefix(['MountEyes']);
  const mountNeckAnchor = findByPrefix(['MountNeck']);

  const accessoryMountHead = new THREE.Group();
  if (mountHeadAnchor) {
    mountHeadAnchor.add(accessoryMountHead);
  } else {
    accessoryMountHead.position.set(0, 1.32, 0.35);
    headGroup.add(accessoryMountHead);
  }

  const accessoryMountEyes = new THREE.Group();
  if (mountEyesAnchor) {
    mountEyesAnchor.add(accessoryMountEyes);
  } else {
    accessoryMountEyes.position.set(0, 0.98, 0.74);
    headGroup.add(accessoryMountEyes);
  }

  const accessoryMountNeck = new THREE.Group();
  if (mountNeckAnchor) {
    mountNeckAnchor.add(accessoryMountNeck);
  } else {
    accessoryMountNeck.position.set(0, 0.58, 0.60);
    bodyGroup.add(accessoryMountNeck);
  }

  // 3D 金色天使光环（嗝屁态显示）
  const haloRing = new THREE.Group();
  const haloMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xfacc15,
    emissiveIntensity: 0.65,
    roughness: 0.22,
    metalness: 0.55,
  });
  const torus = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.036, 14, 36), haloMat);
  torus.rotation.x = Math.PI / 2;
  haloRing.add(torus);
  haloRing.position.set(0, targetHeight + 0.18, 0.2);
  haloRing.visible = false;
  root.add(haloRing);

  // Lv.10+ 招财神兽旋转星环
  const starOrbitGroup = new THREE.Group();
  const starMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.55,
    roughness: 0.25,
    metalness: 0.45,
  });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.062, 0), starMat);
    star.position.set(Math.cos(a) * 0.98, 0.72 + (i % 2) * 0.16, Math.sin(a) * 0.98);
    starOrbitGroup.add(star);
  }
  starOrbitGroup.visible = false;
  root.add(starOrbitGroup);

  // 备份所有可控骨骼的初始局部四元数与欧拉角
  const storeBasePose = (o?: THREE.Object3D) => {
    if (o) {
      o.userData.baseQuat = o.quaternion.clone();
      o.userData.baseRotX = o.rotation.x;
      o.userData.baseRotY = o.rotation.y;
      o.userData.baseRotZ = o.rotation.z;
    }
  };
  storeBasePose(headGroup);
  storeBasePose(leftEar);
  storeBasePose(rightEar);
  storeBasePose(tailGroup);
  storeBasePose(legFL);
  storeBasePose(legFR);
  storeBasePose(legBL);
  storeBasePose(legBR);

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
    allMaterials,
    baseY: 0.0,
  };
}

export const Pet3DCanvas: React.FC<Pet3DCanvasProps> = ({
  isActive = true,
  species,
  mood,
  poseOverride,
  actionNonce,
  accessory,
  roomTheme,
  level,
  stageHeight = 224,
  topRightSlot,
  onTap,
  onRubPet,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;
  const resumeLoopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (isActive) {
      resumeLoopRef.current?.();
    }
  }, [isActive]);

  const stateRef = useRef({ mood, poseOverride, level, onTap, onRubPet });
  stateRef.current = { mood, poseOverride, level, onTap, onRubPet };

  const rigRef = useRef<Pet3DRig | null>(null);
  const islandRef = useRef<THREE.Group | null>(null);
  const stageGroupRef = useRef<THREE.Group | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const foodBowlRef = useRef<{ group: THREE.Group; boneGroup: THREE.Group } | null>(null);
  const toyBallRef = useRef<THREE.Group | null>(null);
  const particlesRef = useRef<BurstParticle[]>([]);
  const heartGeoRef = useRef<THREE.ExtrudeGeometry | null>(null);
  const starGeoRef = useRef<THREE.OctahedronGeometry | null>(null);
  const bubbleGeoRef = useRef<THREE.SphereGeometry | null>(null);
  const loadSeqRef = useRef(0);

  const orbitRef = useRef({
    yaw: 0.22,
    pitch: 0.11,
    targetYaw: 0.22,
    targetPitch: 0.11,
    dragging: false,
    rubbing: false,
    downAt: 0,
    lastX: 0,
    lastY: 0,
    movedDist: 0,
    rubHeartCooldown: 0,
    longPressTimer: 0 as number,
  });

  const actionAnimRef = useRef({
    kind: 'none' as 'none' | 'pet' | 'play' | 'feed',
    elapsed: 0,
    duration: 2.2,
    nextFxAt: 0,
  });

  const spawnParticles = (
    kind: 'star' | 'heart' | 'crumb' | 'sleep',
    count: number,
    origin = new THREE.Vector3(0, 1.15, 0.2)
  ) => {
    const stage = stageGroupRef.current;
    if (!stage) return;

    if (!heartGeoRef.current) heartGeoRef.current = createHeartGeometry();
    if (!starGeoRef.current) starGeoRef.current = new THREE.OctahedronGeometry(0.056, 0);
    if (!bubbleGeoRef.current) bubbleGeoRef.current = new THREE.SphereGeometry(0.068, 14, 12);

    for (let i = 0; i < count; i++) {
      let geo: THREE.BufferGeometry;
      let mat: THREE.MeshStandardMaterial;

      if (kind === 'heart') {
        geo = heartGeoRef.current;
        mat = new THREE.MeshStandardMaterial({
          color: i % 2 === 0 ? 0xfb7185 : 0xf43f5e,
          emissive: 0xfb7185,
          emissiveIntensity: 0.35,
          roughness: 0.25,
          transparent: true,
          opacity: 1,
        });
      } else if (kind === 'crumb') {
        geo = starGeoRef.current;
        mat = new THREE.MeshStandardMaterial({
          color: i % 2 === 0 ? 0xfbbf24 : 0xd97706,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.35,
          roughness: 0.4,
          transparent: true,
          opacity: 1,
        });
      } else if (kind === 'sleep') {
        geo = bubbleGeoRef.current;
        mat = new THREE.MeshStandardMaterial({
          color: i % 2 === 0 ? 0xbae6fd : 0xfef08a,
          emissive: 0x93c5fd,
          emissiveIntensity: 0.45,
          roughness: 0.15,
          transparent: true,
          opacity: 0.85,
        });
      } else {
        geo = starGeoRef.current;
        const palette = [0xfacc15, 0xfb7185, 0x38bdf8, 0x4ade80];
        const col = palette[i % palette.length];
        mat = new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.42,
          roughness: 0.22,
          transparent: true,
          opacity: 1,
        });
      }

      const mesh = new THREE.Mesh(geo, mat);
      const angle = (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.6;
      const spread = kind === 'sleep' ? 0.08 : 0.26;
      mesh.position.set(
        origin.x + Math.cos(angle) * spread,
        origin.y + Math.random() * 0.18,
        origin.z + Math.sin(angle) * spread
      );

      let vel: THREE.Vector3;
      let maxLife: number;
      if (kind === 'heart') {
        vel = new THREE.Vector3(
          Math.cos(angle) * (0.28 + Math.random() * 0.25),
          0.95 + Math.random() * 0.45,
          Math.sin(angle) * (0.28 + Math.random() * 0.25)
        );
        maxLife = 1.05 + Math.random() * 0.35;
      } else if (kind === 'sleep') {
        vel = new THREE.Vector3(0.08 + Math.random() * 0.12, 0.58 + Math.random() * 0.22, 0.05);
        maxLife = 1.45;
      } else if (kind === 'crumb') {
        vel = new THREE.Vector3(
          (Math.random() - 0.5) * 0.85,
          0.95 + Math.random() * 0.55,
          (Math.random() - 0.5) * 0.85
        );
        maxLife = 0.72 + Math.random() * 0.25;
      } else {
        const spd = 0.65 + Math.random() * 0.55;
        vel = new THREE.Vector3(Math.cos(angle) * spd, 1.35 + Math.random() * 0.65, Math.sin(angle) * spd);
        maxLife = 0.95 + Math.random() * 0.35;
      }

      stage.add(mesh);
      particlesRef.current.push({
        mesh,
        vel,
        rotVel: new THREE.Vector3(
          kind === 'heart' ? 0.5 : 3.5,
          kind === 'heart' ? 2.4 : 4.2,
          kind === 'heart' ? 0.6 : 2.0
        ),
        life: 0,
        maxLife,
        kind,
      });
    }
  };

  // 响应外部按钮触发：摸头(pet) / 干饭(feed) / 逗球(play)
  useEffect(() => {
    if (actionNonce <= 0) return;
    if (poseOverride === 'pet') {
      actionAnimRef.current = { kind: 'pet', elapsed: 0, duration: 2.25, nextFxAt: 0.05 };
      spawnParticles('heart', 6, new THREE.Vector3(0, 1.35, 0.35));
    } else if (poseOverride === 'feed') {
      actionAnimRef.current = { kind: 'feed', elapsed: 0, duration: 2.85, nextFxAt: 0.35 };
      // 自动把视角轻微回正到能看清食盆的绝佳角度！
      orbitRef.current.targetYaw = 0.28;
      orbitRef.current.targetPitch = 0.16;
    } else if (poseOverride === 'play') {
      actionAnimRef.current = { kind: 'play', elapsed: 0, duration: 2.35, nextFxAt: 0.15 };
      spawnParticles('star', 10, new THREE.Vector3(0, 1.15, 0.25));
    }
  }, [actionNonce, poseOverride]);

  // 初始化 WebGL 工作室渲染器 + 柔光环境 + 3D 交互道具
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = Math.max(240, container.clientWidth);
    const height = stageHeight;
    // 兼顾高分屏锐度与安卓 WebView GPU 流畅度，封顶 1.75x 降低 ~30% 像素填充压力
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    container.innerHTML = '';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = `${height}px`;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;

    const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 30);
    camera.position.set(0, 1.38, 4.55);
    camera.lookAt(0, 0.68, 0);

    // 工作室三点暖棚柔光
    const hemiLight = new THREE.HemisphereLight(0xfff9f0, 0xd8cfc2, 0.98);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff6e8, 1.38);
    keyLight.position.set(2.8, 4.6, 3.6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 512;
    keyLight.shadow.mapSize.height = 512;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 14;
    keyLight.shadow.camera.left = -2.2;
    keyLight.shadow.camera.right = 2.2;
    keyLight.shadow.camera.top = 2.4;
    keyLight.shadow.camera.bottom = -1.6;
    keyLight.shadow.bias = -0.0008;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xffe8cc, 0.68);
    rimLight.position.set(-3.0, 2.5, -2.8);
    scene.add(rimLight);

    const stageGroup = new THREE.Group();
    stageGroupRef.current = stageGroup;
    scene.add(stageGroup);

    // 装配 3D 食盆与弹跳网球道具到浮岛舞台
    const bowl = buildFoodBowl3D();
    foodBowlRef.current = bowl;
    stageGroup.add(bowl.group);

    const ball = buildToyBall3D();
    toyBallRef.current = ball;
    stageGroup.add(ball);

    const onResize = () => {
      if (!container) return;
      const w = Math.max(240, container.clientWidth);
      camera.aspect = w / height;
      camera.updateProjectionMatrix();
      renderer.setSize(w, height);
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsedTotal = 0;
    let nextBlinkAt = 2.2;
    let blinkTimer = -1;
    let blinkDoublePending = false;
    let nextEarTwitchAt = 3.6;
    let earTwitchTimer = -1;
    let earTwitchSide = 1;
    let nextPawWaveAt = 4.4;
    let pawWaveTimer = -1;
    let pawWaveSide = 1;
    let nextSleepBubbleAt = 0.6;

    // 全骨骼平滑阻尼当前状态（消除动作切换硬跳变，赋予头/耳/尾/四肢真实软萌惯性跟动）
    const curPose = {
      rootX: 0,
      rootY: 0,
      rootZ: 0,
      rootRotX: 0,
      rootRotY: 0,
      rootRotZ: 0,
      scaleX: 1,
      scaleY: 1,
      scaleZ: 1,
      headRx: 0,
      headRy: 0,
      headRz: 0,
      earLRx: 0,
      earLRz: 0,
      earRRx: 0,
      earRRz: 0,
      tailRx: 0,
      tailRz: 0,
      legFLRx: 0,
      legFLRz: 0,
      legFRRx: 0,
      legFRRz: 0,
      legBLRx: 0,
      legBLRz: 0,
      legBRRx: 0,
      legBRRz: 0,
      eyeScaleY: 1,
    };

    const damp = (curr: number, target: number, lambda: number, dtSec: number) =>
      curr + (target - curr) * (1 - Math.exp(-lambda * dtSec));

    const smoothstep = (edge0: number, edge1: number, x: number) => {
      const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(0.0001, edge1 - edge0)));
      return t * t * (3 - 2 * t);
    };

    const animate = (now: number) => {
      if (!isActiveRef.current) {
        rafId = 0;
        return;
      }
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsedTotal += dt;

      const orb = orbitRef.current;
      orb.yaw += (orb.targetYaw - orb.yaw) * Math.min(1, dt * 11);
      orb.pitch += (orb.targetPitch - orb.pitch) * Math.min(1, dt * 11);
      const gentleIdleYaw = orb.dragging || orb.rubbing ? 0 : Math.sin(elapsedTotal * 0.45) * 0.07;
      stageGroup.rotation.y = orb.yaw + gentleIdleYaw;
      stageGroup.rotation.x = orb.pitch;

      const rig = rigRef.current;
      const st = stateRef.current;
      const bowlObj = foodBowlRef.current;
      const ballObj = toyBallRef.current;

      if (rig) {
        const isDead = st.mood === 'dead';
        const isWeak = st.mood === 'weak';
        const isHungry = st.mood === 'hungry';
        const isSleeping = !isDead && !isWeak && st.poseOverride === 'sleep';
        const isRubbing = !isDead && !isWeak && orb.rubbing;

        rig.haloRing.visible = isDead;
        if (isDead) rig.haloRing.rotation.y += dt * 1.4;

        rig.starOrbitGroup.visible = !isDead && st.level >= 10;
        if (rig.starOrbitGroup.visible) rig.starOrbitGroup.rotation.y += dt * 0.85;

        const act = actionAnimRef.current;
        if (act.kind !== 'none' && (isDead || isSleeping)) {
          act.kind = 'none';
        }

        // 本帧动画目标参数（后续统一经指数阻尼平滑过渡，告别机械硬切！）
        let rootY = rig.baseY;
        let rootX = 0;
        let rootZ = 0;
        let rootRotY = 0;
        let rootRotX = 0;
        let rootRotZ = 0;
        let scaleX = 1;
        let scaleY = 1;
        let scaleZ = 1;

        let headRx = 0; // + 低头, - 抬头
        let headRy = 0; // 左右转头
        let headRz = 0; // 歪头杀
        let earLRx = 0; // 飞机耳向后折
        let earLRz = 0; // - 向外压低飞机耳
        let earRRx = 0;
        let earRRz = 0; // + 向外压低飞机耳
        let tailRx = 0;
        let tailRz = 0; // 左右摇尾巴
        // 四肢目标旋转（前腿 -rx = 抬起向前挥爪/踩奶；后爪 rx/rz = 蹬踏与舒展）
        let legFLRx = 0;
        let legFLRz = 0;
        let legFRRx = 0;
        let legFRRz = 0;
        let legBLRx = 0;
        let legBLRz = 0;
        let legBRRx = 0;
        let legBRRz = 0;
        let eyeScaleY = 1;

        // 默认隐藏道具（对应动作开启时显示）
        let showBowl = false;
        let showBall = false;

        // 长按轻揉连续冒 3D 爱心
        if (isRubbing) {
          orb.rubHeartCooldown -= dt;
          if (orb.rubHeartCooldown <= 0) {
            orb.rubHeartCooldown = 0.28;
            spawnParticles('heart', 2, new THREE.Vector3(0, 1.38, 0.35));
          }
        }

        if (isDead) {
          rootY = rig.baseY + 0.22 + Math.sin(elapsedTotal * 1.8) * 0.06;
          scaleY = 0.96;
          headRx = 0.22;
          headRz = 0.12;
          earLRz = -0.32;
          earRRz = 0.32;
          // 漂浮失重时四只小短腿自然微垂轻摆
          legFLRx = 0.16 + Math.sin(elapsedTotal * 1.8) * 0.08;
          legFRRx = 0.16 + Math.sin(elapsedTotal * 1.8 + 0.7) * 0.08;
          legBLRx = 0.14 + Math.cos(elapsedTotal * 1.6) * 0.06;
          legBRRx = 0.14 + Math.cos(elapsedTotal * 1.6 + 0.6) * 0.06;
          eyeScaleY = 0.15;
        } else if (isWeak) {
          rootY = rig.baseY - 0.015;
          rootX = Math.sin(elapsedTotal * 18) * 0.008;
          scaleX = 1.03;
          scaleY = 0.93;
          scaleZ = 1.03;
          headRx = 0.26;
          headRz = Math.sin(elapsedTotal * 1.5) * 0.06;
          earLRx = -0.18;
          earRRx = -0.18;
          earLRz = -0.34;
          earRRz = 0.34;
          tailRz = Math.sin(elapsedTotal * 1.2) * 0.06;
          // 虚弱趴伏：两只前爪软绵绵向前外撇颤抖
          legFLRx = -0.22;
          legFRRx = -0.22;
          legFLRz = 0.16;
          legFRRz = -0.16;
          eyeScaleY = 0.20;
        } else if (isSleeping) {
          // 🌙 哄睡打盹态：舒缓压低重心、均匀深呼吸、柔和合眼、前爪向前乖巧舒展垫着下巴
          const sleepBreath = Math.sin(elapsedTotal * 1.35);
          scaleX = 1.035 + sleepBreath * 0.016;
          scaleY = 0.92 + sleepBreath * 0.022;
          scaleZ = 1.035 + sleepBreath * 0.016;
          headRx = 0.24 + sleepBreath * 0.025;
          headRz = 0.09 + Math.sin(elapsedTotal * 0.6) * 0.02;
          earLRx = -0.16;
          earRRx = -0.16;
          earLRz = -0.22;
          earRRz = 0.22;
          tailRz = Math.sin(elapsedTotal * 0.8) * 0.04;
          legFLRx = -0.28 + sleepBreath * 0.03;
          legFRRx = -0.28 + sleepBreath * 0.03;
          legFLRz = 0.09;
          legFRRz = -0.09;
          legBLRz = 0.08;
          legBRRz = -0.08;
          eyeScaleY = 0.12;

          nextSleepBubbleAt -= dt;
          if (nextSleepBubbleAt <= 0) {
            nextSleepBubbleAt = 1.05;
            spawnParticles('sleep', 1, new THREE.Vector3(0.18, 1.25, 0.55));
          }
        } else if (isRubbing || act.kind === 'pet') {
          // ✋ 温柔抚摸/摸摸头：仰头蹭手心 + 飞机耳 + 弯弯笑眼 + 开心左右前爪交替抬起踩奶挥爪！
          if (act.kind === 'pet') {
            act.elapsed += dt;
            if (act.elapsed >= act.nextFxAt && act.elapsed < act.duration - 0.35) {
              act.nextFxAt += 0.38;
              spawnParticles('heart', 2, new THREE.Vector3(0, 1.38, 0.35));
            }
            if (act.elapsed >= act.duration) act.kind = 'none';
          }
          const t = isRubbing ? elapsedTotal : act.elapsed;
          const env = isRubbing
            ? 1
            : smoothstep(0, 0.24, t) * (1 - smoothstep(act.duration - 0.36, act.duration, t));
          const rubWave = Math.sin(t * 4.4);
          const gentleSquish = Math.sin(t * 5.2) * 0.024 * env;
          scaleX = 1 + gentleSquish;
          scaleY = 1 - gentleSquish * 1.15;
          scaleZ = 1 + gentleSquish * 0.6;
          rootRotZ = rubWave * 0.035 * env;
          headRx = (-0.11 + Math.sin(t * 3.1) * 0.04) * env;
          headRy = rubWave * 0.14 * env;
          headRz = rubWave * 0.20 * env;
          // 招牌超乖飞机耳：同时向外压低 + 微微向后贴平
          earLRx = -0.28 * env;
          earRRx = -0.28 * env;
          earLRz = (-0.46 + Math.sin(t * 5.6) * 0.045) * env;
          earRRz = (0.46 - Math.sin(t * 5.6) * 0.045) * env;
          tailRx = 0.12 * env;
          tailRz = Math.sin(t * 13.5) * 0.50 * env;
          // 左右小前爪交替萌萌抬起踩奶挥手，后爪轻晃！
          const knead = Math.sin(t * 6.4);
          legFLRx = (-0.28 - Math.max(0, knead) * 0.38) * env;
          legFRRx = (-0.28 - Math.max(0, -knead) * 0.38) * env;
          legFLRz = (0.08 + Math.max(0, knead) * 0.10) * env;
          legFRRz = (-0.08 - Math.max(0, -knead) * 0.10) * env;
          legBLRx = Math.sin(t * 6.4) * 0.10 * env;
          legBRRx = -Math.sin(t * 6.4) * 0.10 * env;
          eyeScaleY = 1 - 0.78 * env;
        } else if (act.kind === 'feed') {
          // 🦴 干饭动画：自然弯腰凑近食盆 + 前爪扒稳食盆交替小踏步 → 吃完满足轻跳四肢腾空欢呼
          act.elapsed += dt;
          const t = act.elapsed;
          const dur = act.duration;
          showBowl = true;

          if (bowlObj) {
            let bScale = 1;
            if (t < 0.28) {
              const p = t / 0.28;
              bScale = Math.sin(p * Math.PI * 0.62) * 1.06;
            } else if (t > dur - 0.38) {
              bScale = Math.max(0.001, (dur - t) / 0.38);
            }
            bowlObj.group.scale.setScalar(bScale);
          }

          if (t < 2.2) {
            const eatT = Math.max(0, t - 0.16);
            const dip = smoothstep(0, 0.28, eatT);
            const bitePhase = (eatT % 0.72) / 0.72;
            const biteDip = bitePhase < 0.48
              ? Math.sin((bitePhase / 0.48) * Math.PI) * 0.14
              : -0.05 + Math.sin(((bitePhase - 0.48) / 0.52) * Math.PI * 2) * 0.045;
            rootZ = 0.11 * dip;
            rootRotX = 0.12 * dip;
            headRx = 0.36 * dip + biteDip;
            headRy = Math.sin(eatT * 3.4) * 0.06;
            headRz = Math.sin(eatT * 4.2) * 0.065;
            earLRx = -0.10 * dip;
            earRRx = -0.10 * dip;
            earLRz = -0.16 * dip + biteDip * 0.28;
            earRRz = 0.16 * dip - biteDip * 0.28;
            tailRz = Math.sin(eatT * 14.0) * 0.54;
            scaleY = 1 + biteDip * 0.14;
            // 干饭时小前爪欢快小碎步轻踏，撑稳碗边
            legFLRx = (-0.18 - Math.max(0, Math.sin(eatT * 8.2)) * 0.22) * dip;
            legFRRx = (-0.18 - Math.max(0, -Math.sin(eatT * 8.2)) * 0.22) * dip;
            legFLRz = 0.10 * dip;
            legFRRz = -0.10 * dip;
            eyeScaleY = 0.34;

            if (bowlObj) {
              const shrink = Math.max(0.18, 1 - eatT * 0.40);
              bowlObj.boneGroup.scale.setScalar(shrink);
              bowlObj.boneGroup.rotation.z = 0.12 + Math.sin(eatT * 11.0) * 0.18;
            }
            if (t >= act.nextFxAt) {
              act.nextFxAt += 0.30;
              spawnParticles('crumb', 3, new THREE.Vector3(0, 0.32, 0.85));
            }
          } else {
            // 吃完满足抬头轻跳欢呼：前爪高举、后爪蹬伸！
            const p = Math.min(1, (t - 2.2) / (dur - 2.2));
            const jumpArc = Math.sin(p * Math.PI);
            rootY = rig.baseY + jumpArc * 0.22;
            headRx = -0.16 * jumpArc;
            headRz = Math.sin(p * Math.PI * 2) * 0.10;
            tailRz = Math.sin(t * 15.0) * 0.48;
            legFLRx = -0.58 * jumpArc;
            legFRRx = -0.58 * jumpArc;
            legBLRx = 0.30 * jumpArc;
            legBRRx = 0.30 * jumpArc;
            eyeScaleY = 0.28;
            if (p < 0.2 && t >= act.nextFxAt) {
              act.nextFxAt = dur + 1;
              spawnParticles('heart', 5, new THREE.Vector3(0, 1.35, 0.3));
            }
          }
          if (t >= dur) act.kind = 'none';
        } else if (act.kind === 'play') {
          // 🎾 逗球玩耍：前倾蓄力 → 跃起双前爪高举扑抓空中网球 + 后腿蹬伸 → Q弹落地缓冲！
          act.elapsed += dt;
          const t = act.elapsed;
          const dur = act.duration;
          const p = Math.min(1, t / dur);
          showBall = true;

          let ballX = 0;
          let ballY = 0.4;
          let ballZ = 0.8;
          if (ballObj) {
            const orbitA = t * 3.8 - 0.6;
            const bounce = Math.abs(Math.sin(t * 5.4));
            const rDist = 0.88 * Math.sin(Math.min(1, p * 1.1) * Math.PI * 0.88);
            ballX = Math.cos(orbitA) * rDist;
            ballY = 0.16 + bounce * 0.88;
            ballZ = 0.38 + Math.sin(orbitA) * rDist * 0.72;
            ballObj.position.set(ballX, ballY, ballZ);
            ballObj.rotation.x += dt * 7.5;
            ballObj.rotation.z += dt * 5.8;
            const fadeScale = p > 0.84 ? Math.max(0.01, (1 - p) / 0.16) : Math.min(1, p * 7);
            ballObj.scale.setScalar(fadeScale);
          }

          const lookBallYaw = Math.max(-0.42, Math.min(0.42, Math.atan2(ballX, Math.max(0.45, ballZ)) * 0.85));
          const lookBallPitch = Math.max(-0.34, Math.min(0.18, -(ballY - 0.65) * 0.38));

          if (p < 0.24) {
            // 阶段 1：前倾轻蹲蓄力盯球，前爪微伏
            const cp = smoothstep(0, 0.24, p);
            scaleY = 1 - 0.08 * cp;
            scaleX = 1 + 0.04 * cp;
            scaleZ = 1 + 0.04 * cp;
            rootRotX = 0.08 * cp;
            headRy = lookBallYaw;
            headRx = lookBallPitch;
            legFLRx = -0.20 * cp;
            legFRRx = -0.20 * cp;
            legBLRx = -0.15 * cp;
            legBRRx = -0.15 * cp;
          } else if (p < 0.72) {
            // 阶段 2：两段轻快跃起扑球，前爪奋力高举交替抓球，后腿后蹬！
            const jp = (p - 0.24) / 0.48;
            const hop = Math.sin(jp * Math.PI * 2);
            const absHop = Math.abs(hop);
            rootY = rig.baseY + absHop * 0.32;
            rootZ = Math.sin(jp * Math.PI) * 0.16;
            rootRotY = lookBallYaw * 0.55;
            rootRotZ = -lookBallYaw * 0.16;
            const stretch = 1 + absHop * 0.065;
            scaleY = stretch;
            scaleX = 1 / Math.sqrt(stretch);
            scaleZ = 1 / Math.sqrt(stretch);
            headRy = lookBallYaw * 0.75;
            headRx = lookBallPitch - 0.08;
            headRz = -lookBallYaw * 0.22;
            const pawReach = Math.sin(t * 11.5);
            legFLRx = -0.62 * absHop - Math.max(0, pawReach) * 0.26;
            legFRRx = -0.62 * absHop - Math.max(0, -pawReach) * 0.26;
            legFLRz = 0.14 * absHop;
            legFRRz = -0.14 * absHop;
            legBLRx = 0.32 * absHop;
            legBRRx = 0.32 * absHop;
          } else {
            // 阶段 3：落地 Q 弹缓冲 + 开心摇尾小踏步
            const lp = (p - 0.72) / 0.28;
            const settle = Math.sin(lp * Math.PI) * (1 - lp * 0.5);
            scaleY = 1 - settle * 0.075;
            scaleX = 1 + settle * 0.04;
            scaleZ = 1 + settle * 0.04;
            headRz = Math.sin(lp * Math.PI * 2) * 0.14 * (1 - lp);
            headRy = lookBallYaw * (1 - lp);
            legFLRx = -0.18 * settle;
            legFRRx = -0.18 * settle;
          }
          earLRz = -0.14 + Math.sin(t * 11.0) * 0.10;
          earRRz = 0.14 - Math.sin(t * 11.0) * 0.10;
          tailRx = 0.14;
          tailRz = Math.sin(t * 16.5) * 0.56;
          if (t >= act.nextFxAt && p < 0.74) {
            act.nextFxAt += 0.44;
            spawnParticles('star', 4, new THREE.Vector3(0, 1.25, 0.2));
          }
          if (t >= dur) act.kind = 'none';
        } else {
          // ✨ 日常灵动待机：柔和有机呼吸 + 好奇歪头 + 单耳轻抖 + 偶尔主动抬起一只小前爪向主人招招手！
          const breath = Math.sin(elapsedTotal * (isHungry ? 1.85 : 2.35));
          scaleY = 1 + breath * 0.020;
          scaleX = 1 - breath * 0.008;
          scaleZ = 1 - breath * 0.008;

          const lookAtUserYaw = Math.max(-0.24, Math.min(0.24, -orb.yaw * 0.34));
          headRx = isHungry
            ? 0.16 + Math.sin(elapsedTotal * 2.4) * 0.055
            : Math.sin(elapsedTotal * 0.95) * 0.042;
          headRy = lookAtUserYaw + Math.sin(elapsedTotal * 0.62) * 0.095;
          headRz = Math.sin(elapsedTotal * 0.52) * 0.095;

          // 随机单侧俏皮抬前爪挥挥手 / 小踏步（让待机态的四肢也真正活起来！）
          if (!isHungry && elapsedTotal >= nextPawWaveAt && pawWaveTimer < 0) {
            pawWaveTimer = 0;
            pawWaveSide = Math.random() > 0.5 ? 1 : -1;
            nextPawWaveAt = elapsedTotal + 4.5 + Math.random() * 4.5;
          }
          if (pawWaveTimer >= 0) {
            pawWaveTimer += dt;
            const waveDur = 1.25;
            if (pawWaveTimer >= waveDur) {
              pawWaveTimer = -1;
            } else {
              const wp = pawWaveTimer / waveDur;
              const liftEnv = smoothstep(0, 0.22, wp) * (1 - smoothstep(0.76, 1.0, wp));
              const waveOsc = Math.sin(wp * Math.PI * 4) * 0.16;
              if (pawWaveSide > 0) {
                legFLRx = (-0.52 + waveOsc) * liftEnv;
                legFLRz = (0.14 + waveOsc * 0.5) * liftEnv;
                headRz += 0.09 * liftEnv;
              } else {
                legFRRx = (-0.52 + waveOsc) * liftEnv;
                legFRRz = (-0.14 - waveOsc * 0.5) * liftEnv;
                headRz -= 0.09 * liftEnv;
              }
            }
          }
          // 轻微呼吸脚步微动 + 后爪轻摆
          legBLRx = breath * 0.025;
          legBRRx = breath * 0.025;

          // 随机单侧俏皮抖耳朵
          if (elapsedTotal >= nextEarTwitchAt && earTwitchTimer < 0) {
            earTwitchTimer = 0;
            earTwitchSide = Math.random() > 0.5 ? 1 : -1;
            nextEarTwitchAt = elapsedTotal + 3.2 + Math.random() * 4.2;
          }
          if (earTwitchTimer >= 0) {
            earTwitchTimer += dt;
            if (earTwitchTimer >= 0.30) {
              earTwitchTimer = -1;
            } else {
              const tw = Math.sin((earTwitchTimer / 0.30) * Math.PI) * 0.24;
              if (earTwitchSide > 0) earLRz -= tw;
              else earRRz += tw;
            }
          }
          if (isHungry) {
            earLRz -= 0.16;
            earRRz += 0.16;
          }

          // 非机械复合波惬意摇尾
          tailRz =
            (Math.sin(elapsedTotal * (isHungry ? 2.2 : 4.6)) * 0.78 +
              Math.sin(elapsedTotal * (isHungry ? 1.1 : 2.3) + 0.8) * 0.22) *
            (isHungry ? 0.15 : 0.30);

          // 真实眨眼（含 25% 概率俏皮双连眨）
          if (elapsedTotal >= nextBlinkAt && blinkTimer < 0) {
            blinkTimer = 0;
            blinkDoublePending = Math.random() < 0.25;
            nextBlinkAt = elapsedTotal + 2.5 + Math.random() * 3.0;
          }
          if (blinkTimer >= 0) {
            blinkTimer += dt;
            const bp = blinkTimer / 0.13;
            if (bp >= 1) {
              if (blinkDoublePending) {
                blinkDoublePending = false;
                blinkTimer = -0.07; // 短暂停顿后再眨一次
              } else {
                blinkTimer = -1;
              }
              eyeScaleY = 1;
            } else if (bp > 0) {
              eyeScaleY = 1 - Math.sin(bp * Math.PI) * 0.88;
            }
          }
        }

        // 分层指数阻尼插值：身体稳重(11)、头部敏捷(13)、耳尾柔和滞后(9.5 -> 真实软萌跟动感！)
        curPose.rootX = damp(curPose.rootX, rootX, 12, dt);
        curPose.rootY = damp(curPose.rootY, rootY, 13, dt);
        curPose.rootZ = damp(curPose.rootZ, rootZ, 11, dt);
        curPose.rootRotX = damp(curPose.rootRotX, rootRotX, 11, dt);
        curPose.rootRotY = damp(curPose.rootRotY, rootRotY, 12, dt);
        curPose.rootRotZ = damp(curPose.rootRotZ, rootRotZ, 11, dt);
        curPose.scaleX = damp(curPose.scaleX, scaleX, 13, dt);
        curPose.scaleY = damp(curPose.scaleY, scaleY, 13, dt);
        curPose.scaleZ = damp(curPose.scaleZ, scaleZ, 13, dt);

        curPose.headRx = damp(curPose.headRx, headRx, 12, dt);
        curPose.headRy = damp(curPose.headRy, headRy, 12, dt);
        curPose.headRz = damp(curPose.headRz, headRz, 11, dt);

        curPose.earLRx = damp(curPose.earLRx, earLRx, 9.5, dt);
        curPose.earLRz = damp(curPose.earLRz, earLRz, 10.5, dt);
        curPose.earRRx = damp(curPose.earRRx, earRRx, 9.5, dt);
        curPose.earRRz = damp(curPose.earRRz, earRRz, 10.5, dt);

        curPose.tailRx = damp(curPose.tailRx, tailRx, 9.5, dt);
        curPose.tailRz = damp(curPose.tailRz, tailRz, 14, dt);
        curPose.legFLRx = damp(curPose.legFLRx, legFLRx, 13, dt);
        curPose.legFLRz = damp(curPose.legFLRz, legFLRz, 12, dt);
        curPose.legFRRx = damp(curPose.legFRRx, legFRRx, 13, dt);
        curPose.legFRRz = damp(curPose.legFRRz, legFRRz, 12, dt);
        curPose.legBLRx = damp(curPose.legBLRx, legBLRx, 11, dt);
        curPose.legBLRz = damp(curPose.legBLRz, legBLRz, 11, dt);
        curPose.legBRRx = damp(curPose.legBRRx, legBRRx, 11, dt);
        curPose.legBRRz = damp(curPose.legBRRz, legBRRz, 11, dt);
        curPose.eyeScaleY = damp(curPose.eyeScaleY, eyeScaleY, 24, dt);

        // 应用全部骨骼与身体变换
        rig.root.position.set(curPose.rootX, curPose.rootY, curPose.rootZ);
        rig.root.rotation.set(curPose.rootRotX, curPose.rootRotY, curPose.rootRotZ);
        rig.root.scale.set(curPose.scaleX, curPose.scaleY, curPose.scaleZ);

        applyBoneDelta(rig.headGroup, curPose.headRx, curPose.headRy, curPose.headRz);
        applyBoneDelta(rig.leftEar, curPose.earLRx, 0, curPose.earLRz);
        applyBoneDelta(rig.rightEar, curPose.earRRx, 0, curPose.earRRz);
        applyBoneDelta(rig.tailGroup, curPose.tailRx, 0, curPose.tailRz);
        applyBoneDelta(rig.legFL, curPose.legFLRx, 0, curPose.legFLRz);
        applyBoneDelta(rig.legFR, curPose.legFRRx, 0, curPose.legFRRz);
        applyBoneDelta(rig.legBL, curPose.legBLRx, 0, curPose.legBLRz);
        applyBoneDelta(rig.legBR, curPose.legBRRx, 0, curPose.legBRRz);

        rig.leftEye.scale.y = curPose.eyeScaleY;
        rig.rightEye.scale.y = curPose.eyeScaleY;

        if (bowlObj) bowlObj.group.visible = showBowl;
        if (ballObj) ballObj.visible = showBall;
      }

      // 更新 3D 粒子（立体爱心 / 金星 / 美味粮渣 / 睡眠泡）
      const plist = particlesRef.current;
      for (let i = plist.length - 1; i >= 0; i--) {
        const pt = plist[i];
        pt.life += dt;
        pt.mesh.position.addScaledVector(pt.vel, dt);
        if (pt.kind === 'crumb' || pt.kind === 'star') {
          pt.vel.y -= 1.8 * dt;
        } else if (pt.kind === 'heart') {
          pt.vel.y -= 0.18 * dt;
        }
        pt.mesh.rotation.x += pt.rotVel.x * dt;
        pt.mesh.rotation.y += pt.rotVel.y * dt;
        pt.mesh.rotation.z += pt.rotVel.z * dt;
        const remain = Math.max(0, 1 - pt.life / pt.maxLife);
        (pt.mesh.material as THREE.MeshStandardMaterial).opacity = remain;
        const s = pt.kind === 'heart' ? 0.65 + Math.sin(remain * Math.PI) * 0.55 : 0.45 + remain * 0.65;
        pt.mesh.scale.setScalar(s);
        if (pt.life >= pt.maxLife) {
          stageGroup.remove(pt.mesh);
          (pt.mesh.material as THREE.Material).dispose();
          plist.splice(i, 1);
        }
      }

      renderer.render(scene, camera);
    };

    resumeLoopRef.current = () => {
      onResize();
      if (isActiveRef.current && document.visibilityState !== 'hidden' && rafId === 0) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(animate);
      }
    };

    const onDocVis = () => {
      if (document.visibilityState === 'hidden') {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (isActiveRef.current && rafId === 0) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(animate);
      }
    };
    document.addEventListener('visibilitychange', onDocVis);

    if (isActiveRef.current && document.visibilityState !== 'hidden') {
      rafId = window.requestAnimationFrame(animate);
    }

    return () => {
      resumeLoopRef.current = null;
      document.removeEventListener('visibilitychange', onDocVis);
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      if (orbitRef.current.longPressTimer) window.clearTimeout(orbitRef.current.longPressTimer);
      particlesRef.current.forEach((pt) => {
        stageGroup.remove(pt.mesh);
        (pt.mesh.material as THREE.Material).dispose();
      });
      particlesRef.current = [];
      heartGeoRef.current?.dispose();
      starGeoRef.current?.dispose();
      bubbleGeoRef.current?.dispose();
      disposeObjectTree(scene);
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
      sceneRef.current = null;
      stageGroupRef.current = null;
      rigRef.current = null;
      islandRef.current = null;
      foodBowlRef.current = null;
      toyBallRef.current = null;
    };
  }, []);

  // 加载精调柔性骨骼版元气小柴 GLB（极端异常回退程序化模型）
  useEffect(() => {
    const stageGroup = stageGroupRef.current;
    if (!stageGroup) return;

    const seq = ++loadSeqRef.current;
    const loader = new GLTFLoader();

    const mountRig = (rig: Pet3DRig) => {
      if (seq !== loadSeqRef.current || !stageGroupRef.current) {
        disposeObjectTree(rig.root);
        return;
      }
      if (rigRef.current) {
        stageGroupRef.current.remove(rigRef.current.root);
        disposeObjectTree(rigRef.current.root);
        rigRef.current = null;
      }
      attachAccessory3D(rig, accessory);
      const isDead = stateRef.current.mood === 'dead';
      rig.allMaterials.forEach((m) => {
        m.transparent = isDead;
        m.opacity = isDead ? 0.72 : 1.0;
        m.needsUpdate = true;
      });
      rigRef.current = rig;
      stageGroupRef.current.add(rig.root);
    };

    loader.load(
      SHIBA_GLB_URL,
      (gltf) => {
        const rig = wrapShibaGltfAsRig(gltf.scene);
        mountRig(rig);
      },
      undefined,
      () => {
        const fallback = buildPet3DRig('shiba');
        mountRig(fallback);
      }
    );
  }, [species]);

  // 热插拔 3D 配饰
  useEffect(() => {
    if (rigRef.current) {
      attachAccessory3D(rigRef.current, accessory);
    }
  }, [accessory]);

  // 嗝屁/恢复半透明切换
  useEffect(() => {
    const rig = rigRef.current;
    if (!rig) return;
    const isDead = mood === 'dead';
    rig.allMaterials.forEach((m) => {
      m.transparent = isDead;
      m.opacity = isDead ? 0.72 : 1.0;
      m.needsUpdate = true;
    });
  }, [mood]);

  // 热切换 3D 浮岛底座主题
  useEffect(() => {
    const stageGroup = stageGroupRef.current;
    if (!stageGroup) return;
    if (islandRef.current) {
      stageGroup.remove(islandRef.current);
      disposeObjectTree(islandRef.current);
    }
    const island = buildIslandBase3D(roomTheme);
    islandRef.current = island;
    stageGroup.add(island);
  }, [roomTheme]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const orb = orbitRef.current;
    orb.dragging = true;
    orb.rubbing = false;
    orb.downAt = performance.now();
    orb.lastX = e.clientX;
    orb.lastY = e.clientY;
    orb.movedDist = 0;

    if (orb.longPressTimer) window.clearTimeout(orb.longPressTimer);
    // 长按不拖拽超过 360ms 自动进入「连续抚摸撸狗模式」
    orb.longPressTimer = window.setTimeout(() => {
      if (orb.dragging && orb.movedDist < 16) {
        orb.rubbing = true;
        orb.rubHeartCooldown = 0;
        stateRef.current.onRubPet?.();
      }
    }, 360);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const orb = orbitRef.current;
    if (!orb.dragging) return;
    const dx = e.clientX - orb.lastX;
    const dy = e.clientY - orb.lastY;
    orb.lastX = e.clientX;
    orb.lastY = e.clientY;
    orb.movedDist += Math.hypot(dx, dy);

    if (orb.rubbing) {
      // 持续抚摸模式下轻揉手指只微微晃视角，不打断撸狗沉浸感！
      orb.targetYaw += dx * 0.0025;
      return;
    }

    if (orb.movedDist > 16 && orb.longPressTimer) {
      window.clearTimeout(orb.longPressTimer);
      orb.longPressTimer = 0;
    }

    orb.targetYaw += dx * 0.0125;
    orb.targetPitch = Math.max(-0.20, Math.min(0.55, orb.targetPitch + dy * 0.0065));
  };

  const handlePointerUp = () => {
    const orb = orbitRef.current;
    if (orb.longPressTimer) {
      window.clearTimeout(orb.longPressTimer);
      orb.longPressTimer = 0;
    }
    if (!orb.dragging) return;
    const wasRubbing = orb.rubbing;
    orb.dragging = false;
    orb.rubbing = false;
    if (!wasRubbing && orb.movedDist < 10) {
      stateRef.current.onTap();
    }
  };

  const handleResetView = (e: React.MouseEvent) => {
    e.stopPropagation();
    orbitRef.current.targetYaw = 0.22;
    orbitRef.current.targetPitch = 0.11;
  };

  if (webglFailed) {
    return (
      <div className="flex items-center justify-center py-2">
        <PetAvatar
          species="shiba"
          mood={mood}
          poseOverride={poseOverride}
          accessory={accessory}
          level={level}
          size={188}
          onTap={onTap}
        />
      </div>
    );
  }

  return (
    <div className="relative w-full select-none" style={{ height: stageHeight }}>
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="w-full h-full cursor-grab active:cursor-grabbing"
      />

      {topRightSlot && (
        <div
          className="absolute right-1.5 top-1 z-10"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {topRightSlot}
        </div>
      )}

      <div
        className="absolute left-1.5 bottom-1 px-2 py-0.5 rounded-full text-[9.5px] font-medium pointer-events-none"
        style={{
          background: 'color-mix(in srgb, var(--bg-card-solid) 82%, transparent)',
          color: 'var(--text-muted)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        轻点/长按揉头 · 360° 拖动
      </div>

      <button
        type="button"
        onClick={handleResetView}
        className="absolute right-1.5 bottom-1 px-2 py-0.5 rounded-full text-[9.5px] font-semibold flex items-center gap-1 cursor-pointer"
        style={{
          background: 'color-mix(in srgb, var(--bg-card-solid) 86%, transparent)',
          color: 'var(--text-secondary)',
          border: '1px solid var(--border-subtle)',
        }}
        title="复位 3D 视角"
      >
        <RotateCcw size={10} />
        复位
      </button>
    </div>
  );
};
