import React from 'react';
import { Award, CheckCircle2, Home, RotateCcw, Sparkles } from 'lucide-react';
import type { FlightMetrics, FlightRoute, PilotProfile } from '../types/flight';
import { getPilotRank } from '../data/routes';

interface DebriefStageProps {
  route: FlightRoute;
  metrics: FlightMetrics;
  xpEarned: number;
  profile: PilotProfile;
  onReplay: () => void;
  onReturnHangar: () => void;
}

export const DebriefStage: React.FC<DebriefStageProps> = ({
  route,
  metrics,
  xpEarned,
  profile,
  onReplay,
  onReturnHangar,
}) => {
  const overall = Math.round(
    (metrics.briefingScore +
      metrics.terminalScore +
      metrics.atcScore +
      metrics.takeoffScore +
      metrics.cruiseScore +
      metrics.landingScore) /
      6
  );

  const grade: 'S' | 'A' | 'B' | 'C' | 'D' =
    overall >= 93 ? 'S' : overall >= 85 ? 'A' : overall >= 75 ? 'B' : overall >= 65 ? 'C' : 'D';

  const tdVerdict =
    metrics.touchdownFpm <= 180
      ? 'BUTTER SMOOTH!'
      : metrics.touchdownFpm <= 300
      ? 'SMOOTH LANDING'
      : metrics.touchdownFpm <= 440
      ? 'FIRM TOUCHDOWN'
      : 'HARD LANDING';

  const rankInfo = getPilotRank(profile.xp);

  const stageBreakdown = [
    { label: '1. Dispatch & Crew Briefing', score: metrics.briefingScore },
    { label: '2. PAX Check-In, Security & Boarding', score: metrics.terminalScore },
    { label: '3. Preflight, ATC Readback & Taxi', score: metrics.atcScore },
    { label: '4. Runway Takeoff & Climb', score: metrics.takeoffScore },
    { label: '5. Cruise Navigation & Comfort', score: metrics.cruiseScore },
    { label: '6. ILS Approach & Touchdown', score: metrics.landingScore },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Top Flight Complete Banner */}
      <div
        className="panel"
        style={{
          background:
            'linear-gradient(135deg, rgba(16, 185, 129, 0.16) 0%, rgba(12, 21, 39, 0.96) 60%, rgba(56, 189, 248, 0.14) 100%)',
          borderColor: 'rgba(52, 211, 153, 0.45)',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14 }}>
          <div>
            <span className="badge badge-emerald" style={{ marginBottom: 6 }}>
              <Sparkles size={13} /> FLIGHT COMPLETE • PARKED AT GATE {route.destination.gate}
            </span>
            <h2 className="display" style={{ margin: 0, fontSize: '1.5rem' }}>
              {route.flightNumber}: {route.origin.city} ({route.origin.iata}) → {route.destination.city} ({route.destination.iata})
            </h2>
            <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
              Engines shut down, jetbridge connected, and all {route.paxCount} passengers safely disembarking!
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div
              style={{
                width: 72,
                height: 72,
                borderRadius: 18,
                background: 'linear-gradient(135deg, #10b981, #38bdf8)',
                color: '#03131d',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: 'var(--font-display)',
                boxShadow: '0 0 28px rgba(52, 211, 153, 0.35)',
              }}
            >
              <span style={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.06em' }}>RANK</span>
              <span style={{ fontSize: '2.1rem', fontWeight: 800, lineHeight: 1 }}>{grade}</span>
            </div>
            <div>
              <div className="mono" style={{ fontSize: '1.45rem', fontWeight: 700, color: 'var(--emerald)' }}>
                {overall}%
              </div>
              <div className="badge badge-amber" style={{ marginTop: 4 }}>
                <Award size={12} /> +{xpEarned} XP EARNED
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Key Flight Metrics */}
      <div className="stat-row">
        <div className="stat-tile">
          <div className="label">TOUCHDOWN RATE</div>
          <div className="val" style={{ color: metrics.touchdownFpm <= 250 ? 'var(--emerald)' : 'var(--amber)' }}>
            -{metrics.touchdownFpm} fpm
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{tdVerdict}</div>
        </div>
        <div className="stat-tile">
          <div className="label">PAX COMFORT</div>
          <div className="val" style={{ color: 'var(--cyan)' }}>{metrics.paxComfort}%</div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{route.paxCount} PAX Arrived</div>
        </div>
        <div className="stat-tile">
          <div className="label">SECURITY X-RAY</div>
          <div className="val" style={{ color: 'var(--emerald)' }}>
            {metrics.securityCaught}/{metrics.securityTotal}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Accurate Screening</div>
        </div>
        <div className="stat-tile">
          <div className="label">FUEL RESERVE</div>
          <div className="val">{metrics.fuelRemainingPct}%</div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Loaded {metrics.fuelLoadedKg.toLocaleString()} kg</div>
        </div>
      </div>

      <div className="grid-2 grid-2-equal">
        {/* Stage-by-Stage Performance */}
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Stage-by-Stage Captain Evaluation</h3>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {stageBreakdown.map((item) => (
              <div key={item.label}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', marginBottom: 4 }}>
                  <span>{item.label}</span>
                  <strong className="mono" style={{ color: item.score >= 85 ? 'var(--emerald)' : 'var(--amber)' }}>
                    {item.score}%
                  </strong>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${item.score}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Highlights & Career Rank */}
        <div className="panel" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
          <div>
            <div className="panel-header">
              <h3 className="panel-title">Chief Pilot Flight Notes</h3>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {metrics.highlights.map((note, idx) => (
                <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                  <CheckCircle2 size={16} color="var(--emerald)" style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>{note}</span>
                </div>
              ))}
            </div>
          </div>

          <div
            style={{
              padding: 12,
              borderRadius: 12,
              background: 'var(--bg-card)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: 6 }}>
              <span>
                Career Rank: <strong style={{ color: 'var(--amber)' }}>{rankInfo.current.title}</strong>
              </span>
              <span className="mono">{profile.xp} XP</span>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${rankInfo.progressPct}%` }} />
            </div>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'flex-end' }}>
        <button className="btn btn-ghost" onClick={onReplay}>
          <RotateCcw size={17} /> Replay {route.flightNumber}
        </button>
        <button className="btn btn-primary" onClick={onReturnHangar}>
          <Home size={17} /> Choose Next Route in Hangar
        </button>
      </div>
    </div>
  );
};
