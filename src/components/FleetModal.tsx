import React, { useMemo, useState } from 'react';
import {
  Plane,
  X,
  Users,
  Gauge,
  Compass,
  Ruler,
  Fuel,
  Cpu,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';
import { AIRCRAFT_FLEET, type AircraftSpec } from '../data/aircraft';
import { Aircraft3DPreview } from './Aircraft3DPreview';
import { soundEngine } from '../audio/soundEngine';

interface FleetModalProps {
  initialAircraftId?: string;
  activeMissionAircraftName?: string;
  onClose: () => void;
}

function CabinCrossSection({ spec }: { spec: AircraftSpec }) {
  // Parse main deck layout (e.g. "3-3", "3-3-3", "3-4-3 (Main) / 2-4-2 (Upper)")
  const mainLayoutStr = spec.seatLayout.split(' ')[0];
  const groups = mainLayoutStr.split('-').map((n) => Math.max(1, Number(n) || 3));

  return (
    <div
      style={{
        padding: 12,
        borderRadius: 12,
        background: '#070e1c',
        border: '1px solid rgba(56, 189, 248, 0.25)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 8,
      }}
    >
      <div className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', letterSpacing: '0.05em' }}>
        CABIN CROSS-SECTION • {spec.seatLayout.toUpperCase()}
      </div>

      {/* Stylized Fuselage Cross-Section Row */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '10px 16px',
          borderRadius: 999,
          border: '2px solid rgba(56, 189, 248, 0.45)',
          background: 'rgba(17, 29, 52, 0.85)',
        }}
      >
        {groups.map((seatCount, gIdx) => (
          <React.Fragment key={gIdx}>
            <div style={{ display: 'flex', gap: 4 }}>
              {Array.from({ length: seatCount }).map((_, sIdx) => (
                <span
                  key={sIdx}
                  title="Passenger Seat"
                  style={{
                    width: 14,
                    height: 18,
                    borderRadius: '4px 4px 2px 2px',
                    background:
                      spec.manufacturer === 'Airbus'
                        ? 'linear-gradient(180deg, #38bdf8, #0284c7)'
                        : 'linear-gradient(180deg, #34d399, #059669)',
                    border: '1px solid rgba(255,255,255,0.25)',
                  }}
                />
              ))}
            </div>
            {gIdx < groups.length - 1 && (
              <span
                className="mono"
                style={{
                  fontSize: '0.62rem',
                  color: 'var(--amber)',
                  writingMode: 'vertical-rl',
                  letterSpacing: '0.06em',
                }}
              >
                AISLE
              </span>
            )}
          </React.Fragment>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center', fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
        <span>{spec.aisles === 1 ? 'Single Aisle (Narrowbody)' : 'Twin Aisle (Widebody)'}</span>
        <span>•</span>
        <span>{spec.decks === 2 ? '2 Passenger Decks (Double-Deck)' : '1 Main Passenger Deck'}</span>
        <span>•</span>
        <span>{spec.engineCount} Jet Engines</span>
      </div>
    </div>
  );
}

export const FleetModal: React.FC<FleetModalProps> = ({
  initialAircraftId,
  activeMissionAircraftName,
  onClose,
}) => {
  const [filter, setFilter] = useState<'All' | 'Airbus' | 'Boeing'>('All');
  const [selectedId, setSelectedId] = useState<string>(initialAircraftId ?? AIRCRAFT_FLEET[0].id);

  const filteredList = useMemo(
    () => (filter === 'All' ? AIRCRAFT_FLEET : AIRCRAFT_FLEET.filter((a) => a.manufacturer === filter)),
    [filter]
  );

  const selected =
    filteredList.find((a) => a.id === selectedId) ??
    AIRCRAFT_FLEET.find((a) => a.id === selectedId) ??
    filteredList[0];

  const handleFilter = (next: 'All' | 'Airbus' | 'Boeing') => {
    soundEngine.playClick();
    setFilter(next);
    const list = next === 'All' ? AIRCRAFT_FLEET : AIRCRAFT_FLEET.filter((a) => a.manufacturer === next);
    if (!list.some((a) => a.id === selectedId) && list[0]) {
      setSelectedId(list[0].id);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 840 }} onClick={(e) => e.stopPropagation()}>
        <div className="panel-header" style={{ marginBottom: 12 }}>
          <h2 className="panel-title" style={{ fontSize: '1.15rem' }}>
            <Plane size={20} color="var(--cyan)" />
            Commercial Aircraft Fleet &amp; Technical Specs
          </h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close aircraft fleet specs">
            <X size={16} /> Close
          </button>
        </div>

        {/* Manufacturer Filter + Aircraft Selector */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 12 }}>
          <div style={{ display: 'flex', gap: 6 }}>
            {(['All', 'Airbus', 'Boeing'] as const).map((m) => (
              <button
                key={m}
                className={`icon-btn ${filter === m ? 'active' : ''}`}
                onClick={() => handleFilter(m)}
              >
                {m === 'All' ? `All Jets (${AIRCRAFT_FLEET.length})` : `${m} (4)`}
              </button>
            ))}
          </div>
          {activeMissionAircraftName && (
            <span className="badge badge-emerald">CURRENT FLIGHT: {activeMissionAircraftName}</span>
          )}
        </div>

        {/* Aircraft Selector Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(165px, 1fr))',
            gap: 8,
            marginBottom: 14,
          }}
        >
          {filteredList.map((plane) => {
            const active = plane.id === selected.id;
            const isCurrentMission =
              activeMissionAircraftName &&
              plane.name.toLowerCase() === activeMissionAircraftName.toLowerCase();
            return (
              <button
                key={plane.id}
                onClick={() => {
                  soundEngine.playClick();
                  setSelectedId(plane.id);
                }}
                style={{
                  textAlign: 'left',
                  padding: '9px 11px',
                  borderRadius: 11,
                  border: `1px solid ${active ? 'var(--cyan)' : 'var(--border-subtle)'}`,
                  background: active ? 'rgba(56, 189, 248, 0.14)' : 'var(--bg-card)',
                  color: 'var(--text-primary)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <span
                    className="mono"
                    style={{
                      fontSize: '0.66rem',
                      fontWeight: 700,
                      color: plane.manufacturer === 'Airbus' ? 'var(--cyan)' : 'var(--emerald)',
                    }}
                  >
                    {plane.manufacturer.toUpperCase()}
                  </span>
                  <span className="mono" style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>
                    {plane.maxSeats} MAX
                  </span>
                </div>
                <div style={{ fontWeight: 700, fontSize: '0.84rem', marginTop: 2 }}>
                  {plane.name.replace(/^(Airbus|Boeing)\s+/, '')}
                </div>
                {isCurrentMission && (
                  <div style={{ fontSize: '0.66rem', color: 'var(--amber)', marginTop: 2, fontWeight: 700 }}>
                    ★ YOUR AIRCRAFT
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Selected Aircraft Detailed Dossier */}
        <div
          style={{
            padding: 15,
            borderRadius: 14,
            background: 'var(--bg-card)',
            border: '1px solid rgba(56, 189, 248, 0.32)',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          {/* Header */}
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
            <div>
              <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 5 }}>
                <span className={`badge ${selected.manufacturer === 'Airbus' ? 'badge-cyan' : 'badge-emerald'}`}>
                  {selected.manufacturer.toUpperCase()}
                </span>
                <span className="badge badge-amber">{selected.category.toUpperCase()}</span>
                <span className="badge badge-cyan">FIRST FLIGHT {selected.firstFlightYear}</span>
              </div>
              <h3 className="display" style={{ margin: 0, fontSize: '1.35rem' }}>{selected.name}</h3>
              <p style={{ margin: '4px 0 0', fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                {selected.tagline}
              </p>
            </div>
            <div className="stat-tile" style={{ minWidth: 155, background: '#070e1c' }}>
              <div className="label">SEAT CAPACITY</div>
              <div className="val" style={{ color: 'var(--emerald)' }}>{selected.typicalSeats}</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                Max Certified: <strong className="mono">{selected.maxSeats} PAX</strong>
              </div>
            </div>
          </div>

          {/* Interactive 3D Hangar Model Viewer */}
          <Aircraft3DPreview spec={selected} />

          {/* Visual Cabin Cross Section */}
          <CabinCrossSection spec={selected} />

          {/* Visual Fleet Comparison Bars */}
          <div className="grid-2 grid-2-equal">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', marginBottom: 3 }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Max Passenger Capacity</span>
                  <strong className="mono">{selected.maxSeats} seats</strong>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${Math.round((selected.maxSeats / 853) * 100)}%` }} />
                </div>
              </div>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', marginBottom: 3 }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Nonstop Max Range</span>
                  <strong className="mono">{selected.maxRangeNm.toLocaleString()} NM ({selected.maxRangeKm.toLocaleString()} km)</strong>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${Math.round((selected.maxRangeNm / 8100) * 100)}%` }} />
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', marginBottom: 3 }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Wingspan</span>
                  <strong className="mono">{selected.wingspanM} m ({Math.round(selected.wingspanM * 3.281)} ft)</strong>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${Math.round((selected.wingspanM / 80) * 100)}%` }} />
                </div>
              </div>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', marginBottom: 3 }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Typical Cruise Speed</span>
                  <strong className="mono">{selected.cruiseSpeedMach} ({selected.cruiseSpeedKts} kts)</strong>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${Math.round((selected.cruiseSpeedKts / 510) * 100)}%` }} />
                </div>
              </div>
            </div>
          </div>

          {/* Complete Technical Specs Grid */}
          <div className="stat-row">
            <div className="stat-tile" style={{ background: '#091224' }}>
              <div className="label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <Users size={12} /> CREW COMPLEMENT
              </div>
              <div className="val" style={{ fontSize: '0.86rem' }}>{selected.cockpitCrew}</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{selected.cabinCrew}</div>
            </div>

            <div className="stat-tile" style={{ background: '#091224' }}>
              <div className="label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <Gauge size={12} /> POWERPLANT
              </div>
              <div className="val" style={{ fontSize: '0.84rem', color: 'var(--cyan)' }}>{selected.engines}</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                {selected.thrustPerEngineKn} kN thrust per engine
              </div>
            </div>

            <div className="stat-tile" style={{ background: '#091224' }}>
              <div className="label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <Ruler size={12} /> DIMENSIONS
              </div>
              <div className="val" style={{ fontSize: '0.86rem' }}>
                L {selected.lengthM}m • W {selected.wingspanM}m
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                Tail Height {selected.heightM} m • RWY {selected.takeoffRunwayM} m
              </div>
            </div>

            <div className="stat-tile" style={{ background: '#091224' }}>
              <div className="label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <Fuel size={12} /> WEIGHT &amp; FUEL
              </div>
              <div className="val" style={{ fontSize: '0.86rem', color: 'var(--amber)' }}>
                MTOW {(selected.mtowKg / 1000).toFixed(1)} t
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                Tank: {selected.fuelCapacityL.toLocaleString()} L
              </div>
            </div>

            <div className="stat-tile" style={{ background: '#091224' }}>
              <div className="label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <Compass size={12} /> MAX ALTITUDE
              </div>
              <div className="val" style={{ fontSize: '0.86rem' }}>
                {selected.ceilingFt.toLocaleString()} ft
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                FL{Math.round(selected.ceilingFt / 100)} Service Ceiling
              </div>
            </div>

            <div className="stat-tile" style={{ background: '#091224' }}>
              <div className="label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <Cpu size={12} /> FLIGHT DECK
              </div>
              <div className="val" style={{ fontSize: '0.82rem', color: 'var(--emerald)' }}>
                {selected.cockpitControl}
              </div>
            </div>
          </div>

          {/* Key Aviation Facts */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.82rem', fontWeight: 700, color: 'var(--cyan)' }}>
              <Sparkles size={14} /> KEY PILOT &amp; ENGINEERING FACTS
            </div>
            {selected.highlights.map((h, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: '0.83rem', color: 'var(--text-secondary)' }}>
                <CheckCircle2 size={15} color="var(--emerald)" style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{h}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Airbus vs Boeing Quick Cheat Sheet */}
        <div className="instructor-bar" style={{ marginTop: 12 }}>
          <Plane size={18} color="var(--cyan)" style={{ flexShrink: 0, marginTop: 2 }} />
          <div style={{ fontSize: '0.82rem' }}>
            <strong>Airbus vs. Boeing — Spot the Difference:</strong> Airbus jets (A320/A321/A350/A380) feature a{' '}
            <strong>sidestick + fold-out tray table</strong> and rounded nose, while Boeing jets (737/777/787/747) use a{' '}
            <strong>central control yoke</strong> and sharper pointed nose!
          </div>
        </div>
      </div>
    </div>
  );
};
