import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ArrowRight,
  Compass,
  Globe2,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { Destination } from '../types/travel.ts';
import { DestinationVisual } from './DestinationVisual.tsx';
import { usePreferences } from '../context/PreferencesContext.tsx';
import { formatUsdEstimateInCurrency } from '../utils/currency.ts';
import { latLngToGlobeVector, latLngToMapPercent } from '../utils/globeMath.ts';

interface TravelGlobe3DProps {
  destinations: Destination[];
  onOpenDestination: (slug: string) => void;
  onPlanDestination?: (destinationName: string) => void;
  title?: string;
  subtitle?: string;
  heightClass?: string;
}

// Simplified equirectangular continent & island polygons [lng, lat] for crisp offline Earth texture
const WORLD_LANDMASS_POLYGONS: Array<Array<[number, number]>> = [
  // North America
  [
    [-168, 66], [-162, 55], [-150, 60], [-136, 58], [-125, 49], [-124, 40],
    [-117, 32], [-110, 24], [-105, 20], [-95, 16], [-84, 10], [-78, 9],
    [-83, 15], [-88, 21], [-97, 26], [-90, 29], [-82, 25], [-80, 32],
    [-75, 36], [-70, 42], [-66, 45], [-60, 47], [-55, 52], [-64, 60],
    [-78, 63], [-94, 69], [-120, 72], [-145, 70], [-165, 68],
  ],
  // Greenland
  [
    [-52, 60], [-42, 60], [-22, 70], [-18, 81], [-45, 83], [-68, 77], [-56, 68],
  ],
  // South America
  [
    [-79, 10], [-72, 12], [-62, 10], [-50, 2], [-35, -6], [-39, -15],
    [-42, -23], [-49, -28], [-54, -34], [-63, -40], [-67, -50], [-70, -55],
    [-75, -48], [-73, -36], [-71, -18], [-81, -5], [-79, 4],
  ],
  // UK & Ireland
  [
    [-6, 50], [1.5, 51], [1.5, 53], [-2, 58], [-6, 58], [-8, 52],
  ],
  // Continental Europe
  [
    [-9, 37], [-9, 43], [-2, 44], [-4, 48], [2, 51], [8, 54], [10, 58],
    [5, 61], [14, 68], [28, 71], [38, 66], [32, 60], [24, 57], [19, 54],
    [14, 54], [25, 48], [29, 45], [27, 41], [23, 38], [16, 38], [12, 43],
    [8, 44], [3, 42], [-5, 36],
  ],
  // Africa
  [
    [-17, 15], [-16, 28], [-6, 36], [10, 37], [12, 33], [24, 32], [32, 31],
    [35, 25], [43, 12], [51, 12], [47, 2], [40, -10], [35, -24], [28, -33],
    [18, -34], [14, -22], [12, -10], [9, 4], [2, 6], [-8, 5], [-15, 11],
  ],
  // Madagascar
  [
    [44, -25], [47, -25], [50, -14], [49, -12], [44, -18],
  ],
  // Asia & India & Arabia
  [
    [28, 41], [36, 37], [35, 31], [43, 13], [56, 22], [59, 25], [67, 25],
    [72, 20], [77, 8], [81, 16], [89, 22], [92, 20], [98, 16], [103, 2],
    [104, 10], [109, 14], [108, 21], [116, 23], [122, 31], [120, 36],
    [126, 35], [129, 38], [134, 44], [142, 54], [156, 52], [164, 60],
    [176, 66], [155, 71], [125, 73], [95, 76], [70, 72], [58, 69],
    [40, 66], [35, 50], [40, 44],
  ],
  // Japan Archipelago
  [
    [130, 31], [133, 33], [138, 35], [141, 38], [145, 44], [141, 45], [139, 39], [134, 35],
  ],
  // Sumatra & Java & Borneo
  [
    [95, 5], [104, -2], [114, -8], [106, -7], [99, 1],
  ],
  [
    [109, 1], [118, 6], [118, -3], [111, -3],
  ],
  // Australia
  [
    [114, -22], [122, -16], [131, -12], [136, -12], [142, -11], [146, -18],
    [153, -27], [150, -37], [141, -38], [134, -34], [122, -34], [115, -34],
  ],
  // New Zealand
  [
    [167, -46], [172, -43], [178, -37], [174, -35], [171, -41],
  ],
];

function createProceduralEarthTextures(): {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const width = 1024;
  const height = 512;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = width;
  colorCanvas.height = height;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Ocean gradient (deep travel sapphire -> bright cerulean equator)
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, height);
  oceanGrad.addColorStop(0, '#0C2D48');
  oceanGrad.addColorStop(0.18, '#0E4C7A');
  oceanGrad.addColorStop(0.5, '#0284C7');
  oceanGrad.addColorStop(0.82, '#0E4C7A');
  oceanGrad.addColorStop(1, '#0C2D48');
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, width, height);

  bCtx.fillStyle = '#181818';
  bCtx.fillRect(0, 0, width, height);

  // Subtle lat/lon navigation graticule
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.14)';
  ctx.lineWidth = 1;
  for (let lat = -60; lat <= 60; lat += 30) {
    const y = ((90 - lat) / 180) * height;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
  for (let lng = -150; lng <= 180; lng += 30) {
    const x = ((lng + 180) / 360) * width;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }

  // Equator highlight
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.25)';
  ctx.beginPath();
  ctx.moveTo(0, height / 2);
  ctx.lineTo(width, height / 2);
  ctx.stroke();

  // Draw landmasses with soft coastal aura + emerald/sage topographic gradient
  const drawPoly = (target: CanvasRenderingContext2D, poly: Array<[number, number]>) => {
    target.beginPath();
    poly.forEach(([lng, lat], idx) => {
      const x = ((lng + 180) / 360) * width;
      const y = ((90 - lat) / 180) * height;
      if (idx === 0) target.moveTo(x, y);
      else target.lineTo(x, y);
    });
    target.closePath();
  };

  for (const poly of WORLD_LANDMASS_POLYGONS) {
    // Coastal shallow reef glow
    drawPoly(ctx, poly);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.35)';
    ctx.stroke();

    // Land fill
    drawPoly(ctx, poly);
    const landGrad = ctx.createLinearGradient(0, 40, 0, height - 40);
    landGrad.addColorStop(0, '#D1FAE5');
    landGrad.addColorStop(0.28, '#6EE7B7');
    landGrad.addColorStop(0.55, '#34D399');
    landGrad.addColorStop(0.85, '#10B981');
    landGrad.addColorStop(1, '#A7F3D0');
    ctx.fillStyle = landGrad;
    ctx.fill();

    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#ECFDF5';
    ctx.stroke();

    // Elevation bump
    drawPoly(bCtx, poly);
    bCtx.fillStyle = '#B8B8B8';
    bCtx.fill();
    bCtx.lineWidth = 2;
    bCtx.strokeStyle = '#707070';
    bCtx.stroke();
  }

  // Polar ice caps hint
  const northCap = ctx.createLinearGradient(0, 0, 0, 32);
  northCap.addColorStop(0, 'rgba(240, 249, 255, 0.85)');
  northCap.addColorStop(1, 'rgba(240, 249, 255, 0)');
  ctx.fillStyle = northCap;
  ctx.fillRect(0, 0, width, 32);

  const southCap = ctx.createLinearGradient(0, height - 34, 0, height);
  southCap.addColorStop(0, 'rgba(240, 249, 255, 0)');
  southCap.addColorStop(1, 'rgba(240, 249, 255, 0.9)');
  ctx.fillStyle = southCap;
  ctx.fillRect(0, height - 34, width, 34);

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = 4;
  colorMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.needsUpdate = true;

  return { colorMap, bumpMap };
}

function isWebGLSupported(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

export const TravelGlobe3D: React.FC<TravelGlobe3DProps> = ({
  destinations,
  onOpenDestination,
  onPlanDestination,
  title = 'Interactive 3D Travel Globe',
  subtitle = 'Drag to orbit Earth, pinch or scroll to zoom, and tap any sky-blue pin to inspect destination intelligence.',
  heightClass = 'h-[360px] sm:h-[420px] lg:h-[460px]',
}) => {
  const { preferences, fxRates } = usePreferences();
  const mountRef = useRef<HTMLDivElement | null>(null);

  const mappableDestinations = useMemo(
    () =>
      destinations
        .filter((d) => typeof d.latitude === 'number' && typeof d.longitude === 'number')
        .slice(0, 42),
    [destinations]
  );

  const [selectedDestId, setSelectedDestId] = useState<number | null>(
    () => mappableDestinations[0]?.id ?? null
  );
  const [hoveredDestName, setHoveredDestName] = useState<string | null>(null);
  const [autoRotate, setAutoRotate] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(() => !isWebGLSupported());
  const [contextLost, setContextLost] = useState(false);

  const autoRotateRef = useRef(autoRotate);
  autoRotateRef.current = autoRotate;

  const selectedIdRef = useRef<number | null>(selectedDestId);
  selectedIdRef.current = selectedDestId;

  const focusTriggerRef = useRef<((dest: Destination) => void) | null>(null);
  const zoomTriggerRef = useRef<((deltaScale: number) => void) | null>(null);
  const resetTriggerRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (
      mappableDestinations.length > 0 &&
      !mappableDestinations.some((d) => d.id === selectedDestId)
    ) {
      setSelectedDestId(mappableDestinations[0].id);
    }
  }, [mappableDestinations, selectedDestId]);

  const selectedDestination = useMemo(
    () => mappableDestinations.find((d) => d.id === selectedDestId) || mappableDestinations[0] || null,
    [mappableDestinations, selectedDestId]
  );

  useEffect(() => {
    if (webglUnavailable || !mountRef.current || mappableDestinations.length === 0) return;

    const container = mountRef.current;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const gl = renderer.getContext();
    const debugInfo = gl?.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = debugInfo ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareGl = /SwiftShader|llvmpipe|Software/i.test(rendererStr);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2));
    renderer.setSize(container.clientWidth || 640, container.clientHeight || 420);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.setAttribute('aria-label', 'Interactive 3D Earth destination globe');

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x091628);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 420;
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    const defaultCameraDistance = 2.85;
    camera.position.set(0.3, 0.7, defaultCameraDistance);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 1.68;
    controls.maxDistance = 4.3;
    controls.rotateSpeed = 0.65;
    controls.zoomSpeed = 0.78;
    controls.autoRotate = !reducedMotion && autoRotateRef.current;
    controls.autoRotateSpeed = 0.45;

    // 3-point atmospheric lighting
    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x0f172a, 0.85);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfffaf0, 2.0);
    sunLight.position.set(4.5, 2.5, 4.0);
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.95);
    rimLight.position.set(-4.0, -1.5, -3.2);
    scene.add(rimLight);

    // Subtle deep-sky starfield
    const starCount = isSoftwareGl ? 120 : 280;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 10 + (i % 7) * 1.6;
      const theta = ((i * 137.5) % 360) * (Math.PI / 180);
      const phi = (((i * 73.1) % 180) - 90) * (Math.PI / 180);
      starPositions[i * 3] = r * Math.cos(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.sin(phi);
      starPositions[i * 3 + 2] = r * Math.cos(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xbae6fd,
      size: 0.048,
      transparent: true,
      opacity: 0.7,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // Earth Sphere
    const GLOBE_RADIUS = 1.0;
    const { colorMap, bumpMap } = createProceduralEarthTextures();
    const earthGeo = new THREE.SphereGeometry(GLOBE_RADIUS, 64, 48);
    const earthMat = new THREE.MeshStandardMaterial({
      map: colorMap,
      bumpMap,
      bumpScale: 0.015,
      roughness: 0.42,
      metalness: 0.08,
    });
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    scene.add(earthMesh);

    // Fresnel atmospheric halo shader
    const atmosGeo = new THREE.SphereGeometry(GLOBE_RADIUS * 1.065, 48, 36);
    const atmosMat = new THREE.ShaderMaterial({
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vWorldPos;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vWorldPos = mvPos.xyz;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        varying vec3 vNormal;
        varying vec3 vWorldPos;
        void main() {
          vec3 viewDir = normalize(-vWorldPos);
          float rim = 1.0 - max(0.0, dot(viewDir, vNormal));
          float intensity = pow(rim, 3.2);
          gl_FragColor = vec4(0.22, 0.74, 0.97, intensity * 0.65);
        }
      `,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
    });
    const atmosMesh = new THREE.Mesh(atmosGeo, atmosMat);
    scene.add(atmosMesh);

    // Great-circle flight arcs connecting a few iconic hubs
    const arcGroup = new THREE.Group();
    const hubSample = mappableDestinations.slice(0, 6);
    const arcMat = new THREE.LineBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.35,
    });
    const arcGeometries: THREE.BufferGeometry[] = [];
    for (let i = 0; i < hubSample.length - 1; i++) {
      const a = hubSample[i];
      const b = hubSample[(i + 1) % hubSample.length];
      const pa = latLngToGlobeVector(a.latitude, a.longitude, GLOBE_RADIUS * 1.005);
      const pb = latLngToGlobeVector(b.latitude, b.longitude, GLOBE_RADIUS * 1.005);
      const va = new THREE.Vector3(pa.x, pa.y, pa.z);
      const vb = new THREE.Vector3(pb.x, pb.y, pb.z);
      const mid = va.clone().add(vb).multiplyScalar(0.5);
      const dist = va.distanceTo(vb);
      mid.normalize().multiplyScalar(GLOBE_RADIUS + 0.14 + dist * 0.14);
      const curve = new THREE.QuadraticBezierCurve3(va, mid, vb);
      const pts = curve.getPoints(36);
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      arcGeometries.push(lineGeo);
      arcGroup.add(new THREE.Line(lineGeo, arcMat));
    }
    scene.add(arcGroup);

    // Interactive Destination Markers
    const markerGroup = new THREE.Group();
    const hitMeshes: THREE.Mesh[] = [];
    const markerEntries: Array<{
      id: number;
      dest: Destination;
      pinMesh: THREE.Mesh;
      ringMesh: THREE.Mesh;
      hitMesh: THREE.Mesh;
      surfaceNormal: THREE.Vector3;
    }> = [];

    const pinGeo = new THREE.SphereGeometry(0.022, 16, 16);
    const hitGeo = new THREE.SphereGeometry(0.052, 10, 10);
    const ringGeo = new THREE.RingGeometry(0.026, 0.042, 24);
    const stemGeo = new THREE.CylinderGeometry(0.004, 0.004, 0.032, 8);

    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const stemMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      roughness: 0.4,
      metalness: 0.2,
    });
    const upVec = new THREE.Vector3(0, 1, 0);
    const zVec = new THREE.Vector3(0, 0, 1);

    for (const dest of mappableDestinations) {
      const basePt = latLngToGlobeVector(dest.latitude, dest.longitude, GLOBE_RADIUS);
      const elevatedPt = latLngToGlobeVector(dest.latitude, dest.longitude, GLOBE_RADIUS + 0.034);
      const normal = new THREE.Vector3(basePt.x, basePt.y, basePt.z).normalize();

      const pinMat = new THREE.MeshStandardMaterial({
        color: dest.id === selectedIdRef.current ? 0xf59e0b : 0x38bdf8,
        emissive: dest.id === selectedIdRef.current ? 0xd97706 : 0x0284c7,
        emissiveIntensity: 0.65,
        roughness: 0.25,
        metalness: 0.15,
      });

      const pinMesh = new THREE.Mesh(pinGeo, pinMat);
      pinMesh.position.set(elevatedPt.x, elevatedPt.y, elevatedPt.z);

      const stemMesh = new THREE.Mesh(stemGeo, stemMat);
      const stemMid = latLngToGlobeVector(dest.latitude, dest.longitude, GLOBE_RADIUS + 0.016);
      stemMesh.position.set(stemMid.x, stemMid.y, stemMid.z);
      stemMesh.quaternion.setFromUnitVectors(upVec, normal);

      const ringMat = new THREE.MeshBasicMaterial({
        color: dest.id === selectedIdRef.current ? 0xfbbf24 : 0xbae6fd,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      const ringPos = latLngToGlobeVector(dest.latitude, dest.longitude, GLOBE_RADIUS + 0.004);
      ringMesh.position.set(ringPos.x, ringPos.y, ringPos.z);
      ringMesh.quaternion.setFromUnitVectors(zVec, normal);

      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.position.copy(pinMesh.position);
      hitMesh.userData = { destination: dest };

      markerGroup.add(stemMesh, ringMesh, pinMesh, hitMesh);
      hitMeshes.push(hitMesh);
      markerEntries.push({
        id: dest.id,
        dest,
        pinMesh,
        ringMesh,
        hitMesh,
        surfaceNormal: normal,
      });
    }
    scene.add(markerGroup);

    // Pre-allocated camera focus + raycast helpers (zero per-frame allocations)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const targetCamDir = new THREE.Vector3();
    const desiredCamPos = new THREE.Vector3();
    const tempUnitDir = new THREE.Vector3();
    let isFocusing = false;
    let focusDistance = defaultCameraDistance;
    let pointerDownPos: { x: number; y: number } | null = null;

    const focusOnDestination = (dest: Destination) => {
      const pt = latLngToGlobeVector(dest.latitude, dest.longitude, 1);
      targetCamDir.set(pt.x, pt.y, pt.z).normalize();
      focusDistance = Math.min(Math.max(camera.position.length(), 1.95), 2.85);
      if (reducedMotion) {
        camera.position.copy(targetCamDir).multiplyScalar(focusDistance);
        controls.update();
      } else {
        isFocusing = true;
      }
    };

    focusTriggerRef.current = focusOnDestination;
    zoomTriggerRef.current = (deltaScale: number) => {
      isFocusing = false;
      const currentDist = camera.position.length();
      const nextDist = THREE.MathUtils.clamp(currentDist * deltaScale, 1.72, 4.2);
      camera.position.normalize().multiplyScalar(nextDist);
      controls.update();
    };
    resetTriggerRef.current = () => {
      targetCamDir.set(0.11, 0.24, 0.96).normalize();
      focusDistance = defaultCameraDistance;
      if (reducedMotion) {
        camera.position.copy(targetCamDir).multiplyScalar(focusDistance);
        controls.update();
      } else {
        isFocusing = true;
      }
    };

    const stopFocus = () => {
      isFocusing = false;
    };
    controls.addEventListener('start', stopFocus);

    // Focus initially on first selected destination cleanly
    if (selectedDestination) {
      const initPt = latLngToGlobeVector(
        selectedDestination.latitude,
        selectedDestination.longitude,
        1
      );
      camera.position.set(initPt.x, initPt.y + 0.18, initPt.z).normalize().multiplyScalar(defaultCameraDistance);
      controls.update();
    }

    const updatePointerNdc = (clientX: number, clientY: number) => {
      const rect = renderer!.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      updatePointerNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits.length > 0) {
        const hitDest = hits[0].object.userData.destination as Destination | undefined;
        renderer!.domElement.style.cursor = 'pointer';
        setHoveredDestName(hitDest ? `${hitDest.name}, ${hitDest.country}` : null);
      } else {
        renderer!.domElement.style.cursor = 'grab';
        setHoveredDestName(null);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!pointerDownPos) return;
      const distMoved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      pointerDownPos = null;
      if (distMoved > 7) return;

      updatePointerNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits.length > 0) {
        const hitDest = hits[0].object.userData.destination as Destination | undefined;
        if (hitDest) {
          setSelectedDestId(hitDest.id);
          focusOnDestination(hitDest);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || !renderer) return;
      const w = Math.max(240, entry.contentRect.width);
      const h = Math.max(240, entry.contentRect.height);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Animation loop (strict zero per-frame allocations)
    const clock = new THREE.Clock();
    let rafId = 0;
    let lastSelectedId = -1;

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      controls.autoRotate = !reducedMotion && autoRotateRef.current && !isFocusing;

      if (isFocusing) {
        tempUnitDir.copy(camera.position).normalize();
        const k = 4.8;
        tempUnitDir.x = THREE.MathUtils.damp(tempUnitDir.x, targetCamDir.x, k, delta);
        tempUnitDir.y = THREE.MathUtils.damp(tempUnitDir.y, targetCamDir.y, k, delta);
        tempUnitDir.z = THREE.MathUtils.damp(tempUnitDir.z, targetCamDir.z, k, delta);
        tempUnitDir.normalize();

        const currentDist = camera.position.length();
        const nextDist = THREE.MathUtils.damp(currentDist, focusDistance, k, delta);
        desiredCamPos.copy(tempUnitDir).multiplyScalar(nextDist);
        camera.position.copy(desiredCamPos);

        if (tempUnitDir.distanceTo(targetCamDir) < 0.015) {
          isFocusing = false;
        }
      }

      if (selectedIdRef.current !== lastSelectedId || !reducedMotion) {
        const currentSelected = selectedIdRef.current;
        for (const entry of markerEntries) {
          const isSel = entry.id === currentSelected;
          const pinMat = entry.pinMesh.material as THREE.MeshStandardMaterial;
          const ringMat = entry.ringMesh.material as THREE.MeshBasicMaterial;
          if (selectedIdRef.current !== lastSelectedId) {
            pinMat.color.setHex(isSel ? 0xf59e0b : 0x38bdf8);
            pinMat.emissive.setHex(isSel ? 0xd97706 : 0x0284c7);
            ringMat.color.setHex(isSel ? 0xfbbf24 : 0xbae6fd);
          }
          if (isSel && !reducedMotion) {
            const pulse = 1.28 + Math.sin(elapsed * 3.5) * 0.14;
            entry.pinMesh.scale.setScalar(pulse);
            entry.ringMesh.scale.setScalar(1.35 + Math.sin(elapsed * 3.5) * 0.18);
          } else {
            entry.pinMesh.scale.setScalar(isSel ? 1.3 : 1.0);
            entry.ringMesh.scale.setScalar(isSel ? 1.35 : 1.0);
          }
        }
        lastSelectedId = currentSelected ?? -1;
      }

      controls.update();
      renderer!.render(scene, camera);
    };

    animate();

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', stopFocus);
      controls.dispose();
      renderer?.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer?.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      renderer?.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer?.domElement.removeEventListener('pointermove', onPointerMove);
      renderer?.domElement.removeEventListener('pointerup', onPointerUp);

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });
      for (const g of arcGeometries) g.dispose();
      colorMap.dispose();
      bumpMap.dispose();
      envTarget.dispose();
      pmremGenerator.dispose();
      renderer?.dispose();
      container.innerHTML = '';
    };
  }, [webglUnavailable, mappableDestinations]);

  const showFallbackMap = webglUnavailable || contextLost;

  return (
    <section className="sky-card rounded-3xl border border-[#BAE6FD] overflow-hidden bg-white">
      <div className="p-5 sm:p-6 border-b border-[#E0F2FE] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wide text-[#2563EB] flex items-center gap-1.5">
            <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Interactive 3D Travel Experience</span>
          </p>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0F172A]">{title}</h2>
          <p className="text-xs sm:text-sm text-slate-600">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!showFallbackMap && (
            <>
              <button
                type="button"
                onClick={() => setAutoRotate((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F0F9FF] text-[#0369A1] text-xs font-semibold hover:bg-[#E0F2FE]"
              >
                {autoRotate ? (
                  <>
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Pause Spin</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Auto Spin</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => zoomTriggerRef.current?.(0.84)}
                aria-label="Zoom in globe"
                className="p-1.5 rounded-xl bg-[#F0F9FF] text-[#0369A1] hover:bg-[#E0F2FE]"
              >
                <ZoomIn className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => zoomTriggerRef.current?.(1.18)}
                aria-label="Zoom out globe"
                className="p-1.5 rounded-xl bg-[#F0F9FF] text-[#0369A1] hover:bg-[#E0F2FE]"
              >
                <ZoomOut className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => resetTriggerRef.current?.()}
                aria-label="Reset globe view"
                className="p-1.5 rounded-xl bg-[#F0F9FF] text-[#0369A1] hover:bg-[#E0F2FE]"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left: 3D Globe Viewport (or crisp 2D interactive fallback) */}
        <div className={`lg:col-span-8 relative ${heightClass} bg-[#091628]`}>
          {showFallbackMap ? (
            <div className="relative h-full w-full overflow-hidden bg-gradient-to-br from-[#0B1F3A] via-[#0E4C7A] to-[#0284C7] p-4 flex flex-col justify-between">
              <div className="relative z-10 flex items-center justify-between text-xs text-[#E0F2FE]">
                <span className="font-semibold">
                  Interactive World Marker Map (2D Fallback View)
                </span>
                <span className="text-[#BAE6FD]">Tap any pin to preview</span>
              </div>

              <div className="relative flex-1 my-2 rounded-2xl border border-[#38BDF8]/30 bg-[#091628]/45 overflow-hidden">
                <svg
                  viewBox="0 0 100 50"
                  aria-hidden="true"
                  className="absolute inset-0 h-full w-full opacity-25 pointer-events-none"
                  preserveAspectRatio="none"
                >
                  <line x1="0" y1="25" x2="100" y2="25" stroke="#BAE6FD" strokeWidth="0.2" />
                  <line x1="50" y1="0" x2="50" y2="50" stroke="#BAE6FD" strokeWidth="0.2" />
                </svg>
                {mappableDestinations.map((dest) => {
                  const { leftPct, topPct } = latLngToMapPercent(dest.latitude, dest.longitude);
                  const isSel = selectedDestination?.id === dest.id;
                  return (
                    <button
                      key={dest.id}
                      type="button"
                      onClick={() => setSelectedDestId(dest.id)}
                      title={`${dest.name}, ${dest.country}`}
                      aria-label={`Select ${dest.name}, ${dest.country}`}
                      style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full transition-transform ${
                        isSel
                          ? 'h-4 w-4 bg-amber-400 ring-4 ring-amber-300/40 scale-125 z-20'
                          : 'h-2.5 w-2.5 bg-[#38BDF8] hover:scale-125 z-10'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          ) : (
            <>
              <div ref={mountRef} className="h-full w-full" />
              {/* Lightweight solid overlay status chip (no backdrop-blur over WebGL) */}
              <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-lg bg-[#0F172A]/85 border border-[#38BDF8]/40 text-[11px] font-medium text-[#E0F2FE]">
                  {hoveredDestName
                    ? `Pin: ${hoveredDestName}`
                    : `${mappableDestinations.length} global pins · Drag or pinch to explore`}
                </span>
              </div>
            </>
          )}
        </div>

        {/* Right: Selected Destination Spotlight Card */}
        <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-[#E0F2FE] bg-white p-5 flex flex-col justify-between space-y-4">
          {selectedDestination ? (
            <>
              <div className="space-y-3.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1 font-semibold text-[#2563EB]">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {selectedDestination.country} · {selectedDestination.continent}
                    </span>
                  </span>
                  <span className="font-mono-num text-slate-500">
                    {selectedDestination.latitude.toFixed(1)}°,{' '}
                    {selectedDestination.longitude.toFixed(1)}°
                  </span>
                </div>

                <div className="rounded-2xl overflow-hidden border border-[#E0F2FE] depth-card">
                  <DestinationVisual
                    imageUrl={selectedDestination.imageUrl}
                    name={selectedDestination.name}
                    country={selectedDestination.country}
                    latitude={selectedDestination.latitude}
                    longitude={selectedDestination.longitude}
                    className="h-40 w-full"
                  />
                </div>

                <div className="space-y-1.5">
                  <h3 className="font-display text-xl font-bold text-[#0F172A]">
                    {selectedDestination.name}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed line-clamp-3">
                    {selectedDestination.tagline || selectedDestination.description}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F0F9FF] border border-[#E0F2FE] px-3.5 py-2.5 text-xs">
                  <span className="text-slate-600">Est. Daily Cost</span>
                  <span className="font-mono-num font-bold text-[#2563EB]">
                    ~
                    {
                      formatUsdEstimateInCurrency(
                        selectedDestination.avgDailyCostUsd,
                        preferences.preferredCurrency,
                        fxRates
                      ).formatted
                    }
                    /day
                  </span>
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => onOpenDestination(selectedDestination.slug)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#2563EB] text-white text-xs sm:text-sm font-semibold hover:bg-[#1D4ED8] transition-colors"
                >
                  <span>Open Destination Details</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                {onPlanDestination && (
                  <button
                    type="button"
                    onClick={() =>
                      onPlanDestination(
                        `${selectedDestination.name}, ${selectedDestination.country}`
                      )
                    }
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#E0F2FE] text-[#0369A1] text-xs font-semibold hover:bg-[#BAE6FD] transition-colors"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Plan AI Itinerary Here</span>
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 space-y-2">
              <Compass className="h-8 w-8 text-[#38BDF8]" aria-hidden="true" />
              <p className="text-sm font-semibold text-[#0F172A]">Select a destination pin</p>
              <p className="text-xs text-slate-500">
                Click any marker on the globe to preview destination highlights and daily budgets.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Quick-Jump Destination Selector Strip */}
      {mappableDestinations.length > 0 && (
        <div className="px-4 sm:px-6 py-3 bg-[#F8FAFC] border-t border-[#E0F2FE] flex items-center gap-2 overflow-x-auto">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 shrink-0 mr-1">
            Quick Focus:
          </span>
          {mappableDestinations.slice(0, 12).map((dest) => {
            const active = selectedDestination?.id === dest.id;
            return (
              <button
                key={dest.id}
                type="button"
                onClick={() => {
                  setSelectedDestId(dest.id);
                  focusTriggerRef.current?.(dest);
                }}
                className={`px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-white border border-slate-200 text-[#0F172A] hover:border-[#38BDF8] hover:text-[#2563EB]'
                }`}
              >
                {dest.name}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
};

export default TravelGlobe3D;
