import * as THREE from 'three';
import type { WeatherCondition } from '../types/flight';

export interface WeatherTheme3D {
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  fogColor: number;
  fogDensity: number;
  ambientColor: number;
  ambientIntensity: number;
  sunColor: number;
  sunIntensity: number;
  groundColor: number;
}

export function getWeatherTheme(weather: WeatherCondition): WeatherTheme3D {
  switch (weather) {
    case 'sunset':
      return {
        skyTop: '#0f172a',
        skyMid: '#4c1d95',
        skyHorizon: '#f97316',
        fogColor: 0x7c2d12,
        fogDensity: 0.0019,
        ambientColor: 0xfdba74,
        ambientIntensity: 0.85,
        sunColor: 0xfb923c,
        sunIntensity: 2.1,
        groundColor: 0x1e293b,
      };
    case 'monsoon':
      return {
        skyTop: '#0f172a',
        skyMid: '#334155',
        skyHorizon: '#64748b',
        fogColor: 0x334155,
        fogDensity: 0.0031,
        ambientColor: 0x94a3b8,
        ambientIntensity: 0.9,
        sunColor: 0xcbd5e1,
        sunIntensity: 1.1,
        groundColor: 0x143322,
      };
    case 'night':
      return {
        skyTop: '#020617',
        skyMid: '#091126',
        skyHorizon: '#172554',
        fogColor: 0x070d1c,
        fogDensity: 0.0024,
        ambientColor: 0x60a5fa,
        ambientIntensity: 0.55,
        sunColor: 0x93c5fd,
        sunIntensity: 0.85,
        groundColor: 0x060c18,
      };
    default:
      return {
        skyTop: '#0369a1',
        skyMid: '#0ea5e9',
        skyHorizon: '#bae6fd',
        fogColor: 0x7dd3fc,
        fogDensity: 0.0014,
        ambientColor: 0xe0f2fe,
        ambientIntensity: 1.05,
        sunColor: 0xfffbeb,
        sunIntensity: 2.2,
        groundColor: 0x166534,
      };
  }
}

export function createSkyDome(weather: WeatherCondition): THREE.Mesh {
  const theme = getWeatherTheme(weather);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, theme.skyTop);
  grad.addColorStop(0.38, theme.skyMid);
  grad.addColorStop(0.55, theme.skyHorizon);
  grad.addColorStop(1, theme.skyTop);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  if (weather === 'night') {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 160; i++) {
      const sx = (i * 53) % 256;
      const sy = (i * 37) % 240;
      ctx.fillRect(sx, sy, i % 5 === 0 ? 2 : 1, i % 5 === 0 ? 2 : 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.SphereGeometry(950, 24, 16);
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false });
  return new THREE.Mesh(geo, mat);
}

function createRunwayTexture(runwayLabel: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 2048;
  const ctx = canvas.getContext('2d')!;

  // Dark weathered runway asphalt
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 512, 2048);

  // Subtle rubber tire touchdown skid marks
  ctx.fillStyle = 'rgba(2, 6, 23, 0.45)';
  ctx.fillRect(145, 1300, 90, 420);
  ctx.fillRect(277, 1300, 90, 420);

  // Side solid white edge lines
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(22, 0, 12, 2048);
  ctx.fillRect(478, 0, 12, 2048);

  // Threshold piano keys (both ends)
  for (let i = 0; i < 8; i++) {
    const x = 58 + i * 50;
    ctx.fillRect(x, 1920, 28, 105);
    ctx.fillRect(x, 24, 28, 105);
  }

  // Painted Runway Number near threshold
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 104px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(runwayLabel, 256, 1860);

  // Touchdown aiming point giant blocks
  ctx.fillRect(108, 1540, 56, 150);
  ctx.fillRect(348, 1540, 56, 150);

  // Dashed centerline
  for (let y = 160; y < 1760; y += 110) {
    ctx.fillRect(247, y, 18, 62);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export interface RunwayWorld3D {
  group: THREE.Group;
  setPapi: (whiteCount: number) => void;
}

export function createRunwayWorld(runwayLabel: string, weather: WeatherCondition): RunwayWorld3D {
  const theme = getWeatherTheme(weather);
  const group = new THREE.Group();

  // Wide green/night airport ground plane
  const groundGeo = new THREE.PlaneGeometry(2400, 2400);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({
    color: theme.groundColor,
    roughness: 0.95,
    metalness: 0.05,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.y = -0.15;
  group.add(ground);

  // Main 3D Runway (spans z = +20 down to z = -340 -> 360 units = 3,000+ meters)
  const rwyLen = 360;
  const rwyWidth = 22;
  const rwyTex = createRunwayTexture(runwayLabel);
  const rwyGeo = new THREE.PlaneGeometry(rwyWidth, rwyLen);
  rwyGeo.rotateX(-Math.PI / 2);
  const rwyMat = new THREE.MeshStandardMaterial({
    map: rwyTex,
    roughness: 0.8,
    metalness: 0.1,
  });
  const rwyMesh = new THREE.Mesh(rwyGeo, rwyMat);
  rwyMesh.position.set(0, 0, -rwyLen / 2 + 20);
  group.add(rwyMesh);

  // Glowing Runway Edge Lights & Green Threshold Bar
  const edgeLightGeo = new THREE.SphereGeometry(0.32, 8, 8);
  const whiteGlow = new THREE.MeshBasicMaterial({ color: weather === 'night' ? 0xfef08a : 0xf8fafc });
  const greenGlow = new THREE.MeshBasicMaterial({ color: 0x34d399 });
  const redGlow = new THREE.MeshBasicMaterial({ color: 0xfb7185 });

  for (let z = 18; z >= -338; z -= 18) {
    const mat = z < -280 ? redGlow : whiteGlow;
    const l = new THREE.Mesh(edgeLightGeo, mat);
    l.position.set(-rwyWidth / 2 - 0.8, 0.35, z);
    group.add(l);

    const r = new THREE.Mesh(edgeLightGeo, mat);
    r.position.set(rwyWidth / 2 + 0.8, 0.35, z);
    group.add(r);
  }

  // Green threshold lights at z = +20
  for (let x = -9; x <= 9; x += 3) {
    const t = new THREE.Mesh(edgeLightGeo, greenGlow);
    t.position.set(x, 0.35, 20);
    group.add(t);
  }

  // Approach Lead-in Lights (ALSF-2) extending behind threshold z = +28 to +120
  for (let z = 30; z <= 120; z += 15) {
    const c = new THREE.Mesh(edgeLightGeo, whiteGlow);
    c.position.set(0, 0.4, z);
    group.add(c);
    if (z === 60) {
      for (let x = -8; x <= 8; x += 4) {
        const bar = new THREE.Mesh(edgeLightGeo, whiteGlow);
        bar.position.set(x, 0.4, z);
        group.add(bar);
      }
    }
  }

  // Working 4-Lamp 3D PAPI Lights beside touchdown zone (left of runway, z = -34)
  const papiMats: THREE.MeshBasicMaterial[] = [];
  const papiGeo = new THREE.SphereGeometry(0.65, 10, 10);
  for (let i = 0; i < 4; i++) {
    const m = new THREE.MeshBasicMaterial({ color: i < 2 ? 0xffffff : 0xfb7185 });
    papiMats.push(m);
    const bulb = new THREE.Mesh(papiGeo, m);
    bulb.position.set(-rwyWidth / 2 - 4.5 - i * 2.1, 0.9, -34);
    group.add(bulb);
  }

  // Airport Terminal Building & ATC Control Tower off to the right side of runway
  const buildingMat = new THREE.MeshStandardMaterial({
    color: weather === 'night' ? 0x1e293b : 0x475569,
    roughness: 0.6,
  });
  const glassTowerMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: weather === 'night' ? 0.85 : 0.3,
  });

  const terminal = new THREE.Mesh(new THREE.BoxGeometry(22, 9, 95), buildingMat);
  terminal.position.set(58, 4.5, -110);
  group.add(terminal);

  const towerShaft = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.8, 28, 12), buildingMat);
  towerShaft.position.set(44, 14, -185);
  group.add(towerShaft);

  const towerCab = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 4.0, 5.5, 12), glassTowerMat);
  towerCab.position.set(44, 30, -185);
  group.add(towerCab);

  // Distant Stylized Mountains / City Skyline Ring
  const mtnMat = new THREE.MeshStandardMaterial({
    color: weather === 'night' ? 0x0f172a : weather === 'sunset' ? 0x312e81 : 0x1e3a5f,
    roughness: 0.95,
  });
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2;
    const dist = 480 + (i % 3) * 85;
    const h = 42 + (i % 4) * 26;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(75, h, 6), mtnMat);
    cone.position.set(Math.cos(angle) * dist, h / 2 - 2, Math.sin(angle) * dist - 140);
    group.add(cone);
  }

  return {
    group,
    setPapi(whiteCount: number) {
      papiMats.forEach((m, i) => {
        m.color.setHex(i < whiteCount ? 0xffffff : 0xfb7185);
      });
    },
  };
}

export function createCloudMesh(dark = false): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: dark ? 0x64748b : 0xf8fafc,
    roughness: 0.95,
    metalness: 0,
    transparent: true,
    opacity: dark ? 0.85 : 0.9,
  });
  const puffs = [
    { x: 0, y: 0, z: 0, r: 9 },
    { x: 8, y: -1.5, z: 2, r: 7 },
    { x: -8, y: -1, z: -1, r: 7.5 },
    { x: 2, y: 3, z: -2, r: 6.5 },
  ];
  puffs.forEach((p) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(p.r, 10, 8), mat);
    m.position.set(p.x, p.y, p.z);
    m.scale.set(1.3, 0.72, 1.0);
    g.add(m);
  });
  return g;
}

export function createStormCell3D(severe: boolean): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: severe ? 0x334155 : 0x475569,
    emissive: severe ? 0xe11d48 : 0xd97706,
    emissiveIntensity: severe ? 0.55 : 0.35,
    roughness: 0.9,
    transparent: true,
    opacity: 0.88,
  });
  const puffs = [
    { x: 0, y: 0, z: 0, r: 12 },
    { x: 10, y: 3, z: 4, r: 9.5 },
    { x: -10, y: 2, z: -3, r: 10 },
    { x: 0, y: 9, z: 0, r: 8.5 },
    { x: 4, y: -6, z: 2, r: 9 },
  ];
  puffs.forEach((p) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(p.r, 12, 10), bodyMat);
    m.position.set(p.x, p.y, p.z);
    g.add(m);
  });
  return g;
}
