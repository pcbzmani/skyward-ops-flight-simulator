import { useState } from 'react';
import {
  Plane,
  Volume2,
  VolumeX,
  Mic,
  MicOff,
  BookOpen,
  Home,
  Check,
  Info,
} from 'lucide-react';
import type { FlightMetrics, FlightRoute, PilotProfile, StageId } from './types/flight';
import { MISSION_STAGES } from './data/routes';
import { loadPilotProfile, saveFlightResult } from './utils/storage';
import { soundEngine } from './audio/soundEngine';
import { HangarStage } from './stages/HangarStage';
import { BriefingStage } from './stages/BriefingStage';
import { TerminalStage } from './stages/TerminalStage';
import { AtcStage } from './stages/AtcStage';
import { TakeoffStage } from './stages/TakeoffStage';
import { CruiseStage } from './stages/CruiseStage';
import { LandingStage } from './stages/LandingStage';
import { DebriefStage } from './stages/DebriefStage';
import { GuideModal } from './components/GuideModal';
import { FleetModal } from './components/FleetModal';
import { findAircraftByName } from './data/aircraft';

const INITIAL_METRICS: FlightMetrics = {
  briefingScore: 100,
  terminalScore: 100,
  atcScore: 100,
  takeoffScore: 100,
  cruiseScore: 100,
  landingScore: 100,
  touchdownFpm: 160,
  fuelLoadedKg: 0,
  fuelRemainingPct: 35,
  paxComfort: 95,
  atcErrors: 0,
  securityCaught: 6,
  securityTotal: 6,
  highlights: [],
};

export function App() {
  const [profile, setProfile] = useState<PilotProfile>(() => loadPilotProfile());
  const [stage, setStage] = useState<StageId>('hangar');
  const [route, setRoute] = useState<FlightRoute | null>(null);
  const [metrics, setMetrics] = useState<FlightMetrics>(INITIAL_METRICS);
  const [lastXpEarned, setLastXpEarned] = useState(0);

  const [muted, setMuted] = useState(false);
  const [voiceOn, setVoiceOn] = useState(true);
  const [guideOpen, setGuideOpen] = useState(false);
  const [fleetOpen, setFleetOpen] = useState(false);
  const [fleetInitialId, setFleetInitialId] = useState<string | undefined>(undefined);

  const openFleet = (aircraftNameOrId?: string) => {
    soundEngine.playClick();
    if (aircraftNameOrId) {
      const matched = findAircraftByName(aircraftNameOrId);
      setFleetInitialId(matched.id);
    } else if (route) {
      setFleetInitialId(findAircraftByName(route.aircraft).id);
    } else {
      setFleetInitialId(undefined);
    }
    setFleetOpen(true);
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
  };

  const toggleVoice = () => {
    const next = !voiceOn;
    setVoiceOn(next);
    soundEngine.setVoiceEnabled(next);
  };

  const startMission = (selected: FlightRoute) => {
    setRoute(selected);
    setMetrics({ ...INITIAL_METRICS, fuelLoadedKg: selected.recommendedFuelKg, highlights: [] });
    setStage('briefing');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const exitToHangar = () => {
    soundEngine.stopEngine();
    soundEngine.playClick();
    setStage('hangar');
    setRoute(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const currentStageIndex = MISSION_STAGES.findIndex((s) => s.id === stage);

  return (
    <div className="app-shell">
      {/* Persistent Top Flight Deck Bar */}
      <header className="top-bar">
        <div className="brand-group">
          <div className="brand-logo" aria-hidden="true">
            <Plane size={19} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="brand-title">SKYWARD OPS</div>
            <div className="brand-sub">
              {route ? `${route.flightNumber} • ${route.origin.iata} → ${route.destination.iata}` : 'FULL FLIGHT PILOT SIM'}
            </div>
          </div>
        </div>

        <div className="top-actions">
          {stage !== 'hangar' && (
            <button className="icon-btn" onClick={exitToHangar} title="Return to Hangar">
              <Home size={15} />
              <span className="hide-xs">Hangar</span>
            </button>
          )}
          <button className="icon-btn" onClick={() => openFleet()} title="Boeing & Airbus Aircraft Specs">
            <Info size={15} color="var(--amber)" />
            <span>Fleet</span>
          </button>
          <button className="icon-btn active" onClick={() => setGuideOpen(true)} title="Learn Aviation Rules">
            <BookOpen size={15} />
            <span>Learn</span>
          </button>
          <button className="icon-btn" onClick={toggleVoice} title={voiceOn ? 'Mute Spoken ATC/GPWS' : 'Enable Spoken ATC/GPWS'}>
            {voiceOn ? <Mic size={15} color="var(--emerald)" /> : <MicOff size={15} color="var(--text-muted)" />}
          </button>
          <button className="icon-btn" onClick={toggleMute} title={muted ? 'Unmute Sound' : 'Mute Sound'}>
            {muted ? <VolumeX size={15} color="var(--rose)" /> : <Volume2 size={15} color="var(--cyan)" />}
          </button>
        </div>
      </header>

      {/* Active Flight Lifecycle Progress Strip */}
      {route && stage !== 'hangar' && (
        <nav className="stage-stepper" aria-label="Flight lifecycle stages">
          {MISSION_STAGES.map((st, idx) => {
            const isDone = stage === 'debrief' || (currentStageIndex >= 0 && idx < currentStageIndex);
            const isCurrent = st.id === stage;
            return (
              <div key={st.id} className={`step-pill ${isDone ? 'done' : isCurrent ? 'current' : ''}`}>
                {isDone ? <Check size={13} /> : <span className="mono">{st.stepNum}.</span>}
                <span>{st.shortLabel}</span>
              </div>
            );
          })}
        </nav>
      )}

      {/* Main Active Stage View */}
      <main className="main-container">
        {stage === 'hangar' && (
          <HangarStage
            profile={profile}
            onSelectRoute={startMission}
            onOpenGuide={() => setGuideOpen(true)}
            onOpenFleet={openFleet}
          />
        )}

        {stage === 'briefing' && route && (
          <BriefingStage
            route={route}
            onOpenFleet={openFleet}
            onComplete={({ briefingScore, fuelLoadedKg, note }) => {
              setMetrics((m) => ({
                ...m,
                briefingScore,
                fuelLoadedKg,
                highlights: [...m.highlights, note],
              }));
              setStage('terminal');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {stage === 'terminal' && route && (
          <TerminalStage
            route={route}
            onComplete={({ terminalScore, securityCaught, securityTotal, note }) => {
              setMetrics((m) => ({
                ...m,
                terminalScore,
                securityCaught,
                securityTotal,
                highlights: [...m.highlights, note],
              }));
              setStage('atc');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {stage === 'atc' && route && (
          <AtcStage
            route={route}
            onComplete={({ atcScore, atcErrors, note }) => {
              setMetrics((m) => ({
                ...m,
                atcScore,
                atcErrors,
                highlights: [...m.highlights, note],
              }));
              setStage('takeoff');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {stage === 'takeoff' && route && (
          <TakeoffStage
            route={route}
            onComplete={({ takeoffScore, note }) => {
              setMetrics((m) => ({
                ...m,
                takeoffScore,
                highlights: [...m.highlights, note],
              }));
              setStage('cruise');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {stage === 'cruise' && route && (
          <CruiseStage
            route={route}
            onComplete={({ cruiseScore, paxComfort, fuelRemainingPct, note }) => {
              setMetrics((m) => ({
                ...m,
                cruiseScore,
                paxComfort,
                fuelRemainingPct,
                highlights: [...m.highlights, note],
              }));
              setStage('landing');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {stage === 'landing' && route && (
          <LandingStage
            route={route}
            onComplete={({ landingScore, touchdownFpm, note }) => {
              const finalMetrics: FlightMetrics = {
                ...metrics,
                landingScore,
                touchdownFpm,
                highlights: [...metrics.highlights, note],
              };
              const overall = Math.round(
                (finalMetrics.briefingScore +
                  finalMetrics.terminalScore +
                  finalMetrics.atcScore +
                  finalMetrics.takeoffScore +
                  finalMetrics.cruiseScore +
                  finalMetrics.landingScore) /
                  6
              );
              const grade: 'S' | 'A' | 'B' | 'C' | 'D' =
                overall >= 93 ? 'S' : overall >= 85 ? 'A' : overall >= 75 ? 'B' : overall >= 65 ? 'C' : 'D';
              const xpEarned = Math.round(route.xpReward * (0.65 + (overall / 100) * 0.5));

              const updatedProfile = saveFlightResult({
                id: `${route.id}-${Date.now()}`,
                dateIso: new Date().toISOString(),
                routeId: route.id,
                flightNumber: route.flightNumber,
                origin: route.origin.iata,
                destination: route.destination.iata,
                grade,
                overallScore: overall,
                touchdownFpm,
                xpEarned,
              });

              setMetrics(finalMetrics);
              setLastXpEarned(xpEarned);
              setProfile(updatedProfile);
              setStage('debrief');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {stage === 'debrief' && route && (
          <DebriefStage
            route={route}
            metrics={metrics}
            xpEarned={lastXpEarned}
            profile={profile}
            onReplay={() => startMission(route)}
            onReturnHangar={exitToHangar}
          />
        )}
      </main>

      {guideOpen && <GuideModal currentStage={stage} onClose={() => setGuideOpen(false)} />}
      {fleetOpen && (
        <FleetModal
          initialAircraftId={fleetInitialId}
          activeMissionAircraftName={route?.aircraft}
          onClose={() => setFleetOpen(false)}
        />
      )}
    </div>
  );
}

export default App;
