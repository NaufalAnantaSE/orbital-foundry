# ORBITAL FOUNDRY — 2D Spaceflight Simulator

Web-based 2D Spaceflight Simulator with **Infinite Build Area**, realistic orbital & atmospheric physics, multi-stage rockets, Solar System exploration, and interactive beginner guides (Desktop & Mobile).

## Highlights
- **Infinite Build Area VAB:** 24 aerospace parts across 5 categories, Mirror X symmetry, BFS structural connectivity validation (`UNATTACHED` guard), live CoM/CoP aerodynamic stability, real sea-level TWR & Tsiolkovsky Δv, Stage Sequence Editor, Clear confirmation + Undo recovery, auto-saved local drafts, and 3 starter blueprints.
- **Interactive Guides & Tooltips:** Dedicated `(i)` Part Inspector (`Cara Pakai`, `Fisika Nyata`, 1 atm vs Vac specs), 6-tab Flight Manual + HUD Glossary, clickable telemetry tooltips, and Live Flight Advisor.
- **Realistic Flight & Orbital Physics:** Co-rotating planets & atmospheres, atmospheric pressure-dependent nozzle Thrust & Isp, real parallel-axis Moment of Inertia + lever-arm TVC gimbal torque, CoM vs CoP weathervane stability & aero lift, local speed of sound / Mach / Transonic Wave Drag + Mach Vapor Cone, Max-Q, directional ablative Heat Shields, armed-to-safe-speed Drogue/Main parachutes, Keplerian conic orbit prediction, and on-rails Time Warp up to `50,000×`.
- **Solar System Map:** Sun, Mercury, Venus, Earth, Moon, Mars, and Phobos with automatic SOI transitions, phase angles, and closest-approach / encounter prediction.

## Run Locally
```bash
npm install
npm run dev
```
Open `http://localhost:5178`.
