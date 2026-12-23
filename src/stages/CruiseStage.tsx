import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ArrowUp, ArrowDown, Bell, Megaphone, Radio, ChevronRight, Camera } from 'lucide-react';
import type { FlightRoute } from '../types/flight';
import { findAircraftByName } from '../data/aircraft';
import { soundEngine } from '../audio/soundEngine';
import { buildAirliner } from '../three/buildAirliner';
import { createCloudMesh, createSkyDome, createStormCell3D, getWeatherTheme } from '../three/worldBuilders';

interface CruiseStageProps {
  route: FlightRoute;
  onComplete: (data: {
    cruiseScore: number;
    paxComfort: number;
    fuelRemainingPct: number;
    note: string;
  }) => void;
}

interface StormCell {
  id: number;
  progressPos: number;
  altFt: number;
  radiusAlt: number;
  severity: 'moderate' | 'severe';
}

type CameraMode = 'chase' | 'wing' | 'cockpit';

export const CruiseStage: React.FC<CruiseStageProps> = ({ route, onComplete }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [targetAlt, setTargetAlt] = useState(route.cruiseAltFt);
  const [throttle, setThrottle] = useState(74);
  const [seatbeltOn, setSeatbeltOn] = useState(false);
  const [paDone, setPaDone] = useState(false);
  const [atcPrompted, setAtcPrompted] = useState(false);
  const [atcAcked, setAtcAcked] = useState(false);
  const [reachedTod, setReachedTod] = useState(false);
  const [camMode, setCamMode] = useState<CameraMode>('chase');

  const [hud, setHud] = useState({
    progressPct: 0,
    altFt: route.cruiseAltFt,
    speedKts: route.cruiseSpeedKts,
    comfort: 92,
    fuelPct: 88,
    inTurbulence: false,
    nextStormHint: 'Clear ahead on 3D weather radar',
  });

  const stormsRef = useRef<StormCell[]>([
    {
      id: 1,
      progressPos: 0.34,
      altFt: route.cruiseAltFt,
      radiusAlt: 2600,
      severity: route.weather === 'monsoon' ? 'severe' : 'moderate',
    },
    {
      id: 2,
      progressPos: 0.68,
      altFt: route.cruiseAltFt + (route.weather === 'monsoon' ? -2000 : 2000),
      radiusAlt: 2800,
      severity: route.weather === 'monsoon' || route.weather === 'night' ? 'severe' : 'moderate',
    },
  ]);

  const simRef = useRef({
    progress: 0,
    altFt: route.cruiseAltFt,
    targetAlt: route.cruiseAltFt,
    throttle: 74,
    seatbeltOn: false,
    comfort: 92,
    fuelPct: 88,
    atcPrompted: false,
    atcAcked: false,
    done: false,
    camMode: 'chase' as CameraMode,
    lastTime: 0,
    hudTick: 0,
  });

  useEffect(() => { simRef.current.targetAlt = targetAlt; }, [targetAlt]);
  useEffect(() => { simRef.current.throttle = throttle; }, [throttle]);
  useEffect(() => { simRef.current.seatbeltOn = seatbeltOn; }, [seatbeltOn]);
  useEffect(() => { simRef.current.atcAcked = atcAcked; }, [atcAcked]);
  useEffect(() => { simRef.current.camMode = camMode; }, [camMode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        setTargetAlt((a) => Math.min(40000, a + 2000));
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        setTargetAlt((a) => Math.max(20000, a - 2000));
      } else if (e.key === 'c' || e.key === 'C') {
        soundEngine.playClick();
        setCamMode((m) => (m === 'chase' ? 'wing' : m === 'wing' ? 'cockpit' : 'chase'));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleToggleSeatbelt = () => {
    soundEngine.playChime();
    setSeatbeltOn((s) => !s);
  };

  const handlePaAnnouncement = () => {
    if (paDone) return;
    soundEngine.playChime();
    setPaDone(true);
    simRef.current.comfort = Math.min(100, simRef.current.comfort + 8);
    soundEngine.speak(
      `Ladies and gentlemen, from the flight deck, welcome aboard ${route.flightNumber} to ${route.destination.city}. We are cruising smoothly at flight level ${Math.round(targetAlt / 100)}. Sit back and enjoy your flight.`,
      'cabin'
    );
  };

  const handleAckAtc = () => {
    soundEngine.playRadioBeep();
    soundEngine.playSuccess();
    setAtcAcked(true);
  };

  // === THREE.JS 3D HIGH-ALTITUDE CRUISE SCENE ===
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const theme = getWeatherTheme(route.weather);
    const spec = findAircraftByName(route.aircraft);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(theme.fogColor, theme.fogDensity * 0.72);

    const camera = new THREE.PerspectiveCamera(56, container.clientWidth / Math.max(1, container.clientHeight), 0.2, 1600);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const hemi = new THREE.HemisphereLight(theme.ambientColor, theme.groundColor, theme.ambientIntensity);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(theme.sunColor, theme.sunIntensity);
    sun.position.set(140, 200, -100);
    scene.add(sun);

    const sky = createSkyDome(route.weather);
    scene.add(sky);

    // 3D Airliner Rig (clean cruise config: gear UP, flaps 0)
    const airliner = buildAirliner({
      manufacturer: spec.manufacturer,
      engineCount: spec.engineCount,
      decks: spec.decks,
      isWidebody: spec.aisles === 2,
    });
    scene.add(airliner.root);

    // Dual white high-altitude contrails trailing behind engines
    const contrailMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.38,
    });
    const contrailGeo = new THREE.CylinderGeometry(0.14, 0.55, 65, 8);
    contrailGeo.rotateX(Math.PI / 2);
    const leftTrail = new THREE.Mesh(contrailGeo, contrailMat);
    leftTrail.position.set(-1.6, -0.4, 35);
    airliner.root.add(leftTrail);
    const rightTrail = new THREE.Mesh(contrailGeo, contrailMat);
    rightTrail.position.set(1.6, -0.4, 35);
    airliner.root.add(rightTrail);

    // Drifting lower cloud deck for sensation of high-speed 3D cruise
    const deckClouds: THREE.Group[] = [];
    for (let i = 0; i < 30; i++) {
      const c = createCloudMesh(route.weather === 'monsoon');
      c.position.set(
        ((i * 47) % 240) - 120,
        -24 - (i % 4) * 8,
        -((i * 22) % 420) + 40
      );
      c.scale.setScalar(1.2 + (i % 3) * 0.45);
      scene.add(c);
      deckClouds.push(c);
    }

    // 3D Volumetric Storm Cells positioned directly ahead along the route
    const altTo3DY = (altFt: number) => (altFt - route.cruiseAltFt) * 0.0055; // 2,000 ft = 11 units
    const stormMeshes = stormsRef.current.map((cell) => {
      const m = createStormCell3D(cell.severity === 'severe');
      m.position.set(0, altTo3DY(cell.altFt), -180);
      scene.add(m);
      return { cell, mesh: m };
    });

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    let animId = 0;

    const tick = (now: number) => {
      const s = simRef.current;
      if (!s.lastTime) s.lastTime = now;
      const dt = Math.min(0.05, (now - s.lastTime) / 1000);
      s.lastTime = now;
      const timeSec = now * 0.001;

      let inTurb = false;
      let nextHint = 'Smooth sky ahead — optimal cruise!';

      if (!s.done) {
        soundEngine.setEngineThrottle(0.3 + (s.throttle / 100) * 0.25, true);

        const speedFactor = 0.78 + (s.throttle / 100) * 0.44;
        s.progress = Math.min(1, s.progress + (dt / 32) * speedFactor);

        const altDiff = s.targetAlt - s.altFt;
        s.altFt += Math.sign(altDiff) * Math.min(Math.abs(altDiff), 2600 * dt);

        const burnRate = (0.48 + (s.throttle / 100) * 0.55) * (s.altFt < 24000 ? 1.25 : 1);
        s.fuelPct = Math.max(22, s.fuelPct - burnRate * dt);

        // Position 3D storm cells relative to aircraft progress
        stormMeshes.forEach(({ cell, mesh }) => {
          const rel = cell.progressPos - s.progress; // positive = ahead (-Z)
          mesh.position.z = -rel * 560;
          mesh.position.y = altTo3DY(cell.altFt);
          mesh.visible = rel > -0.14 && rel < 0.55;

          if (rel > 0.02 && rel < 0.34) {
            const distNm = Math.round(rel * route.distanceNm);
            nextHint = `⚡ Storm Cell ${distNm} NM ahead at FL${Math.round(cell.altFt / 100)} — Climb/Descend ±4,000 ft!`;
          }

          if (Math.abs(rel) < 0.055 && Math.abs(cell.altFt - s.altFt) < cell.radiusAlt) {
            inTurb = true;
            const dmg = cell.severity === 'severe' ? 11 : 6;
            const shield = s.seatbeltOn ? 0.35 : 1.0;
            s.comfort = Math.max(35, s.comfort - dmg * shield * dt);
          }
        });

        if (!inTurb) s.comfort = Math.min(100, s.comfort + 1.1 * dt);

        if (!s.atcPrompted && s.progress >= 0.46) {
          s.atcPrompted = true;
          setAtcPrompted(true);
          soundEngine.playRadioBeep();
          soundEngine.speak(`${route.callsign}, contact ${route.destination.city} Center on ${route.centerFreq}.`, 'atc');
        }

        if (s.progress >= 1) {
          s.done = true;
          soundEngine.stopEngine();
          soundEngine.playSuccess();
          setReachedTod(true);
        }

        // Scroll lower cloud deck rapidly toward +Z
        const cloudSpeed = 48 + s.throttle * 0.55;
        deckClouds.forEach((c) => {
          c.position.z += cloudSpeed * dt;
          if (c.position.z > 80) c.position.z = -360;
        });
      }

      // Position & tilt 3D airliner smoothly
      const planeY = altTo3DY(s.altFt);
      const climbPitch = Math.max(-0.2, Math.min(0.2, ((s.targetAlt - s.altFt) / 2500) * 0.18));
      const shakeY = inTurb ? Math.sin(timeSec * 36) * 0.45 : Math.sin(timeSec * 1.4) * 0.12;
      const shakeBank = inTurb ? Math.cos(timeSec * 29) * 0.12 : Math.sin(timeSec * 0.9) * 0.025;

      airliner.root.position.set(0, planeY + shakeY, 0);
      airliner.root.rotation.x = climbPitch;
      airliner.root.rotation.z = shakeBank;

      airliner.update({
        dt,
        timeSec,
        throttle01: s.throttle / 100,
        gearDown: false,
        flapsDeg: 0,
        spoilersUp: false,
      });

      sky.position.set(0, planeY, 0);

      if (s.camMode === 'chase') {
        camera.position.set(0, planeY + 4.4 + shakeY * 0.4, 15.5);
        camera.lookAt(0, planeY + 0.5, -35);
      } else if (s.camMode === 'wing') {
        camera.position.set(8.6, planeY + 1.9 + shakeY, 4.2);
        camera.lookAt(0, planeY, -18);
      } else {
        camera.position.set(0, planeY + 0.72 + shakeY, -3.6);
        camera.lookAt(0, planeY + 0.72 + Math.sin(climbPitch) * 60, -64);
      }

      renderer.render(scene, camera);

      s.hudTick += dt;
      if (s.hudTick >= 0.1) {
        s.hudTick = 0;
        setHud({
          progressPct: Math.round(s.progress * 100),
          altFt: Math.round(s.altFt),
          speedKts: Math.round(route.cruiseSpeedKts * (0.76 + (s.throttle / 100) * 0.34)),
          comfort: Math.round(s.comfort),
          fuelPct: Math.round(s.fuelPct),
          inTurbulence: inTurb,
          nextStormHint: nextHint,
        });
      }

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      airliner.dispose();
      renderer.dispose();
      soundEngine.stopEngine();
    };
  }, [route]);

  const finishStage = () => {
    soundEngine.playSuccess();
    const score = Math.min(100, Math.round(hud.comfort * 0.65 + (atcAcked ? 20 : 8) + (paDone ? 15 : 6)));
    onComplete({
      cruiseScore: score,
      paxComfort: hud.comfort,
      fuelRemainingPct: hud.fuelPct,
      note:
        hud.comfort >= 85
          ? `Smooth 3D high-altitude cruise dodging storm cells (${hud.comfort}% passenger comfort).`
          : `Completed cruise through bumpy air (${hud.comfort}% passenger comfort).`,
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="stage-banner">
        <div>
          <span className="badge badge-cyan" style={{ marginBottom: 6 }}>STAGE 5 OF 6 • 3D CRUISE &amp; WEATHER RADAR</span>
          <h2>3D High-Altitude Cruise, Storm Avoidance &amp; Cabin Service</h2>
          <p>
            Climb or descend above glowing 3D thunderheads ahead, toggle Seatbelts in turbulence, greet passengers on PA, and answer Center ATC!
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <span className="badge badge-cyan">FL{Math.round(hud.altFt / 100)}</span>
          <span className="badge badge-emerald">COMFORT {hud.comfort}%</span>
          <button
            className="icon-btn active"
            onClick={() => {
              soundEngine.playClick();
              setCamMode((m) => (m === 'chase' ? 'wing' : m === 'wing' ? 'cockpit' : 'chase'));
            }}
          >
            <Camera size={14} /> {camMode === 'chase' ? 'Chase 3D' : camMode === 'wing' ? 'Wing Cam' : 'Cockpit POV'}
          </button>
        </div>
      </div>

      {hud.inTurbulence && (
        <div className="instructor-bar danger">
          <strong>TURBULENCE!</strong> Climb or descend ±4,000 ft clear of the 3D storm cell, or switch SEATBELT SIGN ON!
        </div>
      )}

      {atcPrompted && !atcAcked && (
        <div className="instructor-bar warn" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
          <div>
            <strong>CENTER ATC ({route.centerFreq} MHz):</strong> &quot;{route.callsign}, radar contact, cleared direct {route.destination.city}. Report ready for descent.&quot;
          </div>
          <button className="btn btn-amber" style={{ minHeight: 38, padding: '6px 14px' }} onClick={handleAckAtc}>
            <Radio size={16} /> Roger Center ATC
          </button>
        </div>
      )}

      {/* 3D Cruise Viewport + HUD Overlay */}
      <div className="canvas-frame" style={{ height: 'clamp(280px, 44vw, 405px)' }}>
        <div ref={mountRef} style={{ width: '100%', height: '100%' }} />

        <div className="hud-overlay hud-tl">
          <div className="hud-box">
            <span className="hud-lbl">CRUISE ALTITUDE</span>
            <span className="hud-val" style={{ color: 'var(--cyan)' }}>FL{Math.round(hud.altFt / 100)} ({hud.altFt.toLocaleString()} ft)</span>
          </div>
          <div className="hud-box">
            <span className="hud-lbl">WX RADAR ALERT</span>
            <span className="hud-val" style={{ fontSize: '0.76rem', color: hud.inTurbulence ? 'var(--rose)' : 'var(--amber)' }}>
              {hud.nextStormHint}
            </span>
          </div>
        </div>

        <div className="hud-overlay hud-tr">
          <div className="hud-box" style={{ textAlign: 'right' }}>
            <span className="hud-lbl">GROUND SPEED</span>
            <span className="hud-val">{hud.speedKts} KT</span>
          </div>
          <div className="hud-box" style={{ textAlign: 'right' }}>
            <span className="hud-lbl">FUEL / COMFORT</span>
            <span className="hud-val" style={{ color: 'var(--emerald)' }}>{hud.fuelPct}% • {hud.comfort}%</span>
          </div>
        </div>

        <div className="hud-bottom-bar">
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', fontFamily: 'var(--font-mono)', marginBottom: 3 }}>
            <span>{route.origin.iata} ───▶ {route.destination.iata} (TOP OF DESCENT)</span>
            <span>{hud.progressPct}%</span>
          </div>
          <div className="progress-track" style={{ height: 7 }}>
            <div className="progress-fill" style={{ width: `${hud.progressPct}%` }} />
          </div>
        </div>
      </div>

      {reachedTod && (
        <button className="btn btn-emerald btn-full" onClick={finishStage}>
          Top of Descent Reached — Begin 3D ILS Approach into {route.destination.city} <ChevronRight size={18} />
        </button>
      )}

      <div className="flight-controls-grid">
        <div className="control-box">
          <div className="control-label">
            <span>AUTOPILOT ALTITUDE (↑ / ↓)</span>
            <span className="mono" style={{ color: 'var(--cyan)' }}>SEL FL{Math.round(targetAlt / 100)}</span>
          </div>
          <div className="pitch-pad">
            <button
              className="pitch-btn"
              disabled={reachedTod || targetAlt >= 40000}
              onClick={() => {
                soundEngine.playClick();
                setTargetAlt((a) => Math.min(40000, a + 2000));
              }}
            >
              <ArrowUp size={18} />
              <span>CLIMB +2,000</span>
            </button>
            <button
              className="pitch-btn"
              disabled={reachedTod || targetAlt <= 20000}
              onClick={() => {
                soundEngine.playClick();
                setTargetAlt((a) => Math.max(20000, a - 2000));
              }}
            >
              <ArrowDown size={18} />
              <span>DESCEND -2,000</span>
            </button>
          </div>
        </div>

        <div className="control-box">
          <div className="control-label">
            <span>CRUISE THRUST • {hud.speedKts} KT</span>
            <span className="mono" style={{ color: throttle <= 80 ? 'var(--emerald)' : 'var(--amber)' }}>
              {throttle}% N1
            </span>
          </div>
          <input
            type="range"
            className="cockpit-slider"
            min={50}
            max={96}
            value={throttle}
            disabled={reachedTod}
            onChange={(e) => setThrottle(Number(e.target.value))}
          />
          <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
            Eco band: 68–80% N1 balances speed &amp; fuel burn.
          </div>
        </div>

        <div className="control-box">
          <div className="control-label">
            <span>CABIN &amp; PASSENGER CARE</span>
            <span className="mono" style={{ color: 'var(--emerald)' }}>{hud.comfort}% HAPPY</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button
              className={`btn ${seatbeltOn ? 'btn-amber' : 'btn-ghost'}`}
              style={{ minHeight: 40, fontSize: '0.82rem' }}
              onClick={handleToggleSeatbelt}
            >
              <Bell size={16} /> SEATBELT SIGN: {seatbeltOn ? 'ON (PROTECTED)' : 'OFF'}
            </button>
            <button
              className={`btn ${paDone ? 'btn-emerald' : 'btn-primary'}`}
              style={{ minHeight: 40, fontSize: '0.82rem' }}
              disabled={paDone}
              onClick={handlePaAnnouncement}
            >
              <Megaphone size={16} /> {paDone ? 'Captain PA Delivered (+Comfort) ✓' : 'Make Captain PA Announcement'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
