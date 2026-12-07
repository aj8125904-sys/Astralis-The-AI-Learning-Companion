import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export interface CitadelCore3DCanvasProps {
  /** Normalized scroll/tour progress in [0, 1]:
   *  0.00 - 0.28: Organic floating hero above misty twilight mountain peaks
   *  0.28 - 0.56: Macro detail orbit of the sculpted core & braided energy rings
   *  0.56 - 0.84: Full 4-layer vertical organic exploded architectural view
   *  0.84 - 1.00: Re-assembled landing impact onto twilight rock sanctuary
   */
  progress: number;
  /** Desktop horizontal offset so subject frames beside editorial text (auto-centers to 0 on < 1024px) */
  subjectOffsetX?: number;
  /** Optional manual explode override (used on Learner Profile Gate toggle) */
  explodeOverride?: number | null;
  /** Enables smooth mouse/pointer parallax orbit */
  interactiveParallax?: boolean;
  /** Pauses rendering while another WebGL viewport (like 3D Lab) is active on screen */
  paused?: boolean;
  /** Slightly pulls back camera and softens framing when serving as persistent workspace backdrop */
  subtleAtmosphere?: boolean;
  /** Enables 5-topic full-view cinematic choreography across Dashboard, 3D Lab, Learn, AI Tutor, and Quizzes */
  workspaceCinematics?: boolean;
  /** Current active workspace topic stage for exact 3D camera & pose choreography */
  activeStage?: 'dashboard' | 'simulation' | 'learn' | 'tutor' | 'quizzes';
  className?: string;
}

// Pre-allocated scratch math helpers (zero per-frame GC allocations)
const _camPosTarget = new THREE.Vector3();
const _lookAtTarget = new THREE.Vector3();
const _currentLookAt = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Smooth layered multi-frequency organic ridge height for alpine twilight terrain */
function mountainHeight(x: number, z: number): number {
  const distCenter = Math.hypot(x * 0.62, (z + 6) * 0.72);
  const valleyCarve = smoothstep(3.0, 16.0, distCenter);
  const ridge1 = Math.sin(x * 0.14 + 0.6) * Math.cos(z * 0.12 - 0.4) * 3.4;
  const ridge2 = Math.sin(x * 0.29 - z * 0.21) * 1.45;
  const ridge3 = Math.cos(x * 0.55 + z * 0.48) * 0.52;
  const backPeaks = smoothstep(-2, -24, z) * (5.2 + Math.sin(x * 0.22) * 2.2);
  return (ridge1 + ridge2 + ridge3) * (0.35 + valleyCarve * 0.85) + backPeaks - 5.4;
}

function createCircuitDeckTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const bgGrad = ctx.createRadialGradient(256, 256, 12, 256, 256, 256);
    bgGrad.addColorStop(0, '#1B4994');
    bgGrad.addColorStop(0.55, '#0F2A63');
    bgGrad.addColorStop(1, '#08183D');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = 'rgba(168, 226, 124, 0.48)';
    ctx.lineWidth = 2.5;
    [54, 108, 164, 218].forEach((r) => {
      ctx.beginPath();
      ctx.arc(256, 256, r, 0, Math.PI * 2);
      ctx.stroke();
    });

    ctx.strokeStyle = 'rgba(91, 164, 245, 0.42)';
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(256 + Math.cos(a) * 54, 256 + Math.sin(a) * 54);
      ctx.lineTo(256 + Math.cos(a) * 224, 256 + Math.sin(a) * 224);
      ctx.stroke();
    }

    const coreGrad = ctx.createRadialGradient(256, 256, 2, 256, 256, 36);
    coreGrad.addColorStop(0, '#E9FFD4');
    coreGrad.addColorStop(0.5, '#A8E27C');
    coreGrad.addColorStop(1, 'rgba(168, 226, 124, 0)');
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(256, 256, 36, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createOrganicMistTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 126);
    grad.addColorStop(0, 'rgba(182, 214, 255, 0.32)');
    grad.addColorStop(0.45, 'rgba(115, 164, 232, 0.14)');
    grad.addColorStop(1, 'rgba(11, 31, 75, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBokehParticleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(244, 255, 226, 1)');
    grad.addColorStop(0.35, 'rgba(168, 226, 124, 0.7)');
    grad.addColorStop(1, 'rgba(91, 164, 245, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMicroBumpTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 2) {
      for (let x = 0; x < 256; x += 4) {
        const v =
          122 +
          Math.floor(Math.sin(x * 0.08 + y * 0.11) * 12 + Math.cos(y * 0.25) * 8);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 4, 2);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createSkyBackdropMesh(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(95, 36, 24);
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#040C20');
    grad.addColorStop(0.32, '#0A1E48');
    grad.addColorStop(0.54, '#183C7D');
    grad.addColorStop(0.67, '#3463A8');
    grad.addColorStop(0.75, '#1D3C75');
    grad.addColorStop(1.0, '#051029');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 32, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  return new THREE.Mesh(geo, mat);
}

/** Builds a smooth organic sculpted mountain landscape with moonlit snow-mist peaks */
function createOrganicMountainTerrain(): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(88, 60, 72, 48);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const lowCol = new THREE.Color('#09193A');
  const midCol = new THREE.Color('#153166');
  const ridgeCol = new THREE.Color('#4A79BA');
  const mistPeakCol = new THREE.Color('#B5D4F7');

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = mountainHeight(x, z);
    pos.setY(i, h);

    const t = THREE.MathUtils.clamp((h + 6.5) / 8.8, 0, 1);
    const c = _color.copy(lowCol);
    if (t < 0.45) {
      c.lerp(midCol, t / 0.45);
    } else if (t < 0.8) {
      c.copy(midCol).lerp(ridgeCol, (t - 0.45) / 0.35);
    } else {
      c.copy(ridgeCol).lerp(mistPeakCol, (t - 0.8) / 0.2);
    }
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.06,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, -1.2, -10);
  return mesh;
}

/** Silky-smooth organic river-stone geometry (high-segment ellipsoid with subtle sculpted contour) */
function createOrganicPebbleGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.22, 24, 18);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = 1 + 0.09 * Math.sin(x * 7.2 + y * 5.0) * Math.cos(z * 6.2);
    pos.setXYZ(i, x * n * 1.22, y * n * 0.72, z * n * 0.94);
  }
  geo.computeVertexNormals();
  return geo;
}

export function CitadelCore3DCanvas({
  progress,
  subjectOffsetX = 0,
  explodeOverride = null,
  interactiveParallax = true,
  paused = false,
  subtleAtmosphere = false,
  workspaceCinematics = false,
  activeStage = 'dashboard',
  className = '',
}: CitadelCore3DCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef({
    progress,
    subjectOffsetX,
    explodeOverride,
    interactiveParallax,
    paused,
    subtleAtmosphere,
    workspaceCinematics,
    activeStage,
  });
  propsRef.current = {
    progress,
    subjectOffsetX,
    explodeOverride,
    interactiveParallax,
    paused,
    subtleAtmosphere,
    workspaceCinematics,
    activeStage,
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param) || '');
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = Math.max(300, container.clientWidth);
    const height = Math.max(280, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0B1F4B');
    scene.fog = new THREE.FogExp2('#132E66', 0.024);

    const camera = new THREE.PerspectiveCamera(39, width / height, 0.1, 180);
    camera.position.set(0.4, 1.3, 9.4);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvasEl = renderer.domElement;
    canvasEl.style.width = '100%';
    canvasEl.style.height = '100%';
    canvasEl.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(canvasEl);

    // Studio HDR-like reflection environment so sculpted clearcoat, sapphire & pearl-metal gleam organically
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const deckTexture = createCircuitDeckTexture(maxAniso);
    const mistTexture = createOrganicMistTexture();
    const bokehTexture = createBokehParticleTexture();
    const microBump = createMicroBumpTexture();

    // Twilight sky dome + organic alpine mountain landscape
    const skyDome = createSkyBackdropMesh();
    scene.add(skyDome);

    const terrain = createOrganicMountainTerrain();
    scene.add(terrain);

    // Layered soft volumetric mist puffs drifting gently across the mountain horizon
    const mistGroup = new THREE.Group();
    const mistGeo = new THREE.PlaneGeometry(14, 6.5);
    const mistMat = new THREE.MeshBasicMaterial({
      map: mistTexture,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const mistPlanes: { mesh: THREE.Mesh; baseX: number; speed: number }[] = [];
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(mistGeo, mistMat);
      const bx = (i - 3.5) * 7.2;
      m.position.set(bx, -2.5 + (i % 3) * 0.75, -12 - (i % 3) * 5.5);
      m.scale.set(1.2 + (i % 3) * 0.35, 0.9 + (i % 2) * 0.35, 1);
      mistGroup.add(m);
      mistPlanes.push({ mesh: m, baseX: bx, speed: 0.16 + (i % 4) * 0.06 });
    }
    scene.add(mistGroup);

    // 3-Point Warm/Cool Organic Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight('#9FD0FF', '#0C1E44', 1.3);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFF4DC', 2.45);
    keyLight.position.set(8.5, 12.0, 9.0);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 32;
      keyLight.shadow.camera.left = -7;
      keyLight.shadow.camera.right = 7;
      keyLight.shadow.camera.top = 7;
      keyLight.shadow.camera.bottom = -7;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#A8E27C', 1.7);
    rimLight.position.set(-8.5, 5.5, -7.0);
    scene.add(rimLight);

    const coreGlowLight = new THREE.PointLight('#A8E27C', 3.4, 12, 1.5);
    coreGlowLight.position.set(0, 0.6, 0.9);
    scene.add(coreGlowLight);

    // Organic Tactile PBR Materials (sculpted ceramic, satin royal titanium, pearlescent ivory, bioluminescent crystal)
    const pearlCeramicMat = new THREE.MeshPhysicalMaterial({
      color: '#ECE9DB',
      metalness: 0.12,
      roughness: 0.28,
      clearcoat: 0.85,
      clearcoatRoughness: 0.16,
      bumpMap: microBump,
      bumpScale: 0.008,
    });
    const satinRoyalMetal = new THREE.MeshPhysicalMaterial({
      color: '#1A408A',
      metalness: 0.82,
      roughness: 0.22,
      clearcoat: 0.55,
      bumpMap: microBump,
      bumpScale: 0.012,
    });
    const deepObsidianSlate = new THREE.MeshStandardMaterial({
      color: '#0D214C',
      metalness: 0.62,
      roughness: 0.42,
    });
    const organicLimeGold = new THREE.MeshPhysicalMaterial({
      color: '#A8E27C',
      emissive: '#3C7C20',
      emissiveIntensity: 0.45,
      metalness: 0.68,
      roughness: 0.16,
      clearcoat: 0.9,
    });
    const cyanRibbonMat = new THREE.MeshPhysicalMaterial({
      color: '#6BB4FF',
      emissive: '#226FE0',
      emissiveIntensity: 0.78,
      metalness: 0.25,
      roughness: 0.14,
      clearcoat: 1.0,
    });
    const bioCrystalMat = new THREE.MeshPhysicalMaterial({
      color: '#DCFFC2',
      emissive: '#78DF4B',
      emissiveIntensity: 1.0,
      metalness: 0.08,
      roughness: 0.06,
      clearcoat: 1.0,
      transparent: true,
      opacity: isSoftwareGl ? 0.88 : 0.95,
    });

    // =========================================================================
    // PURE ORGANIC 4-LAYER SCULPTED ARTIFACT (LatheGeometry + CatmullRom Ribbons)
    // =========================================================================
    const artifactRoot = new THREE.Group();
    scene.add(artifactRoot);

    // Glowing organic energy veins linking the 4 layers when exploded
    const filamentGroup = new THREE.Group();
    const filamentMat = new THREE.MeshBasicMaterial({
      color: '#A8E27C',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const spineCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -2.2, 0),
      new THREE.Vector3(0.05, -0.7, 0.05),
      new THREE.Vector3(-0.05, 0.7, -0.05),
      new THREE.Vector3(0, 2.2, 0),
    ]);
    const centerSpine = new THREE.Mesh(
      new THREE.TubeGeometry(spineCurve, 32, 0.018, 8, false),
      filamentMat
    );
    filamentGroup.add(centerSpine);

    for (let i = 0; i < 3; i++) {
      const a0 = (i / 3) * Math.PI * 2;
      const helixPts: THREE.Vector3[] = [];
      for (let s = 0; s <= 14; s++) {
        const t = s / 14;
        const a = a0 + t * Math.PI * 1.4;
        const r = 0.82 + Math.sin(t * Math.PI) * 0.32;
        helixPts.push(new THREE.Vector3(Math.cos(a) * r, (t - 0.5) * 4.0, Math.sin(a) * r));
      }
      const strand = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helixPts), 36, 0.01, 6, false),
        filamentMat
      );
      filamentGroup.add(strand);
    }
    artifactRoot.add(filamentGroup);

    // --- LAYER 4 (UPPER CANOPY): SOCRATIC AI ENGINE ---
    const layerCrown = new THREE.Group();
    const crownProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.75, 0.02),
      new THREE.Vector2(1.18, 0.14),
      new THREE.Vector2(1.24, 0.25),
      new THREE.Vector2(1.02, 0.34),
      new THREE.Vector2(0.52, 0.3),
      new THREE.Vector2(0.0, 0.24),
    ];
    const crownShellGeo = new THREE.LatheGeometry(crownProfile, 56);
    const crownShell = new THREE.Mesh(crownShellGeo, pearlCeramicMat);
    crownShell.castShadow = !isSoftwareGl;
    layerCrown.add(crownShell);

    const crownAccentRim = new THREE.Mesh(
      new THREE.TorusGeometry(1.14, 0.036, 20, 72),
      organicLimeGold
    );
    crownAccentRim.rotation.x = Math.PI / 2;
    crownAccentRim.position.y = 0.25;
    layerCrown.add(crownAccentRim);

    // Organic sculpted droplet crystal core (LatheGeometry teardrop)
    const heartProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.24, 0.14),
      new THREE.Vector2(0.38, 0.42),
      new THREE.Vector2(0.32, 0.72),
      new THREE.Vector2(0.14, 1.02),
      new THREE.Vector2(0.0, 1.2),
    ];
    const heartCrystal = new THREE.Mesh(
      new THREE.LatheGeometry(heartProfile, 32),
      bioCrystalMat
    );
    heartCrystal.position.y = 0.26;
    layerCrown.add(heartCrystal);

    // Flowing organic orbital ribbon cradling the crystal
    const ribbonPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 48; i++) {
      const t = (i / 48) * Math.PI * 2;
      ribbonPts.push(
        new THREE.Vector3(
          Math.cos(t) * 0.74,
          0.74 + Math.sin(t * 2) * 0.22,
          Math.sin(t) * 0.74
        )
      );
    }
    const orbitalRibbon = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ribbonPts, true), 64, 0.028, 12, true),
      cyanRibbonMat
    );
    layerCrown.add(orbitalRibbon);

    layerCrown.position.y = 0.96;
    artifactRoot.add(layerCrown);

    // --- LAYER 3 (PRECISION HALVING CORE): O(log n) CORE ---
    const layerAstrolabe = new THREE.Group();
    const outerFluidRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.56, 0.088, 24, 88),
      satinRoyalMetal
    );
    outerFluidRing.rotation.x = Math.PI / 2;
    layerAstrolabe.add(outerFluidRing);

    // Sculpted wave-ring filigree in lime-gold
    const wavePts: THREE.Vector3[] = [];
    for (let i = 0; i <= 64; i++) {
      const t = (i / 64) * Math.PI * 2;
      wavePts.push(
        new THREE.Vector3(
          Math.cos(t) * 1.26,
          Math.sin(t * 4) * 0.09,
          Math.sin(t) * 1.26
        )
      );
    }
    const waveFiligree = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wavePts, true), 72, 0.032, 12, true),
      organicLimeGold
    );
    layerAstrolabe.add(waveFiligree);

    // Smooth curved halving bridge + luminous pearl center orb
    const bridgeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.42, 0, 0),
      new THREE.Vector3(-0.6, 0.12, 0),
      new THREE.Vector3(0, 0.16, 0),
      new THREE.Vector3(0.6, 0.12, 0),
      new THREE.Vector3(1.42, 0, 0),
    ]);
    const halvingArc = new THREE.Mesh(
      new THREE.TubeGeometry(bridgeCurve, 32, 0.042, 12, false),
      cyanRibbonMat
    );
    layerAstrolabe.add(halvingArc);

    const centralOrb = new THREE.Mesh(new THREE.SphereGeometry(0.27, 32, 24), bioCrystalMat);
    centralOrb.position.y = 0.12;
    layerAstrolabe.add(centralOrb);

    layerAstrolabe.position.y = 0.36;
    artifactRoot.add(layerAstrolabe);

    // --- LAYER 2 (ALGORITHMIC SANCTUARY BASIN): 3D CITADEL LAB ---
    const layerCitadelDeck = new THREE.Group();
    const basinProfile = [
      new THREE.Vector2(0.0, -0.22),
      new THREE.Vector2(1.22, -0.22),
      new THREE.Vector2(1.68, -0.06),
      new THREE.Vector2(1.86, 0.08),
      new THREE.Vector2(1.8, 0.16),
      new THREE.Vector2(1.62, 0.15),
      new THREE.Vector2(0.0, 0.12),
    ];
    const basinHull = new THREE.Mesh(new THREE.LatheGeometry(basinProfile, 64), deepObsidianSlate);
    basinHull.castShadow = !isSoftwareGl;
    basinHull.receiveShadow = !isSoftwareGl;
    layerCitadelDeck.add(basinHull);

    const deckTopMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: deckTexture,
      roughness: 0.32,
      metalness: 0.42,
    });
    const deckDisc = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.62, 0.03, 56), deckTopMat);
    deckDisc.position.y = 0.155;
    layerCitadelDeck.add(deckDisc);

    const basinEdgeGlow = new THREE.Mesh(
      new THREE.TorusGeometry(1.82, 0.032, 18, 72),
      cyanRibbonMat
    );
    basinEdgeGlow.rotation.x = Math.PI / 2;
    basinEdgeGlow.position.y = 0.11;
    layerCitadelDeck.add(basinEdgeGlow);

    // 5 Sleek Organic Tapered Spire Crystals (LatheGeometry silhouettes; center spire = midpoint highlight)
    const spireProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.14, 0.04),
      new THREE.Vector2(0.12, 0.45),
      new THREE.Vector2(0.075, 0.82),
      new THREE.Vector2(0.0, 1.0),
    ];
    const organicSpireGeo = new THREE.LatheGeometry(spireProfile, 24);
    const spireHeights = [0.5, 0.72, 1.08, 0.76, 0.54];
    spireHeights.forEach((h, i) => {
      const x = (i - 2) * 0.55;
      const isMid = i === 2;
      const spire = new THREE.Mesh(
        organicSpireGeo,
        isMid ? organicLimeGold : pearlCeramicMat
      );
      spire.scale.set(isMid ? 1.15 : 0.92, h, isMid ? 1.15 : 0.92);
      spire.position.set(x, 0.16, 0);
      layerCitadelDeck.add(spire);
    });

    layerCitadelDeck.position.y = -0.32;
    artifactRoot.add(layerCitadelDeck);

    // --- LAYER 1 (SCULPTED FOUNDATION): PRIVATE HISTORY VAULT ---
    const layerFoundation = new THREE.Group();
    const hullProfile = [
      new THREE.Vector2(0.0, -1.25),
      new THREE.Vector2(0.28, -1.1),
      new THREE.Vector2(0.76, -0.78),
      new THREE.Vector2(1.24, -0.35),
      new THREE.Vector2(1.52, 0.08),
      new THREE.Vector2(1.42, 0.24),
      new THREE.Vector2(0.0, 0.24),
    ];
    const keelHull = new THREE.Mesh(new THREE.LatheGeometry(hullProfile, 64), satinRoyalMetal);
    layerFoundation.add(keelHull);

    const upperVaultTrim = new THREE.Mesh(
      new THREE.TorusGeometry(1.48, 0.042, 18, 72),
      organicLimeGold
    );
    upperVaultTrim.rotation.x = Math.PI / 2;
    upperVaultTrim.position.y = 0.12;
    layerFoundation.add(upperVaultTrim);

    const midVaultTrim = new THREE.Mesh(
      new THREE.TorusGeometry(1.08, 0.03, 16, 56),
      cyanRibbonMat
    );
    midVaultTrim.rotation.x = Math.PI / 2;
    midVaultTrim.position.y = -0.45;
    layerFoundation.add(midVaultTrim);

    layerFoundation.position.y = -0.96;
    artifactRoot.add(layerFoundation);

    // =========================================================================
    // SCULPTED SANCTUARY LANDING PEDESTAL + SHOCKWAVE (Stage 04 Impact)
    // =========================================================================
    const sanctuaryGroup = new THREE.Group();
    sanctuaryGroup.position.y = -5.6;
    const pedProfile = [
      new THREE.Vector2(0.0, -0.4),
      new THREE.Vector2(3.6, -0.4),
      new THREE.Vector2(3.3, 0.05),
      new THREE.Vector2(2.85, 0.16),
      new THREE.Vector2(0.0, 0.16),
    ];
    const pedestal = new THREE.Mesh(new THREE.LatheGeometry(pedProfile, 56), deepObsidianSlate);
    pedestal.receiveShadow = !isSoftwareGl;
    sanctuaryGroup.add(pedestal);

    const pedestalRim = new THREE.Mesh(
      new THREE.TorusGeometry(3.05, 0.045, 16, 72),
      cyanRibbonMat
    );
    pedestalRim.rotation.x = Math.PI / 2;
    pedestalRim.position.y = 0.14;
    sanctuaryGroup.add(pedestalRim);

    const shockwaveMat = new THREE.MeshBasicMaterial({
      color: '#A8E27C',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const shockwaveRing = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.1, 64), shockwaveMat);
    shockwaveRing.rotation.x = -Math.PI / 2;
    shockwaveRing.position.y = 0.18;
    sanctuaryGroup.add(shockwaveRing);
    scene.add(sanctuaryGroup);

    // =========================================================================
    // FLOATING ORGANIC RIVER-STONES & SOFT BOKEH SPORES (ASCEND atmosphere)
    // =========================================================================
    const pebbleCount = 26;
    const pebbleGeo = createOrganicPebbleGeometry();
    const pebbleMat = new THREE.MeshStandardMaterial({
      color: '#34558E',
      roughness: 0.72,
      metalness: 0.18,
    });
    const pebbleInst = new THREE.InstancedMesh(pebbleGeo, pebbleMat, pebbleCount);
    const pebbleData: { x: number; y: number; z: number; s: number; spd: number; phase: number }[] = [];
    for (let i = 0; i < pebbleCount; i++) {
      const angle = (i / pebbleCount) * Math.PI * 2 + (i % 3) * 0.45;
      const radius = 4.4 + (i % 5) * 1.55;
      const y = -2.6 + ((i * 1.43) % 5.8);
      const s = 0.36 + ((i * 29) % 100) / 185;
      pebbleData.push({
        x: Math.cos(angle) * radius,
        y,
        z: -1.6 - Math.abs(Math.sin(angle)) * 4.8 - (i % 4) * 0.85,
        s,
        spd: 0.26 + (i % 4) * 0.1,
        phase: i * 0.72,
      });
      _color.set(i % 4 === 0 ? '#658CC9' : '#26447A');
      pebbleInst.setColorAt(i, _color);
    }
    pebbleInst.frustumCulled = false;
    scene.add(pebbleInst);

    const moteCount = 130;
    const motePositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const a = (i / moteCount) * Math.PI * 2 * 5;
      const r = 2.0 + ((i * 37) % 100) / 9.5;
      motePositions[i * 3] = Math.cos(a) * r;
      motePositions[i * 3 + 1] = -3.8 + ((i * 71) % 100) / 10;
      motePositions[i * 3 + 2] = Math.sin(a) * r - 2.2;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    const moteMat = new THREE.PointsMaterial({
      map: bokehTexture,
      size: 0.22,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const motes = new THREE.Points(moteGeo, moteMat);
    scene.add(motes);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Smooth pointer parallax
    const pointerTarget = { x: 0, y: 0 };
    const pointerSmooth = { x: 0, y: 0 };
    const handlePointerMove = (e: PointerEvent) => {
      if (!propsRef.current.interactiveParallax) return;
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      pointerTarget.x = THREE.MathUtils.clamp(nx, -1, 1);
      pointerTarget.y = THREE.MathUtils.clamp(ny, -1, 1);
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    let viewportWidth = width;
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(300, Math.round(entry.contentRect.width));
        const h = Math.max(280, Math.round(entry.contentRect.height));
        viewportWidth = w;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    canvasEl.addEventListener('webglcontextlost', handleContextLost, false);

    let smoothedProgress = propsRef.current.progress;
    let smoothedExplode = 0;
    let smoothedMacro = 0;
    let smoothedCrown = 0;
    let smoothedLanding = 0;
    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 75);
        }
      };
      frameId = window.setTimeout(poll, 6);
    }

    function tick() {
      if (disposed) return;

      if (propsRef.current.paused) {
        lastTime = performance.now();
        frameId = window.setTimeout(tick, 220);
        return;
      }

      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const elapsed = now * 0.001;

      const {
        progress: targetProgress,
        subjectOffsetX: rawOffsetX,
        explodeOverride: expOverride,
        subtleAtmosphere: isSubtle,
        workspaceCinematics: isWorkspaceCinema,
        activeStage: currentStage,
      } = propsRef.current;

      smoothedProgress = THREE.MathUtils.damp(smoothedProgress, targetProgress, 5.8, dt);
      pointerSmooth.x = THREE.MathUtils.damp(pointerSmooth.x, pointerTarget.x, 4.0, dt);
      pointerSmooth.y = THREE.MathUtils.damp(pointerSmooth.y, pointerTarget.y, 4.0, dt);

      const p = smoothedProgress;

      let targetExplodeVal: number;
      let targetMacroVal: number;
      let targetCrownVal = 0;
      let targetLandingVal: number;
      let dynamicOffsetX = rawOffsetX;

      if (isWorkspaceCinema) {
        // Exact per-topic signature 3D choreography with generous side framing (zero text overlap!)
        targetMacroVal = currentStage === 'simulation' ? 1 : 0;
        targetExplodeVal = currentStage === 'learn' ? 1 : 0;
        targetCrownVal = currentStage === 'tutor' ? 1 : 0;
        targetLandingVal = currentStage === 'quizzes' ? 1 : 0;

        if (currentStage === 'learn') {
          dynamicOffsetX = 0.0;
        } else if (currentStage === 'tutor') {
          dynamicOffsetX = -2.45;
        } else {
          dynamicOffsetX = 2.45;
        }
      } else {
        targetExplodeVal = smoothstep(0.46, 0.62, p) * (1 - smoothstep(0.8, 0.92, p));
        targetMacroVal = smoothstep(0.2, 0.36, p) * (1 - smoothstep(0.48, 0.6, p));
        targetLandingVal = smoothstep(0.82, 0.98, p);
      }

      // Auto-center horizontally on narrow mobile screens so the 3D subject never clips off-edge
      const responsiveOffsetX = viewportWidth < 1024 ? 0 : dynamicOffsetX;

      const finalTargetExplode =
        expOverride !== null && expOverride !== undefined ? expOverride : targetExplodeVal;
      smoothedExplode = THREE.MathUtils.damp(smoothedExplode, finalTargetExplode, 5.2, dt);
      smoothedMacro = THREE.MathUtils.damp(smoothedMacro, targetMacroVal, 5.0, dt);
      smoothedCrown = THREE.MathUtils.damp(smoothedCrown, targetCrownVal, 5.0, dt);
      smoothedLanding = THREE.MathUtils.damp(smoothedLanding, targetLandingVal, 5.0, dt);

      const ex = smoothedExplode;
      const macroWeight = smoothedMacro;
      const crownFocusWeight = smoothedCrown;
      const landingWeight = smoothedLanding;

      // Organic floating levitation & smooth orbital presentation
      const floatBob = Math.sin(elapsed * 1.35) * 0.14 * (1 - landingWeight * 0.78);
      artifactRoot.position.x = THREE.MathUtils.damp(
        artifactRoot.position.x,
        responsiveOffsetX,
        4.4,
        dt
      );
      artifactRoot.position.y =
        floatBob - landingWeight * 0.72 - crownFocusWeight * 0.45 - (isWorkspaceCinema ? ex * 0.38 : 0);
      artifactRoot.rotation.y =
        elapsed * 0.26 + p * Math.PI * (isWorkspaceCinema ? 3.2 : 1.65) + pointerSmooth.x * 0.34;
      artifactRoot.rotation.x =
        0.15 * (1 - ex) - macroWeight * 0.22 + crownFocusWeight * 0.18 + pointerSmooth.y * 0.12;
      artifactRoot.rotation.z = -0.09 * (1 - ex) * (1 - landingWeight) + crownFocusWeight * 0.08;

      // Smooth vertical layer separation
      layerCrown.position.y = 0.96 + ex * 1.02 + crownFocusWeight * 0.28;
      layerCrown.rotation.y = elapsed * (0.42 + crownFocusWeight * 0.65);
      heartCrystal.rotation.y = -elapsed * (0.9 + crownFocusWeight * 1.1);
      orbitalRibbon.rotation.z = Math.sin(elapsed * 0.7) * (0.28 + crownFocusWeight * 0.22);
      orbitalRibbon.rotation.y = elapsed * (0.65 + crownFocusWeight * 0.75);

      layerAstrolabe.position.y = 0.36 + ex * 0.34;
      layerAstrolabe.rotation.y = -elapsed * (0.6 + macroWeight * 0.85);

      layerCitadelDeck.position.y = -0.32 - ex * 0.3;
      layerCitadelDeck.rotation.y = elapsed * 0.18;

      layerFoundation.position.y = -0.96 - ex * 0.92;
      layerFoundation.rotation.y = -elapsed * 0.15;

      filamentMat.opacity = Math.max(ex * 0.72, crownFocusWeight * 0.36);
      filamentGroup.scale.y = 0.62 + ex * 0.52;
      filamentGroup.rotation.y = elapsed * 0.45;
      coreGlowLight.intensity = 3.4 + macroWeight * 1.8 + crownFocusWeight * 2.2;

      sanctuaryGroup.position.x = artifactRoot.position.x;
      sanctuaryGroup.position.y = THREE.MathUtils.lerp(-6.0, -2.65, landingWeight);
      const wavePulse = (elapsed * 0.85) % 1;
      shockwaveRing.scale.setScalar(0.85 + wavePulse * 1.5);
      shockwaveMat.opacity = landingWeight * (1 - wavePulse) * 0.82;

      // Mobile-aware camera pullback + clean side framing in workspace cinema mode
      const mobilePullback = viewportWidth < 768 ? 4.1 : 0;
      const backdropPullback = isSubtle ? 1.8 : 0;
      const mobileLookYOffset = viewportWidth < 768 ? 0.62 : 0;
      const baseZ =
        (isWorkspaceCinema ? 9.4 : 8.6) +
        mobilePullback +
        backdropPullback -
        macroWeight * (isWorkspaceCinema ? 1.75 : 3.25) +
        ex * (isWorkspaceCinema ? 3.55 : 2.35) -
        crownFocusWeight * 1.55 +
        landingWeight * 0.45;
      const baseY =
        1.1 -
        macroWeight * 0.3 +
        ex * 0.12 +
        crownFocusWeight * 0.65 -
        landingWeight * 0.42;
      const baseX =
        responsiveOffsetX * (isWorkspaceCinema ? 0.08 : 0.32) +
        Math.sin(p * Math.PI * (isWorkspaceCinema ? 2.4 : 2.0)) * 0.55 +
        pointerSmooth.x * 0.42;
      _camPosTarget.set(baseX, baseY - pointerSmooth.y * 0.28, baseZ);
      camera.position.lerp(_camPosTarget, 1 - Math.exp(-5.0 * dt));

      _lookAtTarget.set(
        responsiveOffsetX * (isWorkspaceCinema ? 0.16 : 0.54),
        artifactRoot.position.y +
          0.08 +
          macroWeight * 0.14 +
          crownFocusWeight * 0.58 +
          (isWorkspaceCinema ? ex * 0.45 : 0) +
          mobileLookYOffset,
        0
      );
      _currentLookAt.lerp(_lookAtTarget, 1 - Math.exp(-6.0 * dt));
      camera.lookAt(_currentLookAt);

      // Drift atmospheric mist planes across alpine mountain peaks
      for (const mp of mistPlanes) {
        mp.mesh.position.x = mp.baseX + Math.sin(elapsed * mp.speed + mp.baseX) * 2.4;
      }

      // Gently float organic river-stone pebbles
      for (let i = 0; i < pebbleCount; i++) {
        const d = pebbleData[i];
        _dummy.position.set(
          d.x + responsiveOffsetX * 0.5,
          d.y + Math.sin(elapsed * d.spd + d.phase) * 0.32,
          d.z
        );
        _dummy.rotation.set(
          elapsed * 0.14 + d.phase,
          elapsed * 0.2 + d.phase,
          0
        );
        _dummy.scale.setScalar(d.s);
        _dummy.updateMatrix();
        pebbleInst.setMatrixAt(i, _dummy.matrix);
      }
      pebbleInst.instanceMatrix.needsUpdate = true;

      motes.rotation.y = elapsed * 0.035;
      motes.position.y = Math.sin(elapsed * 0.32) * 0.22;

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else if (propsRef.current.subtleAtmosphere) {
        frameId = window.setTimeout(tick, 50);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('pointermove', handlePointerMove);
      canvasEl.removeEventListener('webglcontextlost', handleContextLost);
      resizeObserver.disconnect();

      deckTexture.dispose();
      mistTexture.dispose();
      bokehTexture.dispose();
      microBump.dispose();
      envTex.dispose();
      skyDome.geometry.dispose();
      (skyDome.material as THREE.MeshBasicMaterial).map?.dispose();
      (skyDome.material as THREE.MeshBasicMaterial).dispose();

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });
      moteGeo.dispose();
      moteMat.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      data-testid="citadel-core-3d-canvas"
      className={`w-full h-full ${className}`}
      aria-hidden="true"
    />
  );
}
