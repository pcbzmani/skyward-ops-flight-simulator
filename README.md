# ✈️ Skyward Ops — Full-Flight Pilot Simulator

An interactive, open-source **3D WebGL** commercial aviation simulation game (powered by **Three.js + React + TypeScript**) built for **mobile and laptop** browsers (PWA-ready for Google Play Store packaging). Experience and learn every real-world stage of a commercial flight — from flight dispatch and passenger security screening to ATC clearances, 3D runway takeoff, 3D storm-cloud cruise, and 3D ILS landing.

🌐 **Play Live:** [https://skyward-ops-sim.netlify.app](https://skyward-ops-sim.netlify.app)

---

## 🎮 Full 6-Stage Interactive Flight Lifecycle

1. **Dispatch, METAR Weather & Crew Briefing**
   - Decode authentic aviation **METAR** weather reports token-by-token.
   - Calculate legal fuel reserves (Trip + Alternate + Reserve) and Center of Gravity balance.
   - Brief your First Officer and Cabin Purser on route, weather, emergency exits, and sterile cockpit protocol.
2. **Terminal Ops — PAX Check-In, Security X-Ray & Boarding**
   - Live animated airport terminal canvas showing passenger flow.
   - Balance cargo hold baggage trim and play the **Security X-Ray Screening** mini-game (learn why lithium power banks, >100 ml liquids, and aerosols are regulated).
   - Board Zones 1–3, close doors, and command *"Cabin Crew, arm doors and cross-check!"*
3. **Cockpit Preflight, ATC Radio Clearance & Taxi**
   - Power up the overhead panel (`BATT`, `APU`, `NAV/BEACON`, `SEATBELT`, `XPDR Squawk`, `AUTO-THROTTLE`).
   - Receive live VHF **IFR Clearance** and perform accurate pilot readbacks.
   - Push back with the ground tug, spool up dual engines (`N1%`), and taxi along Taxiway Alpha to the runway holding point.
4. **3D Runway Takeoff & Initial Climb**
   - Full **Three.js 3D WebGL** airliner, textured 3D runway with glowing edge/threshold lights, ATC tower, mountains, volumetric clouds, and toggleable **Chase 3D / Cockpit POV / Wing Cam** (`C`).
   - Animated spinning turbofans, moving wing flaps, retractable 3D landing gear, glass-cockpit HUD, and **V1 / Rotate / Positive Rate** voice callouts.
5. **3D High-Altitude Cruise & Weather Avoidance**
   - Fly through a 3D sky above drifting cloud decks with streaming engine contrails and glowing **3D Cumulonimbus thunderheads** ahead.
   - Climb/descend around storm cells, protect passenger comfort with the seatbelt sign & Captain PA announcement, manage fuel economy, and respond to Center ATC handoffs.
6. **3D ILS Final Approach, Flare & Landing**
   - 3D runway approach with working **4-lamp 3D PAPI lights** (2 White / 2 Red = on path), live **Magenta ILS Glideslope HUD bar**, GPWS callouts (`500`, `200`, `50–40–30–20–Retard!`), flare, pop-up 3D wing spoilers, reverse thrust, and rollout braking.

---

## 🛩️ Boeing & Airbus Commercial Fleet Explorer

Built-in interactive **Fleet Specs** viewer covering **8 iconic airliners** with visual cabin seat-map cross-sections (`3-3`, `3-3-3`, `3-4-3`, double-deck), seat capacities, engines, thrust, dimensions, range, MTOW, and Airbus Sidestick vs. Boeing Yoke cockpit comparisons:

- **Airbus:** A320neo, A321neo, A350-900, A380-800
- **Boeing:** 737 MAX 8, 787-9 Dreamliner, 777-300ER, 747-8 Intercontinental

---

## 🕹️ Controls

- **Mobile / Tablet:** Responsive touch sliders, holdable Nose Up / Nose Down & Brake pads, tap switches, and Web Audio sound/voice toggles.
- **Laptop Keyboard:**
  - `↑` / `↓` or `W` / `S` — Pitch / Autopilot Altitude
  - `Shift` / `Ctrl` (or `+` / `-`) — Throttle
  - `F` — Flaps
  - `G` — Landing Gear
  - `R` — Reverse Thrust & Spoilers
  - `C` — Switch 3D Camera (Chase / Cockpit / Wing View)
  - `Space` / `B` — Wheel Brakes

---

## 🚀 Run Locally

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

## 📱 Packaging for Google Play Store (Later)

This app includes a PWA web manifest (`public/manifest.webmanifest`), vector icon (`public/icon.svg`), and service worker (`public/sw.js`). You can wrap it into an Android App Bundle (`.aab`) using **Capacitor** or **Bubblewrap (TWA)** without rewriting the codebase.

---

## 📄 License

Open-source under the [MIT License](LICENSE). Contributions, new routes, aircraft models, and weather challenges are welcome!
