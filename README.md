# NammaCivic OS — BBMP & BSWML Civic Governance & Solid Waste Intelligence Platform

**NammaCivic OS** is a real-time geospatial civic governance, solid-waste accountability, and executive analytics web application built for Bengaluru (`Mahadevapura W82`, `Jayanagar W153`, `KR Pura W52`, and `Indiranagar W80`).

---

## Key Capabilities & Role Workspaces

Switch instantly across 5 operational views via the top Google Maps-style floating pill track or keyboard shortcuts (`1`–`5`, `Esc` closes active modals/drawers):

1. **Citizen Portal (`1`)**
   - **6:00–8:00 AM Auto-Tipper Window & Penalty Shield:** Live vehicle assignment, 7-day street arrival streak, and automated legal exemption banner (`PENALTY SHIELD ACTIVE`) when GPS telemetry confirms missed pickups. Includes 1-click citizen arrival check-ins.
   - **Area Councillor Direct Mailer:** Displays the selected ward's Corporator contact card (`K. Ramesh Gowda`, `S. Kavitha Murthy`, `M. Venkatesh Babu`, `R. Ananya Nair`) with 1-click **Mail Area Councillor** modal (`Open in Gmail Web`, `mailto:`, `Copy Full Letter`) and live **`Escalated to Councillor (X)`** counters.
   - **Snap & Report Issue (`<30s`):** Map click-to-pin reporting with client-side perceptual image hashing and `@turf/distance` duplicate detection (`<30m` corroboration merge or recycled photo blocking).
   - **Bylaw Fee Shield & 4-Stream BWG Logger:** Nov 2026 Karnataka SWM flat-rate reference (`₹60`–`₹100/mo`) and Bulk Waste Generator logging (`Wet`, `Dry`, `Sanitary`, `Special/E-Waste`).

2. **BBMP Fleet & Workers (`2`)**
   - **Live 3s Fleet Stream & 360° Edge-Blurred Dashcam:** Simulates auto-tipper route progression with DPDP face/plate privacy badges and instant camera blackspot/debris detection.
   - **Mandatory Before → After Proof Lock:** Locks verified cleanup closure until an After photo is uploaded and verified within simulated `<25m` geofence, alongside a Mixed-Waste standoff dispute logger.
   - **Nearest-Neighbor Route Optimizer (`@turf/turf`):** Computes shortest-travel collection paths across open ward hotspots with baseline vs. optimized distance savings.

3. **Public Audit (`3`)**
   - **Interactive Before / After Proof Slider:** Pointer- and range-draggable comparison viewport across verified cleanups.
   - **Ward Leaderboard & GPS Contractor Billing Ledger:** Dynamic ward scoring with 5-star ratings and BSWML GPS milestone payout eligibility (`Approved` vs. `Held Back — Penalty Applied`).
   - **Open Unresolved Audit Queue:** Public access to unresolved tickets with direct **Mail Councillor** escalation.

4. **Govt Command (`4`)**
   - **AI Spatial Hotspot Clustering (`@turf/clusters-dbscan`):** Detects `>=3` open reports within `150m` to propose Community Compactor/Sensor Bin installations (`Approve & Dispatch Bin Installation`).
   - **Fleet, Workforce & Jobs Deficit Calculator:** Live Population Growth % and Target SLA sliders computing ward tipper deficits and formal sanitation job requirements.
   - **Multi-Agency Road-Cut Conflict & 6-Month Moratorium Engine:** Visualizes repeat utility cuts (`BBMP`, `BWSSB`, `BESCOM`) and enforces shared utility-ducting moratoriums.
   - **Global Policy Simulations:** Toggleable projections for Seoul (RFID PAYT), Singapore (Common Utility Ducts & Compactors), and Tokyo (15-min fixed pickup windows).

5. **Civic Data Analyst (`5`)**
   - **Interactive SVG Analytics Suite (`src/components/CivicCharts.jsx`):** Ward Performance Grouped Bar Chart, Waste Diversion Donut Ring, 7-Day Reliability & SLA Velocity Line Chart, and Road-Cut Waste Horizontal Bars.
   - **Govt Seriousness Index & Diversion Ledger:** Real-time weighted responsiveness scoring and generated vs. collected vs. rejected waste ledger.
   - **"Solved Elsewhere" Global Case-Matcher:** Pairs active Bengaluru bottlenecks with Seoul, Singapore/Tokyo, Taipei, and Copenhagen/Rotterdam playbooks and generates BBMP Policy Adoption Briefs.
   - **1-Click Executive Dossier & Negligence Blast:** Exports live Commissioner governance briefs (Email / Copy / `.txt` / printable `.html`) and geotagged accountability notices.

---

## Geospatial Map & Layers Architecture

- **Basemap Layers Switcher (`Default` / `Satellite` / `Streets`):** Google Maps-style bottom-left thumbnail widget switching between daylight topographic streets, high-resolution aerial Satellite imagery with toggleable road/ward labels, and detailed streets.
- **Civic Vector Overlays:** Toggle **Reports**, **Live Trucks & Milestones**, **Smart Bin Clusters (150m)**, and **Road-Digging Corridors**, plus live search and **`Update results when map moves`** viewport filtering.

---

## Tech Stack

- **Frontend:** React 19, Vite 8, Tailwind CSS 4
- **Geospatial:** Leaflet, `react-leaflet`, `@turf/turf`
- **Icons & Persistence:** `lucide-react`, `localStorage` (`nammacivic_os_state_v1`) with instant demo reset

---

## Local Development

```bash
npm install
npm run dev
```

Build & lint checks:

```bash
npm run lint
npm run build
```

---

## Project Structure

- `src/context/CivicContext.jsx` — Shared state, `localStorage` persistence, optimistic undo toast, role routing, and escalation counters
- `src/data/bengaluruSeed.js` — Seeded reports, BBMP fleet telemetry, ward metrics, Councillor directory, BWG logs, and road-cut corridors
- `src/components/CivicMap.jsx` — Full-bleed Leaflet map, custom SVG pins, shortest-route overlay, DBSCAN clusters, and `Layers` switcher
- `src/components/CivicCharts.jsx` — Interactive SVG bar, donut, and trend line charts
- `src/components/panels/` — `CitizenPortal.jsx`, `BBMPFleetView.jsx`, `PublicAuditView.jsx`, `GovtCommandView.jsx`, and `DataAnalystView.jsx`
- `src/components/CouncillorMailModal.jsx`, `EscalationModal.jsx`, `LoginModal.jsx`, `UndoToast.jsx` — Interactive governance modals & notifications
- `src/utils/civicAnalytics.js`, `src/utils/spatial.js`, `src/utils/imageFingerprint.js` — Spatial clustering, TSP routing, analytics engine, and image hashing
