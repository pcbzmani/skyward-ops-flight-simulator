import React, { useEffect, useRef, useState } from 'react';
import { Radio, ChevronRight, Plane, Power } from 'lucide-react';
import type { FlightRoute } from '../types/flight';
import { soundEngine } from '../audio/soundEngine';

interface AtcStageProps {
  route: FlightRoute;
  onComplete: (data: { atcScore: number; atcErrors: number; note: string }) => void;
}

interface SwitchDef {
  id: string;
  label: string;
  offText: string;
  onText: string;
  why: string;
}

interface RadioMsg {
  sender: 'atc' | 'pilot' | 'warn';
  title: string;
  text: string;
}

function EngineGaugeSvg({ label, n1, egt, powered }: { label: string; n1: number; egt: number; powered: boolean }) {
  const r = 30;
  const circ = 2 * Math.PI * r;
  const arcLen = circ * 0.72; // 260° arc
  const fillLen = arcLen * Math.min(1, n1 / 100);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
      <svg width="76" height="72" viewBox="0 0 80 76">
        <circle
          cx="40"
          cy="42"
          r={r}
          fill="none"
          stroke={powered ? '#1e293b' : '#0b1220'}
          strokeWidth="6"
          strokeDasharray={`${arcLen} ${circ}`}
          strokeLinecap="round"
          transform="rotate(140 40 42)"
        />
        {powered && (
          <circle
            cx="40"
            cy="42"
            r={r}
            fill="none"
            stroke={n1 >= 20 ? '#34d399' : '#38bdf8'}
            strokeWidth="6"
            strokeDasharray={`${fillLen} ${circ}`}
            strokeLinecap="round"
            transform="rotate(140 40 42)"
          />
        )}
        <text
          x="40"
          y="39"
          textAnchor="middle"
          fill={powered ? '#f8fafc' : '#334155'}
          fontSize="13"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="700"
        >
          {powered ? `${n1.toFixed(0)}%` : '---'}
        </text>
        <text
          x="40"
          y="53"
          textAnchor="middle"
          fill={powered ? '#94a3b8' : '#1e293b'}
          fontSize="8.5"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="700"
        >
          {label} N1
        </text>
      </svg>
      <div className="mono" style={{ fontSize: '0.64rem', color: powered ? '#fbbf24' : '#334155' }}>
        EGT {powered ? `${egt}°C` : '---'}
      </div>
    </div>
  );
}

export const AtcStage: React.FC<AtcStageProps> = ({ route, onComplete }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const radioLogRef = useRef<HTMLDivElement | null>(null);

  const switches: SwitchDef[] = [
    { id: 'batt', label: 'BATT 1+2', offText: 'OFF', onText: '28V ON', why: 'Powers up all glass cockpit displays, PFD, ECAM, and VHF radios!' },
    { id: 'apu', label: 'APU GEN', offText: 'OFF', onText: 'AVAIL', why: 'Starts the tail Auxiliary Power Unit to supply cabin air & engine-start bleed air.' },
    { id: 'beacon', label: 'BEACON', offText: 'OFF', onText: 'FLASH', why: 'Flashing red anti-collision light warns ground workers engines are about to spin.' },
    { id: 'seatbelt', label: 'SEAT BELT', offText: 'OFF', onText: 'ON', why: 'Chimes the passenger cabin to fasten seatbelts before pushback.' },
    { id: 'xpdr', label: 'XPDR', offText: 'STBY', onText: route.squawk, why: `Broadcasts Squawk ${route.squawk} to Air Traffic Control radar.` },
    { id: 'athr', label: 'A/THR', offText: 'OFF', onText: 'ARMED', why: 'Arms the Auto-Throttle computer for takeoff power management.' },
  ];

  const [switchesOn, setSwitchesOn] = useState<string[]>([]);
  const [lastWhy, setLastWhy] = useState<string>('COLD & DARK FLIGHT DECK: Press "BATT 1+2" on the Overhead Panel to boot up the cockpit!');

  const [clearanceStep, setClearanceStep] = useState<'idle' | 'awaiting_readback' | 'cleared' | 'pushback' | 'engines' | 'taxiing' | 'ready'>('idle');
  const [atcErrors, setAtcErrors] = useState(0);
  const [eng1N1, setEng1N1] = useState(0);
  const [eng2N1, setEng2N1] = useState(0);
  const [planePos, setPlanePos] = useState(0);
  const [beaconFlash, setBeaconFlash] = useState(false);

  const [radioLog, setRadioLog] = useState<RadioMsg[]>([
    {
      sender: 'atc',
      title: `${route.origin.icao} DELIVERY • ${route.groundFreq} MHz`,
      text: `Power up all 6 Overhead Korry switches, then press PTT to request IFR Clearance to ${route.destination.city}.`,
    },
  ]);

  const battOn = switchesOn.includes('batt');
  const apuOn = switchesOn.includes('apu');
  const beaconOn = switchesOn.includes('beacon');
  const seatbeltOn = switchesOn.includes('seatbelt');
  const xpdrOn = switchesOn.includes('xpdr');
  const athrOn = switchesOn.includes('athr');
  const allSwitchesOn = switchesOn.length === switches.length;

  // Auto-scroll VHF ATC radio transcript to latest message
  useEffect(() => {
    if (radioLogRef.current) {
      radioLogRef.current.scrollTop = radioLogRef.current.scrollHeight;
    }
  }, [radioLog]);

  // Beacon blink effect for airport ND moving map
  useEffect(() => {
    if (!beaconOn) {
      setBeaconFlash(false);
      return;
    }
    const iv = window.setInterval(() => setBeaconFlash((b) => !b), 550);
    return () => window.clearInterval(iv);
  }, [beaconOn]);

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

  const orderedReadbacks =
    route.id === 'blr-goi'
      ? [readbackOptions[1], readbackOptions[0], readbackOptions[2]]
      : route.id === 'dxb-bom'
      ? [readbackOptions[2], readbackOptions[1], readbackOptions[0]]
      : [readbackOptions[0], readbackOptions[2], readbackOptions[1]];

  const toggleSwitch = (sw: SwitchDef) => {
    if (switchesOn.includes(sw.id)) return;
    if (sw.id === 'seatbelt') soundEngine.playChime();
    else if (sw.id === 'batt') soundEngine.playSuccess();
    else soundEngine.playClick();
    setSwitchesOn((prev) => [...prev, sw.id]);
    setLastWhy(`${sw.label}: ${sw.why}`);
  };

  const requestClearance = () => {
    soundEngine.playRadioBeep();
    const clearanceText = `${route.callsign}, cleared to ${route.destination.city} via flight plan route. Expect Runway ${route.origin.runway}, initial climb 5,000 feet, squawk ${route.squawk}.`;
    setRadioLog((prev) => [
      ...prev,
      { sender: 'pilot', title: `${route.callsign} [TX]`, text: `"${route.origin.city} Delivery, ${route.callsign} at Gate ${route.origin.gate}, requesting IFR clearance to ${route.destination.city}."` },
      { sender: 'atc', title: `${route.origin.icao} DELIVERY • ${route.groundFreq}`, text: `"${clearanceText}"` },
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
        { sender: 'pilot', title: `${route.callsign} [TX]`, text: opt.text },
        { sender: 'atc', title: `${route.origin.icao} GROUND • ${route.groundFreq}`, text: `"${reply}"` },
      ]);
      soundEngine.speak(reply, 'atc');
      setClearanceStep('cleared');
    } else {
      soundEngine.playAlert();
      setAtcErrors((e) => e + 1);
      setRadioLog((prev) => [
        ...prev,
        { sender: 'pilot', title: `${route.callsign} [TX]`, text: opt.text },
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
      { sender: 'pilot', title: `${route.callsign} [TX]`, text: `"Ground, ${route.callsign}, ready for pushback and engine start."` },
      { sender: 'atc', title: `${route.origin.icao} GROUND`, text: `"${route.callsign}, pushback approved facing Taxiway Alpha. Start engines at discretion."` },
    ]);
    soundEngine.speak(`${route.callsign}, pushback approved.`, 'atc');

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
    soundEngine.setEngineThrottle(0.24, true);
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
      { sender: 'pilot', title: `${route.callsign} [TX]`, text: `"Ground, ${route.callsign}, engines stabilized, request taxi."` },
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

  // Draw ND (Navigation Display) Airport Moving Map Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#030811';
    ctx.fillRect(0, 0, w, h);

    if (!battOn) {
      ctx.fillStyle = '#334155';
      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('ND DISPLAY OFF — SWITCH BATT 1+2 ON', w / 2, h / 2);
      ctx.textAlign = 'left';
      return;
    }

    // Radar range rings & compass ticks
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 1;
    [55, 110, 165].forEach((r) => {
      ctx.beginPath();
      ctx.arc(w * 0.44, h * 0.62, r, 0, Math.PI * 2);
      ctx.stroke();
    });

    // Terminal building outline (Glass ND cyan wireframe style)
    ctx.fillStyle = 'rgba(14, 165, 233, 0.12)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(14, 16, 128, 34, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#bae6fd';
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.fillText(`GATE ${route.origin.gate}`, 26, 37);

    // Runway on right
    ctx.fillStyle = '#172235';
    ctx.fillRect(350, 10, 88, h - 20);
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(350, 10, 88, h - 20);

    ctx.strokeStyle = '#e2e8f0';
    ctx.setLineDash([8, 7]);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(394, 18);
    ctx.lineTo(394, h - 18);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#34d399';
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.fillText(`RWY ${route.origin.runway}`, 362, 34);

    // Yellow Taxiway Alpha route line
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(76, 52);
    ctx.lineTo(76, 126);
    ctx.lineTo(346, 126);
    ctx.stroke();

    // Red Hold Short Bar
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(338, 108);
    ctx.lineTo(338, 144);
    ctx.stroke();

    ctx.fillStyle = '#fbbf24';
    ctx.font = '700 9.5px "JetBrains Mono", monospace';
    ctx.fillText('TWY ALPHA', 175, 117);
    ctx.fillStyle = '#fb7185';
    ctx.fillText('HOLD', 302, 102);

    // Aircraft moving position
    let px = 76;
    let py = 64;
    let angle = -Math.PI / 2;
    if (planePos <= 0.35) {
      const k = planePos / 0.35;
      py = 64 + k * 62;
      angle = -Math.PI / 2 + k * (Math.PI / 2);
    } else {
      const k = (planePos - 0.35) / 0.65;
      px = 76 + k * 246;
      py = 126;
      angle = 0;
    }

    // Crisp Cockpit ND Aircraft Symbol
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle);
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-4, -18);
    ctx.lineTo(-9, -18);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-9, 18);
    ctx.lineTo(-4, 18);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-14, -3, 28, 6);
    if (beaconOn && beaconFlash) {
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }, [battOn, planePos, route.origin.gate, route.origin.runway, beaconOn, beaconFlash]);

  const finishStage = () => {
    soundEngine.playSuccess();
    const score = Math.max(65, 100 - atcErrors * 15);
    onComplete({
      atcScore: score,
      atcErrors,
      note:
        atcErrors === 0
          ? 'Flawless cold-and-dark cockpit startup, IFR readback, pushback & taxi to runway.'
          : `Cleared to runway with ${atcErrors} ATC readback correction(s).`,
    });
  };

  // Next guided prompt on the Glareshield
  const nextOverheadSwitch = switches.find((s) => !switchesOn.includes(s.id));
  const enginesReady = eng1N1 >= 22 && eng2N1 >= 22;

  return (
    <div className="cockpit-shell">
      {/* 1. GLARESHIELD MASTER ANNUNCIATOR BAR */}
      <div className="glareshield-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="badge badge-cyan">FLIGHT DECK • {route.aircraft.toUpperCase()}</span>
          <span className={`annunciator-pill ${!battOn ? 'amber' : 'green'}`}>
            {battOn ? 'ELEC NORM' : 'COLD & DARK'}
          </span>
          <span className={`annunciator-pill ${seatbeltOn ? 'cyan' : ''}`}>SEAT BELTS</span>
          <span className={`annunciator-pill ${apuOn ? 'green' : ''}`}>APU AVAIL</span>
          <span className={`annunciator-pill ${athrOn ? 'cyan' : ''}`}>A/THR</span>
        </div>
        <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--amber)', fontWeight: 700 }}>
          {route.callsign} • GATE {route.origin.gate} → RWY {route.origin.runway}
        </span>
      </div>

      {/* 2. OVERHEAD FLIGHT DECK PANEL (KORRY PUSHBUTTONS) */}
      <div className="cockpit-bezel">
        <div className="cockpit-engraved-label">
          <span>OVERHEAD PANEL — ELEC • APU • EXT LIGHTS • SIGNS • XPDR</span>
          <span style={{ color: allSwitchesOn ? 'var(--emerald)' : 'var(--amber)' }}>
            {switchesOn.length}/6 ONLINE
          </span>
        </div>

        <div className="korry-grid">
          {switches.map((sw) => {
            const isOn = switchesOn.includes(sw.id);
            const isNext = nextOverheadSwitch?.id === sw.id;
            return (
              <button
                key={sw.id}
                className={`korry-btn ${isOn ? 'on' : ''} ${isNext ? 'btn-spotlight' : ''}`}
                onClick={() => toggleSwitch(sw)}
              >
                <span className="mono" style={{ fontSize: '0.68rem', fontWeight: 700, color: '#cbd5e1' }}>
                  {sw.label}
                </span>
                <div className={`korry-cap ${isOn ? 'on-light' : 'off-light'}`}>
                  {isOn ? sw.onText : sw.offText}
                </div>
              </button>
            );
          })}
        </div>

        <div
          className="mono"
          style={{
            marginTop: 8,
            fontSize: '0.74rem',
            color: battOn ? '#93c5fd' : '#fde68a',
            padding: '6px 10px',
            borderRadius: 6,
            background: '#070d18',
            border: '1px solid rgba(56, 189, 248, 0.2)',
          }}
        >
          ▸ {lastWhy}
        </div>
      </div>

      {/* 3. MAIN INSTRUMENT PANEL — 3 GLASS COCKPIT DISPLAYS (PFD | ECAM | ND TAXI MAP) */}
      <div className="glass-panel-grid">
        {/* LEFT CRT: Primary Flight Display (PFD) */}
        <div className={`cockpit-crt ${!battOn ? 'dark' : ''}`}>
          <div className="cockpit-crt-title">
            <span>CAPT PFD</span>
            <span style={{ color: battOn ? 'var(--emerald)' : '#334155' }}>
              {battOn ? `QNH ${route.qnhHpa}` : 'OFF'}
            </span>
          </div>

          {battOn ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'center', flex: 1, justifyContent: 'center' }}>
              {/* Mini Artificial Horizon Ball */}
              <div
                style={{
                  width: 112,
                  height: 112,
                  borderRadius: '50%',
                  overflow: 'hidden',
                  border: '2px solid #38bdf8',
                  position: 'relative',
                  background: 'linear-gradient(180deg, #0369a1 50%, #713f12 50%)',
                }}
              >
                <div style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 2, background: '#fff' }} />
                {/* Yellow flight director wings */}
                <div style={{ position: 'absolute', left: 18, top: 'calc(50% - 1.5px)', width: 28, height: 3, background: '#fbbf24' }} />
                <div style={{ position: 'absolute', right: 18, top: 'calc(50% - 1.5px)', width: 28, height: 3, background: '#fbbf24' }} />
                <div style={{ position: 'absolute', left: '50%', top: '50%', width: 6, height: 6, borderRadius: '50%', background: '#fbbf24', transform: 'translate(-50%, -50%)' }} />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, width: '100%' }}>
                <div className="rmp-led-box" style={{ padding: '4px' }}>
                  <div className="hud-lbl">IAS</div>
                  <div className="mono" style={{ fontSize: '0.84rem', color: 'var(--cyan)', fontWeight: 700 }}>
                    {clearanceStep === 'taxiing' ? '18 KT' : '0 KT'}
                  </div>
                </div>
                <div className="rmp-led-box" style={{ padding: '4px' }}>
                  <div className="hud-lbl">ELEV</div>
                  <div className="mono" style={{ fontSize: '0.84rem', color: '#f8fafc', fontWeight: 700 }}>
                    {route.origin.elevationFt} FT
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#334155', fontFamily: 'var(--font-mono)', fontSize: '0.76rem' }}>
              <Power size={15} style={{ marginRight: 6 }} /> PFD POWER OFF
            </div>
          )}
        </div>

        {/* CENTER CRT: ECAM / EICAS Engine & Startup Display */}
        <div className={`cockpit-crt ${!battOn ? 'dark' : ''}`}>
          <div className="cockpit-crt-title">
            <span>ECAM / ENG</span>
            <span style={{ color: enginesReady ? 'var(--emerald)' : battOn ? 'var(--amber)' : '#334155' }}>
              {!battOn ? 'OFF' : enginesReady ? 'ENG STAB ✓' : 'ENG OFF'}
            </span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-around', alignItems: 'center', margin: '4px 0' }}>
            <EngineGaugeSvg label="ENG 1" n1={eng1N1} egt={eng1N1 > 0 ? 120 + eng1N1 * 13 : 26} powered={battOn} />
            <EngineGaugeSvg label="ENG 2" n1={eng2N1} egt={eng2N1 > 0 ? 120 + eng2N1 * 13 : 26} powered={battOn} />
          </div>

          {/* Engine Ignition Master Switches right under ECAM gauges */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 6 }}>
            <button
              className={`btn ${
                eng1N1 >= 22
                  ? 'btn-emerald'
                  : clearanceStep === 'engines' && eng1N1 === 0
                  ? 'btn-amber btn-spotlight'
                  : 'btn-ghost'
              }`}
              style={{ minHeight: 38, fontSize: '0.74rem', padding: '6px' }}
              disabled={clearanceStep !== 'engines' || eng1N1 > 0}
              onClick={() => spoolEngine(1)}
            >
              {eng1N1 >= 22 ? 'ENG 1 RUN ✓' : eng1N1 > 0 ? `START ${eng1N1}%` : 'IGN ENG 1'}
            </button>
            <button
              className={`btn ${
                eng2N1 >= 22
                  ? 'btn-emerald'
                  : clearanceStep === 'engines' && eng1N1 >= 22 && eng2N1 === 0
                  ? 'btn-amber btn-spotlight'
                  : 'btn-ghost'
              }`}
              style={{ minHeight: 38, fontSize: '0.74rem', padding: '6px' }}
              disabled={clearanceStep !== 'engines' || eng2N1 > 0}
              onClick={() => spoolEngine(2)}
            >
              {eng2N1 >= 22 ? 'ENG 2 RUN ✓' : eng2N1 > 0 ? `START ${eng2N1}%` : 'IGN ENG 2'}
            </button>
          </div>
        </div>

        {/* RIGHT CRT: ND Airport Surface Moving Map */}
        <div className={`cockpit-crt ${!battOn ? 'dark' : ''}`} style={{ padding: 8 }}>
          <div className="cockpit-crt-title" style={{ marginBottom: 4 }}>
            <span>ND • AIRPORT MOVING MAP</span>
            <span style={{ color: battOn ? 'var(--cyan)' : '#334155' }}>
              {clearanceStep === 'ready' ? 'HOLD SHORT RWY' : clearanceStep === 'taxiing' ? 'TAXIING' : `GATE ${route.origin.gate}`}
            </span>
          </div>
          <canvas
            ref={canvasRef}
            width={450}
            height={176}
            style={{ width: '100%', height: 'auto', borderRadius: 6, display: 'block' }}
          />
        </div>
      </div>

      {/* 4. CENTER PEDESTAL: VHF RADIO MANAGEMENT PANEL (RMP) & ATC PTT */}
      <div className="cockpit-bezel">
        <div className="cockpit-engraved-label">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Radio size={14} color={battOn ? 'var(--cyan)' : '#475569'} />
            CENTER PEDESTAL — VHF RADIO MANAGEMENT PANEL (RMP)
          </span>
          <span style={{ color: battOn ? 'var(--emerald)' : '#475569' }}>
            {battOn ? 'VHF 1 ACTIVE' : 'RADIO OFF'}
          </span>
        </div>

        {/* Glowing LED Frequency Readouts */}
        <div className="rmp-led-row">
          <div className="rmp-led-box">
            <div className="hud-lbl">ACTIVE VHF 1</div>
            <div className={`rmp-led-digits ${!battOn ? 'off' : ''}`}>
              {battOn ? (clearanceStep === 'ready' ? route.towerFreq : route.groundFreq) : '888.88'}
            </div>
          </div>
          <div className="rmp-led-box">
            <div className="hud-lbl">STBY (TOWER)</div>
            <div className={`rmp-led-digits cyan ${!battOn ? 'off' : ''}`}>
              {battOn ? route.towerFreq : '888.88'}
            </div>
          </div>
          <div className="rmp-led-box">
            <div className="hud-lbl">XPDR SQK</div>
            <div className={`rmp-led-digits ${!xpdrOn ? 'off' : ''}`}>
              {xpdrOn ? route.squawk : '----'}
            </div>
          </div>
        </div>

        <div ref={radioLogRef} className="radio-log" style={{ marginBottom: 10, maxHeight: 160 }}>
          {radioLog.map((m, idx) => (
            <div key={idx} className={`radio-msg ${m.sender}`}>
              <div className="mono" style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', marginBottom: 2 }}>
                {m.title}
              </div>
              <div>{m.text}</div>
            </div>
          ))}
        </div>

        {/* Contextual PTT / ATC Action Controls */}
        {clearanceStep === 'idle' && (
          <button
            className={`btn btn-primary btn-full ${allSwitchesOn ? 'btn-spotlight' : ''}`}
            disabled={!allSwitchesOn}
            onClick={requestClearance}
          >
            <Radio size={17} />
            {allSwitchesOn
              ? 'PTT TRANSMIT: Request IFR Clearance from ATC'
              : `Power ON Remaining Overhead Switches (${switchesOn.length}/6)`}
          </button>
        )}

        {clearanceStep === 'awaiting_readback' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            <div className="mono" style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--amber)' }}>
              SELECT EXACT PILOT READBACK (CHECK RUNWAY {route.origin.runway} &amp; SQUAWK {route.squawk}):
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
          <button className="btn btn-primary btn-full btn-spotlight" onClick={startPushback}>
            PTT TRANSMIT: Request Pushback Tug from Gate {route.origin.gate}
          </button>
        )}

        {clearanceStep === 'pushback' && (
          <button className="btn btn-ghost btn-full" disabled>
            Ground Tug Pushing Aircraft onto Apron...
          </button>
        )}

        {clearanceStep === 'engines' && (
          <button
            className={`btn btn-primary btn-full ${enginesReady ? 'btn-spotlight' : ''}`}
            disabled={!enginesReady}
            onClick={requestTaxi}
          >
            {enginesReady
              ? `PTT TRANSMIT: Request Taxi to Runway ${route.origin.runway}`
              : 'Press IGN ENG 1 & IGN ENG 2 on Center ECAM Panel Above'}
          </button>
        )}

        {clearanceStep === 'taxiing' && (
          <button className="btn btn-ghost btn-full" disabled>
            Taxiing along Taxiway Alpha to Runway {route.origin.runway} Holding Point...
          </button>
        )}

        {clearanceStep === 'ready' && (
          <button className="btn btn-emerald btn-full btn-spotlight" onClick={finishStage}>
            <Plane size={18} /> Switch to Tower {route.towerFreq} → Enter 3D Runway for Takeoff <ChevronRight size={18} />
          </button>
        )}
      </div>
    </div>
  );
};
