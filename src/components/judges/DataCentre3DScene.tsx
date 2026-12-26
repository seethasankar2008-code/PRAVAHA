import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { RackUnit } from '../../engine/types';
import type { SelectedAsset, TwinLayerId } from './types';

interface DataCentre3DSceneProps {
  racks: RackUnit[];
  layer: TwinLayerId;
  cameraPreset: { pos: [number, number, number]; target: [number, number, number] };
  selectedAsset: SelectedAsset;
  onSelectAsset: (asset: SelectedAsset) => void;
  waterFlowLph: number;
  ambientTempC: number;
  highlightMode: boolean;
  gpuUtilPct: number;
}

function makeFloorTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#182436';
  ctx.fillRect(0, 0, size, size);

  // Subtle raised-floor tile grid
  const tiles = 8;
  const step = size / tiles;
  ctx.strokeStyle = '#24344B';
  ctx.lineWidth = 2;
  for (let i = 0; i <= tiles; i++) {
    ctx.beginPath();
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * step);
    ctx.lineTo(size, i * step);
    ctx.stroke();
  }

  // Subtle micro perforations
  ctx.fillStyle = 'rgba(130, 165, 205, 0.08)';
  for (let gx = 0; gx < tiles; gx++) {
    for (let gy = 0; gy < tiles; gy++) {
      if ((gx + gy) % 2 === 0) {
        for (let px = 12; px < step - 8; px += 10) {
          for (let py = 12; py < step - 8; py += 10) {
            ctx.fillRect(gx * step + px, gy * step + py, 3, 3);
          }
        }
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRackFrontTexture(isGpu: boolean): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0F1724';
  ctx.fillRect(0, 0, w, h);

  // Bezel border
  ctx.strokeStyle = '#334660';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  // Server blade units
  for (let y = 14; y < h - 18; y += 14) {
    ctx.fillStyle = '#182436';
    ctx.fillRect(12, y, w - 24, 10);
    // Mesh vent dots
    ctx.fillStyle = '#0A101A';
    for (let x = 18; x < w - 34; x += 6) {
      ctx.fillRect(x, y + 3, 3, 4);
    }
    // Status LEDs
    ctx.fillStyle = isGpu ? '#5BA8F5' : '#4FC2B7';
    ctx.fillRect(w - 28, y + 3, 5, 4);
    ctx.fillStyle = y % 28 === 0 ? '#6E63B8' : '#2D7D5B';
    ctx.fillRect(w - 20, y + 3, 4, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function tempHex(t: number): number {
  if (t > 32) return 0xb43c3c;
  if (t > 27.5) return 0xd48a29;
  if (t > 24.5) return 0x329a99;
  return 0x2f7ad1;
}

export const DataCentre3DScene: React.FC<DataCentre3DSceneProps> = ({
  racks,
  layer,
  cameraPreset,
  selectedAsset,
  onSelectAsset,
  waterFlowLph,
  ambientTempC,
  highlightMode,
  gpuUtilPct,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);

  // Mutable refs read inside animation loop without rebuilding the WebGL scene
  const targetCamPosRef = useRef(new THREE.Vector3(...cameraPreset.pos));
  const targetLookRef = useRef(new THREE.Vector3(...cameraPreset.target));
  const lerpingRef = useRef(true);
  const stateRef = useRef({
    layer,
    selectedAsset,
    waterFlowLph,
    ambientTempC,
    highlightMode,
    gpuUtilPct,
  });
  stateRef.current = { layer, selectedAsset, waterFlowLph, ambientTempC, highlightMode, gpuUtilPct };

  const rackMeshesRef = useRef<
    Map<
      string,
      {
        body: THREE.Mesh;
        strip: THREE.Mesh;
        glow: THREE.MeshBasicMaterial;
        stripMat: THREE.MeshStandardMaterial;
        bodyMat: THREE.MeshStandardMaterial;
      }
    >
  >(new Map());
  const airflowPointsRef = useRef<THREE.Points | null>(null);
  const waterPulsesRef = useRef<THREE.Mesh[]>([]);
  const powerBarsRef = useRef<THREE.MeshStandardMaterial[]>([]);
  const waterPipesRef = useRef<THREE.MeshStandardMaterial[]>([]);
  const sensorGroupRef = useRef<THREE.Group | null>(null);
  const fansRef = useRef<THREE.Object3D[]>([]);
  const selectionRingRef = useRef<THREE.Mesh | null>(null);
  const clickableMapRef = useRef<Map<THREE.Object3D, SelectedAsset>>(new Map());
  const onSelectRef = useRef(onSelectAsset);
  onSelectRef.current = onSelectAsset;

  // Trigger smooth camera transition on preset change
  useEffect(() => {
    targetCamPosRef.current.set(...cameraPreset.pos);
    targetLookRef.current.set(...cameraPreset.target);
    lerpingRef.current = true;
  }, [cameraPreset]);

  // Build Three.js scene ONCE
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    const width = container.clientWidth || 1280;
    const height = container.clientHeight || 720;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1220);
    scene.fog = new THREE.FogExp2(0x0b1220, 0.022);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 120);
    camera.position.set(...cameraPreset.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.minDistance = 5;
    controls.maxDistance = 30;
    controls.target.set(...cameraPreset.target);
    controls.update();

    // User dragging cancels auto-lerp immediately so presenter stays in full control
    const cancelLerp = () => {
      lerpingRef.current = false;
    };
    controls.addEventListener('start', cancelLerp);

    // Cinematic studio lighting
    const hemi = new THREE.HemisphereLight(0xc8e0ff, 0x1a283d, 1.15);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xf3f7ff, 1.9);
    keyLight.position.set(12, 18, 12);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(512, 512);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 45;
    keyLight.shadow.camera.left = -15;
    keyLight.shadow.camera.right = 15;
    keyLight.shadow.camera.top = 15;
    keyLight.shadow.camera.bottom = -15;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x88beff, 0.95);
    rimLight.position.set(-14, 9, -10);
    scene.add(rimLight);

    const accentPoint = new THREE.PointLight(0x6e63b8, 0.9, 28);
    accentPoint.position.set(0, 7, 0);
    scene.add(accentPoint);

    // Raised floor
    const floorTex = makeFloorTexture();
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(38, 30),
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.72,
        metalness: 0.25,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Subtle platform plinth under data hall
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(19.5, 0.14, 13.5),
      new THREE.MeshStandardMaterial({ color: 0x1f2d42, roughness: 0.55, metalness: 0.35 })
    );
    plinth.position.y = 0.07;
    plinth.receiveShadow = true;
    scene.add(plinth);

    // Back structural wall panel (cinematic architectural frame)
    const backWall = new THREE.Mesh(
      new THREE.BoxGeometry(19.5, 5.2, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x111c2d, roughness: 0.8, metalness: 0.2 })
    );
    backWall.position.set(0, 2.6, -6.75);
    backWall.receiveShadow = true;
    scene.add(backWall);

    // Subtle ceiling cable-tray beams
    for (const z of [-2.4, 2.2]) {
      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(15.2, 0.12, 0.22),
        new THREE.MeshStandardMaterial({ color: 0x2a3b55, roughness: 0.45, metalness: 0.6 })
      );
      beam.position.set(0, 4.35, z);
      scene.add(beam);
    }

    // Power Busways (overhead metallic rails feeding Zone A and Zone B)
    const powerMats: THREE.MeshStandardMaterial[] = [];
    for (const z of [-3.1, -1.3, 1.3, 3.1]) {
      const pm = new THREE.MeshStandardMaterial({
        color: 0xd99b3d,
        emissive: 0x5c3908,
        emissiveIntensity: 0.35,
        roughness: 0.35,
        metalness: 0.75,
      });
      powerMats.push(pm);
      const bus = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.14, 0.14), pm);
      bus.position.set(0.4, 3.65, z);
      bus.castShadow = true;
      scene.add(bus);
      clickableMapRef.current.set(bus, { kind: 'power', id: 'PDU-MAIN' });
    }
    powerBarsRef.current = powerMats;

    // Main UPS / PDU Switchgear units on East side
    const pduGroup = new THREE.Group();
    const pduMat = new THREE.MeshStandardMaterial({
      color: 0x29384d,
      roughness: 0.45,
      metalness: 0.55,
    });
    for (let i = 0; i < 2; i++) {
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.9, 2.0), pduMat);
      cab.position.set(7.4, 1.59, -1.6 + i * 2.8);
      cab.castShadow = true;
      cab.receiveShadow = true;
      pduGroup.add(cab);
      clickableMapRef.current.set(cab, { kind: 'power', id: 'PDU-MAIN' });

      const badge = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.18, 1.4),
        powerMats[0]
      );
      badge.position.set(6.64, 2.65, -1.6 + i * 2.8);
      pduGroup.add(badge);
    }
    scene.add(pduGroup);

    // Cooling Units (CRAC-01 & CDU-02) on West side with spinning fans
    const coolingMat = new THREE.MeshStandardMaterial({
      color: 0x24394a,
      roughness: 0.4,
      metalness: 0.5,
    });
    const fanList: THREE.Object3D[] = [];
    const coolingDefs: { id: 'CRAC-01' | 'CDU-02'; z: number }[] = [
      { id: 'CRAC-01', z: -2.0 },
      { id: 'CDU-02', z: 2.0 },
    ];
    for (const cdef of coolingDefs) {
      const unit = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.8, 2.5), coolingMat);
      unit.position.set(-7.1, 1.54, cdef.z);
      unit.castShadow = true;
      unit.receiveShadow = true;
      scene.add(unit);
      clickableMapRef.current.set(unit, { kind: 'cooling', id: cdef.id });

      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.14, 2.2),
        new THREE.MeshStandardMaterial({
          color: 0x329a99,
          emissive: 0x1e6665,
          emissiveIntensity: 0.7,
        })
      );
      trim.position.set(-6.21, 2.65, cdef.z);
      scene.add(trim);

      // Animated fan hub on top
      const fanHub = new THREE.Group();
      fanHub.position.set(-7.1, 2.98, cdef.z);
      const bladeMat = new THREE.MeshStandardMaterial({ color: 0x7fd3d2, metalness: 0.6, roughness: 0.3 });
      for (let b = 0; b < 4; b++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.04, 0.18), bladeMat);
        blade.rotation.y = (b * Math.PI) / 4;
        fanHub.add(blade);
      }
      scene.add(fanHub);
      fanList.push(fanHub);
    }
    fansRef.current = fanList;

    // Water / Chilled-water header pipes + animated flow pulses
    const waterMats: THREE.MeshStandardMaterial[] = [];
    const wMat = new THREE.MeshStandardMaterial({
      color: 0x2ca7a6,
      emissive: 0x0f4d4c,
      emissiveIntensity: 0.45,
      roughness: 0.3,
      metalness: 0.6,
    });
    waterMats.push(wMat);
    const pipeGeo = new THREE.CylinderGeometry(0.11, 0.11, 10.6, 12);
    const mainPipe = new THREE.Mesh(pipeGeo, wMat);
    mainPipe.rotation.x = Math.PI / 2;
    mainPipe.position.set(-5.6, 0.34, 0);
    scene.add(mainPipe);
    clickableMapRef.current.set(mainPipe, { kind: 'water', id: 'WATER-LOOP' });

    const crossPipeGeo = new THREE.CylinderGeometry(0.08, 0.08, 10.4, 10);
    for (const z of [-2.2, 2.2]) {
      const cp = new THREE.Mesh(crossPipeGeo, wMat);
      cp.rotation.z = Math.PI / 2;
      cp.position.set(-0.4, 0.24, z);
      scene.add(cp);
      clickableMapRef.current.set(cp, { kind: 'water', id: 'WATER-LOOP' });
    }
    waterPipesRef.current = waterMats;

    const pulses: THREE.Mesh[] = [];
    const pulseGeo = new THREE.SphereGeometry(0.15, 10, 10);
    const pulseMat = new THREE.MeshBasicMaterial({ color: 0x9ef0ef });
    for (let i = 0; i < 6; i++) {
      const p = new THREE.Mesh(pulseGeo, pulseMat);
      p.position.set(-5.6, 0.34, -4.5 + i * 1.8);
      scene.add(p);
      pulses.push(p);
    }
    waterPulsesRef.current = pulses;

    // Cold Aisle containment translucent canopies (lightweight Standard material for laptops)
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x5ba8f5,
      transparent: true,
      opacity: 0.14,
      roughness: 0.25,
      metalness: 0.1,
      depthWrite: false,
    });
    const canopyA = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.06, 1.45), glassMat);
    canopyA.position.set(-0.6, 2.58, -2.2);
    scene.add(canopyA);
    const canopyB = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.06, 1.45), glassMat);
    canopyB.position.set(-0.6, 2.58, 2.2);
    scene.add(canopyB);

    // Build 16 Server Racks matching PRAVAHA data model
    const gpuFrontTex = makeRackFrontTexture(true);
    const cpuFrontTex = makeRackFrontTexture(false);
    const rackGeo = new THREE.BoxGeometry(1.18, 2.45, 1.05);
    const stripGeo = new THREE.BoxGeometry(1.06, 0.08, 0.08);
    const glowPlaneGeo = new THREE.PlaneGeometry(1.4, 1.3);

    const sensorGroup = new THREE.Group();
    const sensorPinGeo = new THREE.OctahedronGeometry(0.16, 0);

    const rackMap = new Map<
      string,
      {
        body: THREE.Mesh;
        strip: THREE.Mesh;
        glow: THREE.MeshBasicMaterial;
        stripMat: THREE.MeshStandardMaterial;
        bodyMat: THREE.MeshStandardMaterial;
      }
    >();

    for (const rack of racks) {
      const x = -3.3 + (rack.col - 1) * 1.8;
      const z =
        rack.zone === 'A'
          ? rack.row === 1
            ? -3.25
            : -1.15
          : rack.row === 1
            ? 1.15
            : 3.25;

      const isGpu = rack.type.startsWith('gpu');
      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0x1e2c40,
        roughness: 0.42,
        metalness: 0.58,
      });
      const frontMat = new THREE.MeshStandardMaterial({
        map: isGpu ? gpuFrontTex : cpuFrontTex,
        roughness: 0.35,
        metalness: 0.3,
        emissive: isGpu ? 0x123254 : 0x0d2d2c,
        emissiveIntensity: 0.45,
      });

      const mats = [bodyMat, bodyMat, bodyMat, bodyMat, frontMat, bodyMat];
      const body = new THREE.Mesh(rackGeo, mats);
      body.position.set(x, 1.365, z);
      body.castShadow = true;
      body.receiveShadow = true;
      scene.add(body);
      clickableMapRef.current.set(body, { kind: 'rack', id: rack.id });

      const stripMat = new THREE.MeshStandardMaterial({
        color: tempHex(rack.inletTempC),
        emissive: tempHex(rack.inletTempC),
        emissiveIntensity: 0.9,
      });
      const strip = new THREE.Mesh(stripGeo, stripMat);
      strip.position.set(x, 2.58, z + 0.52);
      scene.add(strip);

      // Floor thermal footprint plane (shown strongly in Thermal layer)
      const glow = new THREE.MeshBasicMaterial({
        color: tempHex(rack.inletTempC),
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
      });
      const glowPlane = new THREE.Mesh(glowPlaneGeo, glow);
      glowPlane.rotation.x = -Math.PI / 2;
      glowPlane.position.set(x, 0.155, z);
      scene.add(glowPlane);

      rackMap.set(rack.id, { body, strip, glow, stripMat, bodyMat });

      // Sensor beacon pin above every other rack (8 rack pins + 4 hall pins = 12)
      if (rack.col === 1 || rack.col === 3) {
        const sMat = new THREE.MeshStandardMaterial({
          color: 0x9fc5ef,
          emissive: 0x6e63b8,
          emissiveIntensity: 1.0,
        });
        const pin = new THREE.Mesh(sensorPinGeo, sMat);
        pin.position.set(x, 3.05, z);
        sensorGroup.add(pin);
        clickableMapRef.current.set(pin, { kind: 'sensor', id: `IOT-${rack.label}` });
      }
    }
    rackMeshesRef.current = rackMap;
    scene.add(sensorGroup);
    sensorGroupRef.current = sensorGroup;

    // Selection highlight ring on floor
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.12, 32),
      new THREE.MeshBasicMaterial({
        color: 0x7fd3d2,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.18;
    ring.visible = false;
    scene.add(ring);
    selectionRingRef.current = ring;

    // Animated Airflow Streamline Particles
    const count = 240;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const aisleZ = i % 2 === 0 ? -2.2 : 2.2;
      positions[i * 3] = -4.2 + Math.random() * 7.8;
      positions[i * 3 + 1] = 0.25 + Math.random() * 3.1;
      positions[i * 3 + 2] = aisleZ + (Math.random() - 0.5) * 1.1;
      colors[i * 3] = 0.35;
      colors[i * 3 + 1] = 0.72;
      colors[i * 3 + 2] = 0.98;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const pMat = new THREE.PointsMaterial({
      size: 0.11,
      vertexColors: true,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const airflow = new THREE.Points(pGeo, pMat);
    scene.add(airflow);
    airflowPointsRef.current = airflow;

    // Pointer raycasting for clicking & hovering components
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      // Distinguish click from orbit drag
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const targets = Array.from(clickableMapRef.current.keys());
      const hits = raycaster.intersectObjects(targets, false);
      if (hits.length > 0) {
        const asset = clickableMapRef.current.get(hits[0].object);
        if (asset) {
          onSelectRef.current(asset);
        }
      }
    };

    let lastHoverAt = 0;
    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverAt < 65) return;
      lastHoverAt = now;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const targets = Array.from(clickableMapRef.current.keys());
      const hits = raycaster.intersectObjects(targets, false);
      renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    // ResizeObserver for crisp full-viewport responsiveness
    const ro = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    ro.observe(container);

    // Main animation loop
    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (document.hidden) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      const st = stateRef.current;

      // Smooth camera lerp when switching areas
      if (lerpingRef.current) {
        camera.position.lerp(targetCamPosRef.current, Math.min(1, dt * 3.8));
        controls.target.lerp(targetLookRef.current, Math.min(1, dt * 3.8));
        if (camera.position.distanceTo(targetCamPosRef.current) < 0.08) {
          lerpingRef.current = false;
        }
      }
      controls.update();

      // Spin cooling plant fans proportional to heat load
      const fanSpeed = 2.0 + (st.gpuUtilPct / 100) * 4.5;
      for (const f of fansRef.current) {
        f.rotation.y += dt * fanSpeed;
      }

      // Animate water coolant pulses along header
      const flowSpeed = Math.max(0.4, Math.min(4.8, st.waterFlowLph / 180));
      for (let i = 0; i < waterPulsesRef.current.length; i++) {
        const p = waterPulsesRef.current[i];
        p.position.z += dt * flowSpeed;
        if (p.position.z > 5.0) p.position.z = -5.0;
        p.visible = st.layer === 'water' || st.layer === 'overview' || st.layer === 'airflow';
      }

      // Animate airflow particles drifting up & warming across racks
      const pts = airflowPointsRef.current;
      if (pts) {
        const posAttr = pts.geometry.getAttribute('position') as THREE.BufferAttribute;
        const colAttr = pts.geometry.getAttribute('color') as THREE.BufferAttribute;
        const mat = pts.material as THREE.PointsMaterial;
        mat.opacity =
          st.layer === 'airflow' ? 0.9 : st.layer === 'thermal' ? 0.55 : st.layer === 'overview' ? 0.28 : 0.08;
        const speed = st.layer === 'airflow' ? 1.45 : 0.7;
        for (let i = 0; i < posAttr.count; i++) {
          let y = posAttr.getY(i) + dt * speed;
          if (y > 3.4) y = 0.25;
          posAttr.setY(i, y);
          // Shift color cool blue (floor) -> warm amber/red (exhaust)
          const frac = (y - 0.25) / 3.15;
          colAttr.setXYZ(i, 0.25 + frac * 0.7, 0.72 - frac * 0.35, 0.98 - frac * 0.7);
        }
        posAttr.needsUpdate = true;
        colAttr.needsUpdate = true;
      }

      // Highlight power busways / water pipes / sensor beacons per active layer
      for (const pm of powerBarsRef.current) {
        pm.emissiveIntensity = st.layer === 'power' ? 1.4 + Math.sin(elapsed * 3) * 0.25 : 0.25;
      }
      for (const wm of waterPipesRef.current) {
        wm.emissiveIntensity = st.layer === 'water' ? 1.35 + Math.sin(elapsed * 3.5) * 0.25 : 0.3;
      }
      if (sensorGroupRef.current) {
        const showSensors = st.layer === 'sensors' || st.layer === 'overview';
        sensorGroupRef.current.visible = showSensors;
        sensorGroupRef.current.children.forEach((child, idx) => {
          child.position.y = 3.05 + Math.sin(elapsed * 2.2 + idx) * 0.08;
          child.rotation.y += dt * 1.4;
          const scale = st.layer === 'sensors' ? 1.35 : 0.8;
          child.scale.setScalar(scale);
        });
      }

      // Pulse selection ring
      const ring = selectionRingRef.current;
      if (ring && ring.visible) {
        const s = 1.0 + Math.sin(elapsed * 4) * 0.06;
        ring.scale.setScalar(s);
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.removeEventListener('start', cancelLerp);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      controls.dispose();
      floorTex.dispose();
      gpuFrontTex.dispose();
      cpuFrontTex.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      clickableMapRef.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Synchronize live rack thermal & selection state cleanly into existing meshes
  useEffect(() => {
    for (const r of racks) {
      const ref = rackMeshesRef.current.get(r.id);
      if (!ref) continue;
      const color = tempHex(r.inletTempC);
      ref.stripMat.color.setHex(color);
      ref.stripMat.emissive.setHex(color);
      ref.stripMat.emissiveIntensity = layer === 'thermal' ? 1.9 : 0.95;
      ref.glow.color.setHex(color);
      ref.glow.opacity =
        layer === 'thermal'
          ? 0.52
          : highlightMode && selectedAsset?.kind === 'rack' && selectedAsset.id === r.id
            ? 0.55
            : 0.14;
    }

    const ring = selectionRingRef.current;
    if (!ring) return;
    if (selectedAsset?.kind === 'rack') {
      const ref = rackMeshesRef.current.get(selectedAsset.id);
      if (ref) {
        ring.position.x = ref.body.position.x;
        ring.position.z = ref.body.position.z;
        ring.visible = true;
      }
    } else if (selectedAsset?.kind === 'cooling') {
      ring.position.set(-7.1, 0.18, selectedAsset.id === 'CRAC-01' ? -2.0 : 2.0);
      ring.visible = true;
    } else if (selectedAsset?.kind === 'power') {
      ring.position.set(7.4, 0.18, 0);
      ring.visible = true;
    } else if (selectedAsset?.kind === 'water') {
      ring.position.set(-5.6, 0.18, 0);
      ring.visible = true;
    } else {
      ring.visible = false;
    }
  }, [racks, layer, selectedAsset, highlightMode]);

  if (webglError) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#0B1220] p-8 text-center text-[#CBD5E1]">
        <div className="max-w-md rounded-xl border border-[#2A3C58] bg-[#121D30] p-6">
          <div className="text-sm font-semibold text-white">
            3D WebGL Preview Unavailable on This Device
          </div>
          <p className="mt-2 text-xs text-[#9BB0C7]">
            Falling back gracefully — all interactive charts, scenarios, and controls remain fully
            functional in the exploration panels.
          </p>
        </div>
      </div>
    );
  }

  return <div ref={containerRef} className="h-full w-full" />;
};
