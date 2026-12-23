import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ArrowUp, ArrowDown, Radio, ChevronRight, RotateCcw, Camera, Check } from 'lucide-react';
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

export const TakeoffStage: React.FC<TakeoffStageProps> = ({ route, onComplete }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [cleared, setCleared] = useState(false);
  const [flaps, setFlaps] = useState<0 | 10>(0);
  const [gearDown, setGearDown] = useState(true);
  const [throttle, setThrottle] = useState(0);
  const [pitchHold, setPitchHold] = useState<-1 | 0 | 1>(0);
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
    pitchHold: 0 as -1 | 0 | 1,
    camMode: 'chase' as CameraMode,
    v1Called: false,
    vrCalled: false,
    posRateCalled: false,
    penalties: 0,
    tailstrikeWarned: false,
    done: false,
    overrun: false,
    lastTime: 0,
    hudTick: 0,
  });

  useEffect(() => { simRef.current.throttle = throttle; }, [throttle]);
  useEffect(() => { simRef.current.flaps = flaps; }, [flaps]);
  useEffect(() => { simRef.current.gearDown = gearDown; }, [gearDown]);
  useEffect(() => { simRef.current.cleared = cleared; }, [cleared]);
  useEffect(() => { simRef.current.pitchHold = pitchHold; }, [pitchHold]);
  useEffect(() => { simRef.current.camMode = camMode; }, [camMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        setPitchHold(1);
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        setPitchHold(-1);
      } else if (e.key === 'Shift' || e.key === '=' || e.key === '+') {
        setThrottle((t) => Math.min(100, t + 10));
      } else if (e.key === 'Control' || e.key === '-') {
        setThrottle((t) => Math.max(0, t - 10));
      } else if (e.key === 'g' || e.key === 'G') {
        if (simRef.current.alt >= 120) {
          soundEngine.playClick();
          setGearDown((g) => !g);
        }
      } else if (e.key === 'f' || e.key === 'F') {
        soundEngine.playClick();
        setFlaps((f) => (f === 0 ? 10 : 0));
      } else if (e.key === 'c' || e.key === 'C') {
        soundEngine.playClick();
        setCamMode((m) => (m === 'chase' ? 'cockpit' : m === 'cockpit' ? 'wing' : 'chase'));
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (['ArrowUp', 'w', 'W', 'ArrowDown', 's', 'S'].includes(e.key)) setPitchHold(0);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const handleRequestClearance = () => {
    soundEngine.playRadioBeep();
    soundEngine.speak(`${route.callsign}, Runway ${route.origin.runway}, cleared for takeoff.`, 'atc');
    setCleared(true);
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
      pitchHold: 0,
      camMode: simRef.current.camMode,
      v1Called: false,
      vrCalled: false,
      posRateCalled: false,
      penalties: 10,
      tailstrikeWarned: false,
      done: false,
      overrun: false,
      lastTime: 0,
      hudTick: 0,
    };
    setFlaps(10);
    setGearDown(true);
    setThrottle(0);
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
          const drag = (s.gearDown ? 0.015 : 0.008) + (s.flaps > 0 ? 0.007 : 0);
          const climbDrag = Math.max(0, s.pitch) * 0.4;
          const thrustAccel = (s.throttle / 100) * 20.5 - drag * s.ias - climbDrag;
          s.ias = Math.max(0, Math.min(260, s.ias + thrustAccel * dt));

          if (s.alt === 0 && s.ias < route.vrKts - 18) {
            s.pitch += (0 - s.pitch) * 6 * dt;
          } else {
            if (s.pitchHold === 1) s.pitch = Math.min(20, s.pitch + 14 * dt);
            else if (s.pitchHold === -1) s.pitch = Math.max(-3, s.pitch - 14 * dt);
            else if (s.alt > 20) {
              // Gentle auto-climb trim toward +12° when user releases yoke so they can tap Gear/Flaps easily!
              s.pitch += (12 - s.pitch) * 0.85 * dt;
            }
          }

          const liftSpeed = s.flaps === 10 ? route.vrKts - 4 : route.vrKts + 16;
          if (s.alt === 0) {
            s.runwayDist += s.ias * 0.5144 * dt;
            if (s.ias >= liftSpeed && s.pitch >= 5) s.alt = 2;
            if (s.pitch > 18 && !s.tailstrikeWarned) {
              s.tailstrikeWarned = true;
              s.penalties += 10;
              soundEngine.playAlert();
            }
            if (s.runwayDist >= 3000) {
              s.overrun = true;
              soundEngine.playAlert();
              soundEngine.stopEngine();
              setOverrun(true);
            }
          } else {
            s.runwayDist += s.ias * 0.5144 * dt;
            const effectiveLift = (s.pitch - 1.2) * (s.ias / 145) * 245;
            s.vs = Math.max(-1500, Math.min(4200, effectiveLift));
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

  // Compute crystal-clear current guided step (1..6)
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

  // Dynamic single-line center prompt right inside the 3D viewport!
  let livePrompt = 'Step 1: Tap FLAPS 10° below';
  let promptTone: 'info' | 'warn' | 'good' | 'danger' = 'info';

  if (overrun) {
    livePrompt = 'Runway Overrun! Tap Reset Runway below';
    promptTone = 'danger';
  } else if (completed) {
    livePrompt = 'Climb Complete (2,400 ft)! Ready for Cruise ✓';
    promptTone = 'good';
  } else if (activeStep === 1) {
    livePrompt = 'Step 1: Tap "SET FLAPS 10°"';
  } else if (activeStep === 2) {
    livePrompt = 'Step 2: Tap "GET TOWER CLEARANCE"';
  } else if (activeStep === 3) {
    livePrompt = 'Step 3: Tap "TOGA 100%" to accelerate!';
    promptTone = 'warn';
  } else if (activeStep === 4) {
    if (hud.ias < route.vrKts) {
      livePrompt = `Accelerating (${hud.ias}/${route.vrKts} kt) — Wait for VR...`;
    } else {
      livePrompt = 'ROTATE NOW! Hold "PULL UP ↑" to lift off!';
      promptTone = 'warn';
    }
  } else if (activeStep === 5) {
    if (hud.alt < 320) {
      livePrompt = 'Airborne! Climbing steadily (+12°)...';
      promptTone = 'good';
    } else {
      livePrompt = 'Step 5: Positive Rate — Tap "GEAR UP"!';
      promptTone = 'warn';
    }
  } else if (activeStep === 6) {
    if (hud.alt < 1100) {
      livePrompt = `Climbing (${hud.alt} ft) — Retract Flaps above 1,100 ft`;
      promptTone = 'good';
    } else {
      livePrompt = 'Step 6: Tap "FLAPS UP (0°)"!';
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
    { num: 4, label: `Pull Up @ ${route.vrKts}kt`, done: step4Done },
    { num: 5, label: 'Gear Up', done: step5Done },
    { num: 6, label: 'Flaps Up', done: step6Done },
  ];

  const finishStage = () => {
    soundEngine.playSuccess();
    const score = Math.max(70, 100 - simRef.current.penalties);
    onComplete({
      takeoffScore: score,
      note:
        simRef.current.penalties === 0
          ? `Textbook 3D TOGA takeoff, VR rotation (${route.vrKts} kts), positive rate gear-up & clean climb.`
          : 'Safe takeoff and climb established above 2,400 ft.',
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Compact 1-Row Header */}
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

      {/* Live 6-Step Guided Checklist */}
      <div className="guided-steps-bar">
        {stepsList.map((st) => (
          <span key={st.num} className={`g-step ${st.done ? 'done' : activeStep === st.num ? 'active' : ''}`}>
            {st.done ? <Check size={12} /> : <span>{st.num}.</span>}
            {st.label}
          </span>
        ))}
      </div>

      {/* 3D WebGL Viewport + Minimal High-Clarity HUD */}
      <div className="canvas-frame" style={{ height: 'clamp(265px, 42vw, 395px)' }}>
        <div ref={mountRef} style={{ width: '100%', height: '100%' }} />

        {/* Top-Left: Airspeed + VR Progress */}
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

        {/* Top-Right: Altitude + Pitch */}
        <div className="hud-overlay hud-tr">
          <div className="hud-box" style={{ textAlign: 'right', minWidth: 112 }}>
            <span className="hud-lbl">ALT / GOAL 2,400</span>
            <span className="hud-val" style={{ color: hud.alt >= 2400 ? 'var(--emerald)' : '#f8fafc' }}>
              {hud.alt} FT
            </span>
            <span className="hud-lbl" style={{ color: 'var(--amber)' }}>PITCH {hud.pitch}°</span>
          </div>
        </div>

        {/* Center Live Step Prompt (Eyes stay on 3D plane!) */}
        <div className={`hud-center-prompt ${promptTone === 'info' ? '' : promptTone}`}>
          {livePrompt}
        </div>

        {/* Bottom Runway Remaining Strip */}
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

      {/* Overrun or Stage Complete CTA */}
      {overrun && (
        <button className="btn btn-amber btn-full" onClick={resetRunway}>
          <RotateCcw size={18} /> Reset Aircraft on Runway {route.origin.runway}
        </button>
      )}

      {completed && (
        <button className="btn btn-emerald btn-full btn-spotlight" onClick={finishStage}>
          Climb Established — Proceed to 3D Cruise <ChevronRight size={18} />
        </button>
      )}

      {/* Clean 2-Column Guided Cockpit Deck */}
      <div className="flight-deck-2col">
        {/* Left: Primary Flying (Pitch Yoke + Thrust) */}
        <div className="control-box">
          <div className="control-label">
            <span>YOKE &amp; THRUST</span>
            <span className="mono" style={{ color: 'var(--cyan)' }}>
              N1 {throttle}% • PITCH {hud.pitch}°
            </span>
          </div>

          <div className="pitch-pad">
            <button
              className={`pitch-btn ${pitchHold === 1 ? 'pressed' : ''} ${
                activeStep === 4 && hud.ias >= route.vrKts ? 'btn-spotlight' : ''
              }`}
              style={{ minHeight: 56 }}
              disabled={!cleared || completed}
              onPointerDown={() => setPitchHold(1)}
              onPointerUp={() => setPitchHold(0)}
              onPointerLeave={() => setPitchHold(0)}
            >
              <ArrowUp size={20} />
              <span>HOLD PULL UP</span>
            </button>
            <button
              className={`pitch-btn ${pitchHold === -1 ? 'pressed' : ''}`}
              style={{ minHeight: 56 }}
              disabled={!cleared || completed}
              onPointerDown={() => setPitchHold(-1)}
              onPointerUp={() => setPitchHold(0)}
              onPointerLeave={() => setPitchHold(0)}
            >
              <ArrowDown size={20} />
              <span>NOSE DOWN</span>
            </button>
          </div>

          <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
            <button
              className="btn btn-ghost"
              style={{ flex: 1, minHeight: 38, fontSize: '0.78rem', padding: '6px' }}
              disabled={!cleared || completed}
              onClick={() => { soundEngine.playClick(); setThrottle(0); }}
            >
              IDLE 0%
            </button>
            <button
              className="btn btn-ghost"
              style={{ flex: 1, minHeight: 38, fontSize: '0.78rem', padding: '6px' }}
              disabled={!cleared || completed}
              onClick={() => { soundEngine.playClick(); setThrottle(60); }}
            >
              CLIMB 60%
            </button>
            <button
              className={`btn btn-primary ${activeStep === 3 ? 'btn-spotlight' : ''}`}
              style={{ flex: 1.4, minHeight: 38, fontSize: '0.8rem', padding: '6px' }}
              disabled={!cleared || completed}
              onClick={() => { soundEngine.playClick(); setThrottle(100); }}
            >
              TOGA 100%
            </button>
          </div>
          <input
            type="range"
            className="cockpit-slider"
            min={0}
            max={100}
            value={throttle}
            disabled={!cleared || completed}
            onChange={(e) => setThrottle(Number(e.target.value))}
          />
        </div>

        {/* Right: 3 Numbered Action Switches (Next Step Spotlights!) */}
        <div className="control-box" style={{ justifyContent: 'space-between' }}>
          <div className="control-label">
            <span>CHECKLIST SWITCHES</span>
            <span className="mono" style={{ color: 'var(--emerald)' }}>FOLLOW GLOW</span>
          </div>

          <button
            className={`btn ${
              activeStep === 1 || (activeStep === 6 && hud.alt >= 1100)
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
