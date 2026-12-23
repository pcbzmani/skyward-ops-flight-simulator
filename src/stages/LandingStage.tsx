import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ArrowUp, ArrowDown, RotateCcw, ChevronRight, Camera, Check } from 'lucide-react';
import type { FlightRoute } from '../types/flight';
import { findAircraftByName } from '../data/aircraft';
import { soundEngine } from '../audio/soundEngine';
import { buildAirliner } from '../three/buildAirliner';
import { createCloudMesh, createRunwayWorld, createSkyDome, getWeatherTheme } from '../three/worldBuilders';

interface LandingStageProps {
  route: FlightRoute;
  onComplete: (data: {
    landingScore: number;
    touchdownFpm: number;
    note: string;
  }) => void;
}

type CameraMode = 'chase' | 'cockpit' | 'wing';

export const LandingStage: React.FC<LandingStageProps> = ({ route, onComplete }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [autoSpeed, setAutoSpeed] = useState(true);
  const [throttle, setThrottle] = useState(44);
  const [flaps, setFlaps] = useState<0 | 30>(0);
  const [gearDown, setGearDown] = useState(false);
  const [spoilersReverse, setSpoilersReverse] = useState(false);
  const [braking, setBraking] = useState(false);
  const [pitchHold, setPitchHold] = useState<-1 | 0 | 1>(0);
  const [camMode, setCamMode] = useState<CameraMode>('chase');

  const [phase, setPhase] = useState<'approach' | 'rollout' | 'stopped' | 'missed'>('approach');
  const [missReason, setMissReason] = useState('');
  const [touchdownFpm, setTouchdownFpm] = useState(0);

  const [hud, setHud] = useState({
    ias: route.vrefKts + 16,
    alt: 1320,
    vs: -660,
    distNm: 4.1,
    pitch: -2,
    rwyRemM: 2900,
    gsErrorFt: 0, // >0 = TOO HIGH, <0 = TOO LOW
    papiWhite: 2,
  });

  const simRef = useRef({
    distNm: 4.1,
    alt: 1320,
    ias: route.vrefKts + 16,
    vs: -660,
    pitch: -2.2,
    autoSpeed: true,
    throttle: 44,
    flaps: 0 as 0 | 30,
    gearDown: false,
    spoilersReverse: false,
    braking: false,
    pitchHold: 0 as -1 | 0 | 1,
    camMode: 'chase' as CameraMode,
    phase: 'approach' as 'approach' | 'rollout' | 'stopped' | 'missed',
    runwayUsedM: 0,
    touchdownFpm: 0,
    penalties: 0,
    called500: false,
    called200: false,
    called50: false,
    lastTime: 0,
    hudTick: 0,
  });

  useEffect(() => { simRef.current.autoSpeed = autoSpeed; }, [autoSpeed]);
  useEffect(() => { simRef.current.throttle = throttle; }, [throttle]);
  useEffect(() => { simRef.current.flaps = flaps; }, [flaps]);
  useEffect(() => { simRef.current.gearDown = gearDown; }, [gearDown]);
  useEffect(() => { simRef.current.spoilersReverse = spoilersReverse; }, [spoilersReverse]);
  useEffect(() => { simRef.current.braking = braking; }, [braking]);
  useEffect(() => { simRef.current.pitchHold = pitchHold; }, [pitchHold]);
  useEffect(() => { simRef.current.camMode = camMode; }, [camMode]);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        setPitchHold(1);
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        setPitchHold(-1);
      } else if (e.key === 'g' || e.key === 'G') {
        soundEngine.playClick();
        setGearDown(true);
      } else if (e.key === 'f' || e.key === 'F') {
        soundEngine.playClick();
        setFlaps(30);
      } else if (e.key === 'b' || e.key === 'B' || e.key === ' ') {
        if (simRef.current.phase === 'rollout') {
          e.preventDefault();
          setBraking(true);
        }
      } else if (e.key === 'r' || e.key === 'R') {
        if (simRef.current.phase === 'rollout') {
          soundEngine.playClick();
          setSpoilersReverse(true);
        }
      } else if (e.key === 'c' || e.key === 'C') {
        soundEngine.playClick();
        setCamMode((m) => (m === 'chase' ? 'cockpit' : m === 'cockpit' ? 'wing' : 'chase'));
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (['ArrowUp', 'w', 'W', 'ArrowDown', 's', 'S'].includes(e.key)) setPitchHold(0);
      if (e.key === 'b' || e.key === 'B' || e.key === ' ') setBraking(false);
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  const resetApproach = () => {
    soundEngine.playClick();
    simRef.current = {
      distNm: 4.1,
      alt: 1320,
      ias: route.vrefKts + 12,
      vs: -660,
      pitch: -2.2,
      autoSpeed: true,
      throttle: 44,
      flaps: 30,
      gearDown: true,
      spoilersReverse: false,
      braking: false,
      pitchHold: 0,
      camMode: simRef.current.camMode,
      phase: 'approach',
      runwayUsedM: 0,
      touchdownFpm: 0,
      penalties: 8,
      called500: false,
      called200: false,
      called50: false,
      lastTime: 0,
      hudTick: 0,
    };
    setAutoSpeed(true);
    setThrottle(44);
    setFlaps(30);
    setGearDown(true);
    setSpoilersReverse(false);
    setBraking(false);
    setMissReason('');
    setPhase('approach');
  };

  // === THREE.JS 3D ILS APPROACH & LANDING SCENE ===
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const theme = getWeatherTheme(route.weather);
    const spec = findAircraftByName(route.aircraft);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(theme.fogColor, theme.fogDensity * 0.85);

    const camera = new THREE.PerspectiveCamera(58, container.clientWidth / Math.max(1, container.clientHeight), 0.2, 1800);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const hemi = new THREE.HemisphereLight(theme.ambientColor, theme.groundColor, theme.ambientIntensity);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(theme.sunColor, theme.sunIntensity);
    sun.position.set(120, 180, 120);
    scene.add(sun);

    const sky = createSkyDome(route.weather);
    scene.add(sky);

    const world = createRunwayWorld(route.destination.runway, route.weather);
    scene.add(world.group);

    for (let i = 0; i < 16; i++) {
      const c = createCloudMesh(route.weather === 'monsoon');
      c.position.set(
        (i % 2 === 0 ? 1 : -1) * (36 + (i * 23) % 120),
        32 + (i * 15) % 85,
        240 - i * 28
      );
      scene.add(c);
    }

    const airliner = buildAirliner({
      manufacturer: spec.manufacturer,
      engineCount: spec.engineCount,
      decks: spec.decks,
      isWidebody: spec.aisles === 2,
    });
    scene.add(airliner.root);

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

      const idealAlt = Math.max(0, s.distNm * 318 + 25);
      const gsErrorFt = s.alt - idealAlt;
      const whiteCount =
        gsErrorFt > 200 ? 4 : gsErrorFt > 85 ? 3 : gsErrorFt > -85 ? 2 : gsErrorFt > -190 ? 1 : 0;

      world.setPapi(whiteCount);

      if (s.phase === 'approach') {
        // Auto-Speed keeps approach speed nicely near Vref (and cuts to idle when flaring below 35 ft!)
        const effThrottle = s.autoSpeed ? (s.alt <= 35 ? 0 : 42) : s.throttle;
        soundEngine.setEngineThrottle(0.16 + (effThrottle / 100) * 0.52, true);

        if (s.pitchHold === 1) s.pitch = Math.min(8.5, s.pitch + 8.5 * dt);
        else if (s.pitchHold === -1) s.pitch = Math.max(-7.5, s.pitch - 8.5 * dt);
        else {
          // Gentle damping toward steady -2.0° approach glide when hands off!
          s.pitch += (-2.0 - s.pitch) * 0.55 * dt;
        }

        const targetIas = s.autoSpeed
          ? route.vrefKts + (s.flaps === 30 ? 0 : 14) - (s.alt <= 35 ? 12 : 0)
          : 105 + effThrottle * 1.18 - (s.flaps === 30 ? 22 : 0) - (s.gearDown ? 10 : 0) - s.pitch * 2.0;

        s.ias += (Math.max(105, Math.min(210, targetIas)) - s.ias) * 1.1 * dt;

        // Predictable, responsive vertical speed mapped directly to pitch
        const targetVs = (s.pitch + 0.5) * 205 + (effThrottle - 42) * 8;
        s.vs += (Math.max(-1600, Math.min(900, targetVs)) - s.vs) * 2.8 * dt;

        const nmPerSec = (s.ias / 3600) * 3.0;
        s.distNm -= nmPerSec * dt;
        s.alt = Math.max(0, s.alt + (s.vs / 60) * dt);

        if (!s.called500 && s.alt <= 520 && s.distNm < 2.2) {
          s.called500 = true;
          soundEngine.speak('500', 'gpws');
          if (!s.gearDown || s.flaps < 30) soundEngine.playAlert();
        }
        if (!s.called200 && s.alt <= 210) {
          s.called200 = true;
          soundEngine.speak('200, minimums', 'gpws');
        }
        if (!s.called50 && s.alt <= 70) {
          s.called50 = true;
          soundEngine.speak('50, 40, 30, 20, retard!', 'gpws');
        }

        if (s.alt <= 0) {
          if (s.distNm > 0.5) {
            s.phase = 'missed';
            soundEngine.playAlert();
            soundEngine.stopEngine();
            setMissReason('Touched down short of the runway. Keep the airplane marker inside the green ON PATH zone!');
            setPhase('missed');
          } else if (!s.gearDown) {
            s.phase = 'missed';
            soundEngine.playAlert();
            soundEngine.stopEngine();
            setMissReason('Landing Gear was UP! Tap "1. DROP GEAR DOWN" first.');
            setPhase('missed');
          } else {
            const tdFpm = Math.abs(Math.round(s.vs));
            s.touchdownFpm = tdFpm;
            s.phase = 'rollout';
            s.pitch = 0;
            s.runwayUsedM = Math.max(150, Math.round((0.5 - s.distNm) * 1350));
            soundEngine.playTouchdown(tdFpm > 420);
            setTouchdownFpm(tdFpm);
            setPhase('rollout');

            if (tdFpm > 450) s.penalties += 16;
            else if (tdFpm > 280) s.penalties += 6;
            if (s.flaps < 30) s.penalties += 8;
          }
        } else if (s.distNm < -0.58) {
          s.phase = 'missed';
          soundEngine.playAlert();
          soundEngine.stopEngine();
          setMissReason('Flew past the touchdown zone too high. Keep the airplane marker in the green ON PATH zone!');
          setPhase('missed');
        }
      } else if (s.phase === 'rollout') {
        soundEngine.setEngineThrottle(s.spoilersReverse ? 0.65 : 0.14, true);

        const decel = 6 + (s.spoilersReverse ? 24 : 0) + (s.braking ? 20 : 0);
        s.ias = Math.max(0, s.ias - decel * dt);
        s.runwayUsedM += s.ias * 0.5144 * dt * 1.4;

        if (s.ias <= 12) {
          s.phase = 'stopped';
          s.ias = 0;
          soundEngine.stopEngine();
          soundEngine.playSuccess();
          setPhase('stopped');
          soundEngine.speak(`${route.callsign}, exit runway right and taxi to Gate ${route.destination.gate}. Welcome to ${route.destination.city}.`, 'atc');
        } else if (s.runwayUsedM >= 2900) {
          s.phase = 'missed';
          soundEngine.playAlert();
          soundEngine.stopEngine();
          setMissReason('Ran off the end of the runway! Tap Spoilers + Reverse and Hold Brakes right after touchdown.');
          setPhase('missed');
        }
      }

      const planeZ = s.phase === 'approach' ? 16 + s.distNm * 115 : 16 - s.runwayUsedM * 0.115;
      const planeY = 1.35 + s.alt * 0.068;

      airliner.root.position.set(0, planeY, planeZ);
      airliner.root.rotation.x = THREE.MathUtils.degToRad(s.pitch);
      airliner.root.rotation.z =
        s.phase === 'approach' && s.alt > 25
          ? Math.sin(timeSec * 1.6) * 0.028 * (route.crosswindKts / 10)
          : 0;

      airliner.update({
        dt,
        timeSec,
        throttle01: s.spoilersReverse ? 0.85 : (s.autoSpeed ? 0.4 : s.throttle / 100),
        gearDown: s.gearDown,
        flapsDeg: s.flaps,
        spoilersUp: s.spoilersReverse && (s.phase === 'rollout' || s.phase === 'stopped'),
      });

      sky.position.set(0, planeY, planeZ);

      if (s.camMode === 'chase') {
        camera.position.set(0, planeY + 4.4, planeZ + 15);
        camera.lookAt(0, Math.max(0.5, planeY - 1.2), planeZ - 34);
      } else if (s.camMode === 'cockpit') {
        const pRad = THREE.MathUtils.degToRad(s.pitch);
        camera.position.set(0, planeY + 0.72, planeZ - 3.6);
        camera.lookAt(0, planeY + 0.72 + Math.sin(pRad) * 60, planeZ - 64);
      } else {
        camera.position.set(8.8, planeY + 2.1, planeZ + 5.2);
        camera.lookAt(0, planeY - 0.5, planeZ - 14);
      }

      renderer.render(scene, camera);

      s.hudTick += dt;
      if (s.hudTick >= 0.1) {
        s.hudTick = 0;
        setHud({
          ias: Math.round(s.ias),
          alt: Math.round(s.alt),
          vs: Math.round(s.vs),
          distNm: Math.max(0, Number(s.distNm.toFixed(1))),
          pitch: Math.round(s.pitch),
          rwyRemM: Math.max(0, Math.round(2900 - s.runwayUsedM)),
          gsErrorFt,
          papiWhite: whiteCount,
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

  // Intuitive Glidepath guidance (airplane marker moves UP if too high, DOWN if too low!)
  const tooHigh = hud.gsErrorFt > 105;
  const tooLow = hud.gsErrorFt < -105;
  const inFlareWindow = phase === 'approach' && hud.alt <= 75 && hud.distNm < 0.75;
  const markerTopPct = Math.max(10, Math.min(90, 50 - (hud.gsErrorFt / 320) * 40));

  // Guided step computation
  const step1Done = gearDown;
  const step2Done = flaps === 30;
  const step3Done = phase !== 'approach' || inFlareWindow;
  const step4Done = phase === 'rollout' || phase === 'stopped';
  const step5Done = phase === 'stopped';

  let activeStep = 1;
  if (!step1Done) activeStep = 1;
  else if (!step2Done) activeStep = 2;
  else if (!step3Done) activeStep = 3;
  else if (!step4Done) activeStep = 4;
  else if (!step5Done) activeStep = 5;
  else activeStep = 6;

  // Crystal-clear 1-line floating prompt right inside the 3D screen
  let livePrompt = 'Step 1: Tap "DROP GEAR DOWN"';
  let promptTone: 'info' | 'warn' | 'good' | 'danger' = 'info';

  if (phase === 'missed') {
    livePrompt = missReason;
    promptTone = 'danger';
  } else if (phase === 'stopped') {
    livePrompt = `Landed safely (-${touchdownFpm} fpm)! Welcome to ${route.destination.city} ✓`;
    promptTone = 'good';
  } else if (phase === 'rollout') {
    livePrompt = !spoilersReverse
      ? `TOUCHDOWN (-${touchdownFpm} fpm)! Tap SPOILERS + REVERSE now!`
      : `HOLD BRAKES until stopped (${hud.ias} kt left)`;
    promptTone = 'warn';
  } else if (!gearDown) {
    livePrompt = 'Step 1: Tap "DROP GEAR DOWN"';
    promptTone = hud.alt < 600 ? 'danger' : 'warn';
  } else if (flaps < 30) {
    livePrompt = 'Step 2: Tap "SET FLAPS FULL (30°)"';
    promptTone = 'warn';
  } else if (inFlareWindow) {
    livePrompt = 'FLARE NOW! Hold "PULL UP ↑" gently for butter touchdown!';
    promptTone = 'warn';
  } else if (tooHigh) {
    livePrompt = '▼ TOO HIGH — Hold "NOSE DOWN ↓" slightly';
    promptTone = 'warn';
  } else if (tooLow) {
    livePrompt = '▲ TOO LOW — Hold "PULL UP ↑" slightly';
    promptTone = 'warn';
  } else {
    livePrompt = '✓ ON GLIDEPATH — Hold steady toward runway!';
    promptTone = 'good';
  }

  const stepsList = [
    { num: 1, label: 'Gear Down', done: step1Done },
    { num: 2, label: 'Flaps 30°', done: step2Done },
    { num: 3, label: 'Keep in Green Zone', done: step3Done },
    { num: 4, label: 'Flare @ 70ft', done: step4Done },
    { num: 5, label: 'Brake & Stop', done: step5Done },
  ];

  const finishStage = () => {
    soundEngine.playSuccess();
    const score = Math.max(65, 100 - simRef.current.penalties);
    onComplete({
      landingScore: score,
      touchdownFpm,
      note:
        touchdownFpm <= 200
          ? `Butter-smooth 3D ILS touchdown at -${touchdownFpm} fpm and controlled rollout!`
          : `Safe 3D touchdown at -${touchdownFpm} fpm into ${route.destination.city}.`,
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Compact 1-Row Header */}
      <div className="compact-flight-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="badge badge-cyan">STAGE 6 • 3D ILS LANDING</span>
          <strong className="display" style={{ fontSize: '0.98rem' }}>
            Runway {route.destination.runway} ({route.destination.city})
          </strong>
        </div>
        <button
          className="icon-btn active"
          onClick={() => {
            soundEngine.playClick();
            setCamMode((m) => (m === 'chase' ? 'cockpit' : m === 'cockpit' ? 'wing' : 'chase'));
          }}
        >
          <Camera size={14} /> {camMode === 'chase' ? 'Chase 3D' : camMode === 'cockpit' ? 'Cockpit' : 'Wing Cam'}
        </button>
      </div>

      {/* Live 5-Step Guided Checklist */}
      <div className="guided-steps-bar">
        {stepsList.map((st) => (
          <span key={st.num} className={`g-step ${st.done ? 'done' : activeStep === st.num ? 'active' : ''}`}>
            {st.done ? <Check size={12} /> : <span>{st.num}.</span>}
            {st.label}
          </span>
        ))}
      </div>

      {/* 3D Approach Viewport + Intuitive Vertical Glidepath Gauge */}
      <div className="canvas-frame" style={{ height: 'clamp(275px, 43vw, 405px)' }}>
        <div ref={mountRef} style={{ width: '100%', height: '100%' }} />

        {/* Top-Left: Speed & Distance */}
        <div className="hud-overlay hud-tl">
          <div className="hud-box">
            <span className="hud-lbl">SPEED (VREF {route.vrefKts})</span>
            <span className="hud-val" style={{ color: 'var(--emerald)' }}>{hud.ias} KT</span>
          </div>
          <div className="hud-box">
            <span className="hud-lbl">{phase === 'approach' ? 'TO RUNWAY' : 'RUNWAY LEFT'}</span>
            <span className="hud-val">{phase === 'approach' ? `${hud.distNm} NM` : `${hud.rwyRemM} m`}</span>
          </div>
        </div>

        {/* Top-Right: Altitude + Intuitive Airplane Glidepath Gauge */}
        <div className="hud-overlay hud-tr" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
          <div className="hud-box" style={{ textAlign: 'right' }}>
            <span className="hud-lbl">HEIGHT AGL</span>
            <span className="hud-val" style={{ color: hud.alt < 100 ? 'var(--amber)' : '#f8fafc' }}>
              {hud.alt} FT
            </span>
            <span className="hud-lbl" style={{ color: Math.abs(hud.vs) <= 850 ? 'var(--emerald)' : 'var(--rose)' }}>
              {hud.vs} FPM
            </span>
          </div>

          {phase === 'approach' && (
            <div className="glide-gauge">
              <span className="mono" style={{ fontSize: '0.58rem', color: tooHigh ? 'var(--amber)' : 'var(--text-muted)' }}>
                HIGH
              </span>
              <div className="glide-track">
                <div className="glide-sweet-zone" />
                <div
                  className="glide-plane-marker"
                  style={{
                    top: `${markerTopPct}%`,
                    background: !tooHigh && !tooLow ? 'var(--emerald)' : 'var(--amber)',
                  }}
                />
              </div>
              <span className="mono" style={{ fontSize: '0.58rem', color: tooLow ? 'var(--amber)' : 'var(--text-muted)' }}>
                LOW
              </span>
            </div>
          )}
        </div>

        {/* Floating Live Coaching Prompt */}
        <div className={`hud-center-prompt ${promptTone}`} style={{ bottom: 14 }}>
          {livePrompt}
        </div>
      </div>

      {/* Go-Around or Flight Complete Button */}
      {phase === 'missed' && (
        <button className="btn btn-amber btn-full btn-spotlight" onClick={resetApproach}>
          <RotateCcw size={18} /> Execute Go-Around &amp; Retry Landing
        </button>
      )}

      {phase === 'stopped' && (
        <button className="btn btn-emerald btn-full btn-spotlight" onClick={finishStage}>
          Parked at Gate {route.destination.gate} — View Captain Flight Debrief <ChevronRight size={18} />
        </button>
      )}

      {/* Rollout Braking Deck vs Approach Controls Deck */}
      {phase === 'rollout' ? (
        <div className="panel" style={{ borderColor: 'var(--amber)', padding: 12 }}>
          <div className="control-label" style={{ marginBottom: 10 }}>
            <span>ROLLOUT BRAKING — STOP BELOW 15 KT</span>
            <span className="mono" style={{ color: 'var(--amber)' }}>{hud.ias} KT • {hud.rwyRemM}m LEFT</span>
          </div>
          <div className="pitch-pad">
            <button
              className={`btn ${spoilersReverse ? 'btn-emerald' : 'btn-amber btn-spotlight'}`}
              style={{ minHeight: 58 }}
              disabled={spoilersReverse}
              onClick={() => {
                soundEngine.playClick();
                setSpoilersReverse(true);
              }}
            >
              {spoilersReverse ? '1. SPOILERS + REVERSE ON ✓' : '1. SPOILERS + REVERSE THRUST'}
            </button>
            <button
              className={`btn ${braking ? 'btn-rose' : 'btn-primary'} ${spoilersReverse && !braking ? 'btn-spotlight' : ''}`}
              style={{ minHeight: 58 }}
              onPointerDown={() => setBraking(true)}
              onPointerUp={() => setBraking(false)}
              onPointerLeave={() => setBraking(false)}
            >
              {braking ? 'BRAKING HARD...' : '2. HOLD WHEEL BRAKES (SPACE)'}
            </button>
          </div>
        </div>
      ) : (
        <div className="flight-deck-2col">
          {/* Left: Simple Up/Down Glidepath & Flare Controls */}
          <div className="control-box">
            <div className="control-label">
              <span>GLIDEPATH &amp; FLARE (↑ / ↓)</span>
              <span className="mono" style={{ color: !tooHigh && !tooLow ? 'var(--emerald)' : 'var(--amber)' }}>
                {inFlareWindow ? 'FLARE NOW!' : tooHigh ? 'PITCH DOWN' : tooLow ? 'PULL UP' : 'ON PATH ✓'}
              </span>
            </div>

            <div className="pitch-pad">
              <button
                className={`pitch-btn ${pitchHold === 1 ? 'pressed' : ''} ${
                  phase === 'approach' && (inFlareWindow || tooLow) ? 'btn-spotlight' : ''
                }`}
                style={{ minHeight: 60 }}
                disabled={phase !== 'approach'}
                onPointerDown={() => setPitchHold(1)}
                onPointerUp={() => setPitchHold(0)}
                onPointerLeave={() => setPitchHold(0)}
              >
                <ArrowUp size={22} />
                <span>{inFlareWindow ? 'HOLD FLARE ↑' : 'PULL UP ↑'}</span>
              </button>
              <button
                className={`pitch-btn ${pitchHold === -1 ? 'pressed' : ''} ${
                  phase === 'approach' && !inFlareWindow && tooHigh ? 'btn-spotlight' : ''
                }`}
                style={{ minHeight: 60 }}
                disabled={phase !== 'approach'}
                onPointerDown={() => setPitchHold(-1)}
                onPointerUp={() => setPitchHold(0)}
                onPointerLeave={() => setPitchHold(0)}
              >
                <ArrowDown size={22} />
                <span>NOSE DOWN ↓</span>
              </button>
            </div>

            {/* Auto-Speed Toggle (ON by default so beginners don't fight throttle!) */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 2 }}>
              <button
                className={`icon-btn ${autoSpeed ? 'active' : ''}`}
                style={{ flex: 1 }}
                disabled={phase !== 'approach'}
                onClick={() => {
                  soundEngine.playClick();
                  setAutoSpeed((v) => !v);
                }}
              >
                AUTO-SPEED (VREF): {autoSpeed ? 'ON ✓' : 'MANUAL'}
              </button>
              {!autoSpeed && (
                <button
                  className="icon-btn"
                  disabled={phase !== 'approach'}
                  onClick={() => { soundEngine.playClick(); setThrottle(0); }}
                >
                  IDLE 0%
                </button>
              )}
            </div>

            {!autoSpeed && (
              <input
                type="range"
                className="cockpit-slider"
                min={0}
                max={80}
                value={throttle}
                disabled={phase !== 'approach'}
                onChange={(e) => setThrottle(Number(e.target.value))}
              />
            )}
          </div>

          {/* Right: 2 Big Landing Config Switches */}
          <div className="control-box" style={{ justifyContent: 'space-between' }}>
            <div className="control-label">
              <span>LANDING CHECKLIST</span>
              <span className="mono" style={{ color: 'var(--emerald)' }}>FOLLOW GLOW</span>
            </div>

            <button
              className={`btn ${
                gearDown ? 'btn-emerald' : 'btn-rose btn-spotlight'
              }`}
              style={{ width: '100%', minHeight: 50 }}
              disabled={gearDown || phase !== 'approach'}
              onClick={() => {
                soundEngine.playClick();
                setGearDown(true);
              }}
            >
              {gearDown ? '1. LANDING GEAR: 3 GREEN ✓' : '1. DROP LANDING GEAR DOWN (G)'}
            </button>

            <button
              className={`btn ${
                flaps === 30 ? 'btn-emerald' : gearDown ? 'btn-amber btn-spotlight' : 'btn-ghost'
              }`}
              style={{ width: '100%', minHeight: 50 }}
              disabled={flaps === 30 || phase !== 'approach'}
              onClick={() => {
                soundEngine.playClick();
                setFlaps(30);
              }}
            >
              {flaps === 30 ? '2. FLAPS: 30° FULL LANDING ✓' : '2. SET FLAPS FULL 30° (F)'}
            </button>

            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', textAlign: 'center' }}>
              Keep the airplane marker inside the <strong style={{ color: 'var(--emerald)' }}>green zone</strong> on the right gauge, then hold <strong>FLARE ↑</strong> at 70 ft!
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
