# QuantumPulse Health — PRD

## Original problem statement
Build a health-based web site where the user can upload a CSV to predict diabetes and cardiovascular disease risk using quantum computing (4-qubit qubits/qusit).

## User choices (locked-in)
- Single CSV with both diabetes + cardio features (age, glucose, blood_pressure, bmi, cholesterol, insulin, heart_rate, smoke)
- Simulated 4-qubit Variational Quantum Classifier (NumPy state vector, no external quantum SDK required)
- Per-row predictions table + summary charts + risk levels
- Email/password auth (JWT via httpOnly cookies) with per-user history
- Friendly, attractive UI for the general public
- Dedicated "Graphs" tab and "Quantum Circuit" mapper tab

## Personas
- Curious general public — wants a quick, understandable read on personal / family health data
- Health-tech enthusiast — wants to visualise how features map onto qubits
- Educator / researcher — demos quantum ML in a health context

## Architecture
- **Backend**: FastAPI, Motor (MongoDB), bcrypt + PyJWT auth, NumPy 4-qubit state vector simulator (16-dim complex state), Pandas CSV parsing.
- **Frontend**: React + shadcn/ui + Tailwind + Recharts + Framer motion-inspired CSS animations. Fonts: Outfit + Plus Jakarta Sans + JetBrains Mono.
- **DB collections**: `users`, `predictions`.

## What's implemented (2026-02-12)
- Landing page with quantum-orbit hero and feature strip
- Auth: register, login, logout, /me, refresh — all via httpOnly cookies
- Dashboard with 4 tabs:
  1. **Predictions & Upload** — drag/drop CSV, "Try demo dataset" button, bento metric cards, predictions table with risk badges
  2. **Graphs** — X/Y column selectors, scatter/bar/histogram toggle (Recharts)
  3. **Quantum Circuit** — 4-wire diagram (H not used, RY→RX→CNOT ring→RY, kept light so encoding survives), 4 Bloch spheres, θ₀..θ₇ live sliders, 16-basis probability bars, entanglement entropy
  4. **History** — per-user list, view/CSV/JSON export, delete
- Dark/light theme toggle, glass-morphism header
- Admin seeded (`admin@quantumpulse.health` / `Admin123!`)
- Full backend + frontend tested end-to-end and PASSED

## Backlog (P1/P2)
- P1: Per-patient detail modal showing that patient's individual qubit_probs + Bloch state
- P1: Sample CSV download button (so users know the schema)
- P2: PDF risk report export
- P2: Column mapping wizard for arbitrary CSV headers
- P2: Compare two runs side-by-side
- P2: Share a run via read-only link

## Next tasks
See finish summary Next Action Items.
