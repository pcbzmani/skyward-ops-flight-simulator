import React, { useState } from 'react';
import { CheckCircle2, CloudSun, Fuel, Users, ChevronRight, Info, AlertTriangle, Plane } from 'lucide-react';
import type { FlightRoute } from '../types/flight';
import { findAircraftByName } from '../data/aircraft';
import { soundEngine } from '../audio/soundEngine';

interface BriefingStageProps {
  route: FlightRoute;
  onOpenFleet: (aircraftName?: string) => void;
  onComplete: (data: { briefingScore: number; fuelLoadedKg: number; note: string }) => void;
}

interface CrewBriefItem {
  id: string;
  speaker: string;
  topic: string;
  captainLine: string;
  crewReply: string;
}

export const BriefingStage: React.FC<BriefingStageProps> = ({ route, onOpenFleet, onComplete }) => {
  const aircraftSpec = findAircraftByName(route.aircraft);
  const [selectedTokenIdx, setSelectedTokenIdx] = useState<number>(0);
  const [reviewedTokens, setReviewedTokens] = useState<number[]>([0]);
  const [fuelKg, setFuelKg] = useState<number>(Math.round((route.minFuelKg - 400) / 100) * 100);
  const [briefedIds, setBriefedIds] = useState<string[]>([]);

  const crewItems: CrewBriefItem[] = [
    {
      id: 'route',
      speaker: 'First Officer Arjun',
      topic: 'Flight Plan & Cruise Level',
      captainLine: `Briefing ${route.flightNumber}: ${route.origin.iata} to ${route.destination.iata}, ${route.distanceNm} NM at FL${Math.round(route.cruiseAltFt / 100)}, flight time ${route.flightTimeLabel}.`,
      crewReply: `Copy Captain. Route loaded into FMC, V1 ${route.v1Kts} / VR ${route.vrKts} kts calculated for RWY ${route.origin.runway}.`,
    },
    {
      id: 'weather',
      speaker: 'Purser Priya (Cabin Lead)',
      topic: 'Weather & Turbulence Plan',
      captainLine: `Weather today: ${route.weatherLabel}, wind ${route.windDir}° at ${route.windKts} kts. Keep hot beverage carts stowed if seatbelt sign chimes.`,
      crewReply: `Understood Captain. Cabin crew will secure galleys early and monitor seatbelts during climb and any bumpy air.`,
    },
    {
      id: 'safety',
      speaker: 'Purser Priya (Cabin Lead)',
      topic: 'Emergency Equipment & Doors',
      captainLine: `Confirm all emergency slides, oxygen bottles, AED, and fire extinguishers checked before boarding begins.`,
      crewReply: `All 8 exits, life rafts, and safety demo kits verified serviceable. Ready to receive ${route.paxCount} passengers.`,
    },
    {
      id: 'security',
      speaker: 'Flight & Cabin Crew',
      topic: 'Sterile Cockpit & Security Code',
      captainLine: `Sterile cockpit below 10,000 ft — only urgent safety calls during takeoff and approach. Today's cockpit access code is verified.`,
      crewReply: `Roger Captain. Sterile cockpit protocol acknowledged. Crew heading to aircraft Gate ${route.origin.gate}!`,
    },
  ];

  const activeToken = route.metarTokens[selectedTokenIdx];
  const weatherDone = reviewedTokens.length >= 3;

  const fuelDelta = fuelKg - route.recommendedFuelKg;
  const fuelStatus: 'low' | 'optimal' | 'heavy' =
    fuelKg < route.minFuelKg ? 'low' : fuelDelta > 2200 ? 'heavy' : 'optimal';

  const briefingDone = briefedIds.length === crewItems.length;
  const canProceed = weatherDone && fuelStatus !== 'low' && briefingDone;

  const handleTokenClick = (idx: number) => {
    soundEngine.playClick();
    setSelectedTokenIdx(idx);
    if (!reviewedTokens.includes(idx)) {
      setReviewedTokens((prev) => [...prev, idx]);
    }
  };

  const handleDecodeAll = () => {
    soundEngine.playSuccess();
    setReviewedTokens(route.metarTokens.map((_, i) => i));
  };

  const handleBriefItem = (item: CrewBriefItem) => {
    if (briefedIds.includes(item.id)) return;
    soundEngine.playChime();
    setBriefedIds((prev) => [...prev, item.id]);
    if (item.id === 'route') {
      soundEngine.speak(`Flight ${route.flightNumber} crew briefing started. Route loaded for runway ${route.origin.runway}.`, 'cabin');
    }
  };

  const handleSubmit = () => {
    soundEngine.playSuccess();
    const weatherPts = Math.min(30, Math.round((reviewedTokens.length / route.metarTokens.length) * 30));
    const fuelPts = fuelStatus === 'optimal' ? 35 : 24;
    const crewPts = Math.round((briefedIds.length / crewItems.length) * 35);
    const total = Math.min(100, weatherPts + fuelPts + crewPts);
    const note =
      fuelStatus === 'optimal'
        ? `Optimal fuel dispatch (${fuelKg.toLocaleString()} kg) with full crew & METAR briefing.`
        : `Safe dispatch, though aircraft carried extra fuel weight (${fuelKg.toLocaleString()} kg).`;
    onComplete({ briefingScore: total, fuelLoadedKg: fuelKg, note });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="stage-banner">
        <div>
          <span className="badge badge-cyan" style={{ marginBottom: 6 }}>STAGE 1 OF 6 • FLIGHT DISPATCH OFFICE</span>
          <h2>Pre-Flight Briefing, Weather METAR & Fuel Planning</h2>
          <p>
            Before passengers ever board, pilots decode airport weather, calculate fuel & weight balance, and brief the cabin crew.
          </p>
        </div>
        <div className="stat-tile" style={{ minWidth: 165 }}>
          <div className="label">ASSIGNED AIRCRAFT</div>
          <div className="val" style={{ fontSize: '0.92rem', color: 'var(--cyan)' }}>{route.aircraft}</div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
            Gate {route.origin.gate} • RWY {route.origin.runway}
          </div>
        </div>
      </div>

      {/* Flight & Aircraft Technical Dossier */}
      <div className="panel">
        <div className="panel-header">
          <h3 className="panel-title">
            <Plane size={18} color="var(--amber)" />
            Flight &amp; Aircraft Technical Dossier — {aircraftSpec.name}
          </h3>
          <button className="icon-btn active" onClick={() => onOpenFleet(route.aircraft)}>
            <Info size={14} /> Compare All Boeing &amp; Airbus Models
          </button>
        </div>

        <div className="stat-row">
          <div className="stat-tile">
            <div className="label">MODEL &amp; MAKER</div>
            <div className="val" style={{ fontSize: '0.88rem', color: aircraftSpec.manufacturer === 'Airbus' ? 'var(--cyan)' : 'var(--emerald)' }}>
              {aircraftSpec.name}
            </div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{aircraftSpec.category}</div>
          </div>
          <div className="stat-tile">
            <div className="label">SEAT CAPACITY</div>
            <div className="val" style={{ fontSize: '0.88rem' }}>
              {route.paxCount} / {aircraftSpec.maxSeats} max
            </div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
              Layout {aircraftSpec.seatLayout} • {aircraftSpec.typicalSeats}
            </div>
          </div>
          <div className="stat-tile">
            <div className="label">ENGINES &amp; SPEED</div>
            <div className="val" style={{ fontSize: '0.84rem', color: 'var(--cyan)' }}>
              {aircraftSpec.cruiseSpeedMach} ({aircraftSpec.cruiseSpeedKts} kt)
            </div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{aircraftSpec.engines}</div>
          </div>
          <div className="stat-tile">
            <div className="label">RANGE &amp; DIMENSIONS</div>
            <div className="val" style={{ fontSize: '0.86rem' }}>
              {aircraftSpec.maxRangeNm.toLocaleString()} NM
            </div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
              Span {aircraftSpec.wingspanM}m • Len {aircraftSpec.lengthM}m
            </div>
          </div>
          <div className="stat-tile">
            <div className="label">FLIGHT &amp; CREW</div>
            <div className="val" style={{ fontSize: '0.86rem', color: 'var(--amber)' }}>
              {route.origin.icao} → {route.destination.icao}
            </div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
              {aircraftSpec.cockpitCrew} • {aircraftSpec.cabinCrew}
            </div>
          </div>
          <div className="stat-tile">
            <div className="label">COCKPIT CONTROL</div>
            <div className="val" style={{ fontSize: '0.8rem', color: 'var(--emerald)' }}>
              {aircraftSpec.cockpitControl}
            </div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
              MTOW {(aircraftSpec.mtowKg / 1000).toFixed(1)} tonnes
            </div>
          </div>
        </div>
      </div>

      {/* Section 1: METAR Weather Decoder */}
      <div className="panel">
        <div className="panel-header">
          <h3 className="panel-title">
            <CloudSun size={18} color="var(--cyan)" />
            1. Decode Airport METAR Weather Report
          </h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className={`badge ${weatherDone ? 'badge-emerald' : 'badge-amber'}`}>
              {reviewedTokens.length}/{route.metarTokens.length} DECODED
            </span>
            {reviewedTokens.length < route.metarTokens.length && (
              <button className="icon-btn" onClick={handleDecodeAll}>Decode All</button>
            )}
          </div>
        </div>

        <p style={{ margin: '0 0 10px', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
          Tap at least 3 aviation weather codes below to inspect wind, visibility, clouds, and barometric pressure:
        </p>

        <div className="metar-strip">
          {route.metarTokens.map((tok, i) => {
            const isSelected = i === selectedTokenIdx;
            const isReviewed = reviewedTokens.includes(i);
            return (
              <button
                key={tok.code}
                className={`metar-pill ${isSelected ? 'selected' : ''} ${isReviewed ? 'reviewed' : ''}`}
                onClick={() => handleTokenClick(i)}
              >
                {tok.code}
              </button>
            );
          })}
        </div>

        {activeToken && (
          <div className="instructor-bar" style={{ marginTop: 10 }}>
            <Info size={18} color="var(--cyan)" style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong className="mono" style={{ color: 'var(--cyan)' }}>{activeToken.code}</strong>{' '}
              <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>— {activeToken.label}:</span>{' '}
              <span style={{ color: 'var(--text-secondary)' }}>{activeToken.meaning}</span>
            </div>
          </div>
        )}
      </div>

      <div className="grid-2 grid-2-equal">
        {/* Section 2: Fuel & Load Planning */}
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">
              <Fuel size={18} color="var(--amber)" />
              2. Fuel & Center of Gravity (CG)
            </h3>
            <span
              className={`badge ${
                fuelStatus === 'optimal'
                  ? 'badge-emerald'
                  : fuelStatus === 'low'
                  ? 'badge-rose'
                  : 'badge-amber'
              }`}
            >
              {fuelStatus === 'optimal' ? 'OPTIMAL LOAD' : fuelStatus === 'low' ? 'BELOW LEGAL MIN' : 'OVERWEIGHT / HEAVY'}
            </span>
          </div>

          <div className="stat-row" style={{ marginBottom: 12 }}>
            <div className="stat-tile">
              <div className="label">LEGAL MIN FUEL</div>
              <div className="val">{route.minFuelKg.toLocaleString()} kg</div>
            </div>
            <div className="stat-tile">
              <div className="label">RECOMMENDED</div>
              <div className="val" style={{ color: 'var(--emerald)' }}>{route.recommendedFuelKg.toLocaleString()} kg</div>
            </div>
            <div className="stat-tile">
              <div className="label">YOUR DISPATCH</div>
              <div className="val" style={{ color: fuelStatus === 'low' ? 'var(--rose)' : 'var(--cyan)' }}>
                {fuelKg.toLocaleString()} kg
              </div>
            </div>
          </div>

          <div style={{ margin: '12px 0' }}>
            <div className="control-label" style={{ marginBottom: 8 }}>
              <span>ADJUST FUEL TRUCK LOAD</span>
              <span className="mono">{Math.round((fuelKg / route.maxFuelKg) * 100)}% TANK</span>
            </div>
            <input
              type="range"
              className="cockpit-slider"
              min={Math.floor((route.minFuelKg * 0.75) / 100) * 100}
              max={route.maxFuelKg}
              step={100}
              value={fuelKg}
              onChange={(e) => setFuelKg(Number(e.target.value))}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 6 }}>
              <span>Unsafe Low</span>
              <span style={{ color: 'var(--emerald)' }}>Sweet Spot (Trip + Alternate + 45m Reserve)</span>
              <span>Heavy Burn</span>
            </div>
          </div>

          <div className={`instructor-bar ${fuelStatus === 'low' ? 'danger' : fuelStatus === 'heavy' ? 'warn' : 'good'}`}>
            {fuelStatus === 'low' ? (
              <>
                <AlertTriangle size={18} color="var(--rose)" style={{ flexShrink: 0 }} />
                <div>
                  <strong>Dispatch Blocked:</strong> Aviation law requires Trip + Alternate + Final Reserve fuel (at least{' '}
                  <span className="mono">{route.minFuelKg.toLocaleString()} kg</span>). Slide up to load more fuel!
                </div>
              </>
            ) : fuelStatus === 'heavy' ? (
              <>
                <AlertTriangle size={18} color="var(--amber)" style={{ flexShrink: 0 }} />
                <div>
                  <strong>Legal, but Heavy:</strong> Carrying excess fuel increases aircraft weight and burns extra fuel during climb. Aim near{' '}
                  <span className="mono">{route.recommendedFuelKg.toLocaleString()} kg</span>.
                </div>
              </>
            ) : (
              <>
                <CheckCircle2 size={18} color="var(--emerald)" style={{ flexShrink: 0 }} />
                <div>
                  <strong>Perfect Dispatch!</strong> Enough fuel for weather holding & diversion while keeping Center of Gravity balanced.
                </div>
              </>
            )}
          </div>
        </div>

        {/* Section 3: Cabin & Flight Crew Briefing */}
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">
              <Users size={18} color="var(--emerald)" />
              3. Cabin & Cockpit Crew Briefing
            </h3>
            <span className={`badge ${briefingDone ? 'badge-emerald' : 'badge-cyan'}`}>
              {briefedIds.length}/{crewItems.length} BRIEFED
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            {crewItems.map((item) => {
              const done = briefedIds.includes(item.id);
              return (
                <button
                  key={item.id}
                  onClick={() => handleBriefItem(item)}
                  style={{
                    textAlign: 'left',
                    padding: '11px 12px',
                    borderRadius: 12,
                    border: `1px solid ${done ? 'rgba(52,211,153,0.45)' : 'var(--border-subtle)'}`,
                    background: done ? 'rgba(16,185,129,0.1)' : 'var(--bg-card)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span style={{ fontWeight: 700, fontSize: '0.88rem' }}>{item.topic}</span>
                    <span className={`badge ${done ? 'badge-emerald' : 'badge-cyan'}`}>
                      {done ? 'BRIEFED ✓' : 'TAP TO BRIEF'}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 4 }}>
                    <strong>Captain:</strong> "{item.captainLine}"
                  </div>
                  {done && (
                    <div style={{ fontSize: '0.78rem', color: 'var(--emerald)', marginTop: 5 }}>
                      <strong>{item.speaker}:</strong> "{item.crewReply}"
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button className="btn btn-primary btn-full" style={{ maxWidth: 420 }} disabled={!canProceed} onClick={handleSubmit}>
          {canProceed
            ? 'Sign Flight Release → Terminal & PAX Ops'
            : 'Complete METAR (3+), Legal Fuel & All 4 Briefings to Continue'}
          <ChevronRight size={18} />
        </button>
      </div>
    </div>
  );
};
