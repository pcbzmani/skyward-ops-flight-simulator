export type StageId =
  | 'hangar'
  | 'briefing'
  | 'terminal'
  | 'atc'
  | 'takeoff'
  | 'cruise'
  | 'landing'
  | 'debrief';

export type WeatherCondition = 'clear' | 'sunset' | 'monsoon' | 'night';

export interface MetarToken {
  code: string;
  label: string;
  meaning: string;
}

export interface AirportInfo {
  iata: string;
  icao: string;
  city: string;
  airportName: string;
  runway: string;
  elevationFt: number;
  gate: string;
}

export interface FlightRoute {
  id: string;
  callsign: string;
  flightNumber: string;
  title: string;
  aircraft: string;
  origin: AirportInfo;
  destination: AirportInfo;
  distanceNm: number;
  cruiseAltFt: number;
  cruiseSpeedKts: number;
  flightTimeLabel: string;
  weather: WeatherCondition;
  weatherLabel: string;
  difficulty: 'Cadet' | 'First Officer' | 'Captain' | 'Ace';
  windDir: number;
  windKts: number;
  crosswindKts: number;
  visibilityKm: number;
  qnhHpa: number;
  tempC: number;
  metarRaw: string;
  metarTokens: MetarToken[];
  paxCount: number;
  maxPax: number;
  minFuelKg: number;
  recommendedFuelKg: number;
  maxFuelKg: number;
  squawk: string;
  groundFreq: string;
  towerFreq: string;
  centerFreq: string;
  approachFreq: string;
  v1Kts: number;
  vrKts: number;
  vrefKts: number;
  description: string;
  xpReward: number;
}

export interface FlightMetrics {
  briefingScore: number;
  terminalScore: number;
  atcScore: number;
  takeoffScore: number;
  cruiseScore: number;
  landingScore: number;
  touchdownFpm: number;
  fuelLoadedKg: number;
  fuelRemainingPct: number;
  paxComfort: number;
  atcErrors: number;
  securityCaught: number;
  securityTotal: number;
  highlights: string[];
}

export interface FlightLogEntry {
  id: string;
  dateIso: string;
  routeId: string;
  flightNumber: string;
  origin: string;
  destination: string;
  grade: 'S' | 'A' | 'B' | 'C' | 'D';
  overallScore: number;
  touchdownFpm: number;
  xpEarned: number;
}

export interface PilotProfile {
  xp: number;
  flightsCompleted: number;
  completedRouteIds: string[];
  logbook: FlightLogEntry[];
}

export interface PilotRank {
  title: string;
  badge: string;
  minXp: number;
  stripes: number;
}
