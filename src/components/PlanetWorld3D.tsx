import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MAPS } from '../shared/maps';
import { MapDefinition, MapId } from '../shared/types';

interface PlanetWorld3DProps {
  mode: 'backdrop' | 'solar-picker';
  selectedMapId: MapId;
  onSelectMap?: (mapId: MapId) => void;
  className?: string;
}

const _camTarget = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _tmpVec = new THREE.Vector3();
const _tmpColor = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function seededNoise(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233 + seed * 37.719) * 43758.5453;
  return n - Math.floor(n);
}

function createPlanetSurfaceTexture(
  map: MapDefinition,
  maxAniso: number
): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const vis = map.planetVisual;
  const seed = MAPS.findIndex((m) => m.id === map.id) + 1;

  // Base gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, vis.accent);
  grad.addColorStop(0.22, vis.primary);
  grad.addColorStop(0.5, vis.secondary);
  grad.addColorStop(0.78, vis.primary);
  grad.addColorStop(1, vis.accent);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  if (vis.biome === 'saturn') {
    // Rich horizontal gas giant cloud bands
    const bands = [
      '#F8E3B4', '#D9A764', '#F4D59A', '#B8773B',
      '#EFE0BA', '#C98F4D', '#F8E6BD', '#A96B36',
      '#EAD2A0', '#D49A57', '#F7E1B5',
    ];
    let y = 0;
    for (let i = 0; i < 24; i++) {
      const bh = 8 + seededNoise(i, 3, seed) * 14;
      ctx.fillStyle = bands[i % bands.length];
      ctx.globalAlpha = 0.52 + seededNoise(i, 7, seed) * 0.35;
      ctx.fillRect(0, y, w, bh + 2);
      y += bh * 0.92;
      if (y > h) break;
    }
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = '#FFFBEB';
    for (let i = 0; i < 18; i++) {
      const sy = seededNoise(i, 11, seed) * h;
      const sx = seededNoise(i, 17, seed) * w;
      ctx.beginPath();
      ctx.ellipse(sx, sy, 48 + (i % 5) * 16, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (vis.biome === 'cyber') {
    ctx.fillStyle = '#090F1D';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.42)';
    ctx.lineWidth = 1.5;
    for (let x = 0; x < w; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 20) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#38BDF8';
    for (let i = 0; i < 70; i++) {
      const px = Math.floor(seededNoise(i, 2, seed) * (w / 24)) * 24;
      const py = Math.floor(seededNoise(i, 5, seed) * (h / 20)) * 20;
      ctx.fillRect(px - 2, py - 2, 5, 5);
    }
  } else if (vis.biome === 'lava') {
    ctx.fillStyle = '#191114';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 42; i++) {
      ctx.strokeStyle = i % 3 === 0 ? '#FACC15' : '#F97316';
      ctx.lineWidth = 1.5 + (i % 3);
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      let x = seededNoise(i, 1, seed) * w;
      let y = seededNoise(i, 2, seed) * h;
      ctx.moveTo(x, y);
      for (let s = 0; s < 5; s++) {
        x += (seededNoise(i + s, 9, seed) - 0.5) * 68;
        y += (seededNoise(i + s, 13, seed) - 0.5) * 44;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else if (vis.biome === 'ice') {
    ctx.fillStyle = '#DCF2FF';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 32; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(56, 189, 248, 0.35)' : 'rgba(14, 116, 144, 0.25)';
      ctx.beginPath();
      ctx.ellipse(
        seededNoise(i, 4, seed) * w,
        seededNoise(i, 8, seed) * h,
        24 + seededNoise(i, 12, seed) * 55,
        10 + seededNoise(i, 15, seed) * 20,
        seededNoise(i, 20, seed) * Math.PI,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(2, 132, 199, 0.45)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 28; i++) {
      ctx.beginPath();
      const sx = seededNoise(i, 3, seed) * w;
      const sy = seededNoise(i, 6, seed) * h;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (seededNoise(i, 19, seed) - 0.5) * 90, sy + (seededNoise(i, 21, seed) - 0.5) * 60);
      ctx.stroke();
    }
  } else if (vis.biome === 'desert') {
    ctx.fillStyle = '#D97706';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 7) {
      ctx.strokeStyle = y % 14 === 0 ? 'rgba(253, 230, 138, 0.42)' : 'rgba(120, 53, 15, 0.28)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 16) {
        const wy = y + Math.sin(x * 0.03 + y * 0.08) * 6;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = 'rgba(146, 64, 14, 0.34)';
      ctx.beginPath();
      ctx.arc(seededNoise(i, 1, seed) * w, seededNoise(i, 2, seed) * h, 6 + (i % 4) * 5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Ocean / Forest / Cosmos organic continents & ribbons
    for (let i = 0; i < 42; i++) {
      const cx = seededNoise(i, 2, seed) * w;
      const cy = 24 + seededNoise(i, 5, seed) * (h - 48);
      const rx = 20 + seededNoise(i, 8, seed) * 58;
      const ry = 12 + seededNoise(i, 11, seed) * 32;
      ctx.fillStyle =
        vis.biome === 'ocean'
          ? i % 3 === 0
            ? '#34D399'
            : '#0EA5E9'
          : vis.biome === 'forest'
          ? i % 2 === 0
            ? '#10B981'
            : '#047857'
          : i % 2 === 0
          ? '#A855F7'
          : '#6366F1';
      ctx.globalAlpha = 0.68;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, seededNoise(i, 14, seed) * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function createCloudTexture(seed: number, tint: string): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  ctx.fillStyle = tint;
  for (let i = 0; i < 48; i++) {
    const cx = seededNoise(i, 3, seed + 20) * w;
    const cy = 14 + seededNoise(i, 6, seed + 20) * (h - 28);
    const rx = 18 + seededNoise(i, 9, seed + 20) * 42;
    const ry = 4 + seededNoise(i, 12, seed + 20) * 9;
    ctx.globalAlpha = 0.16 + seededNoise(i, 15, seed + 20) * 0.24;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createRingTexture(primaryColor: string): THREE.CanvasTexture {
  const w = 256;
  const h = 32;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  for (let x = 0; x < w; x++) {
    const u = x / w;
    // Concentric bands + Cassini gap around u = 0.62
    const gap = Math.abs(u - 0.62) < 0.055 ? 0.08 : 1;
    const band = (0.45 + 0.45 * Math.sin(u * 42) * Math.cos(u * 13)) * gap;
    const edgeFade = Math.sin(Math.min(1, Math.max(0, u)) * Math.PI);
    ctx.fillStyle = primaryColor;
    ctx.globalAlpha = Math.max(0.05, Math.min(0.92, band * edgeFade));
    ctx.fillRect(x, 0, 1, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface PlanetNode {
  map: MapDefinition;
  group: THREE.Group;
  core: THREE.Mesh;
  clouds: THREE.Mesh;
  moonPivot?: THREE.Group;
  basePos: THREE.Vector3;
  rotSpeed: number;
}

export const PlanetWorld3D: React.FC<PlanetWorld3DProps> = ({
  mode,
  selectedMapId,
  onSelectMap,
  className = '',
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const selectedRef = useRef<MapId>(selectedMapId);
  const onSelectRef = useRef(onSelectMap);
  const modeRef = useRef(mode);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  selectedRef.current = selectedMapId;
  onSelectRef.current = onSelectMap;
  modeRef.current = mode;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const isSoftwareGl = detectSoftwareWebGL();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 500);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#060913');
    scene.fog = new THREE.FogExp2('#060913', 0.016);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      mode === 'backdrop' ? 42 : 44,
      (container.clientWidth || 800) / Math.max(1, container.clientHeight || 500),
      0.1,
      140
    );

    // Three-point warm/cool studio & solar rig
    const hemiLight = new THREE.HemisphereLight('#93C5FD', '#1E1B4B', 0.65);
    scene.add(hemiLight);

    const sunKey = new THREE.DirectionalLight('#FFF7ED', 2.45);
    sunKey.position.set(12, 8, 11);
    scene.add(sunKey);

    const rimLight = new THREE.PointLight('#38BDF8', 18, 45);
    rimLight.position.set(-10, -4, -9);
    scene.add(rimLight);

    // Instanced Multi-Tint Starfield
    const disposables: Array<{ dispose: () => void }> = [envTarget];
    const starCount = 520;
    const starGeo = new THREE.SphereGeometry(0.055, 6, 6);
    const starMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
    disposables.push(starGeo, starMat);

    const stars = new THREE.InstancedMesh(starGeo, starMat, starCount);
    const dummy = new THREE.Object3D();
    const starPalette = ['#FFFFFF', '#BAE6FD', '#FDE68A', '#DDD6FE'];
    for (let i = 0; i < starCount; i++) {
      const r = 24 + seededNoise(i, 1, 99) * 42;
      const theta = seededNoise(i, 2, 99) * Math.PI * 2;
      const phi = Math.acos(2 * seededNoise(i, 3, 99) - 1);
      dummy.position.set(
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.cos(phi),
        r * Math.sin(phi) * Math.sin(theta)
      );
      const s = 0.5 + seededNoise(i, 4, 99) * 1.4;
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      stars.setMatrixAt(i, dummy.matrix);
      _tmpColor.set(starPalette[i % starPalette.length]);
      stars.setColorAt(i, _tmpColor);
    }
    stars.instanceMatrix.needsUpdate = true;
    if (stars.instanceColor) stars.instanceColor.needsUpdate = true;
    stars.computeBoundingSphere();
    scene.add(stars);

    // Build all 8 composite multi-part 3D planets
    const sphereGeo = new THREE.SphereGeometry(1, 48, 36);
    const cloudGeo = new THREE.SphereGeometry(1.028, 36, 28);
    const atmoGeo = new THREE.SphereGeometry(1.08, 32, 24);
    const moonGeo = new THREE.SphereGeometry(0.16, 18, 14);
    const hitProxyGeo = new THREE.SphereGeometry(1.38, 16, 12);
    const hitProxyMat = new THREE.MeshBasicMaterial({ visible: false });
    disposables.push(sphereGeo, cloudGeo, atmoGeo, moonGeo, hitProxyGeo, hitProxyMat);

    const planetNodes = new Map<MapId, PlanetNode>();
    const clickableProxies: THREE.Mesh[] = [];

    const ringSpacing = 4.9;
    const total = MAPS.length;

    MAPS.forEach((mapDef, idx) => {
      const vis = mapDef.planetVisual;
      const group = new THREE.Group();

      // Arrange planets on an elliptical solar gallery arc for solar-picker, or centered for backdrop
      const arcAngle = (idx / total) * Math.PI * 2;
      const basePos =
        mode === 'solar-picker'
          ? new THREE.Vector3(
              Math.cos(arcAngle) * ringSpacing * 1.28,
              Math.sin(arcAngle * 2) * 0.45,
              Math.sin(arcAngle) * ringSpacing
            )
          : new THREE.Vector3(0, 0, 0);

      group.position.copy(basePos);
      group.scale.setScalar(vis.radius);
      group.rotation.z = vis.axialTilt;

      // 1. Core planetary sphere with procedural surface texture
      const surfaceTex = createPlanetSurfaceTexture(mapDef, maxAniso);
      disposables.push(surfaceTex);
      const coreMat = new THREE.MeshStandardMaterial({
        map: surfaceTex,
        roughness: vis.biome === 'ice' ? 0.25 : vis.biome === 'ocean' ? 0.35 : 0.72,
        metalness: vis.biome === 'cyber' ? 0.55 : vis.biome === 'ice' ? 0.2 : 0.08,
        emissive:
          vis.biome === 'lava'
            ? new THREE.Color('#7C2D12')
            : vis.biome === 'cyber'
            ? new THREE.Color('#083344')
            : new THREE.Color('#000000'),
        emissiveIntensity: vis.biome === 'lava' ? 0.55 : 0.35,
      });
      disposables.push(coreMat);
      const core = new THREE.Mesh(sphereGeo, coreMat);
      group.add(core);

      // 2. Swirling Cloud / Dust Layer
      const cloudTex = createCloudTexture(
        idx + 1,
        vis.biome === 'lava' ? '#FDBA74' : vis.biome === 'cosmos' ? '#DDD6FE' : '#FFFFFF'
      );
      disposables.push(cloudTex);
      const cloudMat = new THREE.MeshStandardMaterial({
        map: cloudTex,
        transparent: true,
        opacity: vis.biome === 'cyber' ? 0.12 : 0.55,
        depthWrite: false,
        roughness: 0.9,
      });
      disposables.push(cloudMat);
      const clouds = new THREE.Mesh(cloudGeo, cloudMat);
      group.add(clouds);

      // 3. Atmospheric Fresnel-style Rim Halo
      const atmoMat = new THREE.MeshBasicMaterial({
        color: vis.atmosphere,
        transparent: true,
        opacity: 0.18,
        side: THREE.BackSide,
        depthWrite: false,
      });
      disposables.push(atmoMat);
      const atmo = new THREE.Mesh(atmoGeo, atmoMat);
      group.add(atmo);

      // 4. Planetary Rings (Saturnus IX & ringed worlds)
      if (vis.hasRings) {
        const innerR = vis.biome === 'saturn' ? 1.32 : 1.38;
        const outerR = vis.biome === 'saturn' ? 2.28 : 1.72;
        const ringGeo = new THREE.RingGeometry(innerR, outerR, 72);
        // Remap UVs radially so striped ring texture wraps cleanly
        const posAttr = ringGeo.attributes.position;
        const uvAttr = ringGeo.attributes.uv;
        for (let vi = 0; vi < posAttr.count; vi++) {
          const vx = posAttr.getX(vi);
          const vy = posAttr.getY(vi);
          const rad = Math.hypot(vx, vy);
          const u = (rad - innerR) / Math.max(0.01, outerR - innerR);
          uvAttr.setXY(vi, u, 0.5);
        }
        const ringTex = createRingTexture(vis.ringColor || vis.accent);
        disposables.push(ringGeo, ringTex);

        const ringMat = new THREE.MeshStandardMaterial({
          map: ringTex,
          transparent: true,
          opacity: vis.biome === 'saturn' ? 0.92 : 0.52,
          side: THREE.DoubleSide,
          depthWrite: false,
          roughness: 0.45,
          metalness: vis.biome === 'cyber' ? 0.75 : 0.15,
        });
        disposables.push(ringMat);
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.rotation.x = Math.PI / 2;
        ringMesh.renderOrder = 2;
        group.add(ringMesh);
      }

      // 5. Orbiting Moonlet Satellite
      let moonPivot: THREE.Group | undefined;
      if (vis.hasMoon) {
        moonPivot = new THREE.Group();
        const moonMat = new THREE.MeshStandardMaterial({
          color: vis.accent,
          roughness: 0.78,
          metalness: 0.1,
        });
        disposables.push(moonMat);
        const moon = new THREE.Mesh(moonGeo, moonMat);
        moon.position.set(1.85, 0.22, 0);
        moonPivot.add(moon);
        group.add(moonPivot);
      }

      // 6. Invisible Raycast Hit Proxy for crisp tapping/clicking in 3D
      if (mode === 'solar-picker') {
        const hitMesh = new THREE.Mesh(hitProxyGeo, hitProxyMat);
        hitMesh.layers.set(1);
        hitMesh.userData.mapId = mapDef.id;
        group.add(hitMesh);
        clickableProxies.push(hitMesh);

        // Orbital selection ring beneath each planet
        const trackGeo = new THREE.RingGeometry(1.42, 1.47, 48);
        const trackMat = new THREE.MeshBasicMaterial({
          color: vis.atmosphere,
          transparent: true,
          opacity: 0.25,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        disposables.push(trackGeo, trackMat);
        const track = new THREE.Mesh(trackGeo, trackMat);
        track.rotation.x = Math.PI / 2;
        track.position.y = -1.35;
        group.add(track);
      }

      scene.add(group);
      planetNodes.set(mapDef.id, {
        map: mapDef,
        group,
        core,
        clouds,
        moonPivot,
        basePos,
        rotSpeed: vis.biome === 'saturn' ? 0.28 : 0.18,
      });
    });

    // In backdrop mode, keep only the active planet visible while keeping all pre-built for zero-hitch switching
    if (mode === 'backdrop') {
      for (const [id, node] of planetNodes.entries()) {
        node.group.visible = id === selectedRef.current;
      }
      camera.position.set(-1.35, 0.45, 4.35);
      camera.lookAt(0.45, -0.05, 0);
    } else {
      const initNode = planetNodes.get(selectedRef.current) || planetNodes.get('ocean')!;
      _tmpVec.copy(initNode.basePos).normalize();
      camera.position.copy(initNode.basePos).addScaledVector(_tmpVec, 4.1).add(new THREE.Vector3(0, 1.25, 0));
      camera.lookAt(initNode.basePos);
    }

    // OrbitControls for solar-picker mode
    let controls: OrbitControls | null = null;
    let userInteracting = false;
    let cameraGoalActive = true;
    let lastSelectedId = selectedRef.current;

    if (mode === 'solar-picker') {
      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.06;
      controls.enablePan = false;
      controls.minDistance = 2.6;
      controls.maxDistance = 15.5;
      const initNode = planetNodes.get(selectedRef.current);
      if (initNode) controls.target.copy(initNode.basePos);
      controls.update();

      controls.addEventListener('start', () => {
        userInteracting = true;
        cameraGoalActive = false;
      });
      controls.addEventListener('end', () => {
        userInteracting = false;
      });
    }

    // Raycasting for direct 3D planet clicking / tapping
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointerNdc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (modeRef.current !== 'solar-picker' || !onSelectRef.current) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 10) return; // ignore orbit drags

      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(clickableProxies, false);
      if (hits.length > 0) {
        const hitMapId = hits[0].object.userData.mapId as MapId | undefined;
        if (hitMapId) {
          onSelectRef.current(hitMapId);
        }
      }
    };

    if (mode === 'solar-picker') {
      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);
    }

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    const onContextRestored = () => {
      setWebglUnavailable(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());
      const currentSelected = selectedRef.current;

      if (currentSelected !== lastSelectedId) {
        lastSelectedId = currentSelected;
        cameraGoalActive = true;
        if (modeRef.current === 'backdrop') {
          for (const [id, node] of planetNodes.entries()) {
            node.group.visible = id === currentSelected;
          }
        }
      }

      // Spin planets, cloud layers, and orbiting moons
      for (const [id, node] of planetNodes.entries()) {
        if (!node.group.visible) continue;
        if (!prefersReducedMotion) {
          node.core.rotation.y += dt * node.rotSpeed;
          node.clouds.rotation.y += dt * (node.rotSpeed * 1.38);
          if (node.moonPivot) {
            node.moonPivot.rotation.y += dt * 0.65;
          }
        }
        const targetScale =
          modeRef.current === 'solar-picker' && id === currentSelected
            ? node.map.planetVisual.radius * 1.16
            : node.map.planetVisual.radius;
        const nextScale = THREE.MathUtils.damp(node.group.scale.x, targetScale, 6, dt);
        node.group.scale.setScalar(nextScale);
      }

      if (!prefersReducedMotion) {
        stars.rotation.y += dt * 0.008;
      }

      if (modeRef.current === 'solar-picker' && controls) {
        const focusNode = planetNodes.get(currentSelected);
        if (focusNode && cameraGoalActive && !userInteracting) {
          _lookTarget.copy(focusNode.basePos);
          _tmpVec.copy(focusNode.basePos).normalize();
          if (_tmpVec.lengthSq() < 0.01) _tmpVec.set(0, 0, 1);
          const dist = focusNode.map.planetVisual.hasRings ? 4.45 : 3.85;
          _camTarget.copy(focusNode.basePos).addScaledVector(_tmpVec, dist);
          _camTarget.y += 1.05;

          camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTarget.x, 4.5, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTarget.y, 4.5, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTarget.z, 4.5, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _lookTarget.x, 5.5, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _lookTarget.y, 5.5, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _lookTarget.z, 5.5, dt);

          if (camera.position.distanceTo(_camTarget) < 0.04) {
            cameraGoalActive = false;
          }
        }
        controls.update();
      } else if (modeRef.current === 'backdrop') {
        const focusNode = planetNodes.get(currentSelected);
        if (focusNode) {
          const isWide = (container?.clientWidth || 1000) >= 768;
          const targetCamX = isWide ? -1.45 : 0;
          const targetCamY = isWide ? 0.35 : -0.45;
          const targetCamZ = isWide ? 4.2 : 5.4;
          camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamX, 4, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamY, 4, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamZ, 4, dt);
          camera.lookAt(isWide ? 0.55 : 0, isWide ? -0.05 : 0.25, 0);
        }
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    if (isSoftwareGl) {
      renderer.render(scene, camera);
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls?.dispose();
      for (const item of disposables) {
        item.dispose();
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [mode]);

  const activeMap = MAPS.find((m) => m.id === selectedMapId) || MAPS[0];

  return (
    <div
      className={`relative h-full w-full overflow-hidden ${className}`}
      style={{
        background: `radial-gradient(circle at 65% 38%, ${activeMap.planetVisual.atmosphere}33 0%, #090E1C 58%, #04060E 100%)`,
      }}
    >
      {!webglUnavailable ? (
        <div ref={mountRef} className="h-full w-full" />
      ) : (
        <div className="flex h-full w-full items-center justify-center">
          <div
            className="h-44 w-44 rounded-full shadow-2xl"
            style={{
              background: `radial-gradient(circle at 32% 30%, ${activeMap.planetVisual.accent}, ${activeMap.planetVisual.primary} 55%, ${activeMap.planetVisual.secondary} 100%)`,
            }}
          />
        </div>
      )}
    </div>
  );
};
