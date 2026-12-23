import React from 'react';
import {
  PlaneTakeoff,
  Award,
  BookOpen,
  CloudSun,
  CloudLightning,
  Sunset,
  MoonStar,
  CheckCircle2,
  Clock,
  Navigation,
  Users,
  Plane,
  Info,
} from 'lucide-react';
import { FLIGHT_ROUTES, getPilotRank, MISSION_STAGES } from '../data/routes';
import { findAircraftByName } from '../data/aircraft';
import type { FlightRoute, PilotProfile, WeatherCondition } from '../types/flight';
import { soundEngine } from '../audio/soundEngine';

interface HangarStageProps {
  profile: PilotProfile;
  onSelectRoute: (route: FlightRoute) => void;
  onOpenGuide: () => void;
  onOpenFleet: (aircraftName?: string) => void;
}

function WeatherIcon({ weather }: { weather: WeatherCondition }) {
  switch (weather) {
    case 'sunset':
      return <Sunset size={18} color="#fb923c" />;
    case 'monsoon':
      return <CloudLightning size={18} color="#fbbf24" />;
    case 'night':
      return <MoonStar size={18} color="#818cf8" />;
    default:
      return <CloudSun size={18} color="#38bdf8" />;
  }
}

export const HangarStage: React.FC<HangarStageProps> = ({
  profile,
  onSelectRoute,
  onOpenGuide,
  onOpenFleet,
}) => {
  const rankInfo = getPilotRank(profile.xp);

  const handleStart = (route: FlightRoute) => {
    soundEngine.unlock();
    soundEngine.playChime();
    onSelectRoute(route);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Hero Pilot Command Banner */}
      <div
        className="panel"
        style={{
          background:
            'linear-gradient(135deg, rgba(14, 165, 233, 0.16) 0%, rgba(12, 21, 39, 0.96) 55%, rgba(16, 185, 129, 0.12) 100%)',
          borderColor: 'rgba(56, 189, 248, 0.35)',
        }}
      >
        <div className="grid-2">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="badge badge-cyan">3D WEBGL FULL-FLIGHT SIMULATOR</span>
              <span className="badge badge-emerald">MOBILE &amp; LAPTOP READY</span>
            </div>
            <h1 className="display" style={{ margin: 0, fontSize: 'clamp(1.45rem, 3.2vw, 2.05rem)', lineHeight: 1.15 }}>
              Command Every Step of a Real Commercial Flight
            </h1>
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
              Step into the Captain&apos;s seat and experience how aviation truly works — from METAR weather &amp; crew
              briefing, PAX check-in &amp; security X-ray, ATC radio clearances, to V1/VR takeoff, storm radar cruise, and
              ILS touchdown.
            </p>

            {/* 6-Stage Mini Flow */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
              {MISSION_STAGES.map((st) => (
                <span
                  key={st.id}
                  style={{
                    fontSize: '0.73rem',
                    fontFamily: 'var(--font-mono)',
                    padding: '4px 9px',
                    borderRadius: 8,
                    background: 'rgba(6, 11, 22, 0.72)',
                    border: '1px solid rgba(148, 163, 184, 0.2)',
                    color: '#cbd5e1',
                  }}
                >
                  {st.stepNum}. {st.shortLabel}
                </span>
              ))}
            </div>
          </div>

          {/* Pilot Career Card */}
          <div
            style={{
              background: 'rgba(6, 11, 22, 0.72)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 14,
              padding: 14,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    background: 'linear-gradient(135deg, #0f172a, #1e3a5f)',
                    border: '1px solid var(--amber)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 3,
                  }}
                  title="Pilot Epaulette Stripes"
                >
                  {Array.from({ length: rankInfo.current.stripes }).map((_, i) => (
                    <span
                      key={i}
                      style={{
                        width: 24,
                        height: 3.5,
                        borderRadius: 2,
                        background: '#fbbf24',
                      }}
                    />
                  ))}
                </div>
                <div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
                    CAPTAIN PROFILE
                  </div>
                  <div className="display" style={{ fontWeight: 700, fontSize: '1.05rem', color: 'var(--amber)' }}>
                    {rankInfo.current.title}
                  </div>
                </div>
              </div>
              <span className="badge badge-amber">
                <Award size={13} /> {profile.xp} XP
              </span>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', marginBottom: 5 }}>
                <span style={{ color: 'var(--text-secondary)' }}>
                  {rankInfo.next ? `Next Rank: ${rankInfo.next.title}` : 'Max Rank Achieved!'}
                </span>
                <span className="mono">{rankInfo.progressPct}%</span>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${rankInfo.progressPct}%` }} />
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                Flights: <strong className="mono" style={{ color: 'var(--text-primary)' }}>{profile.flightsCompleted}</strong> • Routes:{' '}
                <strong className="mono" style={{ color: 'var(--emerald)' }}>
                  {profile.completedRouteIds.length}/{FLIGHT_ROUTES.length}
                </strong>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button className="icon-btn" onClick={() => onOpenFleet()}>
                  <Plane size={14} color="var(--amber)" /> Boeing &amp; Airbus
                </button>
                <button className="icon-btn" onClick={onOpenGuide}>
                  <BookOpen size={14} /> Guide
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mission Selection Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <h2 className="display" style={{ margin: 0, fontSize: '1.15rem' }}>
          Select a Flight Mission to Dispatch
        </h2>
        <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
          All 4 routes unlocked — start with <strong>Coastal Morning Hop</strong> if it&apos;s your first flight!
        </span>
      </div>

      {/* 4 Flight Route Cards */}
      <div className="grid-2 grid-2-equal">
        {FLIGHT_ROUTES.map((r) => {
          const flown = profile.completedRouteIds.includes(r.id);
          const spec = findAircraftByName(r.aircraft);
          const diffBadge =
            r.difficulty === 'Cadet'
              ? 'badge-emerald'
              : r.difficulty === 'First Officer'
              ? 'badge-cyan'
              : r.difficulty === 'Captain'
              ? 'badge-amber'
              : 'badge-rose';

          return (
            <div
              key={r.id}
              className="panel"
              style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 12,
                borderColor: flown ? 'rgba(52, 211, 153, 0.35)' : 'var(--border-subtle)',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="mono" style={{ fontWeight: 700, color: 'var(--cyan)', fontSize: '0.92rem' }}>
                      {r.flightNumber}
                    </span>
                    <span className={`badge ${diffBadge}`}>{r.difficulty.toUpperCase()}</span>
                  </div>
                  {flown ? (
                    <span className="badge badge-emerald">
                      <CheckCircle2 size={12} /> COMPLETED
                    </span>
                  ) : (
                    <span className="badge badge-amber">+{r.xpReward} XP</span>
                  )}
                </div>

                {/* Origin -> Destination Display */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 12px',
                    borderRadius: 12,
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div>
                    <div className="mono" style={{ fontSize: '1.3rem', fontWeight: 700 }}>{r.origin.iata}</div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>{r.origin.city}</div>
                  </div>
                  <div style={{ textAlign: 'center', flex: 1, padding: '0 10px' }}>
                    <div style={{ fontSize: '0.72rem', color: 'var(--cyan)', fontFamily: 'var(--font-mono)' }}>
                      {r.aircraft}
                    </div>
                    <div style={{ borderTop: '1px dashed rgba(148,163,184,0.35)', margin: '4px 0' }} />
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                      {r.distanceNm} NM • FL{Math.round(r.cruiseAltFt / 100)}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="mono" style={{ fontSize: '1.3rem', fontWeight: 700 }}>{r.destination.iata}</div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>{r.destination.city}</div>
                  </div>
                </div>

                <div>
                  <div className="display" style={{ fontWeight: 700, fontSize: '1.02rem', marginBottom: 3 }}>
                    {r.title}
                  </div>
                  <p style={{ margin: 0, fontSize: '0.83rem', color: 'var(--text-secondary)' }}>{r.description}</p>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <WeatherIcon weather={r.weather} /> {r.weatherLabel}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Clock size={14} /> {r.flightTimeLabel}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Users size={14} /> {r.paxCount}/{spec.maxSeats} seats
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Navigation size={14} /> Wind {r.windKts}kt
                  </span>
                </div>

                {/* Aircraft Quick Specs Strip */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 8,
                    padding: '8px 10px',
                    borderRadius: 10,
                    background: 'rgba(6, 11, 22, 0.72)',
                    border: '1px solid rgba(148, 163, 184, 0.14)',
                    fontSize: '0.74rem',
                  }}
                >
                  <div className="mono" style={{ color: 'var(--text-secondary)' }}>
                    <strong style={{ color: spec.manufacturer === 'Airbus' ? 'var(--cyan)' : 'var(--emerald)' }}>
                      {spec.manufacturer}
                    </strong>{' '}
                    • Layout {spec.seatLayout.split(' ')[0]} • Range {spec.maxRangeNm.toLocaleString()} NM • {spec.cruiseSpeedMach}
                  </div>
                  <button
                    className="icon-btn"
                    style={{ height: 28, padding: '0 8px', fontSize: '0.72rem' }}
                    onClick={() => onOpenFleet(r.aircraft)}
                  >
                    <Info size={12} color="var(--amber)" /> Specs
                  </button>
                </div>
              </div>

              <button className="btn btn-primary btn-full" onClick={() => handleStart(r)}>
                <PlaneTakeoff size={18} /> Dispatch Flight {r.flightNumber}
              </button>
            </div>
          );
        })}
      </div>

      {/* Recent Pilot Logbook */}
      {profile.logbook.length > 0 && (
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Recent Pilot Logbook</h3>
            <span className="badge badge-cyan">{profile.logbook.length} RECORDED</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {profile.logbook.slice(0, 5).map((entry) => (
              <div
                key={entry.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 8,
                  padding: '9px 12px',
                  borderRadius: 10,
                  background: 'var(--bg-card)',
                  fontSize: '0.84rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="badge badge-emerald">GRADE {entry.grade}</span>
                  <strong className="mono">{entry.flightNumber}</strong>
                  <span>
                    {entry.origin} → {entry.destination}
                  </span>
                </div>
                <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  Score {entry.overallScore}% • TD -{entry.touchdownFpm} fpm • +{entry.xpEarned} XP
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
