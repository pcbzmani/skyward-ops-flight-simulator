import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ArrowUp, ArrowDown, Radio, ChevronRight, RotateCcw, Gauge, Camera } from 'lucide-react';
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
  const [callout, setCallout] = useState('Set FLAPS 10° (TO) and request Tower Takeoff Clearance.');
  const [calloutTone, setCalloutTone] = useState<'info' | 'good' | 'warn' | 'danger'>('info');
  const [overrun, setOverrun] = useState(false);
  const [completed, setCompleted] = useState(false);

  const [hud, setHud] = useState({ ias: 0, alt: 0, vs: 0, pitch: 0, rwyLeftM: 3000 });

  const simRef = useRef({
    ias: 0,
    alt: 0,
    vs: 0,
    pitch: 0,
    runwayDist: 0, // 0..3000 m
    throttle: 0,
    flaps: 0 as 0 | 10,
    gearDown: true,
    cleared: false,
    pitchHold: 0 as -1 | 0 | 1,
    camMode: 'chase' as CameraMode,
    v1Called: false,
    vrCalled: false,
    posRateCalled: false,
    flapsPrompted: false,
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
        setGearDown((g) => {
          soundEngine.playClick();
          return !g;
        });
      } else if (e.key === 'f' || e.key === 'F') {
        setFlaps((f) => {
          soundEngine.playClick();
          return f === 0 ? 10 : 0;
        });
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
    if (flaps !== 10) {
      setCallout('Tip: Set FLAPS 10° before rolling! Tower cleared you for Runway ' + route.origin.runway + '.');
      setCalloutTone('warn');
    } else {
      setCallout(`Tower: "${route.callsign}, wind ${route.windDir}° at ${route.windKts} kts, Runway ${route.origin.runway}, cleared for takeoff!" Push Throttle to 100% TOGA.`);
      setCalloutTone('good');
    }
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
      flapsPrompted: false,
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
    setCallout('Reset on Runway threshold with Flaps 10°. Advance Throttle to TOGA (100%)!');
    setCalloutTone('info');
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

    // Lighting
    const hemi = new THREE.HemisphereLight(theme.ambientColor, theme.groundColor, theme.ambientIntensity);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(theme.sunColor, theme.sunIntensity);
    sun.position.set(120, 180, -80);
    scene.add(sun);

    // Sky Dome & 3D Runway Airport World
    const sky = createSkyDome(route.weather);
    scene.add(sky);

    const world = createRunwayWorld(route.origin.runway, route.weather);
    scene.add(world.group);

    // Volumetric 3D Clouds in climb path
    const clouds: THREE.Group[] = [];
    for (let i = 0; i < 20; i++) {
      const c = createCloudMesh(route.weather === 'monsoon');
      c.position.set(
        (i % 2 === 0 ? 1 : -1) * (28 + (i * 19) % 140),
        38 + (i * 17) % 120,
        -90 - i * 48
      );
      scene.add(c);
      clouds.push(c);
    }

    // 3D Airliner Rig
    const airliner = buildAirliner({
      manufacturer: spec.manufacturer,
      engineCount: spec.engineCount,
      decks: spec.decks,
      isWidebody: spec.aisles === 2,
    });
    airliner.root.position.set(0, 1.35, 10);
    scene.add(airliner.root);

    // Resize handling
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
          const climbDrag = Math.max(0, s.pitch) * 0.42;
          const thrustAccel = (s.throttle / 100) * 19.8 - drag * s.ias - climbDrag;
          s.ias = Math.max(0, Math.min(260, s.ias + thrustAccel * dt));

          if (s.alt === 0 && s.ias < route.vrKts - 18) {
            s.pitch += (0 - s.pitch) * 6 * dt;
          } else {
            if (s.pitchHold === 1) s.pitch = Math.min(22, s.pitch + 14 * dt);
            else if (s.pitchHold === -1) s.pitch = Math.max(-4, s.pitch - 14 * dt);
            else if (s.alt > 0) {
              s.pitch += (Math.min(14, Math.max(4, s.pitch)) - s.pitch) * 0.25 * dt;
            }
          }

          const liftSpeed = s.flaps === 10 ? route.vrKts - 4 : route.vrKts + 16;
          if (s.alt === 0) {
            s.runwayDist += s.ias * 0.5144 * dt;
            if (s.ias >= liftSpeed && s.pitch >= 5) s.alt = 2;
            if (s.pitch > 18 && !s.tailstrikeWarned) {
              s.tailstrikeWarned = true;
              s.penalties += 12;
              soundEngine.playAlert();
              setCallout('CAUTION: Pitch angle too steep near ground — avoid tailstrike! Aim for +14°.');
              setCalloutTone('danger');
            }
            if (s.runwayDist >= 3000) {
              s.overrun = true;
              soundEngine.playAlert();
              soundEngine.stopEngine();
              setOverrun(true);
              setCallout('Runway overrun! Rotate smoothly at VR (' + route.vrKts + ' kts) with Flaps 10°.');
              setCalloutTone('danger');
            }
          } else {
            s.runwayDist += s.ias * 0.5144 * dt;
            const effectiveLift = (s.pitch - 1.5) * (s.ias / 145) * 240;
            s.vs = Math.max(-1500, Math.min(4200, effectiveLift));
            s.alt = Math.max(0, s.alt + (s.vs / 60) * dt);
          }

          if (!s.v1Called && s.ias >= route.v1Kts) {
            s.v1Called = true;
            soundEngine.speak('V 1', 'gpws');
            setCallout(`V1 (${route.v1Kts} kts) — Committed to takeoff! Pull NOSE UP smoothly at VR (${route.vrKts} kts).`);
            setCalloutTone('info');
          }
          if (!s.vrCalled && s.ias >= route.vrKts) {
            s.vrCalled = true;
            soundEngine.speak('Rotate!', 'gpws');
            setCallout(`ROTATE (${route.vrKts} kts)! Hold NOSE UP (↑ or W) to lift off cleanly to +14°!`);
            setCalloutTone('warn');
          }
          if (!s.posRateCalled && s.alt >= 350 && s.vs > 300) {
            s.posRateCalled = true;
            soundEngine.speak('Positive rate, gear up!', 'gpws');
            setCallout('Positive Rate of Climb! Tap GEAR UP (G) to watch the 3D landing gear retract!');
            setCalloutTone('good');
          }
          if (!s.flapsPrompted && s.alt >= 1250 && !s.gearDown) {
            s.flapsPrompted = true;
            setCallout('Passing 1,250 ft AGL — Retract FLAPS UP (F) and climb through 2,400 ft!');
            setCalloutTone('good');
          }

          if (s.alt >= 2400) {
            if (s.gearDown || s.flaps > 0) {
              setCallout('Clean up the aircraft! Retract GEAR UP and FLAPS UP to enter Cruise.');
              setCalloutTone('warn');
            } else {
              s.done = true;
              soundEngine.stopEngine();
              soundEngine.playSuccess();
              setCompleted(true);
              setCallout(`Climb established passing 2,400 ft! Departure ATC hands you over to Center for FL${Math.round(route.cruiseAltFt / 100)}.`);
              setCalloutTone('good');
            }
          }
        }
      }

      // Update 3D Airliner position & animations (1 Three.js unit = ~9 meters)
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

      // Keep sky centered on aircraft
      sky.position.set(0, planeY, planeZ);

      // Update Camera based on Camera Mode
      const shake = s.alt === 0 && s.ias > 40 ? Math.sin(timeSec * 42) * 0.03 * (s.ias / 140) : 0;
      if (s.camMode === 'chase') {
        camera.position.set(0 + shake, planeY + 4.2 - s.pitch * 0.06, planeZ + 14.5);
        camera.lookAt(0, planeY + 0.9 + s.pitch * 0.12, planeZ - 26);
      } else if (s.camMode === 'cockpit') {
        const pitchRad = THREE.MathUtils.degToRad(s.pitch);
        camera.position.set(0, planeY + 0.72 + shake, planeZ - 3.6);
        camera.lookAt(0, planeY + 0.72 + Math.sin(pitchRad) * 60, planeZ - 64);
      } else {
        // Wing view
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

  const cycleCamera = () => {
    soundEngine.playClick();
    setCamMode((m) => (m === 'chase' ? 'cockpit' : m === 'cockpit' ? 'wing' : 'chase'));
  };

  const finishStage = () => {
    soundEngine.playSuccess();
    const score = Math.max(68, 100 - simRef.current.penalties);
    onComplete({
      takeoffScore: score,
      note:
        simRef.current.penalties === 0
          ? `Textbook 3D TOGA takeoff, VR rotation (${route.vrKts} kts), positive rate gear-up & clean climb.`
          : 'Safe takeoff and climb established above 2,400 ft.',
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="stage-banner">
        <div>
          <span className="badge badge-cyan" style={{ marginBottom: 6 }}>STAGE 4 OF 6 • 3D RUNWAY {route.origin.runway} TAKEOFF</span>
          <h2>3D Runway Takeoff Roll, V1/VR Rotation &amp; Climb</h2>
          <p>
            Set Flaps 10°, get Tower clearance, push Throttle to 100% TOGA, rotate smoothly at <strong>{route.vrKts} kts</strong>, then retract Gear &amp; Flaps!
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <span className="badge badge-amber">V1 {route.v1Kts} KT</span>
          <span className="badge badge-emerald">VR {route.vrKts} KT</span>
          <button className="icon-btn active" onClick={cycleCamera} title="Switch 3D Camera (C)">
            <Camera size={14} /> {camMode === 'chase' ? 'Chase 3D' : camMode === 'cockpit' ? 'Cockpit POV' : 'Wing Cam'}
          </button>
        </div>
      </div>

      {/* Live Pilot Callout Bar */}
      <div className={`instructor-bar ${calloutTone === 'info' ? '' : calloutTone}`}>
        <Gauge size={18} color="var(--cyan)" style={{ flexShrink: 0, marginTop: 2 }} />
        <span><strong>Flight Instructor:</strong> {callout}</span>
      </div>

      {/* 3D WebGL Viewport + Glass-Cockpit HUD Overlay */}
      <div className="canvas-frame" style={{ height: 'clamp(280px, 44vw, 410px)' }}>
        <div ref={mountRef} style={{ width: '100%', height: '100%' }} />

        {/* HUD Top-Left: Airspeed & V-Speeds */}
        <div className="hud-overlay hud-tl">
          <div className="hud-box">
            <span className="hud-lbl">AIRSPEED (VR {route.vrKts})</span>
            <span className="hud-val" style={{ color: hud.ias >= route.vrKts ? 'var(--emerald)' : 'var(--cyan)' }}>
              {hud.ias} KT
            </span>
          </div>
          <div className="hud-box">
            <span className="hud-lbl">PITCH / THRUST</span>
            <span className="hud-val">{hud.pitch}° • {throttle}%</span>
          </div>
        </div>

        {/* HUD Top-Right: Altitude & Climb Goal */}
        <div className="hud-overlay hud-tr">
          <div className="hud-box" style={{ textAlign: 'right' }}>
            <span className="hud-lbl">ALT AGL (GOAL 2,400)</span>
            <span className="hud-val" style={{ color: hud.alt >= 2400 ? 'var(--emerald)' : '#f8fafc' }}>
              {hud.alt} FT
            </span>
          </div>
          <div className="hud-box" style={{ textAlign: 'right' }}>
            <span className="hud-lbl">VERT SPEED</span>
            <span className="hud-val" style={{ color: hud.vs > 200 ? 'var(--emerald)' : 'var(--amber)' }}>
              {hud.vs >= 0 ? '+' : ''}{hud.vs} FPM
            </span>
          </div>
        </div>

        {/* HUD Bottom Runway Remaining Bar (while on runway) */}
        {hud.alt === 0 && (
          <div className="hud-bottom-bar">
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', fontFamily: 'var(--font-mono)', marginBottom: 3 }}>
              <span>RWY {route.origin.runway} REMAINING</span>
              <span>{hud.rwyLeftM} m</span>
            </div>
            <div className="progress-track" style={{ height: 7 }}>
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
        <button className="btn btn-amber btn-full" onClick={resetRunway}>
          <RotateCcw size={18} /> Reset Aircraft on Runway {route.origin.runway} Threshold
        </button>
      )}

      {completed && (
        <button className="btn btn-emerald btn-full" onClick={finishStage}>
          Climb Established — Hand Over to Center ATC for 3D Cruise <ChevronRight size={18} />
        </button>
      )}

      {/* Cockpit Controls */}
      <div className="flight-controls-grid">
        <div className="control-box">
          <div className="control-label">
            <span>THROTTLE QUADRANT</span>
            <span className="mono" style={{ color: throttle >= 90 ? 'var(--emerald)' : 'var(--cyan)' }}>
              {throttle}% {throttle >= 95 ? 'TOGA' : throttle === 0 ? 'IDLE' : 'CLB'}
            </span>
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
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className="btn btn-ghost"
              style={{ flex: 1, minHeight: 38, fontSize: '0.8rem' }}
              disabled={!cleared || completed}
              onClick={() => { soundEngine.playClick(); setThrottle(0); }}
            >
              IDLE 0%
            </button>
            <button
              className="btn btn-primary"
              style={{ flex: 1, minHeight: 38, fontSize: '0.8rem' }}
              disabled={!cleared || completed}
              onClick={() => { soundEngine.playClick(); setThrottle(100); }}
            >
              TOGA 100%
            </button>
          </div>
        </div>

        <div className="control-box">
          <div className="control-label">
            <span>FLIGHT YOKE (OR ↑ / ↓ KEYS)</span>
            <span className="mono">{hud.pitch}° PITCH</span>
          </div>
          <div className="pitch-pad">
            <button
              className={`pitch-btn ${pitchHold === 1 ? 'pressed' : ''}`}
              disabled={!cleared || completed}
              onPointerDown={() => setPitchHold(1)}
              onPointerUp={() => setPitchHold(0)}
              onPointerLeave={() => setPitchHold(0)}
            >
              <ArrowUp size={20} />
              <span>NOSE UP</span>
            </button>
            <button
              className={`pitch-btn ${pitchHold === -1 ? 'pressed' : ''}`}
              disabled={!cleared || completed}
              onPointerDown={() => setPitchHold(-1)}
              onPointerUp={() => setPitchHold(0)}
              onPointerLeave={() => setPitchHold(0)}
            >
              <ArrowDown size={20} />
              <span>NOSE DOWN</span>
            </button>
          </div>
        </div>

        <div className="control-box">
          <div className="control-label">
            <span>CONFIG &amp; TOWER CLEARANCE</span>
            <span className="mono">{hud.alt} FT</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button
              className={`btn ${flaps === 10 ? 'btn-amber' : 'btn-ghost'}`}
              style={{ minHeight: 42, fontSize: '0.8rem', padding: '8px' }}
              onClick={() => {
                soundEngine.playClick();
                setFlaps((f) => (f === 0 ? 10 : 0));
              }}
            >
              FLAPS: {flaps === 10 ? '10° TO' : '0° UP'}
            </button>
            <button
              className={`btn ${gearDown ? 'btn-emerald' : 'btn-ghost'}`}
              style={{ minHeight: 42, fontSize: '0.8rem', padding: '8px' }}
              disabled={hud.alt < 120}
              onClick={() => {
                soundEngine.playClick();
                setGearDown((g) => !g);
              }}
            >
              GEAR: {gearDown ? 'DOWN' : 'UP'}
            </button>
          </div>
          <button
            className={`btn ${cleared ? 'btn-emerald' : 'btn-primary'}`}
            style={{ minHeight: 40, fontSize: '0.82rem' }}
            disabled={cleared}
            onClick={handleRequestClearance}
          >
            <Radio size={16} />
            {cleared ? 'Tower Cleared for Takeoff ✓' : `Request Tower Clearance (${route.towerFreq})`}
          </button>
        </div>
      </div>
    </div>
  );
};
