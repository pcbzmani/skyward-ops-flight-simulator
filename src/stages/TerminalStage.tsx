import React, { useEffect, useRef, useState } from 'react';
import { ShieldAlert, CheckCircle2, XCircle, Users, Luggage, DoorClosed, ChevronRight } from 'lucide-react';
import type { FlightRoute } from '../types/flight';
import { soundEngine } from '../audio/soundEngine';

interface TerminalStageProps {
  route: FlightRoute;
  onComplete: (data: {
    terminalScore: number;
    securityCaught: number;
    securityTotal: number;
    note: string;
  }) => void;
}

interface SecurityBagItem {
  id: string;
  name: string;
  emoji: string;
  location: 'Carry-On' | 'Checked Bag';
  prohibited: boolean;
  reason: string;
}

const SECURITY_ITEMS: SecurityBagItem[] = [
  {
    id: 'laptop',
    name: 'Laptop Computer',
    emoji: '💻',
    location: 'Carry-On',
    prohibited: false,
    reason: 'Safe in cabin carry-on! Placed flat in its own tray for clear X-ray imaging.',
  },
  {
    id: 'water',
    name: '500 ml Water Bottle',
    emoji: '🧴',
    location: 'Carry-On',
    prohibited: true,
    reason: 'Prohibited! Liquids over 100 ml cannot pass airport security screening.',
  },
  {
    id: 'powerbank',
    name: '20,000 mAh Power Bank',
    emoji: '🔋',
    location: 'Checked Bag',
    prohibited: true,
    reason: 'Prohibited in checked cargo! Spare lithium batteries MUST travel in cabin where crew can fight thermal fires.',
  },
  {
    id: 'headphones',
    name: 'Headphones & Book',
    emoji: '🎧',
    location: 'Carry-On',
    prohibited: false,
    reason: 'Cleared! Safe personal travel items with no safety hazard.',
  },
  {
    id: 'knife',
    name: 'Folding Pocket Knife',
    emoji: '🔪',
    location: 'Carry-On',
    prohibited: true,
    reason: 'Prohibited in cabin! Sharp blades are strictly banned past security checkpoints.',
  },
  {
    id: 'aerosol',
    name: 'Flammable Spray Can',
    emoji: '🧯',
    location: 'Checked Bag',
    prohibited: true,
    reason: 'Hazardous material! Pressurized flammable aerosols can rupture with altitude pressure changes.',
  },
];

export const TerminalStage: React.FC<TerminalStageProps> = ({ route, onComplete }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Sub-phases: 0 = Check-In & Baggage, 1 = Security X-Ray, 2 = Boarding & Doors
  const [subPhase, setSubPhase] = useState<0 | 1 | 2>(0);
  const [checkedInPax, setCheckedInPax] = useState(0);
  const [baggageBalanced, setBaggageBalanced] = useState(false);

  // Security game
  const [secIndex, setSecIndex] = useState(0);
  const [secCorrect, setSecCorrect] = useState(0);
  const [secFeedback, setSecFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Boarding
  const [boardingZone, setBoardingZone] = useState(0); // 0..3
  const [boardedPax, setBoardedPax] = useState(0);
  const [doorsClosed, setDoorsClosed] = useState(false);
  const [slidesArmed, setSlidesArmed] = useState(false);

  // Animated 2D Terminal Flow Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    const dots = Array.from({ length: 24 }, (_, i) => ({
      offset: i / 24,
      lane: (i % 3) - 1,
      speed: 0.08 + (i % 4) * 0.015,
    }));

    const render = (time: number) => {
      const t = time * 0.001;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Background blueprint grid
      ctx.fillStyle = '#070f1f';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.07)';
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 28) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += 28) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      const zones = [
        { x: 18, w: 155, title: '1. CHECK-IN', sub: `${checkedInPax}/${route.paxCount} PAX`, active: subPhase === 0, done: subPhase > 0 },
        { x: 196, w: 165, title: '2. X-RAY SECURITY', sub: `${secIndex}/${SECURITY_ITEMS.length} BAGS`, active: subPhase === 1, done: subPhase > 1 },
        { x: 384, w: 165, title: `3. GATE ${route.origin.gate}`, sub: `${boardedPax}/${route.paxCount} BOARDED`, active: subPhase === 2 && !doorsClosed, done: doorsClosed },
      ];

      // Connecting passenger walkways
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(173, h / 2);
      ctx.lineTo(196, h / 2);
      ctx.moveTo(361, h / 2);
      ctx.lineTo(384, h / 2);
      ctx.stroke();

      // Jetbridge to aircraft
      ctx.strokeStyle = doorsClosed ? '#34d399' : '#38bdf8';
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.moveTo(549, h / 2);
      ctx.lineTo(648, h / 2);
      ctx.stroke();

      // Draw Zone Boxes
      zones.forEach((z) => {
        ctx.fillStyle = z.done
          ? 'rgba(16, 185, 129, 0.14)'
          : z.active
          ? 'rgba(56, 189, 248, 0.16)'
          : 'rgba(17, 29, 52, 0.85)';
        ctx.strokeStyle = z.done ? '#34d399' : z.active ? '#38bdf8' : 'rgba(148,163,184,0.28)';
        ctx.lineWidth = z.active ? 2 : 1;
        ctx.beginPath();
        ctx.roundRect(z.x, 22, z.w, h - 44, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = z.done ? '#34d399' : z.active ? '#38bdf8' : '#94a3b8';
        ctx.font = '700 12px "JetBrains Mono", monospace';
        ctx.fillText(z.title, z.x + 12, 44);

        ctx.fillStyle = '#f1f5f9';
        ctx.font = '600 11px "Inter", sans-serif';
        ctx.fillText(z.sub, z.x + 12, h - 32);
      });

      // Draw Parked Aircraft Nose & Fuselage on right
      ctx.save();
      ctx.translate(715, h / 2);
      // Wings
      ctx.fillStyle = '#1e3a5f';
      ctx.beginPath();
      ctx.moveTo(-8, -14);
      ctx.lineTo(36, -68);
      ctx.lineTo(54, -68);
      ctx.lineTo(24, -14);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-8, 14);
      ctx.lineTo(36, 68);
      ctx.lineTo(54, 68);
      ctx.lineTo(24, 14);
      ctx.closePath();
      ctx.fill();
      // Fuselage
      ctx.fillStyle = slidesArmed ? '#34d399' : '#e2e8f0';
      ctx.beginPath();
      ctx.roundRect(-72, -16, 136, 32, 16);
      ctx.fill();
      // Cockpit windshield
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(-62, -9, 14, 18, 4);
      ctx.fill();
      // Label
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.fillText(route.flightNumber, -36, 4);
      ctx.restore();

      // Animated PAX dots moving based on progress
      const maxX =
        subPhase === 0
          ? checkedInPax > 0
            ? 188
            : 80
          : subPhase === 1
          ? 374
          : doorsClosed
          ? 655
          : 550 + (boardingZone / 3) * 100;

      dots.forEach((d) => {
        const p = (d.offset + t * d.speed) % 1;
        const x = 34 + p * (maxX - 34);
        const y = h / 2 + d.lane * 14 + Math.sin(t * 4 + d.offset * 12) * 2;
        ctx.fillStyle = x > 545 ? '#34d399' : x > 380 ? '#38bdf8' : '#fbbf24';
        ctx.beginPath();
        ctx.arc(x, y, 3.6, 0, Math.PI * 2);
        ctx.fill();
      });

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [subPhase, checkedInPax, secIndex, boardedPax, boardingZone, doorsClosed, slidesArmed, route.flightNumber, route.origin.gate, route.paxCount]);

  // Check-in counter animation
  const handleOpenCheckIn = () => {
    soundEngine.playClick();
    setCheckedInPax(route.paxCount);
  };

  const handleBalanceBaggage = () => {
    soundEngine.playSuccess();
    setBaggageBalanced(true);
  };

  const handleSecurityChoice = (flagAsProhibited: boolean) => {
    const item = SECURITY_ITEMS[secIndex];
    if (!item) return;
    const isCorrect = flagAsProhibited === item.prohibited;
    if (isCorrect) {
      soundEngine.playSuccess();
      setSecCorrect((c) => c + 1);
      setSecFeedback({ ok: true, text: `Correct! ${item.reason}` });
    } else {
      soundEngine.playAlert();
      setSecFeedback({ ok: false, text: `Security miss! ${item.reason}` });
    }

    if (secIndex + 1 < SECURITY_ITEMS.length) {
      setSecIndex((i) => i + 1);
    } else {
      setSecIndex(SECURITY_ITEMS.length);
    }
  };

  const handleBoardZone = (zone: number) => {
    soundEngine.playChime();
    setBoardingZone(zone);
    const pct = zone === 1 ? 0.35 : zone === 2 ? 0.72 : 1;
    setBoardedPax(Math.round(route.paxCount * pct));
    if (zone === 1) {
      soundEngine.speak(`Now boarding ${route.flightNumber} Zone 1 priority passengers at Gate ${route.origin.gate}.`, 'cabin');
    }
  };

  const handleCloseDoors = () => {
    soundEngine.playClick();
    setDoorsClosed(true);
  };

  const handleArmSlides = () => {
    soundEngine.playChime();
    setSlidesArmed(true);
    soundEngine.speak('Cabin crew, arm doors and cross check.', 'cabin');
  };

  const finishStage = () => {
    soundEngine.playSuccess();
    const secPct = Math.round((secCorrect / SECURITY_ITEMS.length) * 60);
    const total = Math.min(100, 40 + secPct);
    onComplete({
      terminalScore: total,
      securityCaught: secCorrect,
      securityTotal: SECURITY_ITEMS.length,
      note: `Screened ${secCorrect}/${SECURITY_ITEMS.length} bags accurately and boarded ${route.paxCount} PAX on schedule.`,
    });
  };

  const currentBag = SECURITY_ITEMS[secIndex];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="stage-banner">
        <div>
          <span className="badge badge-cyan" style={{ marginBottom: 6 }}>STAGE 2 OF 6 • AIRPORT TERMINAL OPERATIONS</span>
          <h2>PAX Check-In, X-Ray Security Screening & Boarding</h2>
          <p>
            Coordinate ground check-in, catch dangerous cargo at security X-ray, board all {route.paxCount} passengers, and arm the aircraft doors.
          </p>
        </div>
        <div className="badge badge-emerald" style={{ fontSize: '0.8rem', padding: '6px 12px' }}>
          GATE {route.origin.gate} • {route.paxCount} PAX
        </div>
      </div>

      {/* Live Airport Terminal Flow Canvas */}
      <div className="canvas-frame">
        <canvas ref={canvasRef} width={800} height={170} />
      </div>

      {/* Sub-Phase 0: Check-in & Baggage Balance */}
      {subPhase === 0 && (
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">
              <Luggage size={18} color="var(--cyan)" />
              Step 2A — Passenger Check-In & Baggage Weight Balance
            </h3>
            <span className="badge badge-amber">DESKS OPEN</span>
          </div>

          <div className="grid-2 grid-2-equal">
            <div className="control-box">
              <div className="control-label">
                <span>PASSENGER MANIFEST</span>
                <span className="mono">{checkedInPax} / {route.paxCount}</span>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${(checkedInPax / route.paxCount) * 100}%` }} />
              </div>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '4px 0' }}>
                Verify passports, issue boarding passes, and transmit final passenger headcount to cockpit Load Control.
              </p>
              <button
                className={`btn ${checkedInPax === route.paxCount ? 'btn-emerald' : 'btn-primary'}`}
                onClick={handleOpenCheckIn}
                disabled={checkedInPax === route.paxCount}
              >
                {checkedInPax === route.paxCount ? 'All 100% PAX Checked In ✓' : `Complete Check-In (${route.paxCount} PAX)`}
              </button>
            </div>

            <div className="control-box">
              <div className="control-label">
                <span>CARGO HOLD TRIM ALERT</span>
                <span className={`badge ${baggageBalanced ? 'badge-emerald' : 'badge-amber'}`}>
                  {baggageBalanced ? 'CG IN LIMITS' : 'AFT HEAVY'}
                </span>
              </div>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '4px 0' }}>
                <strong>Load Sheet Alert:</strong> Aft cargo bay is 260 kg heavy. Shift 12 bags to Forward Hold #1 so the aircraft nose doesn&apos;t pitch up too fast on takeoff!
              </p>
              <button
                className={`btn ${baggageBalanced ? 'btn-emerald' : 'btn-amber'}`}
                onClick={handleBalanceBaggage}
                disabled={baggageBalanced}
              >
                {baggageBalanced ? 'Baggage Balanced (CG Nominal) ✓' : 'Shift 12 Bags to Forward Hold'}
              </button>
            </div>
          </div>

          <div style={{ marginTop: 14, display: 'flex', justifyContent: 'flex-end' }}>
            <button
              className="btn btn-primary"
              disabled={checkedInPax < route.paxCount || !baggageBalanced}
              onClick={() => {
                soundEngine.playClick();
                setSubPhase(1);
              }}
            >
              Proceed to Security X-Ray Checkpoint <ChevronRight size={18} />
            </button>
          </div>
        </div>
      )}

      {/* Sub-Phase 1: Security X-Ray Screening */}
      {subPhase === 1 && (
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">
              <ShieldAlert size={18} color="var(--amber)" />
              Step 2B — Security X-Ray Screening Checkpoint
            </h3>
            <span className="badge badge-cyan">
              ACCURACY: {secCorrect}/{Math.min(secIndex, SECURITY_ITEMS.length)} • ITEM {Math.min(secIndex + 1, SECURITY_ITEMS.length)}/{SECURITY_ITEMS.length}
            </span>
          </div>

          {currentBag ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div
                style={{
                  padding: '20px 16px',
                  borderRadius: 14,
                  background: 'linear-gradient(135deg, rgba(14,165,233,0.16), rgba(6,11,22,0.95))',
                  border: '2px dashed rgba(56, 189, 248, 0.45)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                  gap: 8,
                }}
              >
                <span className={`badge ${currentBag.location === 'Checked Bag' ? 'badge-amber' : 'badge-cyan'}`}>
                  SCANNING: {currentBag.location.toUpperCase()}
                </span>
                <div style={{ fontSize: '3.2rem', lineHeight: 1.1 }}>{currentBag.emoji}</div>
                <div className="display" style={{ fontSize: '1.25rem', fontWeight: 700 }}>{currentBag.name}</div>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  Is this safe to clear for {currentBag.location.toLowerCase()}, or must security flag it?
                </div>
              </div>

              <div className="pitch-pad">
                <button className="btn btn-emerald" style={{ minHeight: 54 }} onClick={() => handleSecurityChoice(false)}>
                  <CheckCircle2 size={20} /> CLEAR ITEM
                </button>
                <button className="btn btn-rose" style={{ minHeight: 54 }} onClick={() => handleSecurityChoice(true)}>
                  <XCircle size={20} /> FLAG / CONFISCATE
                </button>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="instructor-bar good">
                <CheckCircle2 size={20} color="var(--emerald)" style={{ flexShrink: 0 }} />
                <div>
                  <strong>Security Screening Complete!</strong> You scored{' '}
                  <span className="mono">{secCorrect}/{SECURITY_ITEMS.length}</span> on passenger & baggage safety screening.
                </div>
              </div>
              <button
                className="btn btn-primary"
                onClick={() => {
                  soundEngine.playClick();
                  setSubPhase(2);
                }}
              >
                Open Gate {route.origin.gate} for Boarding <ChevronRight size={18} />
              </button>
            </div>
          )}

          {secFeedback && (
            <div className={`instructor-bar ${secFeedback.ok ? 'good' : 'danger'}`} style={{ marginTop: 12 }}>
              {secFeedback.ok ? (
                <CheckCircle2 size={18} color="var(--emerald)" style={{ flexShrink: 0 }} />
              ) : (
                <ShieldAlert size={18} color="var(--rose)" style={{ flexShrink: 0 }} />
              )}
              <span>{secFeedback.text}</span>
            </div>
          )}
        </div>
      )}

      {/* Sub-Phase 2: Boarding & Door Closure */}
      {subPhase === 2 && (
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">
              <Users size={18} color="var(--emerald)" />
              Step 2C — Gate Boarding & Cabin Door Arming
            </h3>
            <span className="badge badge-emerald">{boardedPax}/{route.paxCount} ON BOARD</span>
          </div>

          <div className="grid-3" style={{ marginBottom: 14 }}>
            {[
              { z: 1, title: 'Zone 1 — Priority', desc: 'Business, families & wheelchair assist' },
              { z: 2, title: 'Zone 2 — Rear Rows', desc: 'Rows 20–32 fill back-to-front' },
              { z: 3, title: 'Zone 3 — Final Call', desc: 'Rows 6–19 & final headcount' },
            ].map((item) => {
              const done = boardingZone >= item.z;
              const available = boardingZone === item.z - 1;
              return (
                <button
                  key={item.z}
                  className={`cockpit-switch ${done ? 'on' : ''}`}
                  disabled={!available && !done}
                  onClick={() => available && handleBoardZone(item.z)}
                >
                  <div className="switch-led" />
                  <strong style={{ fontSize: '0.9rem' }}>{item.title}</strong>
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>{item.desc}</span>
                </button>
              );
            })}
          </div>

          {boardingZone === 3 && (
            <div className="grid-2 grid-2-equal" style={{ marginBottom: 14 }}>
              <button
                className={`btn ${doorsClosed ? 'btn-emerald' : 'btn-amber'}`}
                disabled={doorsClosed}
                onClick={handleCloseDoors}
              >
                <DoorClosed size={18} />
                {doorsClosed ? 'Cabin & Cargo Doors Locked ✓' : '1. Close Cabin & Cargo Doors'}
              </button>
              <button
                className={`btn ${slidesArmed ? 'btn-emerald' : 'btn-primary'}`}
                disabled={!doorsClosed || slidesArmed}
                onClick={handleArmSlides}
              >
                {slidesArmed ? 'Slides Armed & Cross-Checked ✓' : '2. "Cabin Crew: Arm Doors & Cross-Check"'}
              </button>
            </div>
          )}

          {slidesArmed && (
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn btn-primary btn-full" style={{ maxWidth: 420 }} onClick={finishStage}>
                All PAX Seated — Enter Cockpit for ATC Clearance <ChevronRight size={18} />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
