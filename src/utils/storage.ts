import type { FlightLogEntry, PilotProfile } from '../types/flight';

const STORAGE_KEY = 'skyward_ops_profile_v1';

const DEFAULT_PROFILE: PilotProfile = {
  xp: 0,
  flightsCompleted: 0,
  completedRouteIds: [],
  logbook: [],
};

export function loadPilotProfile(): PilotProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PROFILE;
    const parsed = JSON.parse(raw) as Partial<PilotProfile>;
    return {
      xp: typeof parsed.xp === 'number' ? parsed.xp : 0,
      flightsCompleted: typeof parsed.flightsCompleted === 'number' ? parsed.flightsCompleted : 0,
      completedRouteIds: Array.isArray(parsed.completedRouteIds) ? parsed.completedRouteIds : [],
      logbook: Array.isArray(parsed.logbook) ? parsed.logbook : [],
    };
  } catch {
    return DEFAULT_PROFILE;
  }
}

export function saveFlightResult(entry: FlightLogEntry): PilotProfile {
  const prev = loadPilotProfile();
  const completedRouteIds = prev.completedRouteIds.includes(entry.routeId)
    ? prev.completedRouteIds
    : [...prev.completedRouteIds, entry.routeId];

  const next: PilotProfile = {
    xp: prev.xp + entry.xpEarned,
    flightsCompleted: prev.flightsCompleted + 1,
    completedRouteIds,
    logbook: [entry, ...prev.logbook].slice(0, 20),
  };

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota issues
  }
  return next;
}
