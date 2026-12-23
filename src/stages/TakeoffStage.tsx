import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Radio, ChevronRight, RotateCcw, Camera, Check, PlaneTakeoff, Minus, TrendingUp } from 'lucide-react';
import type { FlightRoute } from '../types/flight';
import { findAircraftByName } from '../data/aircraft';
import { soundEngine } from '../audio/soundEngine';
import { buildAirliner } from '../three/buildAirliner';
import { createCloudMesh, createRunwayWorld, createSkyDome, getWeatherTheme } from '../three/worldBuilders';

interface TakeoffStageProps {
  route: FlightRoute;
  onComplete: (data: { takeoffScore: number; note: string }) => void;
}

type CameraMode = 'chase' | 'cockpit' | 'wing';
type PitchMode = 'level' | 'climb10' | 'rotate14' | 'steep17';

const PITCH_TARGETS: Record<PitchMode, number> = {
  level: 0,
  climb10: 10,
  rotate14: 14,
  steep17: 17,
};

export const TakeoffStage: React.FC<TakeoffStageProps> = ({ route, onComplete }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [cleared, setCleared] = useState(false);
  const [flaps, setFlaps] = useState<0 | 10>(0);
  const [gearDown, setGearDown] = useState(true);
  const [throttle, setThrottle] = useState(0);
  const [pitchMode, setPitchMode] = useState<PitchMode>('level');
  const [camMode, setCamMode] = useState<CameraMode>('chase');
  const [overrun, setOverrun] = useState(false);
  const [completed, setCompleted] = useState(false);

  const [hud, setHud] = useState({ ias: 0, alt: 0, vs: 0, pitch: 0, rwyLeftM: 3000 });

  const simRef = useRef({
    ias: 0,
    alt: 0,
    vs: 0,
    pitch: 0,
    runwayDist: 0,
    throttle: 0,
    flaps: 0 as 0 | 10,
    gearDown: true,
    cleared: false,
    pitchMode: 'level' as PitchMode,
    camMode: 'chase' as CameraMode,
    v1Called: false,
    vrCalled: false,
    posRateCalled: false,
    penalties: 0,
    done: false,
    overrun: false,
    lastTime: 0,
    hudTick: 0,
  });

  useEffect(() => { simRef.current.throttle = throttle; }, [throttle]);
  useEffect(() => { simRef.current.flaps = flaps; }, [flaps]);
  useEffect(() => { simRef.current.gearDown = gearDown; }, [gearDown]);
  useEffect(() => { simRef.current.cleared = cleared; }, [cleared]);
  useEffect(() => { simRef.current.pitchMode = pitchMode; }, [pitchMode]);
  useEffect(() => { simRef.current.camMode = camMode; }, [camMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        soundEngine.playClick();
        setPitchMode((m) => (m === 'level' ? 'rotate14' : m === 'climb10' ? 'rotate14' : 'steep17'));
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        soundEngine.playClick();
        setPitchMode((m) => (m === 'steep17' ? 'rotate14' : m === 'rotate14' ? 'climb10' : 'level'));
      } else if (e.key === 'Shift' || e.key === '=' || e.key === '+') {
        setThrottle((t) => Math.min(100, t + 20));
      } else if (e.key === 'Control' || e.key === '-') {
        setThrottle((t) => Math.max(0, t - 20));
      } else if (e.key === 'g' || e.key === 'G') {
        if (simRef.current.alt >= 120) {
          soundEngine.playClick();
          setGearDown(false);
        }
      } else if (e.key === 'f' || e.key === 'F') {
        soundEngine.playClick();
        setFlaps((f) => (f === 0 ? 10 : 0));
      } else if (e.key === 'c' || e.key === 'C') {
        soundEngine.playClick();
        setCamMode((m) => (m === 'chase' ? 'cockpit' : m === 'cockpit' ? 'wing' : 'chase'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleRequestClearance = () => {
    soundEngine.playRadioBeep();
    soundEngine.speak(`${route.callsign}, Runway ${route.origin.runway}, cleared for takeoff.`, 'atc');
    setCleared(true);
  };

  const selectPitchMode = (mode: PitchMode) => {
    soundEngine.playClick();
    setPitchMode(mode);
  };

  const resetRunway = () => {
    soundEngine.playClick();
    simRef.current = {
      ias: 0,
      alt: 0,
      vs: 0,
      pitch: 0,
      runwayDist: 0,
      throttle: 0,
      flaps: 10,
      gearDown: true,
      cleared: true,
      pitchMode: 'level',
      camMode: simRef.current.camMode,
      v1Called: false,
      vrCalled: false,
      posRateCalled: false,
      penalties: 6,
      done: false,
      overrun: false,
      lastTime: 0,
      hudTick: 0,
    };
    setFlaps(10);
    setGearDown(true);
    setThrottle(0);
    setPitchMode('level');
    setOverrun(false);
  };

  // === THREE.JS 3D TAKEOFF SCENE ===
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const theme = getWeatherTheme(route.weather);
    const spec = findAircraftByName(route.aircraft);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(theme.fogColor, theme.fogDensity);

    const camera = new THREE.PerspectiveCamera(58, container.clientWidth / Math.max(1, container.clientHeight), 0.2, 1600);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const hemi = new THREE.HemisphereLight(theme.ambientColor, theme.groundColor, theme.ambientIntensity);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(theme.sunColor, theme.sunIntensity);
    sun.position.set(120, 180, -80);
    scene.add(sun);

    const sky = createSkyDome(route.weather);
    scene.add(sky);

    const world = createRunwayWorld(route.origin.runway, route.weather);
    scene.add(world.group);

    for (let i = 0; i < 20; i++) {
      const c = createCloudMesh(route.weather === 'monsoon');
      c.position.set(
        (i % 2 === 0 ? 1 : -1) * (28 + (i * 19) % 140),
        38 + (i * 17) % 120,
        -90 - i * 48
      );
      scene.add(c);
    }

    const airliner = buildAirliner({
      manufacturer: spec.manufacturer,
      engineCount: spec.engineCount,
      decks: spec.decks,
      isWidebody: spec.aisles === 2,
    });
    airliner.root.position.set(0, 1.35, 10);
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

      if (!s.done && !s.overrun) {
        soundEngine.setEngineThrottle(s.throttle / 100, s.cleared && s.throttle > 5);

        if (s.cleared) {
          const drag = (s.gearDown ? 0.014 : 0.008) + (s.flaps > 0 ? 0.006 : 0);
          const climbDrag = Math.max(0, s.pitch) * 0.34;
          const thrustAccel = (s.throttle / 100) * 21.5 - drag * s.ias - climbDrag;
          s.ias = Math.max(0, Math.min(260, s.ias + thrustAccel * dt));

          // Smoothly track selected 1-tap Pitch Level button!
          const desiredPitch =
            s.alt === 0 && s.ias < route.vrKts - 12 ? 0 : PITCH_TARGETS[s.pitchMode];
          s.pitch += (desiredPitch - s.pitch) * Math.min(1, dt * 2.6);

          const liftSpeed = s.flaps === 10 ? route.vrKts - 6 : route.vrKts + 12;
          if (s.alt === 0) {
            s.runwayDist += s.ias * 0.5144 * dt;
            if (s.ias >= liftSpeed && s.pitch >= 4.5) s.alt = 2;
            if (s.runwayDist >= 3000) {
              s.overrun = true;
              soundEngine.playAlert();
              soundEngine.stopEngine();
              setOverrun(true);
            }
          } else {
            s.runwayDist += s.ias * 0.5144 * dt;
            const effectiveLift = Math.max(0, s.pitch - 0.8) * (s.ias / 145) * 255;
            s.vs = Math.max(-400, Math.min(4400, effectiveLift));
            s.alt = Math.max(0, s.alt + (s.vs / 60) * dt);
          }

          if (!s.v1Called && s.ias >= route.v1Kts) {
            s.v1Called = true;
            soundEngine.speak('V 1', 'gpws');
          }
          if (!s.vrCalled && s.ias >= route.vrKts) {
            s.vrCalled = true;
            soundEngine.speak('Rotate!', 'gpws');
          }
          if (!s.posRateCalled && s.alt >= 350 && s.vs > 300) {
            s.posRateCalled = true;
            soundEngine.speak('Positive rate, gear up!', 'gpws');
          }

          if (s.alt >= 2400 && !s.gearDown && s.flaps === 0) {
            s.done = true;
            soundEngine.stopEngine();
            soundEngine.playSuccess();
            setCompleted(true);
          }
        }
      }

      const planeZ = 10 - s.runwayDist * 0.11;
      const planeY = 1.35 + s.alt * 0.06;
      airliner.root.position.set(0, planeY, planeZ);
      airliner.root.rotation.x = THREE.MathUtils.degToRad(s.pitch);
      airliner.root.rotation.z = s.alt > 20 ? Math.sin(timeSec * 0.7) * 0.025 : 0;

      airliner.update({
        dt,
        timeSec,
        throttle01: s.throttle / 100,
        gearDown: s.gearDown,
        flapsDeg: s.flaps,
        spoilersUp: false,
      });

      sky.position.set(0, planeY, planeZ);

      const shake = s.alt === 0 && s.ias > 40 ? Math.sin(timeSec * 42) * 0.03 * (s.ias / 140) : 0;
      if (s.camMode === 'chase') {
        camera.position.set(0 + shake, planeY + 4.2 - s.pitch * 0.06, planeZ + 14.5);
        camera.lookAt(0, planeY + 0.9 + s.pitch * 0.12, planeZ - 26);
      } else if (s.camMode === 'cockpit') {
        const pitchRad = THREE.MathUtils.degToRad(s.pitch);
        camera.position.set(0, planeY + 0.72 + shake, planeZ - 3.6);
        camera.lookAt(0, planeY + 0.72 + Math.sin(pitchRad) * 60, planeZ - 64);
      } else {
        camera.position.set(8.5, planeY + 2.2, planeZ + 5.5);
        camera.lookAt(0, planeY + 0.4, planeZ - 8);
      }

      renderer.render(scene, camera);

      s.hudTick += dt;
      if (s.hudTick >= 0.1) {
        s.hudTick = 0;
        setHud({
          ias: Math.round(s.ias),
          alt: Math.round(s.alt),
          vs: Math.round(s.vs),
          pitch: Math.round(s.pitch),
          rwyLeftM: Math.max(0, Math.round(3000 - s.runwayDist)),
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

  // Step state (1..6)
  const step1Done = flaps === 10 || hud.alt > 800;
  const step2Done = cleared;
  const step3Done = cleared && throttle >= 90;
  const step4Done = hud.alt >= 80;
  const step5Done = hud.alt >= 300 && !gearDown;
  const step6Done = step5Done && flaps === 0;

  let activeStep = 1;
  if (!step1Done) activeStep = 1;
  else if (!step2Done) activeStep = 2;
  else if (!step3Done && hud.alt === 0) activeStep = 3;
  else if (!step4Done) activeStep = 4;
  else if (!step5Done) activeStep = 5;
  else if (!step6Done) activeStep = 6;
  else activeStep = 7;

  let livePrompt = 'Step 1: Tap "SET FLAPS 10°"';
  let promptTone: 'info' | 'warn' | 'good' | 'danger' = 'info';

  if (overrun) {
    livePrompt = 'Runway Overrun! Tap Reset Runway below';
    promptTone = 'danger';
  } else if (completed) {
    livePrompt = 'Takeoff Complete (2,400 ft)! Ready for 3D Cruise ✓';
    promptTone = 'good';
  } else if (activeStep === 1) {
    livePrompt = 'Step 1: Tap "1. SET FLAPS 10°"';
  } else if (activeStep === 2) {
    livePrompt = 'Step 2: Tap "2. GET TOWER CLEARANCE"';
  } else if (activeStep === 3) {
    livePrompt = 'Step 3: Tap "TOGA 100%" to accelerate!';
    promptTone = 'warn';
  } else if (activeStep === 4) {
    if (hud.ias < route.vrKts - 4) {
      livePrompt = `Accelerating (${hud.ias}/${route.vrKts} kt) — Wait for VR...`;
    } else if (pitchMode === 'level') {
      livePrompt = 'ROTATE NOW! Tap "TAKEOFF LIFT (+14°)" button once!';
      promptTone = 'warn';
    } else {
      livePrompt = 'Rotating smoothly — Lifting off runway!';
      promptTone = 'good';
    }
  } else if (activeStep === 5) {
    if (hud.alt < 320) {
      livePrompt = 'Airborne! Climbing steadily (+14°)...';
      promptTone = 'good';
    } else {
      livePrompt = 'Step 5: Positive Rate — Tap "5. GEAR UP"!';
      promptTone = 'warn';
    }
  } else if (activeStep === 6) {
    if (hud.alt < 1050) {
      livePrompt = `Climbing (${hud.alt} ft) — Retract Flaps above 1,050 ft`;
      promptTone = 'good';
    } else {
      livePrompt = 'Step 6: Tap "6. FLAPS UP (0°)"!';
      promptTone = 'warn';
    }
  } else {
    livePrompt = `Clean Climb! Reaching 2,400 ft (${hud.alt} ft)...`;
    promptTone = 'good';
  }

  const stepsList = [
    { num: 1, label: 'Flaps 10°', done: step1Done },
    { num: 2, label: 'ATC Clear', done: step2Done },
    { num: 3, label: 'TOGA 100%', done: step3Done },
    { num: 4, label: 'Tap Lift (+14°)', done: step4Done },
    { num: 5, label: 'Gear Up', done: step5Done },
    { num: 6, label: 'Flaps Up', done: step6Done },
  ];

  const finishStage = () => {
    soundEngine.playSuccess();
    const score = Math.max(75, 100 - simRef.current.penalties);
    onComplete({
      takeoffScore: score,
      note: `Smooth 3D TOGA takeoff, clean VR rotation (${route.vrKts} kts), positive rate gear-up & climb.`,
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="compact-flight-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="badge badge-cyan">STAGE 4 • 3D TAKEOFF</span>
          <strong className="display" style={{ fontSize: '0.98rem' }}>
            Runway {route.origin.runway} ({route.origin.iata})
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

      <div className="canvas-frame" style={{ height: 'clamp(265px, 42vw, 395px)' }}>
        <div ref={mountRef} style={{ width: '100%', height: '100%' }} />

        <div className="hud-overlay hud-tl">
          <div className="hud-box" style={{ minWidth: 112 }}>
            <span className="hud-lbl">SPEED (VR {route.vrKts})</span>
            <span className="hud-val" style={{ color: hud.ias >= route.vrKts ? 'var(--emerald)' : 'var(--cyan)' }}>
              {hud.ias} KT
            </span>
            <div className="progress-track" style={{ height: 4, marginTop: 4 }}>
              <div
                className="progress-fill"
                style={{ width: `${Math.min(100, Math.round((hud.ias / route.vrKts) * 100))}%` }}
              />
            </div>
          </div>
        </div>

        <div className="hud-overlay hud-tr">
          <div className="hud-box" style={{ textAlign: 'right', minWidth: 112 }}>
            <span className="hud-lbl">ALT / GOAL 2,400</span>
            <span className="hud-val" style={{ color: hud.alt >= 2400 ? 'var(--emerald)' : '#f8fafc' }}>
              {hud.alt} FT
            </span>
            <span className="hud-lbl" style={{ color: 'var(--amber)' }}>PITCH +{hud.pitch}°</span>
          </div>
        </div>

        <div className={`hud-center-prompt ${promptTone === 'info' ? '' : promptTone}`}>
          {livePrompt}
        </div>

        {hud.alt === 0 && (
          <div className="hud-bottom-bar" style={{ padding: '4px 10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', fontFamily: 'var(--font-mono)', marginBottom: 2 }}>
              <span>RWY {route.origin.runway} LEFT</span>
              <span>{hud.rwyLeftM} m</span>
            </div>
            <div className="progress-track" style={{ height: 5 }}>
              <div
                className="progress-fill"
                style={{
                  width: `${Math.round((hud.rwyLeftM / 3000) * 100)}%`,
                  background: hud.rwyLeftM < 750 ? '#fb7185' : hud.rwyLeftM < 1400 ? '#fbbf24' : '#34d399',
                }}
              />
            </div>
          </div>
        )}
      </div>

      {overrun && (
        <button className="btn btn-amber btn-full btn-spotlight" onClick={resetRunway}>
          <RotateCcw size={18} /> Reset Aircraft on Runway {route.origin.runway}
        </button>
      )}

      {completed && (
        <button className="btn btn-emerald btn-full btn-spotlight" onClick={finishStage}>
          Takeoff Successful — Proceed to 3D Cruise <ChevronRight size={18} />
        </button>
      )}

      {/* 1-TAP LEVEL BUTTONS & CHECKLIST DECK */}
      <div className="flight-deck-2col">
        {/* Left: 1-Tap Pitch Level & Thrust Buttons (No Holding Needed!) */}
        <div className="control-box">
          <div className="control-label">
            <span>1-TAP TAKEOFF LEVEL &amp; THRUST</span>
            <span className="mono" style={{ color: 'var(--cyan)' }}>
              N1 {throttle}% • +{hud.pitch}°
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.35fr 1fr', gap: 7 }}>
            <button
              className={`btn ${pitchMode === 'level' ? 'btn-primary' : 'btn-ghost'}`}
              style={{ minHeight: 54, padding: '6px', flexDirection: 'column', gap: 2, fontSize: '0.76rem' }}
              disabled={!cleared || completed}
              onClick={() => selectPitchMode('level')}
            >
              <Minus size={16} />
              <span>LEVEL 0°</span>
            </button>
            <button
              className={`btn ${
                pitchMode === 'rotate14'
                  ? 'btn-emerald'
                  : activeStep === 4 && hud.ias >= route.vrKts - 4
                  ? 'btn-amber btn-spotlight'
                  : 'btn-ghost'
              }`}
              style={{ minHeight: 54, padding: '6px', flexDirection: 'column', gap: 2, fontSize: '0.78rem' }}
              disabled={!cleared || completed}
              onClick={() => selectPitchMode('rotate14')}
            >
              <PlaneTakeoff size={18} />
              <span>LIFT OFF (+14°)</span>
            </button>
            <button
              className={`btn ${pitchMode === 'climb10' ? 'btn-primary' : 'btn-ghost'}`}
              style={{ minHeight: 54, padding: '6px', flexDirection: 'column', gap: 2, fontSize: '0.76rem' }}
              disabled={!cleared || completed}
              onClick={() => selectPitchMode('climb10')}
            >
              <TrendingUp size={16} />
              <span>CLIMB +10°</span>
            </button>
          </div>

          <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
            <button
              className={`btn ${throttle === 0 ? 'btn-amber' : 'btn-ghost'}`}
              style={{ flex: 1, minHeight: 42, fontSize: '0.78rem', padding: '6px' }}
              disabled={!cleared || completed}
              onClick={() => { soundEngine.playClick(); setThrottle(0); }}
            >
              IDLE 0%
            </button>
            <button
              className={`btn ${throttle === 70 ? 'btn-primary' : 'btn-ghost'}`}
              style={{ flex: 1, minHeight: 42, fontSize: '0.78rem', padding: '6px' }}
              disabled={!cleared || completed}
              onClick={() => { soundEngine.playClick(); setThrottle(70); }}
            >
              CLIMB 70%
            </button>
            <button
              className={`btn ${
                throttle >= 95 ? 'btn-emerald' : activeStep === 3 ? 'btn-primary btn-spotlight' : 'btn-primary'
              }`}
              style={{ flex: 1.4, minHeight: 42, fontSize: '0.82rem', padding: '6px' }}
              disabled={!cleared || completed}
              onClick={() => { soundEngine.playClick(); setThrottle(100); }}
            >
              {throttle >= 95 ? 'TOGA 100% ✓' : '3. TOGA 100%'}
            </button>
          </div>
        </div>

        {/* Right: 3 Numbered Switches */}
        <div className="control-box" style={{ justifyContent: 'space-between' }}>
          <div className="control-label">
            <span>CHECKLIST SWITCHES</span>
            <span className="mono" style={{ color: 'var(--emerald)' }}>TAP GLOWING BUTTON</span>
          </div>

          <button
            className={`btn ${
              activeStep === 1 || (activeStep === 6 && hud.alt >= 1050)
                ? 'btn-amber btn-spotlight'
                : flaps === 10
                ? 'btn-emerald'
                : 'btn-ghost'
            }`}
            style={{ width: '100%', minHeight: 44 }}
            onClick={() => {
              soundEngine.playClick();
              setFlaps((f) => (f === 0 ? 10 : 0));
            }}
          >
            {flaps === 0
              ? activeStep <= 3
                ? '1. SET FLAPS 10° (TAKEOFF)'
                : 'FLAPS: 0° UP ✓'
              : activeStep === 6
              ? '6. RETRACT FLAPS UP (0°)'
              : 'FLAPS: 10° TO ✓'}
          </button>

          <button
            className={`btn ${
              cleared ? 'btn-emerald' : activeStep === 2 ? 'btn-primary btn-spotlight' : 'btn-ghost'
            }`}
            style={{ width: '100%', minHeight: 44 }}
            disabled={cleared}
            onClick={handleRequestClearance}
          >
            <Radio size={16} />
            {cleared ? '2. TOWER CLEARED FOR TAKEOFF ✓' : `2. GET TOWER CLEARANCE (${route.towerFreq})`}
          </button>

          <button
            className={`btn ${
              !gearDown
                ? 'btn-emerald'
                : activeStep === 5 && hud.alt >= 320
                ? 'btn-primary btn-spotlight'
                : 'btn-ghost'
            }`}
            style={{ width: '100%', minHeight: 44 }}
            disabled={hud.alt < 120 || !gearDown}
            onClick={() => {
              soundEngine.playClick();
              setGearDown(false);
            }}
          >
            {!gearDown
              ? '5. LANDING GEAR: UP ✓'
              : hud.alt >= 320
              ? '5. RETRACT LANDING GEAR UP'
              : 'GEAR: DOWN (WAIT FOR LIFTOFF)'}
          </button>
        </div>
      </div>
    </div>
  );
};
