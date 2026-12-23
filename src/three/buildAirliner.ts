import * as THREE from 'three';

export interface AirlinerOptions {
  manufacturer?: 'Airbus' | 'Boeing';
  engineCount?: 2 | 4;
  decks?: 1 | 2;
  isWidebody?: boolean;
}

export interface AirlinerRig {
  root: THREE.Group;
  update: (params: {
    dt: number;
    timeSec: number;
    throttle01: number;
    gearDown: boolean;
    flapsDeg: number;
    spoilersUp: boolean;
  }) => void;
  dispose: () => void;
}

function createWindowStripeTexture(accentHex: string, decks: 1 | 2): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  // White metallic fuselage base
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, 512, 128);

  // Belly metallic grey
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 86, 512, 42);

  // Airline cheatline stripe
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 72, 512, 12);

  // Main deck passenger windows
  ctx.fillStyle = '#0f172a';
  for (let x = 36; x < 468; x += 14) {
    ctx.beginPath();
    ctx.roundRect(x, 48, 7, 11, 3);
    ctx.fill();
  }

  // Optional upper deck windows for A380 / 747
  if (decks === 2) {
    for (let x = 50; x < 390; x += 15) {
      ctx.beginPath();
      ctx.roundRect(x, 26, 7, 10, 3);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildAirliner(options: AirlinerOptions = {}): AirlinerRig {
  const {
    manufacturer = 'Airbus',
    engineCount = 2,
    decks = 1,
    isWidebody = false,
  } = options;

  const root = new THREE.Group();
  const accentColor = manufacturer === 'Airbus' ? '#0ea5e9' : '#10b981';
  const accentHex = manufacturer === 'Airbus' ? 0x0ea5e9 : 0x10b981;

  const scaleFactor = decks === 2 ? 1.22 : isWidebody ? 1.12 : 1.0;
  const fuseRadius = (isWidebody || decks === 2 ? 0.62 : 0.48) * scaleFactor;
  const fuseLength = (decks === 2 ? 8.2 : isWidebody ? 7.6 : 6.6) * scaleFactor;
  const wingHalfSpan = (decks === 2 ? 5.6 : isWidebody ? 4.8 : 3.9) * scaleFactor;

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const bodyTex = track(createWindowStripeTexture(accentColor, decks));
  const bodyMat = track(
    new THREE.MeshStandardMaterial({
      map: bodyTex,
      roughness: 0.34,
      metalness: 0.25,
    })
  );
  const whiteMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.32,
      metalness: 0.22,
    })
  );
  const accentMat = track(
    new THREE.MeshStandardMaterial({
      color: accentHex,
      roughness: 0.3,
      metalness: 0.35,
    })
  );
  const wingMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdbe4ee,
      roughness: 0.38,
      metalness: 0.32,
    })
  );
  const darkMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.45,
      metalness: 0.65,
    })
  );
  const glassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x091324,
      roughness: 0.12,
      metalness: 0.85,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.28,
    })
  );
  const flapMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.42,
      metalness: 0.45,
    })
  );
  const tireMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.9,
      metalness: 0.05,
    })
  );

  // 1. FUSELAGE (Cylinder aligned along Z, nose at -Z)
  const fuseGeo = track(new THREE.CylinderGeometry(fuseRadius, fuseRadius, fuseLength, 24));
  fuseGeo.rotateX(Math.PI / 2);
  const fuseMesh = new THREE.Mesh(fuseGeo, bodyMat);
  root.add(fuseMesh);

  // Nose Cone (-Z)
  const noseGeo = track(new THREE.SphereGeometry(fuseRadius, 24, 16));
  noseGeo.scale(1, 0.92, 2.2);
  const noseMesh = new THREE.Mesh(noseGeo, whiteMat);
  noseMesh.position.set(0, -fuseRadius * 0.04, -fuseLength / 2);
  root.add(noseMesh);

  // Upper deck hump for 747/A380
  if (decks === 2) {
    const humpLen = manufacturer === 'Airbus' ? fuseLength * 0.85 : fuseLength * 0.42;
    const humpGeo = track(new THREE.CylinderGeometry(fuseRadius * 0.72, fuseRadius * 0.82, humpLen, 20));
    humpGeo.rotateX(Math.PI / 2);
    const hump = new THREE.Mesh(humpGeo, whiteMat);
    hump.position.set(
      0,
      fuseRadius * 0.56,
      manufacturer === 'Airbus' ? 0 : -fuseLength * 0.24
    );
    root.add(hump);
  }

  // Cockpit Windshield Glass
  const glassGeo = track(new THREE.BoxGeometry(fuseRadius * 1.18, fuseRadius * 0.36, fuseRadius * 0.72));
  const glassMesh = new THREE.Mesh(glassGeo, glassMat);
  glassMesh.position.set(0, fuseRadius * (decks === 2 ? 0.55 : 0.32), -fuseLength / 2 - fuseRadius * 0.62);
  glassMesh.rotation.x = 0.28;
  root.add(glassMesh);

  // Tail Cone (+Z)
  const tailConeGeo = track(new THREE.ConeGeometry(fuseRadius, fuseRadius * 3.8, 22));
  tailConeGeo.rotateX(Math.PI / 2);
  const tailCone = new THREE.Mesh(tailConeGeo, whiteMat);
  tailCone.position.set(0, fuseRadius * 0.08, fuseLength / 2 + fuseRadius * 1.9);
  root.add(tailCone);

  // 2. SWEPT MAIN WINGS + SHARKLETS
  const createWing = (side: -1 | 1) => {
    const wingGroup = new THREE.Group();
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(side * wingHalfSpan, 1.45 * scaleFactor);
    shape.lineTo(side * wingHalfSpan, 1.95 * scaleFactor);
    shape.lineTo(0, 1.85 * scaleFactor);
    shape.closePath();

    const wingGeo = track(
      new THREE.ExtrudeGeometry(shape, {
        depth: 0.14 * scaleFactor,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.03,
        bevelSegments: 2,
      })
    );
    wingGeo.rotateX(Math.PI / 2);
    const wingMesh = new THREE.Mesh(wingGeo, wingMat);
    wingMesh.position.set(0, -fuseRadius * 0.22, -0.75 * scaleFactor);
    // Subtle upward dihedral
    wingMesh.rotation.z = side * 0.055;
    wingGroup.add(wingMesh);

    // Winglet / Sharklet
    const wingletGeo = track(new THREE.BoxGeometry(0.08 * scaleFactor, 0.72 * scaleFactor, 0.46 * scaleFactor));
    const winglet = new THREE.Mesh(wingletGeo, accentMat);
    winglet.position.set(
      side * wingHalfSpan,
      -fuseRadius * 0.22 + 0.32 * scaleFactor + Math.sin(0.055) * wingHalfSpan,
      0.95 * scaleFactor
    );
    winglet.rotation.z = -side * 0.18;
    wingGroup.add(winglet);

    return wingGroup;
  };

  root.add(createWing(-1));
  root.add(createWing(1));

  // 3. ANIMATED FLAPS & SPOILERS
  const flapPivots: THREE.Group[] = [];
  const spoilerPivots: THREE.Group[] = [];
  ([-1, 1] as const).forEach((side) => {
    const fPivot = new THREE.Group();
    fPivot.position.set(side * wingHalfSpan * 0.45, -fuseRadius * 0.24, 0.96 * scaleFactor);
    const fGeo = track(new THREE.BoxGeometry(wingHalfSpan * 0.52, 0.06, 0.34 * scaleFactor));
    const fMesh = new THREE.Mesh(fGeo, flapMat);
    fMesh.position.set(0, 0, 0.15 * scaleFactor);
    fPivot.add(fMesh);
    root.add(fPivot);
    flapPivots.push(fPivot);

    const sPivot = new THREE.Group();
    sPivot.position.set(side * wingHalfSpan * 0.45, -fuseRadius * 0.12, 0.56 * scaleFactor);
    const sGeo = track(new THREE.BoxGeometry(wingHalfSpan * 0.44, 0.04, 0.26 * scaleFactor));
    const sMesh = new THREE.Mesh(sGeo, darkMetalMat);
    sMesh.position.set(0, 0, 0.12 * scaleFactor);
    sPivot.add(sMesh);
    root.add(sPivot);
    spoilerPivots.push(sPivot);
  });

  // 4. VERTICAL TAILFIN & HORIZONTAL STABILIZERS
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(1.65 * scaleFactor, 0);
  finShape.lineTo(2.15 * scaleFactor, 2.05 * scaleFactor);
  finShape.lineTo(1.38 * scaleFactor, 2.05 * scaleFactor);
  finShape.closePath();
  const finGeo = track(
    new THREE.ExtrudeGeometry(finShape, { depth: 0.12, bevelEnabled: false })
  );
  finGeo.rotateY(-Math.PI / 2);
  const finMesh = new THREE.Mesh(finGeo, accentMat);
  finMesh.position.set(0.06, fuseRadius * 0.55, fuseLength / 2 - 0.15 * scaleFactor);
  root.add(finMesh);

  // Horizontal stabilizers
  ([-1, 1] as const).forEach((side) => {
    const hShape = new THREE.Shape();
    hShape.moveTo(0, 0);
    hShape.lineTo(side * 1.65 * scaleFactor, 0.65 * scaleFactor);
    hShape.lineTo(side * 1.65 * scaleFactor, 0.98 * scaleFactor);
    hShape.lineTo(0, 0.85 * scaleFactor);
    hShape.closePath();
    const hGeo = track(new THREE.ExtrudeGeometry(hShape, { depth: 0.08, bevelEnabled: false }));
    hGeo.rotateX(Math.PI / 2);
    const hMesh = new THREE.Mesh(hGeo, wingMat);
    hMesh.position.set(0, fuseRadius * 0.3, fuseLength / 2 + 0.55 * scaleFactor);
    root.add(hMesh);
  });

  // 5. UNDERWING TURBOFAN ENGINES (2 or 4) WITH SPINNING FANS + EXHAUST GLOW
  const fans: THREE.Object3D[] = [];
  const exhaustMats: THREE.MeshBasicMaterial[] = [];

  const engineOffsets =
    engineCount === 4
      ? [
          { x: -wingHalfSpan * 0.36, z: -0.35 * scaleFactor },
          { x: wingHalfSpan * 0.36, z: -0.35 * scaleFactor },
          { x: -wingHalfSpan * 0.64, z: 0.25 * scaleFactor },
          { x: wingHalfSpan * 0.64, z: 0.25 * scaleFactor },
        ]
      : [
          { x: -wingHalfSpan * 0.38, z: -0.35 * scaleFactor },
          { x: wingHalfSpan * 0.38, z: -0.35 * scaleFactor },
        ];

  engineOffsets.forEach(({ x, z }) => {
    const engGroup = new THREE.Group();
    engGroup.position.set(x, -fuseRadius * 0.65, z);

    const podRadius = 0.32 * scaleFactor;
    const podLen = 1.28 * scaleFactor;

    // Outer nacelle
    const podGeo = track(new THREE.CylinderGeometry(podRadius, podRadius * 0.9, podLen, 18, 1, true));
    podGeo.rotateX(Math.PI / 2);
    const pod = new THREE.Mesh(podGeo, whiteMat);
    engGroup.add(pod);

    // Accent engine stripe ring
    const ringGeo = track(new THREE.CylinderGeometry(podRadius * 1.02, podRadius * 1.02, 0.22, 18, 1, true));
    ringGeo.rotateX(Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, accentMat);
    ring.position.z = -podLen * 0.36;
    engGroup.add(ring);

    // Inner dark intake
    const coreGeo = track(new THREE.CylinderGeometry(podRadius * 0.82, podRadius * 0.65, podLen * 0.9, 16));
    coreGeo.rotateX(Math.PI / 2);
    const core = new THREE.Mesh(coreGeo, darkMetalMat);
    engGroup.add(core);

    // Spinning fan blades
    const fanGroup = new THREE.Group();
    fanGroup.position.z = -podLen * 0.42;
    const bladeGeo = track(new THREE.BoxGeometry(podRadius * 1.45, 0.07, 0.04));
    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(bladeGeo, flapMat);
      blade.rotation.z = (b * Math.PI) / 3;
      fanGroup.add(blade);
    }
    engGroup.add(fanGroup);
    fans.push(fanGroup);

    // Jet exhaust glow cone
    const exMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.2,
      })
    );
    const exGeo = track(new THREE.ConeGeometry(podRadius * 0.55, 0.9 * scaleFactor, 12));
    exGeo.rotateX(Math.PI / 2);
    const exMesh = new THREE.Mesh(exGeo, exMat);
    exMesh.position.z = podLen * 0.72;
    engGroup.add(exMesh);
    exhaustMats.push(exMat);

    // Wing pylon
    const pylonGeo = track(new THREE.BoxGeometry(0.12, 0.42 * scaleFactor, 0.75 * scaleFactor));
    const pylon = new THREE.Mesh(pylonGeo, flapMat);
    pylon.position.set(0, podRadius * 0.9, 0.15);
    engGroup.add(pylon);

    root.add(engGroup);
  });

  // 6. RETRACTABLE LANDING GEAR (Nose + Left/Right Main)
  const gearGroup = new THREE.Group();
  const addGearLeg = (x: number, z: number, wheelScale: number) => {
    const leg = new THREE.Group();
    leg.position.set(x, -fuseRadius * 0.85, z);
    const strutGeo = track(new THREE.CylinderGeometry(0.055, 0.055, 0.68 * scaleFactor, 8));
    const strut = new THREE.Mesh(strutGeo, flapMat);
    strut.position.y = -0.34 * scaleFactor;
    leg.add(strut);

    const wheelGeo = track(new THREE.CylinderGeometry(0.18 * wheelScale, 0.18 * wheelScale, 0.14, 12));
    wheelGeo.rotateZ(Math.PI / 2);
    ([-0.12, 0.12] as const).forEach((wx) => {
      const w = new THREE.Mesh(wheelGeo, tireMat);
      w.position.set(wx, -0.68 * scaleFactor, 0);
      leg.add(w);
    });
    gearGroup.add(leg);
  };

  addGearLeg(0, -fuseLength * 0.4, 0.82);
  addGearLeg(-0.82 * scaleFactor, 0.35 * scaleFactor, 1.05);
  addGearLeg(0.82 * scaleFactor, 0.35 * scaleFactor, 1.05);
  root.add(gearGroup);

  // 7. NAV LIGHTS, STROBES & ANTI-COLLISION BEACON
  const lightGeo = track(new THREE.SphereGeometry(0.11, 10, 10));
  const redNavMat = track(new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  const greenNavMat = track(new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  const strobeMat = track(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const beaconMat = track(new THREE.MeshBasicMaterial({ color: 0xf43f5e }));

  const leftNav = new THREE.Mesh(lightGeo, redNavMat);
  leftNav.position.set(-wingHalfSpan - 0.05, -fuseRadius * 0.15 + 0.25, 1.02 * scaleFactor);
  root.add(leftNav);

  const rightNav = new THREE.Mesh(lightGeo, greenNavMat);
  rightNav.position.set(wingHalfSpan + 0.05, -fuseRadius * 0.15 + 0.25, 1.02 * scaleFactor);
  root.add(rightNav);

  const leftStrobe = new THREE.Mesh(lightGeo, strobeMat);
  leftStrobe.position.set(-wingHalfSpan - 0.05, -fuseRadius * 0.15 + 0.25, 1.18 * scaleFactor);
  root.add(leftStrobe);

  const rightStrobe = new THREE.Mesh(lightGeo, strobeMat);
  rightStrobe.position.set(wingHalfSpan + 0.05, -fuseRadius * 0.15 + 0.25, 1.18 * scaleFactor);
  root.add(rightStrobe);

  const topBeacon = new THREE.Mesh(lightGeo, beaconMat);
  topBeacon.position.set(0, fuseRadius * (decks === 2 ? 1.38 : 1.04), -0.4);
  root.add(topBeacon);

  // Smooth animation state
  let gearProgress = 1; // 1 = down, 0 = retracted
  let curFlapsRad = 0;
  let curSpoilersRad = 0;

  return {
    root,
    update({ dt, timeSec, throttle01, gearDown, flapsDeg, spoilersUp }) {
      // Spin engine turbine fans proportionally to throttle
      const spinSpeed = 4 + throttle01 * 28;
      fans.forEach((f) => {
        f.rotation.z += spinSpeed * dt;
      });
      exhaustMats.forEach((m) => {
        m.opacity = 0.08 + throttle01 * 0.52;
      });

      // Retract/Deploy Landing Gear smoothly
      const targetGear = gearDown ? 1 : 0;
      gearProgress += (targetGear - gearProgress) * Math.min(1, dt * 4.5);
      gearGroup.scale.y = Math.max(0.001, gearProgress);
      gearGroup.visible = gearProgress > 0.04;

      // Animate Flaps downward
      const targetFlap = (flapsDeg / 30) * 0.62;
      curFlapsRad += (targetFlap - curFlapsRad) * Math.min(1, dt * 5);
      flapPivots.forEach((p) => {
        p.rotation.x = -curFlapsRad;
      });

      // Animate Spoilers upward on landing rollout
      const targetSpoiler = spoilersUp ? 0.85 : 0;
      curSpoilersRad += (targetSpoiler - curSpoilersRad) * Math.min(1, dt * 7);
      spoilerPivots.forEach((p) => {
        p.rotation.x = curSpoilersRad;
      });

      // Realistic Aviation Strobe (double-flash white) & Red Beacon pulse
      const strobePhase = timeSec % 1.2;
      const strobeOn = (strobePhase < 0.08) || (strobePhase > 0.16 && strobePhase < 0.24);
      leftStrobe.visible = strobeOn;
      rightStrobe.visible = strobeOn;
      topBeacon.visible = (timeSec % 1.0) < 0.25;
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
