import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowUp,
  ArrowDown,
  RotateCcw,
  ChevronRight,
  Camera,
  Check,
  Target,
  PlaneLanding,
} from 'lucide-react';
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
// 1-Tap Flight Level / Approach Modes (No awkward holding needed!)
type GlideMode = 'climb' | 'auto_glide' | 'descend' | 'flare';

export const LandingStage: React.FC<LandingStageProps> = ({ route, onComplete }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [glideMode, setGlideMode] = useState<GlideMode>('auto_glide');
  const [flaps, setFlaps] = useState<0 | 30>(0);
  const [gearDown, setGearDown] = useState(false);
  const [spoilersReverse, setSpoilersReverse] = useState(false);
  const [autoBrakeOn, setAutoBrakeOn] = useState(false);
  const [camMode, setCamMode] = useState<CameraMode>('chase');

  const [phase, setPhase] = useState<'approach' | 'rollout' | 'stopped' | 'missed'>('approach');
  const [missReason, setMissReason] = useState('');
  const [touchdownFpm, setTouchdownFpm] = useState(0);

  // Starting right on the 3° glidepath: 1.35 NM out at 455 ft (~35 seconds of smooth, real-time descent!)
  const [hud, setHud] = useState({
    ias: route.vrefKts + 12,
    alt: 455,
    vs: -700,
    distNm: 1.35,
    pitch: -2,
    rwyRemM: 2900,
    gsErrorFt: 0,
    papiWhite: 2,
  });

  const simRef = useRef({
    distNm: 1.35,
    alt: 455,
    ias: route.vrefKts + 12,
    vs: -700,
    pitch: -2.0,
    glideMode: 'auto_glide' as GlideMode,
    flaps: 0 as 0 | 30,
    gearDown: false,
    spoilersReverse: false,
    autoBrakeOn: false,
    camMode: 'chase' as CameraMode,
    phase: 'approach' as 'approach' | 'rollout' | 'stopped' | 'missed',
    runwayUsedM: 0,
    touchdownFpm: 0,
    penalties: 0,
    called300: false,
    called100: false,
    called50: false,
    lastTime: 0,
    hudTick: 0,
  });

  useEffect(() => { simRef.current.glideMode = glideMode; }, [glideMode]);
  useEffect(() => { simRef.current.flaps = flaps; }, [flaps]);
  useEffect(() => { simRef.current.gearDown = gearDown; }, [gearDown]);
  useEffect(() => { simRef.current.spoilersReverse = spoilersReverse; }, [spoilersReverse]);
  useEffect(() => { simRef.current.autoBrakeOn = autoBrakeOn; }, [autoBrakeOn]);
  useEffect(() => { simRef.current.camMode = camMode; }, [camMode]);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        soundEngine.playClick();
        setGlideMode(simRef.current.alt <= 110 ? 'flare' : 'climb');
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        soundEngine.playClick();
        setGlideMode('descend');
      } else if (e.key === 'l' || e.key === 'L') {
        soundEngine.playClick();
        setGlideMode('auto_glide');
      } else if (e.key === 'g' || e.key === 'G') {
        soundEngine.playClick();
        setGearDown(true);
      } else if (e.key === 'f' || e.key === 'F') {
        soundEngine.playClick();
        setFlaps(30);
      } else if (e.key === 'b' || e.key === 'B' || e.key === ' ') {
        if (simRef.current.phase === 'rollout') {
          e.preventDefault();
          soundEngine.playClick();
          setAutoBrakeOn(true);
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
    window.addEventListener('keydown', onDown);
    return () => window.removeEventListener('keydown', onDown);
  }, []);

  const selectGlideMode = (mode: GlideMode) => {
    soundEngine.playClick();
    setGlideMode(mode);
  };

  const resetApproach = () => {
    soundEngine.playClick();
    simRef.current = {
      distNm: 1.35,
      alt: 455,
      ias: route.vrefKts,
      vs: -700,
      pitch: -2.0,
      glideMode: 'auto_glide',
      flaps: 30,
      gearDown: true,
      spoilersReverse: false,
      autoBrakeOn: false,
      camMode: simRef.current.camMode,
      phase: 'approach',
      runwayUsedM: 0,
      touchdownFpm: 0,
      penalties: 5,
      called300: false,
      called100: false,
      called50: false,
      lastTime: 0,
      hudTick: 0,
    };
    setGlideMode('auto_glide');
    setFlaps(30);
    setGearDown(true);
    setSpoilersReverse(false);
    setAutoBrakeOn(false);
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
    scene.fog = new THREE.FogExp2(theme.fogColor, theme.fogDensity * 0.8);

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

      // Exact 3° ILS glideslope math (318 ft/NM + 25 ft threshold height)
      const idealAlt = Math.max(0, s.distNm * 318 + 25);
      const gsErrorFt = s.alt - idealAlt;
      const whiteCount =
        gsErrorFt > 110 ? 4 : gsErrorFt > 45 ? 3 : gsErrorFt > -45 ? 2 : gsErrorFt > -110 ? 1 : 0;

      world.setPapi(whiteCount);

      if (s.phase === 'approach') {
        const isFlaring = s.glideMode === 'flare';
        soundEngine.setEngineThrottle(isFlaring ? 0.1 : 0.42, true);

        // Auto-speed smoothly stabilizes at Vref (and reduces softly in Flare)
        const targetIas = isFlaring
          ? route.vrefKts - 14
          : route.vrefKts + (s.flaps === 30 ? 0 : 12);
        s.ias += (targetIas - s.ias) * 1.4 * dt;

        // Real-time distance progression (1.0x real speed -> 1.35 NM takes ~35s at -715 fpm!)
        const nmPerSec = s.ias / 3600;
        const baseGlideVs = -(nmPerSec * 318) * 60; // exact -715 fpm for perfect 3° glidepath!

        let targetVs = baseGlideVs;
        let targetPitch = -2.0;

        if (s.glideMode === 'auto_glide') {
          // Gently pulls aircraft right back onto the green 3° glidepath!
          const correction = Math.max(-320, Math.min(320, -gsErrorFt * 2.2));
          targetVs = baseGlideVs + correction;
          targetPitch = -2.0 + (correction / 320) * 2.4;
        } else if (s.glideMode === 'climb') {
          targetVs = 180;
          targetPitch = 2.5;
        } else if (s.glideMode === 'descend') {
          targetVs = -1080;
          targetPitch = -4.8;
        } else if (s.glideMode === 'flare') {
          // Smooth staged flare: gentle descent -> roundout -> butter -150 fpm touchdown right on the runway!
          targetVs = s.alt > 45 ? -580 : s.alt > 18 ? -320 : -150;
          targetPitch = s.alt > 45 ? 0.5 : 4.2;
        }

        s.pitch += (targetPitch - s.pitch) * Math.min(1, dt * 3.5);
        s.vs += (targetVs - s.vs) * Math.min(1, dt * 3.8);

        s.distNm -= nmPerSec * dt;
        s.alt = Math.max(0, s.alt + (s.vs / 60) * dt);

        if (!s.called300 && s.alt <= 310) {
          s.called300 = true;
          soundEngine.speak('300', 'gpws');
          if (!s.gearDown || s.flaps < 30) soundEngine.playAlert();
        }
        if (!s.called100 && s.alt <= 115) {
          s.called100 = true;
          soundEngine.speak('100, ready to flare', 'gpws');
        }
        if (!s.called50 && s.alt <= 55) {
          s.called50 = true;
          soundEngine.speak('50, 40, 30, 20, retard!', 'gpws');
        }

        if (s.alt <= 0) {
          if (s.distNm > 0.35) {
            s.phase = 'missed';
            soundEngine.playAlert();
            soundEngine.stopEngine();
            setMissReason('Touched down before the runway! Keep "AUTO-GLIDE" selected until 90 ft.');
            setPhase('missed');
          } else if (!s.gearDown) {
            s.phase = 'missed';
            soundEngine.playAlert();
            soundEngine.stopEngine();
            setMissReason('Landing Gear was UP! Tap "1. DROP GEAR DOWN" before touchdown.');
            setPhase('missed');
          } else {
            const tdFpm = Math.abs(Math.round(s.vs));
            s.touchdownFpm = tdFpm;
            s.phase = 'rollout';
            s.pitch = 0;
            s.runwayUsedM = Math.max(120, Math.min(1300, Math.round((0.35 - s.distNm) * 1150)));
            soundEngine.playTouchdown(tdFpm > 400);
            setTouchdownFpm(tdFpm);
            setPhase('rollout');

            if (tdFpm > 450) s.penalties += 14;
            else if (tdFpm > 260) s.penalties += 5;
            if (s.flaps < 30) s.penalties += 6;
          }
        } else if (s.distNm < -0.78) {
          s.phase = 'missed';
          soundEngine.playAlert();
          soundEngine.stopEngine();
          setMissReason('Overshot the runway! Use "AUTO-GLIDE" down to 90 ft, then tap "FLARE & LAND".');
          setPhase('missed');
        }
      } else if (s.phase === 'rollout') {
        soundEngine.setEngineThrottle(s.spoilersReverse ? 0.65 : 0.14, true);

        const decel = 7 + (s.spoilersReverse ? 24 : 0) + (s.autoBrakeOn ? 24 : 0);
        s.ias = Math.max(0, s.ias - decel * dt);
        s.runwayUsedM += s.ias * 0.5144 * dt * 1.35;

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
          setMissReason('Ran past the end of the runway! Tap both Rollout Stop buttons right after touchdown.');
          setPhase('missed');
        }
      }

      // Sync 3D coordinates cleanly with 1.35 NM start (threshold at z = +16)
      const planeZ = s.phase === 'approach' ? 16 + s.distNm * 220 : 16 - s.runwayUsedM * 0.115;
      const planeY = 1.35 + s.alt * 0.068;

      airliner.root.position.set(0, planeY, planeZ);
      airliner.root.rotation.x = THREE.MathUtils.degToRad(s.pitch);
      airliner.root.rotation.z =
        s.phase === 'approach' && s.alt > 25
          ? Math.sin(timeSec * 1.4) * 0.02 * (route.crosswindKts / 12)
          : 0;

      airliner.update({
        dt,
        timeSec,
        throttle01: s.spoilersReverse ? 0.85 : s.glideMode === 'flare' ? 0.1 : 0.42,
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
          distNm: Math.max(0, Number(s.distNm.toFixed(2))),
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

  const tooHigh = hud.gsErrorFt > 55;
  const tooLow = hud.gsErrorFt < -55;
  const inFlareWindow = phase === 'approach' && hud.alt <= 105 && hud.distNm < 0.45;
  const markerTopPct = Math.max(10, Math.min(90, 50 - (hud.gsErrorFt / 180) * 40));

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

  let livePrompt = 'Step 1: Tap "1. DROP GEAR DOWN"';
  let promptTone: 'warn' | 'good' | 'danger' = 'warn';

  if (phase === 'missed') {
    livePrompt = missReason;
    promptTone = 'danger';
  } else if (phase === 'stopped') {
    livePrompt = `Successful Landing (-${touchdownFpm} fpm)! Welcome to ${route.destination.city} ✓`;
    promptTone = 'good';
  } else if (phase === 'rollout') {
    livePrompt = !spoilersReverse
      ? `TOUCHDOWN (-${touchdownFpm} fpm)! Tap "1. SPOILERS + REVERSE"`
      : !autoBrakeOn
      ? 'Now tap "2. ENGAGE FULL BRAKES" to stop!'
      : `Braking cleanly to a stop (${hud.ias} kt)...`;
    promptTone = autoBrakeOn ? 'good' : 'warn';
  } else if (!gearDown) {
    livePrompt = 'Step 1: Tap "1. DROP LANDING GEAR"';
    promptTone = hud.alt < 250 ? 'danger' : 'warn';
  } else if (flaps < 30) {
    livePrompt = 'Step 2: Tap "2. SET FLAPS FULL 30°"';
    promptTone = 'warn';
  } else if (inFlareWindow) {
    if (glideMode === 'flare') {
      livePrompt = 'Flaring smoothly for a butter touchdown...';
      promptTone = 'good';
    } else {
      livePrompt = 'FLARE NOW! Tap "FLARE & LAND" button once!';
      promptTone = 'warn';
    }
  } else if (tooHigh) {
    livePrompt = 'Too High — Tap "AUTO-GLIDE" or "DESCEND"';
    promptTone = 'warn';
  } else if (tooLow) {
    livePrompt = 'Too Low — Tap "AUTO-GLIDE" or "CLIMB"';
    promptTone = 'warn';
  } else {
    livePrompt = '✓ LOCKED ON 3° GLIDEPATH — Ready to Flare at 100 ft!';
    promptTone = 'good';
  }

  const stepsList = [
    { num: 1, label: 'Gear Down', done: step1Done },
    { num: 2, label: 'Flaps 30°', done: step2Done },
    { num: 3, label: 'Auto-Glide', done: step3Done },
    { num: 4, label: 'Tap Flare @ 100ft', done: step4Done },
    { num: 5, label: 'Stop Plane', done: step5Done },
  ];

  const finishStage = () => {
    soundEngine.playSuccess();
    const score = Math.max(72, 100 - simRef.current.penalties);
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

      <div className="guided-steps-bar">
        {stepsList.map((st) => (
          <span key={st.num} className={`g-step ${st.done ? 'done' : activeStep === st.num ? 'active' : ''}`}>
            {st.done ? <Check size={12} /> : <span>{st.num}.</span>}
            {st.label}
          </span>
        ))}
      </div>

      {/* 3D Approach Viewport */}
      <div className="canvas-frame" style={{ height: 'clamp(275px, 43vw, 405px)' }}>
        <div ref={mountRef} style={{ width: '100%', height: '100%' }} />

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

        <div className="hud-overlay hud-tr" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
          <div className="hud-box" style={{ textAlign: 'right' }}>
            <span className="hud-lbl">HEIGHT AGL</span>
            <span className="hud-val" style={{ color: hud.alt <= 105 ? 'var(--amber)' : '#f8fafc' }}>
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

        <div className={`hud-center-prompt ${promptTone}`} style={{ bottom: 14 }}>
          {livePrompt}
        </div>
      </div>

      {phase === 'missed' && (
        <button className="btn btn-amber btn-full btn-spotlight" onClick={resetApproach}>
          <RotateCcw size={18} /> Retry Final Approach (Gear &amp; Auto-Glide Ready)
        </button>
      )}

      {phase === 'stopped' && (
        <button className="btn btn-emerald btn-full btn-spotlight" onClick={finishStage}>
          Parked at Gate {route.destination.gate} — View Captain Flight Debrief <ChevronRight size={18} />
        </button>
      )}

      {/* Rollout: 2 Simple 1-Tap Stop Buttons */}
      {phase === 'rollout' ? (
        <div className="panel" style={{ borderColor: 'var(--amber)', padding: 12 }}>
          <div className="control-label" style={{ marginBottom: 10 }}>
            <span>1-TAP RUNWAY STOP — SLOW BELOW 15 KT</span>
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
              className={`btn ${
                autoBrakeOn ? 'btn-emerald' : spoilersReverse ? 'btn-primary btn-spotlight' : 'btn-primary'
              }`}
              style={{ minHeight: 58 }}
              disabled={autoBrakeOn}
              onClick={() => {
                soundEngine.playClick();
                setAutoBrakeOn(true);
              }}
            >
              {autoBrakeOn ? '2. FULL AUTO-BRAKES ON ✓' : '2. ENGAGE FULL BRAKES'}
            </button>
          </div>
        </div>
      ) : (
        <div className="flight-deck-2col">
          {/* Left: 1-Tap Glidepath Level Buttons (No Holding Needed!) */}
          <div className="control-box">
            <div className="control-label">
              <span>1-TAP LANDING LEVEL BUTTONS</span>
              <span className="mono" style={{ color: 'var(--emerald)' }}>
                {glideMode === 'flare'
                  ? 'FLARING ✓'
                  : glideMode === 'auto_glide'
                  ? 'AUTO-GLIDE ✓'
                  : glideMode.toUpperCase()}
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.25fr 1fr', gap: 7 }}>
              <button
                className={`btn ${glideMode === 'climb' ? 'btn-primary' : 'btn-ghost'}`}
                style={{ minHeight: 54, padding: '6px', flexDirection: 'column', gap: 2, fontSize: '0.74rem' }}
                disabled={phase !== 'approach'}
                onClick={() => selectGlideMode('climb')}
              >
                <ArrowUp size={17} />
                <span>CLIMB</span>
              </button>
              <button
                className={`btn ${glideMode === 'auto_glide' ? 'btn-emerald' : 'btn-ghost'}`}
                style={{ minHeight: 54, padding: '6px', flexDirection: 'column', gap: 2, fontSize: '0.76rem' }}
                disabled={phase !== 'approach'}
                onClick={() => selectGlideMode('auto_glide')}
              >
                <Target size={17} />
                <span>AUTO-GLIDE</span>
              </button>
              <button
                className={`btn ${glideMode === 'descend' ? 'btn-primary' : 'btn-ghost'}`}
                style={{ minHeight: 54, padding: '6px', flexDirection: 'column', gap: 2, fontSize: '0.74rem' }}
                disabled={phase !== 'approach'}
                onClick={() => selectGlideMode('descend')}
              >
                <ArrowDown size={17} />
                <span>DESCEND</span>
              </button>
            </div>

            {/* Big Dedicated 1-Tap FLARE & LAND Button */}
            <button
              className={`btn ${
                glideMode === 'flare'
                  ? 'btn-emerald'
                  : inFlareWindow
                  ? 'btn-amber btn-spotlight'
                  : 'btn-ghost'
              }`}
              style={{ width: '100%', minHeight: 48, marginTop: 2 }}
              disabled={phase !== 'approach'}
              onClick={() => selectGlideMode('flare')}
            >
              <PlaneLanding size={18} />
              {glideMode === 'flare'
                ? 'FLARING FOR BUTTER TOUCHDOWN ✓'
                : inFlareWindow
                ? '4. TAP NOW: FLARE & LAND!'
                : '4. FLARE & LAND (TAP AT 100 FT)'}
            </button>
          </div>

          {/* Right: 2 Big Landing Config Switches */}
          <div className="control-box" style={{ justifyContent: 'space-between' }}>
            <div className="control-label">
              <span>LANDING CHECKLIST</span>
              <span className="mono" style={{ color: 'var(--emerald)' }}>TAP GLOWING BUTTON</span>
            </div>

            <button
              className={`btn ${gearDown ? 'btn-emerald' : 'btn-rose btn-spotlight'}`}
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
              Keep <strong>AUTO-GLIDE</strong> on down to 100 ft, then tap <strong>FLARE &amp; LAND</strong> once for a smooth touchdown!
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
