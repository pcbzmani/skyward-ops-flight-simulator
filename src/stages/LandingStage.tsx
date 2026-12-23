import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, ArrowDown, RotateCcw, ChevronRight, ShieldCheck, AlertTriangle } from 'lucide-react';
import type { FlightRoute } from '../types/flight';
import { soundEngine } from '../audio/soundEngine';

interface LandingStageProps {
  route: FlightRoute;
  onComplete: (data: {
    landingScore: number;
    touchdownFpm: number;
    note: string;
  }) => void;
}

export const LandingStage: React.FC<LandingStageProps> = ({ route, onComplete }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [throttle, setThrottle] = useState(44);
  const [flaps, setFlaps] = useState<0 | 15 | 30>(15);
  const [gearDown, setGearDown] = useState(false);
  const [spoilersArmed, setSpoilersArmed] = useState(false);
  const [reverseOn, setReverseOn] = useState(false);
  const [braking, setBraking] = useState(false);
  const [pitchHold, setPitchHold] = useState<-1 | 0 | 1>(0);

  const [phase, setPhase] = useState<'approach' | 'rollout' | 'stopped' | 'missed'>('approach');
  const [callout, setCallout] = useState(
    `Final Approach RWY ${route.destination.runway}: Deploy GEAR DOWN, set FLAPS 30°, and keep the magenta ILS diamond centered!`
  );
  const [calloutTone, setCalloutTone] = useState<'info' | 'good' | 'warn' | 'danger'>('info');
  const [touchdownFpm, setTouchdownFpm] = useState(0);

  const [hud, setHud] = useState({
    ias: route.vrefKts + 18,
    alt: 1350,
    vs: -680,
    distNm: 4.1,
    pitch: -2,
    rwyRemM: 2800,
  });

  const simRef = useRef({
    distNm: 4.1, // 4.1 NM out -> 0.0 at runway threshold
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
    phase: 'approach' as 'approach' | 'rollout' | 'stopped' | 'missed',
    runwayUsedM: 0,
    touchdownFpm: 0,
    penalties: 0,
    called500: false,
    called200: false,
    called50: false,
    calledRetard: false,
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

  // Keyboard support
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
        setFlaps((f) => (f === 0 ? 15 : f === 15 ? 30 : 30));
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
      phase: 'approach',
      runwayUsedM: 0,
      touchdownFpm: 0,
      penalties: 8,
      called500: false,
      called200: false,
      called50: false,
      calledRetard: false,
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
    setCallout('Go-Around complete — stabilized on 4 NM final with Gear DOWN. Follow the magenta ILS diamond!');
    setCalloutTone('info');
  };

  // Main 60fps Approach, ILS Glideslope & Rollout Loop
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

      // Ideal 3° glideslope altitude at current distNm (318 ft per NM + 50 ft threshold)
      const idealAlt = Math.max(0, s.distNm * 318 + 30);

      if (s.phase === 'approach') {
        soundEngine.setEngineThrottle(0.18 + (s.throttle / 100) * 0.55, true);

        // Pitch input
        if (s.pitchHold === 1) s.pitch = Math.min(10, s.pitch + 8.5 * dt);
        else if (s.pitchHold === -1) s.pitch = Math.max(-9, s.pitch - 8.5 * dt);

        // Airspeed responds to throttle, flaps, gear, and pitch
        const targetIas =
          105 +
          s.throttle * 1.18 -
          (s.flaps === 30 ? 22 : s.flaps === 15 ? 10 : 0) -
          (s.gearDown ? 10 : 0) -
          s.pitch * 2.2;
        s.ias += (Math.max(105, Math.min(220, targetIas)) - s.ias) * 0.9 * dt;

        // Vertical speed responds to pitch + throttle
        const targetVs = (s.pitch + 0.6) * 180 + (s.throttle - 42) * 11;
        s.vs += (Math.max(-1800, Math.min(1200, targetVs)) - s.vs) * 2.4 * dt;

        // Advance toward runway (accelerated slightly so 4.1 NM takes ~30-35 sec of crisp gameplay)
        const nmPerSec = (s.ias / 3600) * 3.1;
        s.distNm -= nmPerSec * dt;
        s.alt = Math.max(0, s.alt + (s.vs / 60) * dt);

        // GPWS Altitude Callouts
        if (!s.called500 && s.alt <= 520 && s.distNm < 2.2) {
          s.called500 = true;
          soundEngine.speak('500', 'gpws');
          if (!s.gearDown || s.flaps < 30) {
            soundEngine.playAlert();
            setCallout('500 FT CHECK! Deploy LANDING GEAR and FLAPS 30° FULL right now!');
            setCalloutTone('danger');
          } else {
            setCallout('500 FT — Configured (Gear 3 Green, Flaps Full). Keep the magenta glideslope diamond centered!');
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
          setCallout('FLARE NOW! Tap IDLE 0% throttle and hold NOSE UP gently (+3° to +5°) for a butter touchdown!');
          setCalloutTone('warn');
        }

        // Check touchdown or missed approach
        if (s.alt <= 0) {
          if (s.distNm > 0.45) {
            // Landed short of runway
            s.phase = 'missed';
            soundEngine.playAlert();
            soundEngine.stopEngine();
            setPhase('missed');
            setCallout('Touched down short of the runway threshold! Keep the glideslope diamond centered and try again.');
            setCalloutTone('danger');
          } else if (!s.gearDown) {
            s.phase = 'missed';
            soundEngine.playAlert();
            soundEngine.stopEngine();
            setPhase('missed');
            setCallout('Gear was UP! Always confirm 3 GREEN Landing Gear lights before touchdown.');
            setCalloutTone('danger');
          } else {
            // Successful Touchdown!
            const tdFpm = Math.abs(Math.round(s.vs));
            s.touchdownFpm = tdFpm;
            s.phase = 'rollout';
            s.pitch = 0;
            s.runwayUsedM = Math.max(150, Math.round((0.45 - s.distNm) * 1400));
            const hard = tdFpm > 420;
            soundEngine.playTouchdown(hard);
            setTouchdownFpm(tdFpm);
            setPhase('rollout');

            if (tdFpm > 450) s.penalties += 18;
            else if (tdFpm > 280) s.penalties += 6;
            if (s.flaps < 30) s.penalties += 8;

            const rating = tdFpm <= 180 ? 'BUTTER SMOOTH!' : tdFpm <= 300 ? 'SMOOTH TOUCHDOWN!' : tdFpm <= 440 ? 'FIRM TOUCHDOWN' : 'HARD LANDING!';
            setCallout(`TOUCHDOWN (-${tdFpm} fpm — ${rating})! Engage SPOILERS + REVERSE THRUST and hold BRAKES to stop!`);
            setCalloutTone(tdFpm <= 300 ? 'good' : 'warn');
          }
        } else if (s.distNm < -0.55) {
          // Overshot runway too high
          s.phase = 'missed';
          soundEngine.playAlert();
          soundEngine.stopEngine();
          setPhase('missed');
          setCallout('Overshot the touchdown zone! Initiate Go-Around and track the 3° glideslope.');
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
          const welcome = `Welcome to ${route.destination.city}! Runway vacated. Taxi to Gate ${route.destination.gate}.`;
          setCallout(welcome);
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

      // Sync HUD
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
        });
      }

      // === RENDER CANVAS ===
      const W = canvas.width;
      const H = canvas.height;
      const viewW = Math.round(W * 0.65);
      const pfdX = viewW;
      const pfdW = W - viewW;

      ctx.clearRect(0, 0, W, H);

      // 1. FORWARD APPROACH WINDSHIELD
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, viewW, H);
      ctx.clip();

      const horizonY = H * 0.44 + s.pitch * 5.2;
      const skyGrad = ctx.createLinearGradient(0, 0, 0, Math.max(80, horizonY));
      if (route.weather === 'sunset') {
        skyGrad.addColorStop(0, '#1e1b4b');
        skyGrad.addColorStop(1, '#fb923c');
      } else if (route.weather === 'night') {
        skyGrad.addColorStop(0, '#020617');
        skyGrad.addColorStop(1, '#0f172a');
      } else if (route.weather === 'monsoon') {
        skyGrad.addColorStop(0, '#1e293b');
        skyGrad.addColorStop(1, '#475569');
      } else {
        skyGrad.addColorStop(0, '#0284c7');
        skyGrad.addColorStop(1, '#bae6fd');
      }
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, viewW, H);

      // Ground
      ctx.fillStyle = route.weather === 'night' ? '#070d19' : '#0f3d22';
      ctx.fillRect(0, horizonY, viewW, H - horizonY + 80);

      // Perspective Runway growing as distNm decreases
      const cx = viewW / 2;
      const closeness = s.phase === 'rollout' || s.phase === 'stopped' ? 1 : Math.max(0.08, 1 - s.distNm / 4.5);
      const rwyTopY = horizonY + (1 - closeness) * 18;
      const rwyBotY = s.phase === 'rollout' || s.phase === 'stopped'
        ? H + 12
        : Math.min(H + 12, rwyTopY + 26 + closeness * (H - horizonY));
      const topW = 12 + closeness * 24;
      const botW = 34 + closeness * 265;

      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(cx - topW / 2, rwyTopY);
      ctx.lineTo(cx + topW / 2, rwyTopY);
      ctx.lineTo(cx + botW / 2, rwyBotY);
      ctx.lineTo(cx - botW / 2, rwyBotY);
      ctx.closePath();
      ctx.fill();

      // Runway edge lights
      ctx.strokeStyle = route.weather === 'night' ? '#fde047' : '#e2e8f0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - topW / 2, rwyTopY);
      ctx.lineTo(cx - botW / 2, rwyBotY);
      ctx.moveTo(cx + topW / 2, rwyTopY);
      ctx.lineTo(cx + botW / 2, rwyBotY);
      ctx.stroke();

      // Centerline & threshold bars
      ctx.strokeStyle = '#f8fafc';
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(cx, rwyTopY + 4);
      ctx.lineTo(cx, rwyBotY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Approach green threshold lights
      const lightCount = 6;
      ctx.fillStyle = '#34d399';
      for (let i = 0; i < lightCount; i++) {
        const lx = cx - botW * 0.42 + (i / (lightCount - 1)) * (botW * 0.84);
        ctx.beginPath();
        ctx.arc(lx, rwyBotY - 8, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Working 4-Lamp PAPI Lights left of touchdown zone!
      const gsErrorFt = s.alt - idealAlt;
      const whiteCount =
        gsErrorFt > 220 ? 4 : gsErrorFt > 90 ? 3 : gsErrorFt > -90 ? 2 : gsErrorFt > -200 ? 1 : 0;

      if (s.phase === 'approach') {
        const papiX = cx - botW * 0.56 - 26;
        const papiY = rwyTopY + (rwyBotY - rwyTopY) * 0.55;
        ctx.fillStyle = 'rgba(2, 6, 15, 0.78)';
        ctx.beginPath();
        ctx.roundRect(papiX - 24, papiY - 10, 52, 20, 6);
        ctx.fill();
        for (let i = 0; i < 4; i++) {
          ctx.fillStyle = i < whiteCount ? '#ffffff' : '#fb7185';
          ctx.beginPath();
          ctx.arc(papiX - 15 + i * 11, papiY, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Weather rain / fog veil
      if (route.weather === 'monsoon') {
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)';
        ctx.lineWidth = 1.2;
        for (let i = 0; i < 26; i++) {
          const rx = ((i * 53 + now * 0.25) % viewW);
          const ry = ((i * 41 + now * 0.65) % H);
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 5, ry + 16);
          ctx.stroke();
        }
      }

      // Top HUD pill on windshield
      ctx.fillStyle = 'rgba(6, 11, 22, 0.76)';
      ctx.beginPath();
      ctx.roundRect(12, 12, 235, 28, 7);
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillText(
        s.phase === 'approach'
          ? `ILS RWY ${route.destination.runway} • ${Math.max(0, s.distNm).toFixed(1)} NM OUT`
          : `ROLLOUT • ${Math.max(0, Math.round(2900 - s.runwayUsedM))}m RWY LEFT`,
        22,
        30
      );

      // PAPI Status pill
      if (s.phase === 'approach') {
        const papiTxt =
          whiteCount === 2 ? 'PAPI 2W/2R ON PATH' : whiteCount > 2 ? `PAPI ${whiteCount}W TOO HIGH` : `PAPI ${4 - whiteCount}R TOO LOW`;
        ctx.fillStyle = 'rgba(6, 11, 22, 0.76)';
        ctx.beginPath();
        ctx.roundRect(viewW - 180, 12, 168, 28, 7);
        ctx.fill();
        ctx.fillStyle = whiteCount === 2 ? '#34d399' : '#fbbf24';
        ctx.fillText(papiTxt, viewW - 170, 30);
      }

      ctx.restore();

      // 2. ILS PRIMARY FLIGHT DISPLAY
      ctx.fillStyle = '#070e1c';
      ctx.fillRect(pfdX, 0, pfdW, H);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pfdX, 0);
      ctx.lineTo(pfdX, H);
      ctx.stroke();

      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillText('ILS APPROACH PFD', pfdX + 14, 22);

      // Attitude ball (slightly left to make room for Magenta ILS Glideslope bar!)
      const aiX = pfdX + pfdW * 0.43;
      const aiY = 122;
      const aiR = 66;
      ctx.save();
      ctx.beginPath();
      ctx.arc(aiX, aiY, aiR, 0, Math.PI * 2);
      ctx.clip();
      const pitchPx = s.pitch * 3.5;
      ctx.fillStyle = '#0369a1';
      ctx.fillRect(aiX - aiR, aiY - aiR, aiR * 2, aiR + pitchPx);
      ctx.fillStyle = '#713f12';
      ctx.fillRect(aiX - aiR, aiY + pitchPx, aiR * 2, aiR * 2);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(aiX - aiR, aiY + pitchPx);
      ctx.lineTo(aiX + aiR, aiY + pitchPx);
      ctx.stroke();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(aiX - 24, aiY);
      ctx.lineTo(aiX - 7, aiY);
      ctx.moveTo(aiX + 24, aiY);
      ctx.lineTo(aiX + 7, aiY);
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(aiX, aiY, aiR, 0, Math.PI * 2);
      ctx.stroke();

      // ILS GLIDESLOPE SCALE (Vertical bar right of Attitude Ball)
      const gsX = pfdX + pfdW - 36;
      const gsTop = 58;
      const gsH = 128;
      const gsMid = gsTop + gsH / 2;

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(gsX - 10, gsTop, 20, gsH);
      ctx.strokeStyle = 'rgba(148,163,184,0.35)';
      ctx.strokeRect(gsX - 10, gsTop, 20, gsH);

      // Dots & center line
      [-42, -21, 0, 21, 42].forEach((dy) => {
        ctx.fillStyle = dy === 0 ? '#fbbf24' : '#64748b';
        ctx.beginPath();
        ctx.arc(gsX, gsMid + dy, dy === 0 ? 3 : 2, 0, Math.PI * 2);
        ctx.fill();
      });

      // Magenta Glideslope Diamond (if plane is HIGH, diamond sits BELOW center = "fly down toward diamond!")
      const normErr = Math.max(-1, Math.min(1, gsErrorFt / 320));
      const diaY = gsMid + normErr * 52;
      ctx.fillStyle = '#e879f9';
      ctx.beginPath();
      ctx.moveTo(gsX, diaY - 8);
      ctx.lineTo(gsX + 8, diaY);
      ctx.lineTo(gsX, diaY + 8);
      ctx.lineTo(gsX - 8, diaY);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#e879f9';
      ctx.font = '700 9px "JetBrains Mono", monospace';
      ctx.fillText('G/S', gsX - 9, gsTop - 5);

      // Numeric Readouts
      const drawReadout = (x: number, y: number, wBox: number, lbl: string, val: string, color: string) => {
        ctx.fillStyle = '#111d34';
        ctx.beginPath();
        ctx.roundRect(x, y, wBox, 44, 8);
        ctx.fill();
        ctx.fillStyle = '#94a3b8';
        ctx.font = '700 9px "JetBrains Mono", monospace';
        ctx.fillText(lbl, x + 8, y + 14);
        ctx.fillStyle = color;
        ctx.font = '700 14px "JetBrains Mono", monospace';
        ctx.fillText(val, x + 8, y + 34);
      };

      const colW = (pfdW - 30) / 2;
      drawReadout(pfdX + 10, 206, colW, `IAS (VREF ${route.vrefKts})`, `${Math.round(s.ias)} KT`, Math.abs(s.ias - route.vrefKts) < 16 ? '#34d399' : '#fbbf24');
      drawReadout(pfdX + 20 + colW, 206, colW, 'RADIO ALT', `${Math.round(s.alt)} FT`, s.alt < 100 ? '#fbbf24' : '#f1f5f9');
      drawReadout(pfdX + 10, 258, colW, 'DESCENT FPM', `${Math.round(s.vs)}`, Math.abs(s.vs) <= 850 ? '#34d399' : '#fb7185');
      drawReadout(pfdX + 20 + colW, 258, colW, 'GEAR / FLAPS', `${s.gearDown ? '3-GRN' : 'UP!'} / ${s.flaps}°`, s.gearDown && s.flaps === 30 ? '#34d399' : '#fb7185');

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
    const score = Math.max(60, 100 - simRef.current.penalties);
    onComplete({
      landingScore: score,
      touchdownFpm,
      note:
        touchdownFpm <= 200
          ? `Butter-smooth ILS touchdown at -${touchdownFpm} fpm and controlled rollout!`
          : `Safe touchdown at -${touchdownFpm} fpm into ${route.destination.city}.`,
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="stage-banner">
        <div>
          <span className="badge badge-cyan" style={{ marginBottom: 6 }}>STAGE 6 OF 6 • ILS FINAL APPROACH & LANDING</span>
          <h2>ILS Glideslope, Flare, Touchdown & Rollout into {route.destination.city}</h2>
          <p>
            Deploy Gear & Flaps 30°, keep the magenta Glideslope diamond centered (PAPI 2 White / 2 Red), flare at 30 ft, then brake on rollout!
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <span className="badge badge-cyan">VREF {route.vrefKts} KT</span>
          <span className={`badge ${gearDown ? 'badge-emerald' : 'badge-rose'}`}>
            GEAR {gearDown ? '3 GREEN' : 'UP'}
          </span>
          <span className="badge badge-amber">FLAPS {flaps}°</span>
        </div>
      </div>

      {/* Instructor / GPWS Banner */}
      <div className={`instructor-bar ${calloutTone === 'info' ? '' : calloutTone}`}>
        {calloutTone === 'danger' ? (
          <AlertTriangle size={18} color="var(--rose)" style={{ flexShrink: 0, marginTop: 2 }} />
        ) : (
          <ShieldCheck size={18} color="var(--cyan)" style={{ flexShrink: 0, marginTop: 2 }} />
        )}
        <span><strong>Approach Callout:</strong> {callout}</span>
      </div>

      {/* Approach Windshield + ILS PFD Canvas */}
      <div className="canvas-frame">
        <canvas ref={canvasRef} width={840} height={315} />
      </div>

      {/* Go-Around or Complete CTA */}
      {phase === 'missed' && (
        <button className="btn btn-amber btn-full" onClick={resetApproach}>
          <RotateCcw size={18} /> Execute Go-Around & Retry Final Approach
        </button>
      )}

      {phase === 'stopped' && (
        <button className="btn btn-emerald btn-full" onClick={finishStage}>
          Parked at Gate {route.destination.gate} — View Captain Flight Debrief <ChevronRight size={18} />
        </button>
      )}

      {/* Approach Controls vs Rollout Braking Controls */}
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
              {spoilersArmed ? 'SPOILERS DEPLOYED ✓' : '1. DEPLOY SPOILERS'}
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
          {/* Throttle */}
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

          {/* Pitch / Glideslope Yoke */}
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

          {/* Landing Configuration */}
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
              Tip: Fly toward the magenta diamond — if diamond is below center, pitch slightly down!
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
