import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, ArrowDown, Bell, Megaphone, Radio, ChevronRight } from 'lucide-react';
import type { FlightRoute } from '../types/flight';
import { soundEngine } from '../audio/soundEngine';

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
  x: number; // 0..1 relative to flight progress
  altFt: number;
  radiusAlt: number;
  severity: 'moderate' | 'severe';
}

export const CruiseStage: React.FC<CruiseStageProps> = ({ route, onComplete }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [targetAlt, setTargetAlt] = useState(route.cruiseAltFt);
  const [throttle, setThrottle] = useState(74); // 65..82 optimal cruise
  const [seatbeltOn, setSeatbeltOn] = useState(false);
  const [paDone, setPaDone] = useState(false);
  const [atcPrompted, setAtcPrompted] = useState(false);
  const [atcAcked, setAtcAcked] = useState(false);
  const [reachedTod, setReachedTod] = useState(false);

  const [hud, setHud] = useState({
    progressPct: 0,
    altFt: route.cruiseAltFt,
    speedKts: route.cruiseSpeedKts,
    comfort: 92,
    fuelPct: 86,
    inTurbulence: false,
  });

  // Generate route storm cells
  const stormsRef = useRef<StormCell[]>([
    {
      id: 1,
      x: 0.32,
      altFt: route.cruiseAltFt,
      radiusAlt: 2800,
      severity: route.weather === 'monsoon' ? 'severe' : 'moderate',
    },
    {
      id: 2,
      x: 0.68,
      altFt: route.cruiseAltFt + (route.weather === 'monsoon' ? -2000 : 2000),
      radiusAlt: 3000,
      severity: route.weather === 'monsoon' || route.weather === 'night' ? 'severe' : 'moderate',
    },
  ]);

  const simRef = useRef({
    progress: 0, // 0..1 (~32 seconds)
    altFt: route.cruiseAltFt,
    targetAlt: route.cruiseAltFt,
    throttle: 74,
    seatbeltOn: false,
    comfort: 92,
    fuelPct: 88,
    atcPrompted: false,
    atcAcked: false,
    done: false,
    shake: 0,
    lastTime: 0,
    hudTick: 0,
  });

  useEffect(() => { simRef.current.targetAlt = targetAlt; }, [targetAlt]);
  useEffect(() => { simRef.current.throttle = throttle; }, [throttle]);
  useEffect(() => { simRef.current.seatbeltOn = seatbeltOn; }, [seatbeltOn]);
  useEffect(() => { simRef.current.atcAcked = atcAcked; }, [atcAcked]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        setTargetAlt((a) => Math.min(40000, a + 2000));
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        setTargetAlt((a) => Math.max(20000, a - 2000));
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

  // Main 60fps Cruise & Weather Radar Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;

    const tick = (now: number) => {
      const s = simRef.current;
      if (!s.lastTime) s.lastTime = now;
      const dt = Math.min(0.05, (now - s.lastTime) / 1000);
      s.lastTime = now;

      let inTurb = false;

      if (!s.done) {
        soundEngine.setEngineThrottle(0.32 + (s.throttle / 100) * 0.25, true);

        const speedFactor = 0.78 + (s.throttle / 100) * 0.44;
        s.progress = Math.min(1, s.progress + (dt / 32) * speedFactor);

        // Smooth autopilot altitude tracking
        const altDiff = s.targetAlt - s.altFt;
        s.altFt += Math.sign(altDiff) * Math.min(Math.abs(altDiff), 2400 * dt);

        // Fuel burn (higher throttle or very low alt burns faster)
        const burnRate = (0.48 + (s.throttle / 100) * 0.55) * (s.altFt < 24000 ? 1.25 : 1);
        s.fuelPct = Math.max(22, s.fuelPct - burnRate * dt);

        // Check storm cell collision
        for (const cell of stormsRef.current) {
          const dx = Math.abs(cell.x - s.progress);
          const dy = Math.abs(cell.altFt - s.altFt);
          if (dx < 0.065 && dy < cell.radiusAlt) {
            inTurb = true;
            const dmg = cell.severity === 'severe' ? 11 : 6;
            const shield = s.seatbeltOn ? 0.35 : 1.0;
            s.comfort = Math.max(35, s.comfort - dmg * shield * dt);
          }
        }
        s.shake = inTurb ? (Math.sin(now * 0.045) * 4.5) : 0;

        // Smooth air slowly recovers comfort if seatbelt isn't stuck on unnecessarily
        if (!inTurb) {
          s.comfort = Math.min(100, s.comfort + 1.1 * dt);
        }

        // Mid-flight Center ATC handoff at 48% progress
        if (!s.atcPrompted && s.progress >= 0.46) {
          s.atcPrompted = true;
          setAtcPrompted(true);
          soundEngine.playRadioBeep();
          soundEngine.speak(`${route.callsign}, contact ${route.destination.city} Center on ${route.centerFreq}, maintain flight level ${Math.round(route.cruiseAltFt / 100)}.`, 'atc');
        }

        if (s.progress >= 1) {
          s.done = true;
          soundEngine.stopEngine();
          soundEngine.playSuccess();
          setReachedTod(true);
        }
      }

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
        });
      }

      // === RENDER CANVAS ===
      const W = canvas.width;
      const H = canvas.height;
      const skyW = Math.round(W * 0.65);
      const radX = skyW;
      const radW = W - skyW;

      ctx.clearRect(0, 0, W, H);

      // 1. SIDE-VIEW FLIGHT CORRIDOR
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, skyW, H);
      ctx.clip();

      const grad = ctx.createLinearGradient(0, 0, 0, H);
      if (route.weather === 'sunset') {
        grad.addColorStop(0, '#0f172a');
        grad.addColorStop(0.55, '#4c1d95');
        grad.addColorStop(1, '#ea580c');
      } else if (route.weather === 'night') {
        grad.addColorStop(0, '#020617');
        grad.addColorStop(1, '#0f172a');
      } else if (route.weather === 'monsoon') {
        grad.addColorStop(0, '#0f172a');
        grad.addColorStop(1, '#334155');
      } else {
        grad.addColorStop(0, '#0c4a6e');
        grad.addColorStop(0.65, '#0284c7');
        grad.addColorStop(1, '#38bdf8');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, skyW, H);

      // Altitude mapping: 42,000 ft -> y=34, 18,000 ft -> y=H-30
      const altToY = (alt: number) => 34 + ((42000 - alt) / 24000) * (H - 64);

      // Flight level grid lines
      [40000, 35000, 30000, 25000, 20000].forEach((fl) => {
        const y = altToY(fl);
        ctx.strokeStyle = 'rgba(241, 245, 249, 0.14)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(skyW, y);
        ctx.stroke();
        ctx.fillStyle = 'rgba(241, 245, 249, 0.55)';
        ctx.font = '600 10px "JetBrains Mono", monospace';
        ctx.fillText(`FL${fl / 100}`, 8, y - 4);
      });

      // Optimal cruise corridor band
      const optY = altToY(route.cruiseAltFt);
      ctx.fillStyle = 'rgba(52, 211, 153, 0.12)';
      ctx.fillRect(0, optY - 18, skyW, 36);

      // Aircraft X position fixed at 26% of skyW; world scrolls past!
      const planeX = skyW * 0.26;
      const planeY = altToY(s.altFt) + s.shake;

      // Draw Storm Cells scrolling past
      stormsRef.current.forEach((cell) => {
        const rel = cell.x - s.progress; // >0 means ahead
        const sx = planeX + rel * (skyW * 1.45);
        const sy = altToY(cell.altFt);
        const rx = 56;
        const ry = (cell.radiusAlt / 24000) * (H - 64);

        if (sx > -90 && sx < skyW + 90) {
          const stormGrad = ctx.createRadialGradient(sx, sy, 6, sx, sy, rx);
          if (cell.severity === 'severe') {
            stormGrad.addColorStop(0, 'rgba(251, 113, 133, 0.85)');
            stormGrad.addColorStop(0.55, 'rgba(251, 191, 36, 0.55)');
            stormGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
          } else {
            stormGrad.addColorStop(0, 'rgba(251, 191, 36, 0.78)');
            stormGrad.addColorStop(0.6, 'rgba(56, 189, 248, 0.35)');
            stormGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
          }
          ctx.fillStyle = stormGrad;
          ctx.beginPath();
          ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#fff';
          ctx.font = '700 10px "JetBrains Mono", monospace';
          ctx.fillText(cell.severity === 'severe' ? '⚡ CB STORM' : '☁ TURBULENCE', sx - 36, sy + 3);
        }
      });

      // Contrail behind plane
      const trailGrad = ctx.createLinearGradient(planeX - 130, planeY, planeX, planeY);
      trailGrad.addColorStop(0, 'rgba(255,255,255,0)');
      trailGrad.addColorStop(1, 'rgba(255,255,255,0.55)');
      ctx.strokeStyle = trailGrad;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(planeX - 130, planeY + 2);
      ctx.lineTo(planeX - 18, planeY + 2);
      ctx.stroke();

      // Side-profile airliner
      const climbAngle = Math.max(-0.18, Math.min(0.18, ((s.targetAlt - s.altFt) / 4000) * -0.18));
      ctx.save();
      ctx.translate(planeX, planeY);
      ctx.rotate(climbAngle);
      // Tailfin
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(-22, -2);
      ctx.lineTo(-32, -16);
      ctx.lineTo(-24, -16);
      ctx.lineTo(-12, -2);
      ctx.closePath();
      ctx.fill();
      // Fuselage
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.roundRect(-24, -5, 48, 10, 5);
      ctx.fill();
      // Cockpit glass
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(14, -4, 7, 4, 2);
      ctx.fill();
      // Wing & Engine pod
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-6, 1, 16, 4);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-3, 4, 9, 4);
      ctx.restore();

      // Route progress header overlay
      ctx.fillStyle = 'rgba(6, 11, 22, 0.74)';
      ctx.fillRect(0, 0, skyW, 28);
      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillText(`${route.origin.iata} ────────▶ ${route.destination.iata}   (${Math.round(s.progress * 100)}% TO TOP OF DESCENT)`, 12, 18);

      ctx.restore();

      // 2. WEATHER RADAR SCOPE (Right Panel)
      ctx.fillStyle = '#050b16';
      ctx.fillRect(radX, 0, radW, H);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(radX, 0);
      ctx.lineTo(radX, H);
      ctx.stroke();

      ctx.fillStyle = '#34d399';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillText('WX RADAR • 80 NM RANGE', radX + 14, 22);

      const rCx = radX + radW / 2;
      const rCy = H - 34;
      const maxR = Math.min(radW * 0.45, H - 72);

      // Concentric radar arcs
      [0.33, 0.66, 1].forEach((frac) => {
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.28)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(rCx, rCy, maxR * frac, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      });

      // Sweeping radar beam
      const sweep = Math.PI * 1.15 + ((Math.sin(now * 0.0024) + 1) / 2) * (Math.PI * 0.7);
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rCx, rCy);
      ctx.lineTo(rCx + Math.cos(sweep) * maxR, rCy + Math.sin(sweep) * maxR);
      ctx.stroke();

      // Plot upcoming storm cells on radar
      stormsRef.current.forEach((cell) => {
        const ahead = cell.x - s.progress;
        if (ahead > -0.02 && ahead < 0.48) {
          const distR = (ahead / 0.48) * maxR;
          const altOffset = (cell.altFt - s.altFt) / 8000; // visual angle hint
          const bx = rCx + altOffset * 38;
          const by = rCy - distR;
          ctx.fillStyle = cell.severity === 'severe' ? 'rgba(251, 113, 133, 0.85)' : 'rgba(251, 191, 36, 0.8)';
          ctx.beginPath();
          ctx.arc(bx, by, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#040914';
          ctx.font = '700 9px "JetBrains Mono", monospace';
          ctx.fillText(`FL${Math.round(cell.altFt / 100)}`, bx - 14, by + 3);
        }
      });

      // Aircraft triangle at radar origin
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(rCx, rCy - 8);
      ctx.lineTo(rCx - 7, rCy + 5);
      ctx.lineTo(rCx + 7, rCy + 5);
      ctx.closePath();
      ctx.fill();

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
    const score = Math.min(100, Math.round(hud.comfort * 0.65 + (atcAcked ? 20 : 8) + (paDone ? 15 : 6)));
    onComplete({
      cruiseScore: score,
      paxComfort: hud.comfort,
      fuelRemainingPct: hud.fuelPct,
      note:
        hud.comfort >= 85
          ? `Smooth cruise dodging storm cells with ${hud.comfort}% passenger comfort.`
          : `Completed cruise through bumpy air (${hud.comfort}% passenger comfort).`,
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="stage-banner">
        <div>
          <span className="badge badge-cyan" style={{ marginBottom: 6 }}>STAGE 5 OF 6 • CRUISE & WEATHER NAVIGATION</span>
          <h2>High-Altitude Cruise, Storm Avoidance & Cabin Service</h2>
          <p>
            Watch the Weather Radar to climb or descend around storm cells, toggle Seatbelts in turbulence, greet passengers on PA, and answer Center ATC!
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <span className="badge badge-cyan">FL{Math.round(hud.altFt / 100)}</span>
          <span className="badge badge-emerald">COMFORT {hud.comfort}%</span>
          <span className="badge badge-amber">FUEL {hud.fuelPct}%</span>
        </div>
      </div>

      {/* Turbulence or ATC Handoff Alert */}
      {hud.inTurbulence && (
        <div className="instructor-bar danger">
          <strong>TURBULENCE DETECTED!</strong> Climb or descend ±4,000 ft around the storm cell, or switch SEATBELT SIGN ON immediately!
        </div>
      )}

      {atcPrompted && !atcAcked && (
        <div className="instructor-bar warn" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
          <div>
            <strong>CENTER ATC ({route.centerFreq} MHz):</strong> "{route.callsign}, radar contact, cleared direct {route.destination.city}. Report ready for descent."
          </div>
          <button className="btn btn-amber" style={{ minHeight: 38, padding: '6px 14px' }} onClick={handleAckAtc}>
            <Radio size={16} /> Roger Center ATC
          </button>
        </div>
      )}

      {/* Cruise Side-View + Weather Radar Canvas */}
      <div className="canvas-frame">
        <canvas ref={canvasRef} width={840} height={315} />
      </div>

      {reachedTod && (
        <button className="btn btn-emerald btn-full" onClick={finishStage}>
          Top of Descent Reached — Begin ILS Approach into {route.destination.city} <ChevronRight size={18} />
        </button>
      )}

      {/* Cruise Controls */}
      <div className="flight-controls-grid">
        {/* Autopilot Altitude Selector */}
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

        {/* Cruise Throttle / Fuel Economy */}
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
            Eco band: 68–80% N1 balances speed & fuel burn. Progress: <strong className="mono">{hud.progressPct}%</strong>
          </div>
        </div>

        {/* Cabin Management */}
        <div className="control-box">
          <div className="control-label">
            <span>CABIN & PASSENGER CARE</span>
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
