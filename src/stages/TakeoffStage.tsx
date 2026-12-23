import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, ArrowDown, Radio, ChevronRight, RotateCcw, Gauge } from 'lucide-react';
import type { FlightRoute } from '../types/flight';
import { soundEngine } from '../audio/soundEngine';

interface TakeoffStageProps {
  route: FlightRoute;
  onComplete: (data: { takeoffScore: number; note: string }) => void;
}

export const TakeoffStage: React.FC<TakeoffStageProps> = ({ route, onComplete }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Pilot control states (mirrored in ref for 60fps loop)
  const [cleared, setCleared] = useState(false);
  const [flaps, setFlaps] = useState<0 | 10>(0);
  const [gearDown, setGearDown] = useState(true);
  const [throttle, setThrottle] = useState(0); // 0..100
  const [pitchHold, setPitchHold] = useState<-1 | 0 | 1>(0);
  const [callout, setCallout] = useState('Set FLAPS 10° (TO) and request Tower Takeoff Clearance.');
  const [calloutTone, setCalloutTone] = useState<'info' | 'good' | 'warn' | 'danger'>('info');
  const [overrun, setOverrun] = useState(false);
  const [completed, setCompleted] = useState(false);

  // Telemetry state synced periodically for UI badges
  const [hud, setHud] = useState({ ias: 0, alt: 0, vs: 0, pitch: 0, rwyLeftPct: 100 });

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

  // Sync React controls to simRef
  useEffect(() => { simRef.current.throttle = throttle; }, [throttle]);
  useEffect(() => { simRef.current.flaps = flaps; }, [flaps]);
  useEffect(() => { simRef.current.gearDown = gearDown; }, [gearDown]);
  useEffect(() => { simRef.current.cleared = cleared; }, [cleared]);
  useEffect(() => { simRef.current.pitchHold = pitchHold; }, [pitchHold]);

  // Keyboard support for laptop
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
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (['ArrowUp', 'w', 'W', 'ArrowDown', 's', 'S'].includes(e.key)) {
        setPitchHold(0);
      }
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

  // Main 60fps flight physics + 2.5D cockpit canvas render
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;

    const getSkyColors = (): [string, string] => {
      switch (route.weather) {
        case 'sunset': return ['#1e1b4b', '#f97316'];
        case 'monsoon': return ['#1e293b', '#475569'];
        case 'night': return ['#020617', '#0f172a'];
        default: return ['#0284c7', '#7dd3fc'];
      }
    };

    const tick = (now: number) => {
      const s = simRef.current;
      if (!s.lastTime) s.lastTime = now;
      const dt = Math.min(0.05, (now - s.lastTime) / 1000);
      s.lastTime = now;

      if (!s.done && !s.overrun) {
        // Sound engine spool
        soundEngine.setEngineThrottle(s.throttle / 100, s.cleared && s.throttle > 5);

        if (s.cleared) {
          // Acceleration physics
          const drag = (s.gearDown ? 0.015 : 0.008) + (s.flaps > 0 ? 0.007 : 0);
          const climbDrag = Math.max(0, s.pitch) * 0.42;
          const thrustAccel = (s.throttle / 100) * 19.5 - drag * s.ias - climbDrag;
          s.ias = Math.max(0, Math.min(260, s.ias + thrustAccel * dt));

          // Pitch control
          if (s.alt === 0 && s.ias < route.vrKts - 18) {
            // Nose wheel stays down until near rotation speed
            s.pitch += (0 - s.pitch) * 6 * dt;
          } else {
            if (s.pitchHold === 1) s.pitch = Math.min(22, s.pitch + 14 * dt);
            else if (s.pitchHold === -1) s.pitch = Math.max(-4, s.pitch - 14 * dt);
            else if (s.alt > 0) {
              // Gentle trim damping
              s.pitch += (Math.min(14, Math.max(4, s.pitch)) - s.pitch) * 0.25 * dt;
            }
          }

          // Liftoff & climb physics
          const liftSpeed = s.flaps === 10 ? route.vrKts - 4 : route.vrKts + 16;
          if (s.alt === 0) {
            s.runwayDist += s.ias * 0.5144 * dt; // knots to m/s
            if (s.ias >= liftSpeed && s.pitch >= 5) {
              s.alt = 2;
            }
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
            // Airborne climb
            const effectiveLift = (s.pitch - 1.5) * (s.ias / 145) * 235;
            s.vs = Math.max(-1500, Math.min(4200, effectiveLift));
            s.alt = Math.max(0, s.alt + (s.vs / 60) * dt);
          }

          // Realistic Aviation Callouts
          if (!s.v1Called && s.ias >= route.v1Kts) {
            s.v1Called = true;
            soundEngine.speak('V 1', 'gpws');
            setCallout(`V1 (${route.v1Kts} kts) — Committed to takeoff! Get ready to pull NOSE UP at VR (${route.vrKts} kts).`);
            setCalloutTone('info');
          }
          if (!s.vrCalled && s.ias >= route.vrKts) {
            s.vrCalled = true;
            soundEngine.speak('Rotate!', 'gpws');
            setCallout(`ROTATE (${route.vrKts} kts)! Hold NOSE UP (↑ or W) to pitch smoothly to +14°!`);
            setCalloutTone('warn');
          }
          if (!s.posRateCalled && s.alt >= 350 && s.vs > 300) {
            s.posRateCalled = true;
            soundEngine.speak('Positive rate, gear up!', 'gpws');
            setCallout('Positive Rate of Climb! Tap GEAR UP (G) to reduce drag and climb faster.');
            setCalloutTone('good');
          }
          if (!s.flapsPrompted && s.alt >= 1250 && !s.gearDown) {
            s.flapsPrompted = true;
            setCallout('Passing 1,250 ft AGL — Retract FLAPS UP (F) and climb through 2,500 ft!');
            setCalloutTone('good');
          }

          // Completion check: Alt >= 2400 ft with gear up & flaps up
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

      // Periodic React HUD sync
      s.hudTick += dt;
      if (s.hudTick >= 0.1) {
        s.hudTick = 0;
        setHud({
          ias: Math.round(s.ias),
          alt: Math.round(s.alt),
          vs: Math.round(s.vs),
          pitch: Math.round(s.pitch),
          rwyLeftPct: Math.max(0, Math.round(((3000 - s.runwayDist) / 3000) * 100)),
        });
      }

      // === RENDER CANVAS ===
      const W = canvas.width;
      const H = canvas.height;
      const viewW = Math.round(W * 0.66);
      const pfdX = viewW;
      const pfdW = W - viewW;

      ctx.clearRect(0, 0, W, H);

      // 1. FORWARD COCKPIT WINDSHIELD VIEW
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, viewW, H);
      ctx.clip();

      const horizonY = H * 0.52 + s.pitch * 6.5 + Math.min(60, s.alt * 0.045);
      const [skyTop, skyBot] = getSkyColors();

      // Sky gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, Math.max(80, horizonY));
      skyGrad.addColorStop(0, skyTop);
      skyGrad.addColorStop(1, skyBot);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, viewW, H);

      // Night stars or clouds
      if (route.weather === 'night') {
        ctx.fillStyle = 'rgba(248, 250, 252, 0.7)';
        for (let i = 0; i < 36; i++) {
          const sx = ((i * 73) % viewW);
          const sy = ((i * 41) % Math.max(60, horizonY - 20));
          ctx.fillRect(sx, sy, 2, 2);
        }
      } else {
        // Fluffy drifting clouds
        ctx.fillStyle = route.weather === 'monsoon' ? 'rgba(100,116,139,0.5)' : 'rgba(255,255,255,0.45)';
        for (let i = 0; i < 6; i++) {
          const cx = ((i * 140 + now * 0.012) % (viewW + 120)) - 60;
          const cy = Math.max(20, horizonY - 95 + (i % 3) * 26);
          ctx.beginPath();
          ctx.ellipse(cx, cy, 48, 16, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Ground plane
      const groundGrad = ctx.createLinearGradient(0, horizonY, 0, H);
      groundGrad.addColorStop(0, route.weather === 'night' ? '#0b1324' : '#14532d');
      groundGrad.addColorStop(1, route.weather === 'night' ? '#04070f' : '#052e16');
      ctx.fillStyle = groundGrad;
      ctx.fillRect(0, horizonY, viewW, H - horizonY + 80);

      // Perspective Runway (visible while below 1500 ft)
      if (s.alt < 1500) {
        const cx = viewW / 2;
        const rwyTopW = Math.max(10, 34 - s.alt * 0.02);
        const rwyBotW = Math.max(80, 290 - s.alt * 0.16);
        const rwyBotY = H + 10;

        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.moveTo(cx - rwyTopW / 2, horizonY);
        ctx.lineTo(cx + rwyTopW / 2, horizonY);
        ctx.lineTo(cx + rwyBotW / 2, rwyBotY);
        ctx.lineTo(cx - rwyBotW / 2, rwyBotY);
        ctx.closePath();
        ctx.fill();

        // Runway edge lights
        ctx.strokeStyle = route.weather === 'night' ? '#fde047' : 'rgba(248, 250, 252, 0.75)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(cx - rwyTopW / 2, horizonY);
        ctx.lineTo(cx - rwyBotW / 2, rwyBotY);
        ctx.moveTo(cx + rwyTopW / 2, horizonY);
        ctx.lineTo(cx + rwyBotW / 2, rwyBotY);
        ctx.stroke();

        // Scrolling centerline stripes
        const scroll = (s.runwayDist * 0.08 + now * 0.0001 * s.ias) % 1;
        ctx.fillStyle = '#f8fafc';
        for (let i = 0; i < 8; i++) {
          const p = ((i / 8) + scroll) % 1;
          const p2 = p * p; // perspective foreshortening
          const y = horizonY + p2 * (rwyBotY - horizonY);
          const segH = 4 + p2 * 24;
          const segW = 2 + p2 * 6;
          ctx.fillRect(cx - segW / 2, y, segW, segH);
        }
      }

      // Monsoon rain streaks
      if (route.weather === 'monsoon') {
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)';
        ctx.lineWidth = 1.2;
        for (let i = 0; i < 28; i++) {
          const rx = ((i * 53 + now * 0.25) % viewW);
          const ry = ((i * 37 + now * 0.65) % H);
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 6, ry + 16);
          ctx.stroke();
        }
      }

      // Windshield Glareshield Frame
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 10;
      ctx.strokeRect(0, 0, viewW, H);

      // Runway heading badge top-left
      ctx.fillStyle = 'rgba(6, 11, 22, 0.72)';
      ctx.beginPath();
      ctx.roundRect(12, 12, 168, 28, 7);
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 12px "JetBrains Mono", monospace';
      ctx.fillText(`RWY ${route.origin.runway} • ${route.origin.iata}`, 22, 30);

      // Target climb altitude bar top-right of windshield
      ctx.fillStyle = 'rgba(6, 11, 22, 0.72)';
      ctx.beginPath();
      ctx.roundRect(viewW - 186, 12, 174, 28, 7);
      ctx.fill();
      ctx.fillStyle = '#34d399';
      ctx.fillText(`CLIMB GOAL: 2,500 FT`, viewW - 175, 30);

      // Runway Remaining Bar (only on ground)
      if (s.alt === 0) {
        const remPct = Math.max(0, (3000 - s.runwayDist) / 3000);
        ctx.fillStyle = 'rgba(6, 11, 22, 0.78)';
        ctx.fillRect(14, H - 30, viewW - 28, 16);
        ctx.fillStyle = remPct < 0.25 ? '#fb7185' : remPct < 0.5 ? '#fbbf24' : '#34d399';
        ctx.fillRect(14, H - 30, (viewW - 28) * remPct, 16);
        ctx.fillStyle = '#04101d';
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.fillText(`RUNWAY REMAINING: ${Math.round(3000 - s.runwayDist)} m`, 22, H - 18);
      }
      ctx.restore();

      // 2. GLASS COCKPIT PRIMARY FLIGHT DISPLAY (PFD)
      ctx.fillStyle = '#070e1c';
      ctx.fillRect(pfdX, 0, pfdW, H);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pfdX, 0);
      ctx.lineTo(pfdX, H);
      ctx.stroke();

      // Attitude Indicator Ball
      const aiX = pfdX + pfdW / 2;
      const aiY = 128;
      const aiR = 72;
      ctx.save();
      ctx.beginPath();
      ctx.arc(aiX, aiY, aiR, 0, Math.PI * 2);
      ctx.clip();

      const pitchPx = s.pitch * 3.1;
      ctx.fillStyle = '#0369a1';
      ctx.fillRect(aiX - aiR, aiY - aiR, aiR * 2, aiR + pitchPx);
      ctx.fillStyle = '#713f12';
      ctx.fillRect(aiX - aiR, aiY + pitchPx, aiR * 2, aiR * 2);

      // Horizon & Pitch Ladder
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(aiX - aiR, aiY + pitchPx);
      ctx.lineTo(aiX + aiR, aiY + pitchPx);
      ctx.stroke();

      [5, 10, 15, 20].forEach((deg) => {
        const y = aiY + pitchPx - deg * 3.1;
        ctx.strokeStyle = deg === 15 ? '#34d399' : 'rgba(255,255,255,0.7)';
        ctx.lineWidth = deg === 15 ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(aiX - 20, y);
        ctx.lineTo(aiX + 20, y);
        ctx.stroke();
      });

      // Aircraft reference wing
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(aiX - 28, aiY);
      ctx.lineTo(aiX - 8, aiY);
      ctx.lineTo(aiX - 8, aiY + 6);
      ctx.moveTo(aiX + 28, aiY);
      ctx.lineTo(aiX + 8, aiY);
      ctx.lineTo(aiX + 8, aiY + 6);
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(aiX, aiY, aiR, 0, Math.PI * 2);
      ctx.stroke();

      // PFD Header
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillText('PRIMARY FLIGHT DISPLAY', pfdX + 14, 24);

      // Numeric Readouts under Attitude Ball
      const drawReadout = (x: number, y: number, wBox: number, lbl: string, val: string, color: string) => {
        ctx.fillStyle = '#111d34';
        ctx.beginPath();
        ctx.roundRect(x, y, wBox, 44, 8);
        ctx.fill();
        ctx.fillStyle = '#94a3b8';
        ctx.font = '700 9px "JetBrains Mono", monospace';
        ctx.fillText(lbl, x + 8, y + 14);
        ctx.fillStyle = color;
        ctx.font = '700 15px "JetBrains Mono", monospace';
        ctx.fillText(val, x + 8, y + 34);
      };

      const colW = (pfdW - 30) / 2;
      drawReadout(pfdX + 10, 214, colW, `IAS (VR ${route.vrKts})`, `${Math.round(s.ias)} KT`, s.ias >= route.vrKts ? '#34d399' : '#38bdf8');
      drawReadout(pfdX + 20 + colW, 214, colW, 'ALTITUDE AGL', `${Math.round(s.alt)} FT`, '#f1f5f9');
      drawReadout(pfdX + 10, 266, colW, 'VERT SPEED', `${s.vs >= 0 ? '+' : ''}${Math.round(s.vs)}`, s.vs > 200 ? '#34d399' : '#fbbf24');
      drawReadout(pfdX + 20 + colW, 266, colW, 'PITCH / N1', `${Math.round(s.pitch)}° / ${Math.round(s.throttle)}%`, '#38bdf8');

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(animId);
      soundEngine.stopEngine();
    };
  }, [route]);

  const finishStage = () => {
    soundEngine.playSuccess();
    const score = Math.max(68, 100 - simRef.current.penalties);
    onComplete({
      takeoffScore: score,
      note: simRef.current.penalties === 0
        ? `Textbook TOGA takeoff, VR rotation (${route.vrKts} kts), positive rate gear-up & clean climb.`
        : 'Safe takeoff and climb established above 2,400 ft.',
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="stage-banner">
        <div>
          <span className="badge badge-cyan" style={{ marginBottom: 6 }}>STAGE 4 OF 6 • RUNWAY {route.origin.runway} TAKEOFF</span>
          <h2>Runway Takeoff Roll, V1/VR Rotation & Initial Climb</h2>
          <p>
            Configure Flaps 10°, get Tower clearance, push Throttle to 100% TOGA, rotate smoothly at <strong>{route.vrKts} kts</strong>, then clean up Gear & Flaps!
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <span className="badge badge-amber">V1 {route.v1Kts} KT</span>
          <span className="badge badge-emerald">VR {route.vrKts} KT</span>
          <span className="badge badge-cyan">PITCH {hud.pitch}°</span>
        </div>
      </div>

      {/* Live Pilot Callout Bar */}
      <div className={`instructor-bar ${calloutTone === 'info' ? '' : calloutTone}`}>
        <Gauge size={18} color="var(--cyan)" style={{ flexShrink: 0, marginTop: 2 }} />
        <span><strong>Flight Instructor:</strong> {callout}</span>
      </div>

      {/* Main 2.5D Runway + PFD Canvas */}
      <div className="canvas-frame">
        <canvas ref={canvasRef} width={840} height={325} />
      </div>

      {/* Completion or Overrun Action */}
      {overrun && (
        <button className="btn btn-amber btn-full" onClick={resetRunway}>
          <RotateCcw size={18} /> Reset Aircraft on Runway {route.origin.runway} Threshold
        </button>
      )}

      {completed && (
        <button className="btn btn-emerald btn-full" onClick={finishStage}>
          Climb Established — Hand Over to Center ATC for Cruise <ChevronRight size={18} />
        </button>
      )}

      {/* Cockpit Flight Controls */}
      <div className="flight-controls-grid">
        {/* Throttle Quadrant */}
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

        {/* Yoke / Pitch Control */}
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

        {/* Systems & Tower Radio */}
        <div className="control-box">
          <div className="control-label">
            <span>CONFIG & TOWER CLEARANCE</span>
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
