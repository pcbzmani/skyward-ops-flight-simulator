import React, { useEffect, useRef, useState } from 'react';
import { Radio, Power, CheckCircle2, ChevronRight, Plane } from 'lucide-react';
import type { FlightRoute } from '../types/flight';
import { soundEngine } from '../audio/soundEngine';

interface AtcStageProps {
  route: FlightRoute;
  onComplete: (data: { atcScore: number; atcErrors: number; note: string }) => void;
}

interface SwitchDef {
  id: string;
  label: string;
  sub: string;
  why: string;
}

interface RadioMsg {
  sender: 'atc' | 'pilot' | 'warn';
  title: string;
  text: string;
}

export const AtcStage: React.FC<AtcStageProps> = ({ route, onComplete }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const switches: SwitchDef[] = [
    { id: 'batt', label: 'BATT MASTER', sub: '28V DC Bus', why: 'Powers cockpit avionics, displays, and VHF radios.' },
    { id: 'apu', label: 'APU GEN', sub: 'Aux Turbine', why: 'Provides electricity and bleed air to start main jet engines.' },
    { id: 'beacon', label: 'NAV & BEACON', sub: 'Anti-Collision', why: 'Flashing red beacon warns ramp workers that engines are about to spin!' },
    { id: 'seatbelt', label: 'SEATBELT SIGN', sub: 'Cabin ON', why: 'Chimes the cabin so passengers fasten belts before pushback.' },
    { id: 'xpdr', label: `XPDR ${route.squawk}`, sub: 'Radar Mode S', why: 'Broadcasts your unique 4-digit Squawk code to ATC radar screens.' },
    { id: 'athr', label: 'AUTO-THROTTLE', sub: 'ARMED', why: 'Prepares engine FADEC computers for takeoff thrust.' },
  ];

  const [switchesOn, setSwitchesOn] = useState<string[]>([]);
  const [lastWhy, setLastWhy] = useState<string>('Flip all 6 cockpit overhead switches to power up the flight deck.');

  // ATC Radio state
  const [clearanceStep, setClearanceStep] = useState<'idle' | 'awaiting_readback' | 'cleared' | 'pushback' | 'engines' | 'taxiing' | 'ready'>('idle');
  const [atcErrors, setAtcErrors] = useState(0);
  const [eng1N1, setEng1N1] = useState(0);
  const [eng2N1, setEng2N1] = useState(0);
  const [planePos, setPlanePos] = useState(0); // 0 = gate, 0.35 = apron, 1.0 = runway hold short
  const [radioLog, setRadioLog] = useState<RadioMsg[]>([
    {
      sender: 'atc',
      title: `${route.origin.icao} GROUND • ${route.groundFreq} MHz`,
      text: `Radio tuned to ${route.origin.city} Clearance Delivery. Complete cockpit preflight switches, then request IFR clearance.`,
    },
  ]);

  const allSwitchesOn = switchesOn.length === switches.length;

  const wrongRunway = route.origin.runway.startsWith('2') ? '09R' : '18L';
  const wrongSquawk = String((Number(route.squawk) + 111) % 7777).padStart(4, '0');

  const readbackOptions = [
    {
      id: 'correct',
      isCorrect: true,
      text: `"Cleared to ${route.destination.city}, Runway ${route.origin.runway}, climb 5,000 ft, squawk ${route.squawk}, ${route.callsign}."`,
    },
    {
      id: 'wrong-rwy',
      isCorrect: false,
      text: `"Cleared to ${route.destination.city}, Runway ${wrongRunway}, climb 5,000 ft, squawk ${route.squawk}, ${route.callsign}."`,
    },
    {
      id: 'wrong-sqk',
      isCorrect: false,
      text: `"Cleared to ${route.destination.city}, Runway ${route.origin.runway}, climb 5,000 ft, squawk ${wrongSquawk}, ${route.callsign}."`,
    },
  ];

  // Deterministic shuffle per route so correct option isn't always first
  const orderedReadbacks =
    route.id === 'blr-goi'
      ? [readbackOptions[1], readbackOptions[0], readbackOptions[2]]
      : route.id === 'dxb-bom'
      ? [readbackOptions[2], readbackOptions[1], readbackOptions[0]]
      : [readbackOptions[0], readbackOptions[2], readbackOptions[1]];

  const toggleSwitch = (sw: SwitchDef) => {
    if (switchesOn.includes(sw.id)) return;
    if (sw.id === 'seatbelt') {
      soundEngine.playChime();
    } else {
      soundEngine.playClick();
    }
    setSwitchesOn((prev) => [...prev, sw.id]);
    setLastWhy(`${sw.label}: ${sw.why}`);
  };

  const requestClearance = () => {
    soundEngine.playRadioBeep();
    const clearanceText = `${route.callsign}, cleared to ${route.destination.city} via flight plan route. Expect Runway ${route.origin.runway}, initial climb 5,000 feet, squawk ${route.squawk}.`;
    setRadioLog((prev) => [
      ...prev,
      { sender: 'pilot', title: `${route.callsign}`, text: `"${route.origin.city} Delivery, ${route.callsign} at Gate ${route.origin.gate}, requesting IFR clearance to ${route.destination.city}."` },
      { sender: 'atc', title: `${route.origin.icao} CLEARANCE • ${route.groundFreq}`, text: `"${clearanceText}"` },
    ]);
    soundEngine.speak(clearanceText, 'atc');
    setClearanceStep('awaiting_readback');
  };

  const handleReadback = (opt: { isCorrect: boolean; text: string }) => {
    soundEngine.playRadioBeep();
    if (opt.isCorrect) {
      soundEngine.playSuccess();
      const reply = `${route.callsign}, readback correct. QNH ${route.qnhHpa}. Call ready for pushback.`;
      setRadioLog((prev) => [
        ...prev,
        { sender: 'pilot', title: route.callsign, text: opt.text },
        { sender: 'atc', title: `${route.origin.icao} GROUND • ${route.groundFreq}`, text: `"${reply}"` },
      ]);
      soundEngine.speak(reply, 'atc');
      setClearanceStep('cleared');
    } else {
      soundEngine.playAlert();
      setAtcErrors((e) => e + 1);
      setRadioLog((prev) => [
        ...prev,
        { sender: 'pilot', title: route.callsign, text: opt.text },
        {
          sender: 'warn',
          title: `${route.origin.icao} ATC CORRECTION`,
          text: `"Negative ${route.callsign}! Verify Runway ${route.origin.runway} and Squawk ${route.squawk}, and read back again."`,
        },
      ]);
    }
  };

  const startPushback = () => {
    soundEngine.playRadioBeep();
    setClearanceStep('pushback');
    setRadioLog((prev) => [
      ...prev,
      { sender: 'pilot', title: route.callsign, text: `"Ground, ${route.callsign}, ready for pushback and engine start."` },
      { sender: 'atc', title: `${route.origin.icao} GROUND`, text: `"${route.callsign}, pushback approved facing Taxiway Alpha. Start engines at discretion."` },
    ]);
    soundEngine.speak(`${route.callsign}, pushback approved.`, 'atc');

    // Animate pushback from 0 -> 0.35
    let p = 0;
    const iv = window.setInterval(() => {
      p += 0.025;
      if (p >= 0.35) {
        setPlanePos(0.35);
        setClearanceStep('engines');
        window.clearInterval(iv);
      } else {
        setPlanePos(p);
      }
    }, 60);
  };

  const spoolEngine = (eng: 1 | 2) => {
    soundEngine.playClick();
    soundEngine.setEngineThrottle(0.22, true);
    let n1 = 0;
    const iv = window.setInterval(() => {
      n1 += 2;
      if (eng === 1) setEng1N1(Math.min(22, n1));
      else setEng2N1(Math.min(22, n1));
      if (n1 >= 22) {
        window.clearInterval(iv);
        soundEngine.playSuccess();
      }
    }, 65);
  };

  const requestTaxi = () => {
    soundEngine.playRadioBeep();
    setClearanceStep('taxiing');
    const taxiText = `${route.callsign}, taxi via Alpha to holding point Runway ${route.origin.runway}. Contact Tower on ${route.towerFreq} when ready.`;
    setRadioLog((prev) => [
      ...prev,
      { sender: 'pilot', title: route.callsign, text: `"Ground, ${route.callsign}, engines stabilized, request taxi."` },
      { sender: 'atc', title: `${route.origin.icao} GROUND`, text: `"${taxiText}"` },
    ]);
    soundEngine.speak(taxiText, 'atc');

    let p = 0.35;
    const iv = window.setInterval(() => {
      p += 0.02;
      if (p >= 1) {
        setPlanePos(1);
        setClearanceStep('ready');
        soundEngine.stopEngine();
        soundEngine.playSuccess();
        window.clearInterval(iv);
      } else {
        setPlanePos(p);
      }
    }, 60);
  };

  useEffect(() => {
    return () => {
      soundEngine.stopEngine();
    };
  }, []);

  // Draw 2D Airport Apron & Taxiway Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Tarmac background
    ctx.fillStyle = '#091120';
    ctx.fillRect(0, 0, w, h);

    // Terminal building top-left
    ctx.fillStyle = '#162542';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(22, 16, 175, 42, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.fillText(`TERMINAL GATE ${route.origin.gate}`, 36, 41);

    // Runway on right side
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(620, 12, 155, h - 24);
    ctx.strokeStyle = '#f8fafc';
    ctx.setLineDash([12, 10]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(698, 22);
    ctx.lineTo(698, h - 22);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 16px "JetBrains Mono", monospace';
    ctx.fillText(`RWY ${route.origin.runway}`, 654, 44);

    // Taxiway Alpha yellow line: from Gate (110, 68) down to (110, 130) then right to Hold Short (605, 130)
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(110, 62);
    ctx.lineTo(110, 132);
    ctx.lineTo(615, 132);
    ctx.stroke();

    // Hold short yellow double bars
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(606, 114);
    ctx.lineTo(606, 150);
    ctx.stroke();

    ctx.fillStyle = '#fbbf24';
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.fillText('TAXIWAY ALPHA', 295, 122);
    ctx.fillStyle = '#fb7185';
    ctx.fillText('HOLD SHORT', 540, 108);

    // Calculate aircraft x,y & heading from planePos (0..1)
    let px = 110;
    let py = 74;
    let angle = -Math.PI / 2; // nose pointing at terminal gate
    if (planePos <= 0.35) {
      const k = planePos / 0.35;
      py = 74 + k * 58;
      angle = -Math.PI / 2 + k * (Math.PI / 2); // turns to face right (0 rad)
    } else {
      const k = (planePos - 0.35) / 0.65;
      px = 110 + k * 468;
      py = 132;
      angle = 0;
    }

    // Draw Aircraft top-down
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle);
    // Wings
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(2, 0);
    ctx.lineTo(-10, -28);
    ctx.lineTo(-17, -28);
    ctx.lineTo(-8, 0);
    ctx.lineTo(-17, 28);
    ctx.lineTo(-10, 28);
    ctx.closePath();
    ctx.fill();
    // Tail
    ctx.beginPath();
    ctx.moveTo(-18, 0);
    ctx.lineTo(-26, -11);
    ctx.lineTo(-29, -11);
    ctx.lineTo(-24, 0);
    ctx.lineTo(-29, 11);
    ctx.lineTo(-26, 11);
    ctx.closePath();
    ctx.fill();
    // Fuselage
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.roundRect(-26, -5, 44, 10, 5);
    ctx.fill();
    // Beacon glow if switch on
    if (switchesOn.includes('beacon')) {
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.arc(-4, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }, [planePos, route.origin.gate, route.origin.runway, switchesOn]);

  const finishStage = () => {
    soundEngine.playSuccess();
    const score = Math.max(60, 100 - atcErrors * 15);
    onComplete({
      atcScore: score,
      atcErrors,
      note: atcErrors === 0 ? 'Flawless IFR readback, pushback & taxi to runway holding point.' : `Cleared to runway with ${atcErrors} ATC readback correction(s).`,
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="stage-banner">
        <div>
          <span className="badge badge-cyan" style={{ marginBottom: 6 }}>STAGE 3 OF 6 • FLIGHT DECK & ATC GROUND</span>
          <h2>Cockpit Preflight, IFR Clearance & Taxi to Runway</h2>
          <p>
            Power up cockpit systems, obtain ATC clearance with an accurate pilot readback, start both jet engines, and taxi to Runway {route.origin.runway}.
          </p>
        </div>
        <div className="badge badge-amber" style={{ padding: '6px 12px' }}>
          VHF {clearanceStep === 'ready' ? `TWR ${route.towerFreq}` : `GND ${route.groundFreq}`} MHz
        </div>
      </div>

      {/* Airport Apron & Taxiway Map */}
      <div className="canvas-frame">
        <canvas ref={canvasRef} width={800} height={175} />
      </div>

      <div className="grid-2">
        {/* Left: Overhead Preflight Switches + Engine Start */}
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">
              <Power size={18} color="var(--emerald)" />
              1. Overhead Preflight Panel
            </h3>
            <span className={`badge ${allSwitchesOn ? 'badge-emerald' : 'badge-amber'}`}>
              {switchesOn.length}/{switches.length} ACTIVE
            </span>
          </div>

          <div className="switch-grid">
            {switches.map((sw) => {
              const isOn = switchesOn.includes(sw.id);
              return (
                <button
                  key={sw.id}
                  className={`cockpit-switch ${isOn ? 'on' : ''}`}
                  onClick={() => toggleSwitch(sw)}
                >
                  <div className="switch-led" />
                  <strong className="mono" style={{ fontSize: '0.8rem' }}>{sw.label}</strong>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{sw.sub}</span>
                </button>
              );
            })}
          </div>

          <div className="instructor-bar" style={{ marginTop: 12 }}>
            <CheckCircle2 size={17} color="var(--cyan)" style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{lastWhy}</span>
          </div>

          {/* Engine Start Controls appear during pushback/engines */}
          {(clearanceStep === 'engines' || clearanceStep === 'taxiing' || clearanceStep === 'ready') && (
            <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--border-subtle)' }}>
              <div className="control-label" style={{ marginBottom: 8 }}>
                <span>ENGINE START PANEL (IDLE TARGET 22% N1)</span>
                <span className="mono" style={{ color: 'var(--emerald)' }}>
                  ENG1 {eng1N1}% • ENG2 {eng2N1}%
                </span>
              </div>
              <div className="pitch-pad">
                <button
                  className={`btn ${eng1N1 >= 22 ? 'btn-emerald' : 'btn-amber'}`}
                  disabled={eng1N1 > 0}
                  onClick={() => spoolEngine(1)}
                >
                  {eng1N1 >= 22 ? 'ENG 1 RUNNING (22%)' : eng1N1 > 0 ? `SPOOLING ${eng1N1}%...` : 'START ENGINE 1'}
                </button>
                <button
                  className={`btn ${eng2N1 >= 22 ? 'btn-emerald' : 'btn-amber'}`}
                  disabled={eng2N1 > 0}
                  onClick={() => spoolEngine(2)}
                >
                  {eng2N1 >= 22 ? 'ENG 2 RUNNING (22%)' : eng2N1 > 0 ? `SPOOLING ${eng2N1}%...` : 'START ENGINE 2'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: Live VHF ATC Radio Console */}
        <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="panel-header" style={{ marginBottom: 0 }}>
            <h3 className="panel-title">
              <Radio size={18} color="var(--cyan)" />
              2. Live ATC Radio & Readback
            </h3>
            <span className="badge badge-cyan">SQK {route.squawk}</span>
          </div>

          <div className="radio-log">
            {radioLog.map((m, idx) => (
              <div key={idx} className={`radio-msg ${m.sender}`}>
                <div className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginBottom: 2 }}>
                  {m.title}
                </div>
                <div>{m.text}</div>
              </div>
            ))}
          </div>

          {clearanceStep === 'idle' && (
            <button className="btn btn-primary btn-full" disabled={!allSwitchesOn} onClick={requestClearance}>
              {allSwitchesOn
                ? 'Transmit: Request IFR Clearance from ATC'
                : 'Turn ON all 6 Preflight Switches First'}
            </button>
          )}

          {clearanceStep === 'awaiting_readback' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--amber)' }}>
                SELECT ACCURATE PILOT READBACK (Check Runway & Squawk!):
              </div>
              {orderedReadbacks.map((opt) => (
                <button
                  key={opt.id}
                  className="btn btn-ghost"
                  style={{ justifyContent: 'flex-start', textAlign: 'left', fontSize: '0.82rem', padding: '10px 12px', height: 'auto' }}
                  onClick={() => handleReadback(opt)}
                >
                  {opt.text}
                </button>
              ))}
            </div>
          )}

          {clearanceStep === 'cleared' && (
            <button className="btn btn-primary btn-full" onClick={startPushback}>
              Request Pushback Tug from Gate {route.origin.gate}
            </button>
          )}

          {clearanceStep === 'pushback' && (
            <button className="btn btn-ghost btn-full" disabled>
              Ground Tug Pushing Aircraft onto Apron...
            </button>
          )}

          {clearanceStep === 'engines' && (
            <button
              className="btn btn-primary btn-full"
              disabled={eng1N1 < 22 || eng2N1 < 22}
              onClick={requestTaxi}
            >
              {eng1N1 >= 22 && eng2N1 >= 22
                ? `Request Taxi to Runway ${route.origin.runway}`
                : 'Start Both Engines (Left Panel) Before Taxi'}
            </button>
          )}

          {clearanceStep === 'taxiing' && (
            <button className="btn btn-ghost btn-full" disabled>
              Taxiing along Taxiway Alpha to RWY {route.origin.runway}...
            </button>
          )}

          {clearanceStep === 'ready' && (
            <button className="btn btn-emerald btn-full" onClick={finishStage}>
              <Plane size={18} /> Switch to Tower {route.towerFreq} → Enter Runway for Takeoff <ChevronRight size={18} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
