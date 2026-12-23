import type { StageId } from '../types/flight';

export interface GuideTopic {
  id: string;
  stage: StageId | 'general';
  title: string;
  badge: string;
  summary: string;
  bullets: string[];
  pilotTip: string;
}

export const AVIATION_GUIDE: GuideTopic[] = [
  {
    id: 'briefing-metar',
    stage: 'briefing',
    title: 'Flight Dispatch, METAR & Crew Briefing',
    badge: 'STAGE 1',
    summary: 'Before stepping onto the aircraft, pilots meet with dispatchers and cabin crew to study weather, fuel reserves, and safety procedures.',
    bullets: [
      'METAR is a standardized hourly airport weather report read by pilots worldwide in UTC ("Zulu") time.',
      'Fuel math always includes Trip Fuel + Contingency + Alternate Airport + 30–45 min Final Reserve. Carrying too little is illegal; carrying way too much wastes fuel because heavy planes burn more!',
      'During the Cabin Crew Briefing, the Captain shares expected flight time, turbulence windows, emergency roles, and a silent cockpit security code.',
    ],
    pilotTip: 'Tap every code block in the METAR bar during Stage 1 to decode real pilot weather shorthand.',
  },
  {
    id: 'terminal-ops',
    stage: 'terminal',
    title: 'PAX Check-In, Security Screening & Boarding',
    badge: 'STAGE 2',
    summary: 'While pilots prepare the cockpit, ground operations orchestrate passenger check-in, baggage weight balancing, security X-ray screening, and boarding.',
    bullets: [
      'Check-in & Load Control calculate the aircraft Center of Gravity (CG) using passenger zones and cargo hold weights.',
      'Lithium-ion power banks are banned in checked luggage (cargo hold) because thermal runaway fires must be reachable by cabin crew with extinguishers.',
      'Before pushback, the Purser reports "All PAX boarded, doors closed" and the Captain commands "Cabin Crew, arm doors and cross-check" — connecting emergency evacuation slides.',
    ],
    pilotTip: 'During X-ray screening, flag sharp objects, >100 ml liquids, flammable aerosols, and lithium batteries — clear everyday safe electronics like laptops.',
  },
  {
    id: 'atc-clearance',
    stage: 'atc',
    title: 'Cockpit Preflight, ATC Clearances & Readbacks',
    badge: 'STAGE 3',
    summary: 'Air Traffic Control (ATC) coordinates every aircraft movement on the ground and in the sky using dedicated radio frequencies.',
    bullets: [
      'Clearance Delivery / Ground (e.g. 121.90 MHz) issues your IFR route, initial climb altitude, and 4-digit radar transponder Squawk code.',
      'Mandatory Readback: Pilots MUST repeat back runway assignments, altitudes, and squawk codes word-for-word so ATC verifies zero misunderstandings.',
      'Pushback & Engine Start: Airliners do not reverse out of gates using jet engines (risk of debris damage). A ground tug pushes the plane back while engines spool up to ~20% N1 idle.',
    ],
    pilotTip: 'Listen closely to the Runway, Altitude, and Squawk code in ATC transmissions — one wrong digit can trigger a readback correction!',
  },
  {
    id: 'takeoff-vspeeds',
    stage: 'takeoff',
    title: 'Takeoff Roll, V1 / VR & Initial Climb',
    badge: 'STAGE 4',
    summary: 'Takeoff is one of the highest-workload phases ("Sterile Cockpit" below 10,000 ft — no non-essential chatter).',
    bullets: [
      'Flaps (5°–10°) reshape the wing to generate extra lift at lower speeds so the plane leaves the ground safely.',
      'V1 (Decision Speed): Below V1 you can safely abort and stop on the runway; above V1 you MUST continue the takeoff.',
      'VR (Rotation Speed): Gently pull back to ~15° nose-up pitch. Too steep risks a tailstrike!',
      'Positive Rate, Gear Up: Once climbing steadily above 400 ft, retract landing gear to cut drag, then retract flaps above 1,500 ft.',
    ],
    pilotTip: 'Set Flaps TO first, get Tower clearance, push throttle to 95–100% TOGA, and smoothly pitch up right as airspeed hits VR.',
  },
  {
    id: 'cruise-weather',
    stage: 'cruise',
    title: 'Cruise Flight, Weather Radar & Cabin Comfort',
    badge: 'STAGE 5',
    summary: 'At cruising altitude (FL240–FL370), thin air reduces aerodynamic drag so jet engines burn far less fuel while flying above most weather.',
    bullets: [
      'Weather Radar scans ahead for storm cells (green = light rain, amber = moderate turbulence, red = severe storm to climb/descend around).',
      'Seatbelt Sign & PA: Turning on the seatbelt sign BEFORE entering choppy air prevents cabin injuries and keeps passengers calm.',
      'Center ATC Handoffs: As you cross airspace sectors, controllers hand you off to the next VHF radio frequency.',
    ],
    pilotTip: 'Watch the radar on the right — adjust your target altitude early to fly smoothly over or under red storm cells!',
  },
  {
    id: 'landing-ils',
    stage: 'landing',
    title: 'ILS Glideslope, PAPI Lights, Flare & Rollout',
    badge: 'STAGE 6',
    summary: 'Landing safely requires balancing airspeed, descent rate, flaps, landing gear, and runway alignment all the way to touchdown.',
    bullets: [
      'ILS (Instrument Landing System) projects a 3° radio beam from the runway. Keep the magenta glideslope diamond centered!',
      'PAPI Lights beside the runway give instant visual feedback: 2 White + 2 Red = Perfect glidepath; 4 White = Too High; 4 Red = Too Low.',
      'The Flare: Around 30 ft above the runway, gently lift the nose (+3° to +5°) and pull throttle to IDLE ("Retard!") to cushion touchdown under 250 fpm.',
      'Rollout: Spoilers kill wing lift so tires grip the tarmac, while Reverse Thrust redirects jet exhaust forward to slow down.',
    ],
    pilotTip: 'Deploy Flaps FULL and Gear DOWN before 1,000 ft, hold ~Vref airspeed, follow the magenta diamond, and idle throttle at 30 ft for a "butter" landing!',
  },
];
