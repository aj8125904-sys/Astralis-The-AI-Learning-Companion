import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { computeStepSplitZones, type BinarySearchStep } from '../lib/binarySearch';

export type CameraPreset = 'cinematic' | 'midpoint' | 'topdown';

interface BinarySearch3DCanvasProps {
  array: readonly number[];
  steps: readonly BinarySearchStep[];
  step: BinarySearchStep;
  cameraPreset: CameraPreset;
  isPlaying?: boolean;
  reducedMotion?: boolean;
  onSelectMonolith?: (index: number) => void;
}

const _camTargetPos = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _orbPoint = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createSkyDomeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#040A1E');
    grad.addColorStop(0.32, '#08173A');
    grad.addColorStop(0.56, '#12316B');
    grad.addColorStop(0.72, '#22549C');
    grad.addColorStop(0.84, '#133267');
    grad.addColorStop(1.0, '#050F29');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // Subtle crisp pixel-art cloud bands along the nocturnal horizon
    ctx.fillStyle = 'rgba(130, 186, 255, 0.14)';
    const bands = [
      [26, 152, 92, 6],
      [60, 146, 54, 6],
      [182, 158, 118, 7],
      [216, 151, 64, 7],
      [352, 149, 108, 6],
      [388, 143, 52, 6],
      [110, 174, 78, 5],
      [310, 172, 84, 5],
    ];
    for (const [bx, by, bw, bh] of bands) {
      ctx.fillRect(bx, by, bw, bh);
    }

    // Soft golden-lime horizon aura
    const aura = ctx.createRadialGradient(256, 164, 10, 256, 164, 130);
    aura.addColorStop(0, 'rgba(168, 226, 124, 0.2)');
    aura.addColorStop(0.55, 'rgba(91, 164, 245, 0.12)');
    aura.addColorStop(1, 'rgba(8, 24, 61, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 80, 512, 140);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createValuePlaqueTexture(
  value: number,
  index: number,
  state: 'active' | 'mid' | 'found' | 'eliminated',
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const bg =
      state === 'found'
        ? '#123A24'
        : state === 'mid'
          ? '#163D85'
          : state === 'eliminated'
            ? '#1A1128'
            : '#0F2659';
    const border =
      state === 'found'
        ? '#A8E27C'
        : state === 'mid'
          ? '#7BC2FF'
          : state === 'eliminated'
            ? '#6D2E46'
            : '#3862AE';
    const ink =
      state === 'found'
        ? '#A8E27C'
        : state === 'eliminated'
          ? '#6E5A78'
          : '#F5F3E7';

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = border;
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 236, 236);

    ctx.fillStyle = border;
    ctx.fillRect(22, 22, 212, 10);

    ctx.fillStyle = ink;
    ctx.font = 'bold 96px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(value), 128, 128);

    ctx.fillStyle = state === 'eliminated' ? '#3B4E76' : '#A7B6D6';
    ctx.font = '600 30px "JetBrains Mono", monospace';
    ctx.fillText(`IDX [${index}]`, 128, 212);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    grad.addColorStop(0, 'rgba(3, 9, 24, 0.76)');
    grad.addColorStop(0.6, 'rgba(3, 9, 24, 0.28)');
    grad.addColorStop(1, 'rgba(3, 9, 24, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createBeaconLabelTexture(
  text: string,
  colorHex: string,
  maxAnisotropy: number,
  width = 256,
  height = 96,
  fontSize = 44
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#071535';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, width - 8, height - 8);
    ctx.fillStyle = colorHex;
    ctx.font = `bold ${fontSize}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, width / 2, height / 2 + 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function disposeGroup(group: THREE.Group, preserveTex?: THREE.Texture) {
  while (group.children.length > 0) {
    const child = group.children[0];
    child.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if ('map' in m && m.map && m.map !== preserveTex) {
            (m.map as THREE.Texture).dispose();
          }
          m.dispose();
        });
      }
    });
    group.remove(child);
  }
}

// Sculpted floating Yugaantar-inspired sanctuary island with pagoda spire & cherry blossom tree
function buildSanctuarySkyIsland(scale = 1, withPavilion = false): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x223868,
    roughness: 0.85,
    metalness: 0.1,
  });
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0x76c868,
    roughness: 0.72,
    metalness: 0.05,
  });
  const creamMat = new THREE.MeshStandardMaterial({
    color: 0xebe6d2,
    roughness: 0.55,
    metalness: 0.12,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x1a448e,
    roughness: 0.42,
    metalness: 0.35,
  });

  const topDeck = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.42, 2.8), grassMat);
  topDeck.position.y = 0.2;
  const rockTier1 = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.9, 2.3), stoneMat);
  rockTier1.position.y = -0.45;
  const rockTip = new THREE.Mesh(new THREE.ConeGeometry(1.35, 1.85, 4), stoneMat);
  rockTip.rotation.y = Math.PI / 4;
  rockTip.rotation.x = Math.PI;
  rockTip.position.y = -1.75;
  group.add(topDeck, rockTier1, rockTip);

  if (withPavilion) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.25, 1.4), stoneMat);
    base.position.set(-0.35, 0.52, 0);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.15, 1.05), creamMat);
    body.position.set(-0.35, 1.2, 0);
    const roofLower = new THREE.Mesh(new THREE.ConeGeometry(1.28, 0.55, 4), roofMat);
    roofLower.rotation.y = Math.PI / 4;
    roofLower.position.set(-0.35, 2.02, 0);
    const lantern = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.36, 0.32),
      new THREE.MeshStandardMaterial({
        color: 0xa8e27c,
        emissive: 0xa8e27c,
        emissiveIntensity: 1.1,
      })
    );
    lantern.position.set(-0.35, 2.42, 0);
    group.add(base, body, roofLower, lantern);
  }

  // Stylized voxel blossom tree
  const trunk = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.85, 0.24),
    new THREE.MeshStandardMaterial({ color: 0x5c3e32, roughness: 0.9 })
  );
  trunk.position.set(0.85, 0.82, -0.2);
  const foliageA = new THREE.Mesh(
    new THREE.BoxGeometry(1.05, 0.65, 1.05),
    new THREE.MeshStandardMaterial({ color: 0xf4b6c8, roughness: 0.65 })
  );
  foliageA.position.set(0.85, 1.45, -0.2);
  const foliageB = new THREE.Mesh(
    new THREE.BoxGeometry(0.65, 0.45, 0.65),
    new THREE.MeshStandardMaterial({ color: 0xffd5e1, roughness: 0.6 })
  );
  foliageB.position.set(0.85, 1.92, -0.2);
  group.add(trunk, foliageA, foliageB);

  group.scale.setScalar(scale);
  return group;
}

// Architectural distant horizon archway silhouette (pure Yugaantar sanctuary vibe)
function buildHorizonSanctuaryArch(): THREE.Group {
  const group = new THREE.Group();
  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0x132b5e,
    roughness: 0.72,
    metalness: 0.2,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x3b6bc0,
    emissive: 0x1c488f,
    emissiveIntensity: 0.45,
    roughness: 0.4,
    metalness: 0.5,
  });

  const leftCol = new THREE.Mesh(new THREE.BoxGeometry(1.1, 7.6, 1.1), pillarMat);
  leftCol.position.set(-10.5, 1.8, -11.5);
  const rightCol = new THREE.Mesh(new THREE.BoxGeometry(1.1, 7.6, 1.1), pillarMat);
  rightCol.position.set(10.5, 1.8, -11.5);

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(23.5, 0.75, 1.35), pillarMat);
  lintel.position.set(0, 5.8, -11.5);
  const crestBar = new THREE.Mesh(new THREE.BoxGeometry(24.8, 0.22, 1.5), trimMat);
  crestBar.position.set(0, 6.32, -11.5);

  const leftLantern = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.42, 0),
    new THREE.MeshStandardMaterial({
      color: 0xa8e27c,
      emissive: 0xa8e27c,
      emissiveIntensity: 1.25,
      roughness: 0.2,
    })
  );
  leftLantern.position.set(-10.5, 7.1, -11.5);
  const rightLantern = leftLantern.clone();
  rightLantern.position.set(10.5, 7.1, -11.5);

  group.add(leftCol, rightCol, lintel, crestBar, leftLantern, rightLantern);
  return group;
}

// Floating Celestial Astrolabe Crystal (replaces robot/drone with pure architectural geometry)
function buildCelestialMidAstrolabe(): THREE.Group {
  const group = new THREE.Group();

  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xe9d89c,
    roughness: 0.22,
    metalness: 0.88,
    clearcoat: 0.5,
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0xa8e27c,
    emissive: 0x73c948,
    emissiveIntensity: 1.35,
    roughness: 0.16,
    metalness: 0.25,
  });

  // Central faceted diamond prism
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), crystalMat);
  crystal.scale.set(0.85, 1.4, 0.85);
  group.add(crystal);

  // Twin tilted golden celestial meridian rings
  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.045, 10, 32), goldMat);
  outerRing.name = 'outerAstrolabeRing';
  outerRing.rotation.x = Math.PI / 3;
  group.add(outerRing);

  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.035, 10, 28), goldMat);
  innerRing.name = 'innerAstrolabeRing';
  innerRing.rotation.y = Math.PI / 3;
  group.add(innerRing);

  // Soft downward starlight shaft focusing onto the active midpoint pillar
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.62, 3.4, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xa8e27c,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  shaft.position.y = -2.0;
  shaft.name = 'starlightShaft';
  group.add(shaft);

  return group;
}

// 3D Vertical Pointer Arrow hovering cleanly above LOW, MID, or HIGH monoliths
function buildVerticalPointerArrow(
  label: string,
  colorHex: string,
  maxAnisotropy: number
): THREE.Group {
  const group = new THREE.Group();
  const accent = new THREE.Color(colorHex);
  const arrowMat = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 0.9,
    roughness: 0.25,
    metalness: 0.35,
  });

  const head = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.48, 8), arrowMat);
  head.rotation.x = Math.PI;
  head.position.y = 0.24;

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.56, 8), arrowMat);
  shaft.position.y = 0.76;

  const tex = createBeaconLabelTexture(label, colorHex, maxAnisotropy, 256, 96, 48);
  const plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(1.12, 0.42),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
  );
  plaque.position.set(0, 1.32, 0);

  group.add(head, shaft, plaque);
  return group;
}

function buildBoundaryGatePylon(label: string, colorHex: string, maxAnisotropy: number): THREE.Group {
  const group = new THREE.Group();
  const accentColor = new THREE.Color(colorHex);

  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.18, 0.76),
    new THREE.MeshStandardMaterial({ color: 0x0b1f4b, roughness: 0.74, metalness: 0.25 })
  );
  plinth.position.y = 0.09;

  const column = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.11, 0.9, 6),
    new THREE.MeshStandardMaterial({ color: 0x2c4f92, roughness: 0.32, metalness: 0.75 })
  );
  column.position.y = 0.58;

  const gem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.2, 0),
    new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: 1.15,
      roughness: 0.2,
    })
  );
  gem.position.y = 1.22;

  const signTex = createBeaconLabelTexture(label, colorHex, maxAnisotropy);
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(0.98, 0.37),
    new THREE.MeshBasicMaterial({ map: signTex })
  );
  sign.position.set(0, 0.64, 0.4);

  group.add(plinth, column, gem, sign);
  return group;
}

interface MonolithRecord {
  index: number;
  value: number;
  height: number;
  group: THREE.Group;
  towerMesh: THREE.Mesh;
  crownMesh: THREE.Mesh;
  ribLeft: THREE.Mesh;
  ribRight: THREE.Mesh;
  plaqueMesh: THREE.Mesh;
  lastVisualState: string;
}

export function BinarySearch3DCanvas({
  array,
  steps,
  step,
  cameraPreset,
  isPlaying = false,
  reducedMotion = false,
  onSelectMonolith,
}: BinarySearch3DCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const stepRef = useRef(step);
  const stepsRef = useRef(steps);
  const arrayRef = useRef(array);
  const presetRef = useRef<CameraPreset>(cameraPreset);
  const isPlayingRef = useRef(isPlaying);
  const reducedMotionRef = useRef(reducedMotion);
  const onSelectRef = useRef(onSelectMonolith);
  const needsRebuildRef = useRef(false);
  const diagramDirtyRef = useRef(true);
  const cameraAnimatingRef = useRef(true);

  stepRef.current = step;
  stepsRef.current = steps;
  isPlayingRef.current = isPlaying;
  reducedMotionRef.current = reducedMotion;
  onSelectRef.current = onSelectMonolith;

  useEffect(() => {
    presetRef.current = cameraPreset;
    cameraAnimatingRef.current = true;
  }, [cameraPreset]);

  useEffect(() => {
    cameraAnimatingRef.current = true;
    diagramDirtyRef.current = true;
  }, [step.stepIndex, step.status, step.mid, step.low, step.high, step.target]);

  useEffect(() => {
    if (
      arrayRef.current.length !== array.length ||
      arrayRef.current.some((v, idx) => v !== array[idx])
    ) {
      arrayRef.current = array;
      needsRebuildRef.current = true;
      diagramDirtyRef.current = true;
    }
  }, [array]);

  useEffect(() => {
    const mount = containerRef.current;
    if (!mount) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const initW = Math.max(mount.clientWidth, 320);
    const initH = Math.max(mount.clientHeight, 360);
    renderer.setSize(initW, initH);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    mount.appendChild(renderer.domElement);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x071535);
    scene.fog = new THREE.FogExp2(0x091b44, 0.0155);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    // Nocturnal Celestial Sky Dome
    const skyTex = createSkyDomeTexture();
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(92, 24, 16),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
    );
    scene.add(skyDome);

    const camera = new THREE.PerspectiveCamera(41, initW / initH, 0.1, 180);
    camera.position.set(0, 8.8, 18.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.minDistance = 6.5;
    controls.maxDistance = 34;
    controls.target.set(0, 2.35, 0);

    controls.addEventListener('start', () => {
      cameraAnimatingRef.current = false;
    });

    // Warm moonlight + cool sapphire sky lighting rig
    const hemiLight = new THREE.HemisphereLight(0x8bc3ff, 0x0b1f4b, 1.0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1cf, 2.1);
    keyLight.position.set(10, 17, 11);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -15;
      keyLight.shadow.camera.right = 15;
      keyLight.shadow.camera.top = 11;
      keyLight.shadow.camera.bottom = -11;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x5ba4f5, 1.05);
    rimLight.position.set(-12, 9, -11);
    scene.add(rimLight);

    // Shimmering royal-indigo sea below the floating sky citadel
    const sea = new THREE.Mesh(
      new THREE.PlaneGeometry(160, 160),
      new THREE.MeshStandardMaterial({
        color: 0x07173b,
        roughness: 0.24,
        metalness: 0.62,
      })
    );
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -3.8;
    scene.add(sea);

    // Sculpted Terraced Sky-Citadel Plaza Platform + Twin Cascading Waterfalls
    const stageGroup = new THREE.Group();
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(20.6, 0.72, 7.0),
      new THREE.MeshStandardMaterial({
        color: 0x102759,
        roughness: 0.68,
        metalness: 0.24,
      })
    );
    deck.position.y = -0.36;
    deck.receiveShadow = !isSoftwareGl;
    stageGroup.add(deck);

    // Carved cream stone inlay floor border
    const borderTrimMat = new THREE.MeshStandardMaterial({
      color: 0xd9d2bc,
      roughness: 0.55,
      metalness: 0.15,
    });
    const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(20.9, 0.14, 0.28), borderTrimMat);
    frontTrim.position.set(0, 0.02, 3.45);
    const backTrim = new THREE.Mesh(new THREE.BoxGeometry(20.9, 0.14, 0.28), borderTrimMat);
    backTrim.position.set(0, 0.02, -3.45);
    stageGroup.add(frontTrim, backTrim);

    // Emerald garden terraces flanking the plaza
    const grassBorderMat = new THREE.MeshStandardMaterial({
      color: 0x7bc96f,
      roughness: 0.76,
      metalness: 0.05,
    });
    const backTerrace = new THREE.Mesh(new THREE.BoxGeometry(21.6, 0.26, 0.62), grassBorderMat);
    backTerrace.position.set(0, -0.06, -3.86);
    const leftTerrace = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.34, 7.6), grassBorderMat);
    leftTerrace.position.set(-10.85, -0.1, 0);
    const rightTerrace = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.34, 7.6), grassBorderMat);
    rightTerrace.position.set(10.85, -0.1, 0);
    stageGroup.add(backTerrace, leftTerrace, rightTerrace);

    // Tapered floating island rock underside
    const underMat = new THREE.MeshStandardMaterial({
      color: 0x1c315e,
      roughness: 0.88,
      metalness: 0.08,
    });
    const underCore = new THREE.Mesh(new THREE.BoxGeometry(18.0, 1.35, 5.2), underMat);
    underCore.position.y = -1.35;
    const underTip = new THREE.Mesh(new THREE.BoxGeometry(12.8, 1.25, 3.4), underMat);
    underTip.position.y = -2.55;
    stageGroup.add(underCore, underTip);

    // Twin Luminous Cascading Waterfalls off left and right edges into the sea
    const waterfallMat = new THREE.MeshStandardMaterial({
      color: 0x6ec5ff,
      emissive: 0x2f8be6,
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.78,
      roughness: 0.18,
    });
    const leftWaterfall = new THREE.Mesh(new THREE.BoxGeometry(0.95, 3.7, 0.32), waterfallMat);
    leftWaterfall.position.set(-8.6, -2.0, 3.45);
    const rightWaterfall = new THREE.Mesh(new THREE.BoxGeometry(0.95, 3.7, 0.32), waterfallMat);
    rightWaterfall.position.set(8.6, -2.0, 3.45);
    stageGroup.add(leftWaterfall, rightWaterfall);

    // Waterfall mist foam discs on sea surface
    const foamMat = new THREE.MeshBasicMaterial({
      color: 0xbfe7ff,
      transparent: true,
      opacity: 0.52,
    });
    const leftFoam = new THREE.Mesh(new THREE.RingGeometry(0.35, 1.15, 18), foamMat);
    leftFoam.rotation.x = -Math.PI / 2;
    leftFoam.position.set(-8.6, -3.76, 3.45);
    const rightFoam = leftFoam.clone();
    rightFoam.position.set(8.6, -3.76, 3.45);
    stageGroup.add(leftFoam, rightFoam);

    // Inlaid bronze pointer guide track
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(19.0, 0.06, 0.18),
      new THREE.MeshStandardMaterial({ color: 0xc2b07a, roughness: 0.34, metalness: 0.75 })
    );
    rail.position.set(0, 0.03, 2.66);
    stageGroup.add(rail);
    scene.add(stageGroup);

    // Distant Horizon Sanctuary Archway + Luminous Moon with Halo Ring
    scene.add(buildHorizonSanctuaryArch());

    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(4.8, 24, 24),
      new THREE.MeshBasicMaterial({ color: 0xf4f8d2, fog: false })
    );
    moon.position.set(0, 14.2, -42);
    scene.add(moon);

    const moonHalo = new THREE.Mesh(
      new THREE.RingGeometry(5.2, 6.2, 36),
      new THREE.MeshBasicMaterial({
        color: 0xa8e27c,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        fog: false,
      })
    );
    moonHalo.position.set(0, 14.2, -42.2);
    scene.add(moonHalo);

    // Flanking Floating Yugaantar Sanctuary Sky Islands (with pagoda pavilions & cherry blossoms)
    const floatingIslands: THREE.Group[] = [];
    const islandSpecs: [number, number, number, number, boolean][] = [
      [-15.2, 4.6, -13.5, 1.12, true],
      [15.8, 5.2, -14.5, 1.18, true],
      [-19.2, 1.2, -5.5, 0.78, false],
      [19.2, 1.5, -6.2, 0.82, false],
    ];
    for (const [ix, iy, iz, iscale, hasPavilion] of islandSpecs) {
      const isl = buildSanctuarySkyIsland(iscale, hasPavilion);
      isl.position.set(ix, iy, iz);
      scene.add(isl);
      floatingIslands.push(isl);
    }

    // Crisp Starfield InstancedMesh
    const starCount = 160;
    const starMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.14, 0.14, 0.14),
      new THREE.MeshBasicMaterial({ color: 0xf5f3e7 }),
      starCount
    );
    for (let i = 0; i < starCount; i++) {
      const angle = (i * 137.5 * Math.PI) / 180;
      const radius = 26 + (i % 9) * 3.8;
      _dummy.position.set(
        Math.cos(angle) * radius,
        3.5 + ((i * 7) % 19),
        -14 - Math.abs(Math.sin(angle) * radius)
      );
      _dummy.scale.setScalar(0.5 + (i % 4) * 0.35);
      _dummy.updateMatrix();
      starMesh.setMatrixAt(i, _dummy.matrix);
    }
    starMesh.instanceMatrix.needsUpdate = true;
    starMesh.computeBoundingSphere();
    scene.add(starMesh);

    // Celestial Astrolabe Crystal Midpoint Indicator (Zero robots!)
    const midAstrolabe = buildCelestialMidAstrolabe();
    midAstrolabe.position.set(0, 6.2, 0);
    midAstrolabe.visible = false;
    scene.add(midAstrolabe);

    // Architectural Boundary Gate Pylons + Overhead 3D Pointer Arrows
    const lowBeacon = buildBoundaryGatePylon('LOW', '#5BA4F5', maxAnisotropy);
    lowBeacon.position.set(-7, 0.02, 2.66);
    scene.add(lowBeacon);

    const highBeacon = buildBoundaryGatePylon('HIGH', '#F59E0B', maxAnisotropy);
    highBeacon.position.set(7, 0.02, 2.66);
    scene.add(highBeacon);

    const lowOverheadArrow = buildVerticalPointerArrow('LOW', '#5BA4F5', maxAnisotropy);
    const midOverheadArrow = buildVerticalPointerArrow('MID', '#A8E27C', maxAnisotropy);
    const highOverheadArrow = buildVerticalPointerArrow('HIGH', '#F59E0B', maxAnisotropy);
    scene.add(lowOverheadArrow, midOverheadArrow, highOverheadArrow);

    // Luminous 3D Horizontal Active Window Span Bracket ([low .. high])
    const rangeBracketGroup = new THREE.Group();
    const rangeBarMat = new THREE.MeshStandardMaterial({
      color: 0xa8e27c,
      emissive: 0x62b93c,
      emissiveIntensity: 0.95,
      roughness: 0.25,
      metalness: 0.3,
    });
    const rangeBar = new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 0.2), rangeBarMat);
    rangeBar.position.set(0, 0.09, 1.56);
    const rangeLeftCap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.26, 0.6), rangeBarMat);
    rangeLeftCap.position.set(-0.5, 0.14, 1.4);
    const rangeRightCap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.26, 0.6), rangeBarMat);
    rangeRightCap.position.set(0.5, 0.14, 1.4);
    rangeBracketGroup.add(rangeBar, rangeLeftCap, rangeRightCap);
    scene.add(rangeBracketGroup);

    // =========================================================================
    // 3D ACTIVE HALF vs. DISCARDED HALF FLOOR ZONE CARPETS + SPLIT CLEAVE PLANE
    // =========================================================================
    const activeZoneGroup = new THREE.Group();
    const activeZonePad = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 3.15),
      new THREE.MeshBasicMaterial({
        color: 0xa8e27c,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    activeZonePad.rotation.x = -Math.PI / 2;
    activeZonePad.position.set(0, 0.032, 0.22);
    const activeZoneFrontEdge = new THREE.Mesh(
      new THREE.BoxGeometry(1, 0.06, 0.14),
      new THREE.MeshStandardMaterial({
        color: 0xa8e27c,
        emissive: 0x62b93c,
        emissiveIntensity: 1.0,
        roughness: 0.25,
      })
    );
    activeZoneFrontEdge.position.set(0, 0.04, 1.82);
    const activeZoneTex = createBeaconLabelTexture('ACTIVE HALF', '#A8E27C', maxAnisotropy, 320, 72, 30);
    const activeZoneSign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.85, 0.42),
      new THREE.MeshBasicMaterial({ map: activeZoneTex, transparent: true })
    );
    activeZoneSign.rotation.x = -Math.PI / 3.2;
    activeZoneSign.position.set(0, 0.24, 1.94);
    activeZoneGroup.add(activeZonePad, activeZoneFrontEdge, activeZoneSign);
    scene.add(activeZoneGroup);

    const discardedZoneGroup = new THREE.Group();
    const discardedZonePad = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 3.15),
      new THREE.MeshBasicMaterial({
        color: 0xe11d48,
        transparent: true,
        opacity: 0.17,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    discardedZonePad.rotation.x = -Math.PI / 2;
    discardedZonePad.position.set(0, 0.028, -0.78);
    const discardedZoneEdge = new THREE.Mesh(
      new THREE.BoxGeometry(1, 0.05, 0.12),
      new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0xbe123c,
        emissiveIntensity: 0.85,
        roughness: 0.3,
      })
    );
    discardedZoneEdge.position.set(0, 0.038, 0.82);
    const discardedZoneTex = createBeaconLabelTexture(
      'DISCARDED HALF',
      '#FB7185',
      maxAnisotropy,
      360,
      72,
      28
    );
    const discardedZoneSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.05, 0.42),
      new THREE.MeshBasicMaterial({ map: discardedZoneTex, transparent: true })
    );
    discardedZoneSign.rotation.x = -Math.PI / 3.2;
    discardedZoneSign.position.set(0, 0.26, 1.04);
    discardedZoneGroup.add(discardedZonePad, discardedZoneEdge, discardedZoneSign);
    discardedZoneGroup.visible = false;
    scene.add(discardedZoneGroup);

    // Vertical 3D Luminous Halving Cleave Plane (visually slices array in half at mid!)
    const splitCleaveGroup = new THREE.Group();
    const cleaveMat = new THREE.MeshBasicMaterial({
      color: 0x5ba4f5,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const cleaveSheet = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 5.2), cleaveMat);
    cleaveSheet.rotation.y = Math.PI / 2;
    cleaveSheet.position.y = 2.6;
    const cleaveBeamMat = new THREE.MeshStandardMaterial({
      color: 0xa8e27c,
      emissive: 0xa8e27c,
      emissiveIntensity: 1.35,
      roughness: 0.18,
    });
    const cleaveFrontPillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 5.3, 10),
      cleaveBeamMat
    );
    cleaveFrontPillar.position.set(0, 2.65, 2.25);
    const cleaveBackPillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 5.3, 10),
      cleaveBeamMat
    );
    cleaveBackPillar.position.set(0, 2.65, -2.25);
    const cleaveBaseLine = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.08, 4.65),
      cleaveBeamMat
    );
    cleaveBaseLine.position.set(0, 0.06, 0);
    splitCleaveGroup.add(cleaveSheet, cleaveFrontPillar, cleaveBackPillar, cleaveBaseLine);
    splitCleaveGroup.visible = false;
    scene.add(splitCleaveGroup);

    // Celebratory Twin Concentric Victory Lotus Rings for FOUND state
    const victoryGroup = new THREE.Group();
    const victoryOuter = new THREE.Mesh(
      new THREE.TorusGeometry(1.22, 0.08, 12, 36),
      new THREE.MeshStandardMaterial({
        color: 0xa8e27c,
        emissive: 0xa8e27c,
        emissiveIntensity: 1.45,
        roughness: 0.15,
      })
    );
    victoryOuter.rotation.x = Math.PI / 2;
    const victoryInner = new THREE.Mesh(
      new THREE.TorusGeometry(0.88, 0.05, 10, 28),
      new THREE.MeshStandardMaterial({
        color: 0xf4e4a2,
        emissive: 0xe6c86e,
        emissiveIntensity: 1.2,
        roughness: 0.2,
      })
    );
    victoryInner.rotation.x = Math.PI / 2;
    victoryInner.position.y = 0.25;
    victoryGroup.add(victoryOuter, victoryInner);
    victoryGroup.visible = false;
    scene.add(victoryGroup);

    // Traveling Light Orb along the 3D Parabolic Decision Curve
    const pulseOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 14, 14),
      new THREE.MeshBasicMaterial({ color: 0xf5f3e7 })
    );
    pulseOrb.visible = false;
    scene.add(pulseOrb);

    let activeArcCurve: THREE.QuadraticBezierCurve3 | null = null;

    // Dynamic 3D Interactive Diagram Groups
    const decisionArcGroup = new THREE.Group();
    const decisionTreeGroup = new THREE.Group();
    scene.add(decisionArcGroup, decisionTreeGroup);

    // Monoliths Root
    const monolithsRoot = new THREE.Group();
    scene.add(monolithsRoot);
    const contactShadowTex = createContactShadowTexture();
    const monolithRecords: MonolithRecord[] = [];
    const clickableMeshes: THREE.Object3D[] = [];

    function getMonolithX(index: number, count: number): number {
      const spacing = count > 11 ? 1.32 : count > 9 ? 1.56 : 1.9;
      return (index - (count - 1) / 2) * spacing;
    }

    function rebuildMonoliths(values: readonly number[]) {
      disposeGroup(monolithsRoot, contactShadowTex);
      monolithRecords.length = 0;
      clickableMeshes.length = 0;

      const minVal = Math.min(...values);
      const maxVal = Math.max(...values);
      const span = Math.max(1, maxVal - minVal);
      const colWidth = values.length > 11 ? 0.92 : 1.18;

      values.forEach((val, idx) => {
        const group = new THREE.Group();
        const norm = (val - minVal) / span;
        const height = 1.5 + norm * 2.65;
        const x = getMonolithX(idx, values.length);
        group.position.set(x, 0, 0);

        // Soft Contact Shadow Disc
        const shadowDisc = new THREE.Mesh(
          new THREE.CircleGeometry(colWidth * 0.76, 20),
          new THREE.MeshBasicMaterial({
            map: contactShadowTex,
            transparent: true,
            depthWrite: false,
            opacity: 0.58,
          })
        );
        shadowDisc.rotation.x = -Math.PI / 2;
        shadowDisc.position.y = 0.015;
        group.add(shadowDisc);

        // Carved Stepped Architectural Plinth
        const pedestal = new THREE.Mesh(
          new THREE.BoxGeometry(colWidth * 1.12, 0.24, colWidth * 1.12),
          new THREE.MeshStandardMaterial({
            color: 0x0b1f4b,
            roughness: 0.78,
            metalness: 0.18,
          })
        );
        pedestal.position.y = 0.12;
        pedestal.castShadow = !isSoftwareGl;
        pedestal.receiveShadow = !isSoftwareGl;
        group.add(pedestal);

        // Main Obelisk Column Shaft
        const towerMesh = new THREE.Mesh(
          new THREE.BoxGeometry(colWidth * 0.86, height, colWidth * 0.86),
          new THREE.MeshStandardMaterial({
            color: 0x1a3e84,
            roughness: 0.34,
            metalness: 0.32,
          })
        );
        towerMesh.position.y = 0.24 + height / 2;
        towerMesh.castShadow = !isSoftwareGl;
        towerMesh.receiveShadow = !isSoftwareGl;
        towerMesh.userData = { monolithIndex: idx };
        group.add(towerMesh);
        clickableMeshes.push(towerMesh);

        // Fluted Metallic Side Ribs for Architectural Silhouette Craft
        const ribMat = new THREE.MeshStandardMaterial({
          color: 0x4574c4,
          roughness: 0.28,
          metalness: 0.72,
        });
        const ribLeft = new THREE.Mesh(
          new THREE.BoxGeometry(0.11, height * 0.92, colWidth * 0.92),
          ribMat
        );
        ribLeft.position.set(-colWidth * 0.44, 0.24 + height / 2, 0);
        const ribRight = new THREE.Mesh(
          new THREE.BoxGeometry(0.11, height * 0.92, colWidth * 0.92),
          ribMat.clone()
        );
        ribRight.position.set(colWidth * 0.44, 0.24 + height / 2, 0);
        group.add(ribLeft, ribRight);

        // Beveled Architectural Cornice Crown
        const crownMesh = new THREE.Mesh(
          new THREE.BoxGeometry(colWidth * 1.0, 0.16, colWidth * 1.0),
          new THREE.MeshPhysicalMaterial({
            color: 0x67b1ff,
            roughness: 0.2,
            metalness: 0.82,
            clearcoat: 0.45,
          })
        );
        crownMesh.position.y = 0.24 + height + 0.08;
        group.add(crownMesh);

        // Crisp Value & Index Front Tablet
        const plaqueTex = createValuePlaqueTexture(val, idx, 'active', maxAnisotropy);
        const plaqueMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(colWidth * 0.82, colWidth * 0.82),
          new THREE.MeshBasicMaterial({ map: plaqueTex })
        );
        plaqueMesh.position.set(0, Math.min(height * 0.56, 1.38) + 0.24, colWidth * 0.44);
        plaqueMesh.userData = { monolithIndex: idx };
        group.add(plaqueMesh);
        clickableMeshes.push(plaqueMesh);

        monolithsRoot.add(group);
        monolithRecords.push({
          index: idx,
          value: val,
          height,
          group,
          towerMesh,
          crownMesh,
          ribLeft,
          ribRight,
          plaqueMesh,
          lastVisualState: 'active',
        });
      });
    }

    function rebuild3DDiagramOverlays(
      currentStep: BinarySearchStep,
      allSteps: readonly BinarySearchStep[],
      count: number
    ) {
      disposeGroup(decisionArcGroup);
      disposeGroup(decisionTreeGroup);
      activeArcCurve = null;
      pulseOrb.visible = false;

      // 1. 3D Curved Parabolic Halving Arrow + Comparison Plaque
      if (currentStep.mid !== null) {
        const midX = getMonolithX(currentStep.mid, count);
        const midHeight = monolithRecords[currentStep.mid]?.height ?? 2.6;

        if (currentStep.status === 'move_right' || currentStep.status === 'move_left') {
          const isRight = currentStep.status === 'move_right';
          const nextLow = isRight ? currentStep.mid + 1 : currentStep.low;
          const nextHigh = isRight ? currentStep.high : currentStep.mid - 1;
          const clampedEndIdx = Math.max(
            0,
            Math.min(count - 1, Math.floor((nextLow + nextHigh) / 2))
          );
          const endX = getMonolithX(clampedEndIdx, count);
          const peakY = Math.max(midHeight + 2.35, 5.25);

          const startPt = new THREE.Vector3(midX, midHeight + 0.92, 0.35);
          const controlPt = new THREE.Vector3((midX + endX) / 2, peakY + 1.1, 0.58);
          const endPt = new THREE.Vector3(
            endX,
            Math.max(2.3, (monolithRecords[clampedEndIdx]?.height ?? 2.2) + 1.05),
            0.35
          );

          const curve = new THREE.QuadraticBezierCurve3(startPt, controlPt, endPt);
          activeArcCurve = curve;
          pulseOrb.visible = true;

          const accentHex = isRight ? '#A8E27C' : '#5BA4F5';
          const accentColor = new THREE.Color(accentHex);

          const tubeMat = new THREE.MeshStandardMaterial({
            color: accentColor,
            emissive: accentColor,
            emissiveIntensity: 1.05,
            roughness: 0.2,
          });
          const tubeMesh = new THREE.Mesh(
            new THREE.TubeGeometry(curve, 24, 0.085, 8, false),
            tubeMat
          );
          decisionArcGroup.add(tubeMesh);

          const tangent = curve.getTangent(1).normalize();
          const cone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.58, 10), tubeMat);
          cone.position.copy(endPt);
          cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
          decisionArcGroup.add(cone);

          const labelText = isRight
            ? `MID ${currentStep.midValue} < TARGET ${currentStep.target}  |  KEEP RIGHT`
            : `MID ${currentStep.midValue} > TARGET ${currentStep.target}  |  KEEP LEFT`;
          const bannerTex = createBeaconLabelTexture(labelText, accentHex, maxAnisotropy, 680, 96, 28);
          const bannerMesh = new THREE.Mesh(
            new THREE.PlaneGeometry(4.95, 0.72),
            new THREE.MeshBasicMaterial({ map: bannerTex, side: THREE.DoubleSide })
          );
          const midCurvePt = curve.getPoint(0.5);
          bannerMesh.position.set(midCurvePt.x, midCurvePt.y + 0.92, midCurvePt.z + 0.3);
          decisionArcGroup.add(bannerMesh);
        } else if (currentStep.status === 'found') {
          const foundTex = createBeaconLabelTexture(
            `MID ${currentStep.midValue} == TARGET ${currentStep.target}  |  FOUND AT [${currentStep.mid}]`,
            '#A8E27C',
            maxAnisotropy,
            700,
            96,
            28
          );
          const foundBanner = new THREE.Mesh(
            new THREE.PlaneGeometry(5.1, 0.74),
            new THREE.MeshBasicMaterial({ map: foundTex, side: THREE.DoubleSide })
          );
          foundBanner.position.set(midX, midHeight + 2.75, 0.45);
          decisionArcGroup.add(foundBanner);
        }
      } else if (currentStep.status === 'not_found') {
        const missTex = createBeaconLabelTexture(
          `TARGET ${currentStep.target} NOT FOUND  |  SEARCH EXHAUSTED`,
          '#FB7185',
          maxAnisotropy,
          680,
          96,
          28
        );
        const missBanner = new THREE.Mesh(
          new THREE.PlaneGeometry(5.0, 0.74),
          new THREE.MeshBasicMaterial({ map: missTex, side: THREE.DoubleSide })
        );
        missBanner.position.set(0, 4.1, 0.45);
        decisionArcGroup.add(missBanner);
      }

      // 2. Elevated Floating 3D Binary Decision Tree Crest
      const visitedMidSteps = allSteps.filter(
        (s) => s.stepIndex > 0 && s.stepIndex <= currentStep.stepIndex && s.mid !== null
      );
      if (visitedMidSteps.length > 0) {
        const spacingX = 3.55;
        const baseY = 7.75;
        const treeZ = -3.4;

        const boardWidth = Math.max(4.4, visitedMidSteps.length * spacingX + 1.2);
        const board = new THREE.Mesh(
          new THREE.BoxGeometry(boardWidth, 1.35, 0.08),
          new THREE.MeshStandardMaterial({
            color: 0x071535,
            roughness: 0.75,
            metalness: 0.2,
            transparent: true,
            opacity: 0.88,
          })
        );
        board.position.set(0, baseY, treeZ - 0.14);
        decisionTreeGroup.add(board);

        const edgeMat = new THREE.MeshStandardMaterial({
          color: 0xa8e27c,
          emissive: 0x5ca832,
          emissiveIntensity: 0.85,
          roughness: 0.3,
        });

        visitedMidSteps.forEach((st, i) => {
          const nx = (i - (visitedMidSteps.length - 1) / 2) * spacingX;
          const isCurrent = st.stepIndex === currentStep.stepIndex;
          const isFound = st.status === 'found';
          const colorHex = isFound ? '#A8E27C' : isCurrent ? '#7BC2FF' : '#A7B6D6';
          const dirTag =
            st.status === 'found'
              ? 'FOUND'
              : st.status === 'move_right'
                ? 'R ->'
                : '<- L';
          const nodeText = `M[${st.mid}]=${st.midValue} ${dirTag}`;
          const nodeTex = createBeaconLabelTexture(nodeText, colorHex, maxAnisotropy, 360, 108, 30);

          const nodePlane = new THREE.Mesh(
            new THREE.PlaneGeometry(2.45, 0.76),
            new THREE.MeshBasicMaterial({ map: nodeTex, side: THREE.DoubleSide })
          );
          nodePlane.position.set(nx, baseY, treeZ);
          decisionTreeGroup.add(nodePlane);

          if (i < visitedMidSteps.length - 1) {
            const nextX = (i + 1 - (visitedMidSteps.length - 1) / 2) * spacingX;
            const segLen = nextX - nx - 2.65;
            if (segLen > 0.15) {
              const segShaft = new THREE.Mesh(
                new THREE.CylinderGeometry(0.045, 0.045, segLen, 8),
                edgeMat
              );
              segShaft.rotation.z = -Math.PI / 2;
              segShaft.position.set((nx + nextX) / 2 - 0.08, baseY, treeZ);
              decisionTreeGroup.add(segShaft);

              const segHead = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.32, 8), edgeMat);
              segHead.rotation.z = -Math.PI / 2;
              segHead.position.set(nextX - 1.32, baseY, treeZ);
              decisionTreeGroup.add(segHead);
            }
          }
        });
      }
    }

    rebuildMonoliths(arrayRef.current);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const handlePointerDown = (event: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const idx = hits[0].object.userData?.monolithIndex;
        if (typeof idx === 'number' && onSelectRef.current) {
          onSelectRef.current(idx);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const handleResize = () => {
      if (!mount) return;
      const w = Math.max(mount.clientWidth, 300);
      const h = Math.max(mount.clientHeight, 320);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(mount);

    const startTimeMs = performance.now();
    let lastTimeMs = startTimeMs;
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 90);
      }
    }

    let isFirstFrame = true;

    function updateScene(dt: number, elapsed: number) {
      const snapNow = isFirstFrame || reducedMotionRef.current;
      isFirstFrame = false;

      if (needsRebuildRef.current) {
        needsRebuildRef.current = false;
        rebuildMonoliths(arrayRef.current);
        diagramDirtyRef.current = true;
      }

      const currentStep = stepRef.current;
      const values = arrayRef.current;
      const count = values.length;
      const elimSet = new Set(currentStep.eliminatedIndices);
      const isReduced = reducedMotionRef.current;
      const effectiveDt = isSoftwareGl ? Math.max(dt, 0.22) : dt;

      if (diagramDirtyRef.current) {
        diagramDirtyRef.current = false;
        rebuild3DDiagramOverlays(currentStep, stepsRef.current, count);
      }

      const splitZones = computeStepSplitZones(currentStep, count);

      for (const rec of monolithRecords) {
        const isMid = currentStep.mid === rec.index;
        const isFound = isMid && currentStep.status === 'found';
        const isElim = elimSet.has(rec.index);
        const visualState: 'active' | 'mid' | 'found' | 'eliminated' = isFound
          ? 'found'
          : isMid
            ? 'mid'
            : isElim
              ? 'eliminated'
              : 'active';

        if (rec.lastVisualState !== visualState) {
          rec.lastVisualState = visualState;
          const towerMat = rec.towerMesh.material as THREE.MeshStandardMaterial;
          const crownMat = rec.crownMesh.material as THREE.MeshPhysicalMaterial;
          const ribLMat = rec.ribLeft.material as THREE.MeshStandardMaterial;
          const ribRMat = rec.ribRight.material as THREE.MeshStandardMaterial;
          const plaqueMat = rec.plaqueMesh.material as THREE.MeshBasicMaterial;

          if (visualState === 'found') {
            towerMat.color.setHex(0x1f7640);
            towerMat.emissive.setHex(0x1b6636);
            towerMat.emissiveIntensity = 0.75;
            crownMat.color.setHex(0xa8e27c);
            crownMat.emissive.setHex(0x6db940);
            crownMat.emissiveIntensity = 1.0;
            ribLMat.color.setHex(0xa8e27c);
            ribRMat.color.setHex(0xa8e27c);
          } else if (visualState === 'mid') {
            towerMat.color.setHex(0x2165c7);
            towerMat.emissive.setHex(0x194e9e);
            towerMat.emissiveIntensity = 0.68;
            crownMat.color.setHex(0xa8e27c);
            crownMat.emissive.setHex(0x5ea836);
            crownMat.emissiveIntensity = 0.8;
            ribLMat.color.setHex(0xe9d89c);
            ribRMat.color.setHex(0xe9d89c);
          } else if (visualState === 'eliminated') {
            towerMat.color.setHex(0x17122a);
            towerMat.emissive.setHex(0x260919);
            towerMat.emissiveIntensity = 0.14;
            crownMat.color.setHex(0x4b2238);
            crownMat.emissive.setHex(0x280c1c);
            crownMat.emissiveIntensity = 0.15;
            ribLMat.color.setHex(0x3a1e33);
            ribRMat.color.setHex(0x3a1e33);
          } else {
            towerMat.color.setHex(0x1a3e84);
            towerMat.emissive.setHex(0x091d48);
            towerMat.emissiveIntensity = 0.24;
            crownMat.color.setHex(0x67b1ff);
            crownMat.emissive.setHex(0x19478a);
            crownMat.emissiveIntensity = 0.35;
            ribLMat.color.setHex(0x5ba4f5);
            ribRMat.color.setHex(0x5ba4f5);
          }

          const oldTex = plaqueMat.map;
          plaqueMat.map = createValuePlaqueTexture(
            rec.value,
            rec.index,
            visualState,
            maxAnisotropy
          );
          plaqueMat.needsUpdate = true;
          if (oldTex) oldTex.dispose();
        }

        // Physical 3D Array Splitting Motion:
        // Active monoliths step forward slightly and stay proud; discarded halves slide outward, recede back, and sink cleanly!
        const baseX = getMonolithX(rec.index, count);
        let splitOffsetX = 0;
        if (isElim && splitZones.activeStart !== null && splitZones.activeEnd !== null) {
          if (rec.index < splitZones.activeStart) splitOffsetX = -0.36;
          else if (rec.index > splitZones.activeEnd) splitOffsetX = 0.36;
        }
        const targetX = baseX + splitOffsetX;
        const targetY = isFound ? 0.65 : isMid ? 0.34 : isElim ? -1.18 : 0.08;
        const targetZ = isFound ? 0.42 : isMid ? 0.34 : isElim ? -0.92 : 0.18;

        if (snapNow) {
          rec.group.position.set(targetX, targetY, targetZ);
        } else {
          rec.group.position.x = THREE.MathUtils.damp(rec.group.position.x, targetX, 8, effectiveDt);
          rec.group.position.y = THREE.MathUtils.damp(rec.group.position.y, targetY, 7, effectiveDt);
          rec.group.position.z = THREE.MathUtils.damp(rec.group.position.z, targetZ, 8, effectiveDt);
        }
      }

      // Animate Active Half luminous floor carpet
      if (splitZones.activeStart !== null && splitZones.activeEnd !== null && count > 0) {
        activeZoneGroup.visible = true;
        const aLeft = getMonolithX(splitZones.activeStart, count);
        const aRight = getMonolithX(splitZones.activeEnd, count);
        const aWidth = Math.max(1.55, Math.abs(aRight - aLeft) + 1.5);
        const aCenter = (aLeft + aRight) / 2;
        activeZonePad.scale.x = snapNow
          ? aWidth
          : THREE.MathUtils.damp(activeZonePad.scale.x, aWidth, 9, effectiveDt);
        activeZonePad.position.x = snapNow
          ? aCenter
          : THREE.MathUtils.damp(activeZonePad.position.x, aCenter, 9, effectiveDt);
        activeZoneFrontEdge.scale.x = activeZonePad.scale.x;
        activeZoneFrontEdge.position.x = activeZonePad.position.x;
        activeZoneSign.position.x = activeZonePad.position.x;
        // Hide ACTIVE HALF sign on single-element FOUND state so it never overlaps converged LOW/HIGH pylons
        activeZoneSign.visible =
          currentStep.status !== 'found' && splitZones.activeEnd > splitZones.activeStart;
      } else {
        activeZoneGroup.visible = false;
      }

      // Animate Newly Discarded Half crimson-tinted floor carpet
      if (
        splitZones.discardedStart !== null &&
        splitZones.discardedEnd !== null &&
        splitZones.discardedSide !== null &&
        count > 0
      ) {
        discardedZoneGroup.visible = true;
        const sideShift = splitZones.discardedSide === 'left' ? -0.36 : 0.36;
        const dLeft = getMonolithX(splitZones.discardedStart, count) + sideShift;
        const dRight = getMonolithX(splitZones.discardedEnd, count) + sideShift;
        const dWidth = Math.max(1.45, Math.abs(dRight - dLeft) + 1.4);
        const dCenter = (dLeft + dRight) / 2;
        discardedZonePad.scale.x = snapNow
          ? dWidth
          : THREE.MathUtils.damp(discardedZonePad.scale.x, dWidth, 9, effectiveDt);
        discardedZonePad.position.x = snapNow
          ? dCenter
          : THREE.MathUtils.damp(discardedZonePad.position.x, dCenter, 9, effectiveDt);
        discardedZoneEdge.scale.x = discardedZonePad.scale.x;
        discardedZoneEdge.position.x = discardedZonePad.position.x;
        discardedZoneSign.position.x = discardedZonePad.position.x;
      } else {
        discardedZoneGroup.visible = false;
      }

      // Animate Vertical Luminous Halving Cleave Plane right between active & discarded halves
      if (splitZones.splitBoundaryIndex !== null && count > 0) {
        splitCleaveGroup.visible = true;
        const cleaveX = getMonolithX(splitZones.splitBoundaryIndex, count);
        splitCleaveGroup.position.x = snapNow
          ? cleaveX
          : THREE.MathUtils.damp(splitCleaveGroup.position.x, cleaveX, 10, effectiveDt);
        const shimmer = isReduced ? 0.22 : 0.18 + Math.sin(elapsed * 3.2) * 0.06;
        cleaveMat.opacity = shimmer;
      } else {
        splitCleaveGroup.visible = false;
      }

      // Position LOW/HIGH boundary pylons + overhead 3D arrows
      const activeRangeVisible = currentStep.status !== 'not_found' && count > 0;
      const clampedLow = Math.max(0, Math.min(count - 1, currentStep.low));
      const clampedHigh = Math.max(0, Math.min(count - 1, currentStep.high));
      const lowX = getMonolithX(clampedLow, count);
      const highX = getMonolithX(clampedHigh, count);
      const sameBound = clampedLow === clampedHigh;
      const bob = isReduced ? 0 : Math.sin(elapsed * 2.8) * 0.11;

      const lowTargetX = sameBound ? lowX - 0.56 : lowX;
      const highTargetX = sameBound ? highX + 0.56 : highX;

      lowBeacon.position.x = snapNow
        ? lowTargetX
        : THREE.MathUtils.damp(lowBeacon.position.x, lowTargetX, 9, effectiveDt);
      highBeacon.position.x = snapNow
        ? highTargetX
        : THREE.MathUtils.damp(highBeacon.position.x, highTargetX, 9, effectiveDt);
      lowBeacon.visible = activeRangeVisible;
      highBeacon.visible = activeRangeVisible;

      const lowH = (monolithRecords[clampedLow]?.height ?? 2) + 0.65;
      const highH = (monolithRecords[clampedHigh]?.height ?? 2) + 0.65;
      lowOverheadArrow.visible = activeRangeVisible && currentStep.mid !== clampedLow;
      highOverheadArrow.visible = activeRangeVisible && currentStep.mid !== clampedHigh && !sameBound;

      lowOverheadArrow.position.x = snapNow
        ? lowX
        : THREE.MathUtils.damp(lowOverheadArrow.position.x, lowX, 10, effectiveDt);
      lowOverheadArrow.position.y = lowH + bob;

      highOverheadArrow.position.x = snapNow
        ? highX
        : THREE.MathUtils.damp(highOverheadArrow.position.x, highX, 10, effectiveDt);
      highOverheadArrow.position.y = highH - bob;

      // Overhead MID arrow + Celestial Astrolabe Crystal
      if (currentStep.mid !== null) {
        const mx = getMonolithX(currentStep.mid, count);
        const mh = (monolithRecords[currentStep.mid]?.height ?? 2.4) + 0.95;
        midOverheadArrow.visible = currentStep.status !== 'found';
        midOverheadArrow.position.x = snapNow
          ? mx
          : THREE.MathUtils.damp(midOverheadArrow.position.x, mx, 10, effectiveDt);
        midOverheadArrow.position.y = mh + 0.25 + bob * 1.05;

        midAstrolabe.visible = true;
        const astroTargetY = mh + 2.85 + (isReduced ? 0 : Math.sin(elapsed * 2.2) * 0.14);
        midAstrolabe.position.x = snapNow
          ? mx
          : THREE.MathUtils.damp(midAstrolabe.position.x, mx, 10, effectiveDt);
        midAstrolabe.position.y = snapNow
          ? astroTargetY
          : THREE.MathUtils.damp(midAstrolabe.position.y, astroTargetY, 7, effectiveDt);
        if (!isReduced) {
          const outer = midAstrolabe.getObjectByName('outerAstrolabeRing');
          const inner = midAstrolabe.getObjectByName('innerAstrolabeRing');
          if (outer) outer.rotation.z += dt * 0.85;
          if (inner) inner.rotation.x -= dt * 1.1;
        }
      } else {
        midOverheadArrow.visible = false;
        midAstrolabe.visible = false;
      }

      // Active Interval Span Bracket ([low .. high])
      rangeBracketGroup.visible = activeRangeVisible;
      if (activeRangeVisible) {
        const spanWidth = Math.max(1.2, Math.abs(highX - lowX) + 1.28);
        const centerX = (lowX + highX) / 2;
        rangeBar.scale.x = snapNow
          ? spanWidth
          : THREE.MathUtils.damp(rangeBar.scale.x, spanWidth, 9, effectiveDt);
        rangeBar.position.x = snapNow
          ? centerX
          : THREE.MathUtils.damp(rangeBar.position.x, centerX, 9, effectiveDt);
        rangeLeftCap.position.x = rangeBar.position.x - rangeBar.scale.x / 2;
        rangeRightCap.position.x = rangeBar.position.x + rangeBar.scale.x / 2;
      }

      // Traveling light orb along active parabolic decision arc
      if (activeArcCurve && pulseOrb.visible) {
        const t = isReduced ? 0.5 : (elapsed * 0.72) % 1;
        activeArcCurve.getPoint(t, _orbPoint);
        pulseOrb.position.copy(_orbPoint);
      }

      // Celebratory Twin Lotus Rings around FOUND obelisk
      if (currentStep.status === 'found' && currentStep.mid !== null) {
        const fx = getMonolithX(currentStep.mid, count);
        victoryGroup.visible = true;
        victoryGroup.position.set(fx, 0.98, 0);
        if (!isReduced) {
          victoryOuter.rotation.z = elapsed * 0.9;
          victoryInner.rotation.z = -elapsed * 1.4;
          const pulse = 1 + Math.sin(elapsed * 3.8) * 0.08;
          victoryGroup.scale.set(pulse, 1, pulse);
        }
      } else {
        victoryGroup.visible = false;
      }

      // Gentle ambient life on floating sanctuary islands & waterfall shimmer
      if (!isReduced) {
        floatingIslands.forEach((isl, i) => {
          isl.position.y += Math.sin(elapsed * 0.75 + i * 1.6) * dt * 0.12;
        });
        const foamScale = 1 + Math.sin(elapsed * 2.8) * 0.09;
        leftFoam.scale.setScalar(foamScale);
        rightFoam.scale.setScalar(foamScale);
      }

      // Smooth Camera Framing
      if (cameraAnimatingRef.current) {
        const preset = presetRef.current;
        if (preset === 'midpoint' && currentStep.mid !== null) {
          const mx = getMonolithX(currentStep.mid, count);
          _camTargetPos.set(mx + 2.4, 5.6, 10.6);
          _camLookTarget.set(mx, 2.3, 0);
        } else if (preset === 'topdown') {
          _camTargetPos.set(0, 18.2, 5.4);
          _camLookTarget.set(0, 0.8, 0);
        } else {
          _camTargetPos.set(0, 8.8, 18.2);
          _camLookTarget.set(0, 2.35, 0);
        }
        if (isReduced) {
          camera.position.copy(_camTargetPos);
          controls.target.copy(_camLookTarget);
        } else {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTargetPos.x, 4, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTargetPos.y, 4, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTargetPos.z, 4, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _camLookTarget.x, 4, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _camLookTarget.y, 4, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _camLookTarget.z, 4, dt);
        }
      }

      controls.update();
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTimeMs) / 1000, 0.08);
      lastTimeMs = now;
      const elapsed = (now - startTimeMs) / 1000;

      updateScene(dt, elapsed);
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      disposeGroup(decisionArcGroup);
      disposeGroup(decisionTreeGroup);
      disposeGroup(monolithsRoot, contactShadowTex);
      disposeGroup(activeZoneGroup);
      disposeGroup(discardedZoneGroup);
      disposeGroup(splitCleaveGroup);
      controls.dispose();
      skyTex.dispose();
      envTex.dispose();
      contactShadowTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglFailed) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-[#071535] text-[#F3F1E2] p-8 text-center">
        <p className="font-yuga-display text-3xl text-[#A8E27C]">3D Viewport Standby</p>
        <p className="text-sm text-[#A7B6D6] mt-2 max-w-md">
          WebGL rendering is unavailable in this environment. Use the synchronized 2D Array
          Walkthrough below to step through every iteration.
        </p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      data-testid="binary-search-3d-canvas"
      data-step-index={step.stepIndex}
      data-step-status={step.status}
      data-playing={String(isPlaying)}
      aria-label="Interactive 3D Nocturnal Sky-Citadel Binary Search Monolith Simulation"
      className="w-full h-full cursor-grab active:cursor-grabbing"
    />
  );
}
