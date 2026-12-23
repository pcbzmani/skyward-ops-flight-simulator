import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ArrowUp, ArrowDown, RotateCcw, ChevronRight, ShieldCheck, AlertTriangle, Camera } from 'lucide-react';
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

  const [throttle, setThrottle] = useState(44);
  const [flaps, setFlaps] = useState<0 | 15 | 30>(15);
  const [gearDown, setGearDown] = useState(false);
  const [spoilersArmed, setSpoilersArmed] = useState(false);
  const [reverseOn, setReverseOn] = useState(false);
  const [braking, setBraking] = useState(false);
  const [pitchHold, setPitchHold] = useState<-1 | 0 | 1>(0);
  const [camMode, setCamMode] = useState<CameraMode>('chase');

  const [phase, setPhase] = useState<'approach' | 'rollout' | 'stopped' | 'missed'>('approach');
  const [callout, setCallout] = useState(
    `3D Final Approach RWY ${route.destination.runway}: Deploy GEAR DOWN, set FLAPS 30°, and keep the magenta ILS glideslope centered!`
  );
  const [calloutTone, setCalloutTone] = useState<'info' | 'good' | 'warn' | 'danger'>('info');
  const [touchdownFpm, setTouchdownFpm] = useState(0);

  const [hud, setHud] = useState({
    ias: route.vrefKts + 18,
    alt: 1350,
    vs: -680,
    distNm: 4.1,
    pitch: -2,
    rwyRemM: 2900,
    gsNorm: 0, // -1 (too low) .. 0 (perfect) .. +1 (too high)
    papiWhite: 2,
  });

  const simRef = useRef({
    distNm: 4.1,
    alt: 1350,
    ias: route.vrefKts + 18,
    vs: -680,
    pitch: -2.2,
    throttle: 44,
    flaps: 15 as 0 | 15 | 30,
    gearDown: false,
    spoilersArmed: false,
    reverseOn: false,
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

  useEffect(() => { simRef.current.throttle = throttle; }, [throttle]);
  useEffect(() => { simRef.current.flaps = flaps; }, [flaps]);
  useEffect(() => { simRef.current.gearDown = gearDown; }, [gearDown]);
  useEffect(() => { simRef.current.spoilersArmed = spoilersArmed; }, [spoilersArmed]);
  useEffect(() => { simRef.current.reverseOn = reverseOn; }, [reverseOn]);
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
        setFlaps((f) => (f === 0 ? 15 : 30));
      } else if (e.key === 'b' || e.key === 'B' || e.key === ' ') {
        if (simRef.current.phase === 'rollout') {
          e.preventDefault();
          setBraking(true);
        }
      } else if (e.key === 'r' || e.key === 'R') {
        if (simRef.current.phase === 'rollout') {
          soundEngine.playClick();
          setReverseOn(true);
          setSpoilersArmed(true);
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
      alt: 1350,
      ias: route.vrefKts + 18,
      vs: -680,
      pitch: -2.2,
      throttle: 44,
      flaps: 15,
      gearDown: true,
      spoilersArmed: false,
      reverseOn: false,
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
    setThrottle(44);
    setFlaps(15);
    setGearDown(true);
    setSpoilersArmed(false);
    setReverseOn(false);
    setBraking(false);
    setPhase('approach');
    setCallout('Go-Around complete — stabilized on 4 NM final with Gear DOWN. Follow the 3D PAPI & magenta ILS diamond!');
    setCalloutTone('info');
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

    // Approach clouds flanking the glideslope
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

      const idealAlt = Math.max(0, s.distNm * 318 + 30);
      const gsErrorFt = s.alt - idealAlt;
      const whiteCount =
        gsErrorFt > 220 ? 4 : gsErrorFt > 90 ? 3 : gsErrorFt > -90 ? 2 : gsErrorFt > -200 ? 1 : 0;

      // Update real 3D glowing PAPI lights beside runway!
      world.setPapi(whiteCount);

      if (s.phase === 'approach') {
        soundEngine.setEngineThrottle(0.18 + (s.throttle / 100) * 0.55, true);

        if (s.pitchHold === 1) s.pitch = Math.min(10, s.pitch + 8.5 * dt);
        else if (s.pitchHold === -1) s.pitch = Math.max(-9, s.pitch - 8.5 * dt);

        const targetIas =
          105 +
          s.throttle * 1.18 -
          (s.flaps === 30 ? 22 : s.flaps === 15 ? 10 : 0) -
          (s.gearDown ? 10 : 0) -
          s.pitch * 2.2;
        s.ias += (Math.max(105, Math.min(220, targetIas)) - s.ias) * 0.9 * dt;

        const targetVs = (s.pitch + 0.6) * 180 + (s.throttle - 42) * 11;
        s.vs += (Math.max(-1800, Math.min(1200, targetVs)) - s.vs) * 2.4 * dt;

        const nmPerSec = (s.ias / 3600) * 3.1;
        s.distNm -= nmPerSec * dt;
        s.alt = Math.max(0, s.alt + (s.vs / 60) * dt);

        if (!s.called500 && s.alt <= 520 && s.distNm < 2.2) {
          s.called500 = true;
          soundEngine.speak('500', 'gpws');
          if (!s.gearDown || s.flaps < 30) {
            soundEngine.playAlert();
            setCallout('500 FT CHECK! Deploy LANDING GEAR and FLAPS 30° FULL right now!');
            setCalloutTone('danger');
          } else {
            setCallout('500 FT — Configured (3 Green Gear & Flaps Full). Track 3D PAPI (2 White / 2 Red)!');
            setCalloutTone('good');
          }
        }
        if (!s.called200 && s.alt <= 210) {
          s.called200 = true;
          soundEngine.speak('200, minimums', 'gpws');
        }
        if (!s.called50 && s.alt <= 65) {
          s.called50 = true;
          soundEngine.speak('50, 40, 30, 20, retard!', 'gpws');
          setCallout('FLARE NOW! Tap IDLE 0% throttle and hold NOSE UP (+3° to +5°) for a butter touchdown!');
          setCalloutTone('warn');
        }

        if (s.alt <= 0) {
          if (s.distNm > 0.45) {
            s.phase = 'missed';
            soundEngine.playAlert();
            soundEngine.stopEngine();
            setPhase('missed');
            setCallout('Touched down short of the runway threshold! Keep the magenta ILS diamond centered and retry.');
            setCalloutTone('danger');
          } else if (!s.gearDown) {
            s.phase = 'missed';
            soundEngine.playAlert();
            soundEngine.stopEngine();
            setPhase('missed');
            setCallout('Landing Gear was UP! Always verify 3 GREEN Gear before touchdown.');
            setCalloutTone('danger');
          } else {
            const tdFpm = Math.abs(Math.round(s.vs));
            s.touchdownFpm = tdFpm;
            s.phase = 'rollout';
            s.pitch = 0;
            s.runwayUsedM = Math.max(150, Math.round((0.45 - s.distNm) * 1400));
            soundEngine.playTouchdown(tdFpm > 420);
            setTouchdownFpm(tdFpm);
            setPhase('rollout');

            if (tdFpm > 450) s.penalties += 18;
            else if (tdFpm > 280) s.penalties += 6;
            if (s.flaps < 30) s.penalties += 8;

            const rating = tdFpm <= 180 ? 'BUTTER SMOOTH!' : tdFpm <= 300 ? 'SMOOTH TOUCHDOWN!' : tdFpm <= 440 ? 'FIRM TOUCHDOWN' : 'HARD LANDING!';
            setCallout(`TOUCHDOWN (-${tdFpm} fpm — ${rating})! Watch the 3D Spoilers pop up — engage Reverse Thrust & Brakes!`);
            setCalloutTone(tdFpm <= 300 ? 'good' : 'warn');
          }
        } else if (s.distNm < -0.55) {
          s.phase = 'missed';
          soundEngine.playAlert();
          soundEngine.stopEngine();
          setPhase('missed');
          setCallout('Overshot the touchdown zone! Execute Go-Around and track the 3° glideslope.');
          setCalloutTone('warn');
        }
      } else if (s.phase === 'rollout') {
        soundEngine.setEngineThrottle(s.reverseOn ? 0.65 : 0.14, true);

        const decel =
          5 +
          (s.spoilersArmed ? 9 : 0) +
          (s.reverseOn ? 14 : 0) +
          (s.braking ? 18 : 0) -
          (s.throttle > 15 ? s.throttle * 0.2 : 0);

        s.ias = Math.max(0, s.ias - Math.max(2, decel) * dt);
        s.runwayUsedM += s.ias * 0.5144 * dt * 1.45;

        if (s.ias <= 12) {
          s.phase = 'stopped';
          s.ias = 0;
          soundEngine.stopEngine();
          soundEngine.playSuccess();
          setPhase('stopped');
          setCallout(`Welcome to ${route.destination.city}! Runway vacated. Taxiing to Gate ${route.destination.gate}.`);
          setCalloutTone('good');
          soundEngine.speak(`${route.callsign}, exit runway right and taxi to Gate ${route.destination.gate}. Welcome to ${route.destination.city}.`, 'atc');
        } else if (s.runwayUsedM >= 2900) {
          s.phase = 'missed';
          soundEngine.playAlert();
          soundEngine.stopEngine();
          setPhase('missed');
          setCallout('Ran off the end of the runway! Pull throttle to IDLE and deploy Spoilers + Reverse Thrust immediately on touchdown.');
          setCalloutTone('danger');
        }
      }

      // Map aircraft into 3D Runway space (Threshold at z = +20, Touchdown at z = -34, End of runway at z = -340)
      const planeZ =
        s.phase === 'approach'
          ? 16 + s.distNm * 115
          : 16 - s.runwayUsedM * 0.115;
      const planeY = 1.35 + s.alt * 0.068;

      airliner.root.position.set(0, planeY, planeZ);
      airliner.root.rotation.x = THREE.MathUtils.degToRad(s.pitch);
      // Slight crosswind crab/roll wobble on windy routes during approach
      airliner.root.rotation.z =
        s.phase === 'approach' && s.alt > 25
          ? Math.sin(timeSec * 1.6) * 0.03 * (route.crosswindKts / 10)
          : 0;

      airliner.update({
        dt,
        timeSec,
        throttle01: s.reverseOn ? 0.85 : s.throttle / 100,
        gearDown: s.gearDown,
        flapsDeg: s.flaps,
        spoilersUp: s.spoilersArmed && (s.phase === 'rollout' || s.phase === 'stopped'),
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
          gsNorm: Math.max(-1, Math.min(1, gsErrorFt / 320)),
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

  const finishStage = () => {
    soundEngine.playSuccess();
    const score = Math.max(60, 100 - simRef.current.penalties);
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="stage-banner">
        <div>
          <span className="badge badge-cyan" style={{ marginBottom: 6 }}>STAGE 6 OF 6 • 3D ILS FINAL APPROACH &amp; LANDING</span>
          <h2>3D ILS Glideslope, Flare, Touchdown &amp; Rollout into {route.destination.city}</h2>
          <p>
            Deploy Gear &amp; Flaps 30°, keep the magenta Glideslope diamond centered (3D PAPI 2 White / 2 Red), flare at 30 ft, then brake on rollout!
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <span className="badge badge-cyan">VREF {route.vrefKts} KT</span>
          <span className={`badge ${gearDown ? 'badge-emerald' : 'badge-rose'}`}>
            GEAR {gearDown ? '3 GREEN' : 'UP'}
          </span>
          <button
            className="icon-btn active"
            onClick={() => {
              soundEngine.playClick();
              setCamMode((m) => (m === 'chase' ? 'cockpit' : m === 'cockpit' ? 'wing' : 'chase'));
            }}
          >
            <Camera size={14} /> {camMode === 'chase' ? 'Chase 3D' : camMode === 'cockpit' ? 'Cockpit POV' : 'Wing Cam'}
          </button>
        </div>
      </div>

      <div className={`instructor-bar ${calloutTone === 'info' ? '' : calloutTone}`}>
        {calloutTone === 'danger' ? (
          <AlertTriangle size={18} color="var(--rose)" style={{ flexShrink: 0, marginTop: 2 }} />
        ) : (
          <ShieldCheck size={18} color="var(--cyan)" style={{ flexShrink: 0, marginTop: 2 }} />
        )}
        <span><strong>Approach Callout:</strong> {callout}</span>
      </div>

      {/* 3D Approach Viewport + ILS Glideslope HUD Overlay */}
      <div className="canvas-frame" style={{ height: 'clamp(285px, 45vw, 415px)' }}>
        <div ref={mountRef} style={{ width: '100%', height: '100%' }} />

        <div className="hud-overlay hud-tl">
          <div className="hud-box">
            <span className="hud-lbl">IAS (VREF {route.vrefKts})</span>
            <span className="hud-val" style={{ color: Math.abs(hud.ias - route.vrefKts) < 16 ? 'var(--emerald)' : 'var(--amber)' }}>
              {hud.ias} KT
            </span>
          </div>
          <div className="hud-box">
            <span className="hud-lbl">DIST • PAPI</span>
            <span className="hud-val" style={{ color: hud.papiWhite === 2 ? 'var(--emerald)' : 'var(--amber)' }}>
              {phase === 'approach' ? `${hud.distNm} NM • ${hud.papiWhite}W/${4 - hud.papiWhite}R` : `${hud.rwyRemM}m LEFT`}
            </span>
          </div>
        </div>

        <div className="hud-overlay hud-tr" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div className="hud-box" style={{ textAlign: 'right' }}>
              <span className="hud-lbl">RADIO ALT</span>
              <span className="hud-val" style={{ color: hud.alt < 100 ? 'var(--amber)' : '#f8fafc' }}>
                {hud.alt} FT
              </span>
            </div>
            <div className="hud-box" style={{ textAlign: 'right' }}>
              <span className="hud-lbl">DESCENT RATE</span>
              <span className="hud-val" style={{ color: Math.abs(hud.vs) <= 850 ? 'var(--emerald)' : 'var(--rose)' }}>
                {hud.vs} FPM
              </span>
            </div>
          </div>

          {/* Live Magenta ILS Glideslope Scale */}
          {phase === 'approach' && (
            <div className="ils-gs-bar" title="ILS Glideslope — Fly toward the magenta diamond">
              <span className="mono" style={{ fontSize: '0.62rem', color: 'var(--magenta)', fontWeight: 700 }}>G/S</span>
              <div className="ils-gs-track">
                <div className="ils-gs-center" />
                <div
                  className="ils-gs-diamond"
                  style={{ top: `${50 + hud.gsNorm * 42}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {phase === 'missed' && (
        <button className="btn btn-amber btn-full" onClick={resetApproach}>
          <RotateCcw size={18} /> Execute Go-Around &amp; Retry 3D Final Approach
        </button>
      )}

      {phase === 'stopped' && (
        <button className="btn btn-emerald btn-full" onClick={finishStage}>
          Parked at Gate {route.destination.gate} — View Captain Flight Debrief <ChevronRight size={18} />
        </button>
      )}

      {phase === 'rollout' ? (
        <div className="panel" style={{ borderColor: 'var(--amber)' }}>
          <div className="panel-header" style={{ marginBottom: 10 }}>
            <h3 className="panel-title">RUNWAY ROLLOUT — SLOW BELOW 15 KT!</h3>
            <span className="badge badge-amber">{hud.ias} KT • {hud.rwyRemM}m LEFT</span>
          </div>
          <div className="grid-3">
            <button
              className={`btn ${spoilersArmed ? 'btn-emerald' : 'btn-amber'}`}
              onClick={() => {
                soundEngine.playClick();
                setThrottle(0);
                setSpoilersArmed(true);
              }}
            >
              {spoilersArmed ? '3D SPOILERS DEPLOYED ✓' : '1. DEPLOY SPOILERS'}
            </button>
            <button
              className={`btn ${reverseOn ? 'btn-emerald' : 'btn-amber'}`}
              onClick={() => {
                soundEngine.playClick();
                setThrottle(0);
                setReverseOn(true);
              }}
            >
              {reverseOn ? 'REVERSE THRUST ACTIVE ✓' : '2. ENGAGE REVERSE THRUST'}
            </button>
            <button
              className={`btn ${braking ? 'btn-rose' : 'btn-primary'}`}
              onPointerDown={() => setBraking(true)}
              onPointerUp={() => setBraking(false)}
              onPointerLeave={() => setBraking(false)}
            >
              {braking ? 'BRAKING HARD...' : '3. HOLD WHEEL BRAKES (SPACE)'}
            </button>
          </div>
        </div>
      ) : (
        <div className="flight-controls-grid">
          <div className="control-box">
            <div className="control-label">
              <span>APPROACH THROTTLE</span>
              <span className="mono">{throttle}% {throttle === 0 ? 'IDLE' : ''}</span>
            </div>
            <input
              type="range"
              className="cockpit-slider"
              min={0}
              max={85}
              value={throttle}
              disabled={phase !== 'approach'}
              onChange={(e) => setThrottle(Number(e.target.value))}
            />
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className="btn btn-amber"
                style={{ flex: 1, minHeight: 38, fontSize: '0.8rem' }}
                disabled={phase !== 'approach'}
                onClick={() => { soundEngine.playClick(); setThrottle(0); }}
              >
                IDLE 0% (FLARE)
              </button>
              <button
                className="btn btn-ghost"
                style={{ flex: 1, minHeight: 38, fontSize: '0.8rem' }}
                disabled={phase !== 'approach'}
                onClick={() => { soundEngine.playClick(); setThrottle(44); }}
              >
                APP 44%
              </button>
            </div>
          </div>

          <div className="control-box">
            <div className="control-label">
              <span>GLIDESLOPE / FLARE (↑ / ↓)</span>
              <span className="mono">{hud.pitch}° PITCH</span>
            </div>
            <div className="pitch-pad">
              <button
                className={`pitch-btn ${pitchHold === 1 ? 'pressed' : ''}`}
                disabled={phase !== 'approach'}
                onPointerDown={() => setPitchHold(1)}
                onPointerUp={() => setPitchHold(0)}
                onPointerLeave={() => setPitchHold(0)}
              >
                <ArrowUp size={20} />
                <span>NOSE UP / FLARE</span>
              </button>
              <button
                className={`pitch-btn ${pitchHold === -1 ? 'pressed' : ''}`}
                disabled={phase !== 'approach'}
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
              <span>LANDING CONFIGURATION</span>
              <span className="mono">{hud.distNm} NM</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <button
                className={`btn ${gearDown ? 'btn-emerald' : 'btn-rose'}`}
                style={{ minHeight: 44, fontSize: '0.82rem', padding: '8px' }}
                disabled={gearDown || phase !== 'approach'}
                onClick={() => {
                  soundEngine.playClick();
                  setGearDown(true);
                }}
              >
                {gearDown ? 'GEAR: 3 GREEN ✓' : 'DEPLOY GEAR (G)'}
              </button>
              <button
                className={`btn ${flaps === 30 ? 'btn-emerald' : 'btn-amber'}`}
                style={{ minHeight: 44, fontSize: '0.82rem', padding: '8px' }}
                disabled={flaps === 30 || phase !== 'approach'}
                onClick={() => {
                  soundEngine.playClick();
                  setFlaps((f) => (f === 0 ? 15 : 30));
                }}
              >
                {flaps === 30 ? 'FLAPS: 30° FULL ✓' : `FLAPS ${flaps}° → NEXT`}
              </button>
            </div>
            <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
              Fly toward the magenta G/S diamond (diamond below center = pitch slightly down).
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
