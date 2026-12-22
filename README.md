# ClassPulse AI

**A Privacy-Preserving Multimodal Attendance and Classroom Engagement Intelligence Agent**

ClassPulse AI is a full-stack web application built with **React + Vite + Tailwind CSS + Recharts** and **Python Flask + SQLAlchemy + OpenCV + NumPy + Pandas + Scikit-learn**. It helps teachers manage attendance and understand classroom participation using transparent, privacy-first signals — without facial expression profiling, biometric storage, or raw audio recording.

---

## Core Features

- **Smart Attendance (M2)**
  - Privacy-first **QR-code attendance** default with token expiration and duplicate prevention.
  - Optional **camera-based OpenCV Haar face presence detection** (requires explicit consent; counts anonymous faces in memory and discards frames immediately).
  - Authorized manual override, session close & absentee finalization, CSV/PDF export.
- **Engagement Monitoring & Audio Module (M3)**
  - Interactive classroom **polls**, auto-graded **quizzes**, and voluntary **classroom activities**.
  - Optional **aggregated audio activity monitor** (browser-side RMS energy & zero-crossing rate sent as numeric ratios only — zero raw audio stored, no speaker ID).
- **Multimodal AI Agent & Transparent Scoring (M4)**
  - Weighted voluntary participation scoring: **Quiz (40%) · Poll (30%) · Activity (30%)**.
  - Missing signals are **excluded and re-normalized** — never penalized as zero engagement.
  - Linear-regression trend detection across sessions using `scikit-learn`.
- **Analytics, Reports & AI Recommendations (M5)**
  - Daily, weekly, monthly, subject-wise, and student-wise dashboards.
  - One-click **CSV and PDF report downloads** (ReportLab).
  - Explainable teaching suggestions backed directly by recorded data.
- **Security & Privacy Controls**
  - Password hashing (`Werkzeug`), signed JWT auth (`PyJWT`), strict role-based access (`admin`, `teacher`, `student`).
  - Students cannot edit attendance records.
  - Admin data retention cleanup endpoint (`POST /api/privacy/cleanup`).
  - Light & dark mode with the **Modern Academic Blue and Purple** palette.

---

## Project Structure

```text
ClassPulse-AI/
├── backend/
│   ├── app/
│   │   ├── ai/          # Multimodal agent, signal fusion & recommendations
│   │   ├── audio/       # Privacy-conscious audio activity analyzer
│   │   ├── models/      # 14 SQLAlchemy ORM tables
│   │   ├── routes/      # REST API blueprints
│   │   ├── services/    # CSV/PDF reports & clearly labelled demo seeder
│   │   ├── utils/       # JWT auth, RBAC decorators & validators
│   │   └── vision/      # Optional OpenCV anonymous face presence detector
│   ├── config.py
│   ├── requirements.txt
│   ├── run.py
│   └── seed.py
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── layouts/
│   │   ├── pages/
│   │   └── services/
│   ├── package.json
│   └── vite.config.js
├── tests/
│   └── test_api.py
├── Dockerfile
├── Dockerfile.frontend
├── docker-compose.yml
├── nginx.conf
├── .env.example
└── README.md
```

---

## Quick Start (Local Development)

### 1. Environment Variables
Copy `.env.example` to `.env` and update secret keys before deploying to production:
```bash
cp .env.example .env
```

### 2. Backend Setup (Python 3.11–3.13)
```bash
cd ClassPulse-AI/backend
python -m venv .venv

# Windows PowerShell
.\.venv\Scripts\Activate.ps1
# macOS / Linux
# source .venv/bin/activate

pip install -r requirements.txt
python run.py
```
The API starts at `http://localhost:5000` (health check: `GET /api/health`).
On first start, clearly labelled **demo data** is seeded automatically when `SEED_DEMO_DATA=true`.

### 3. Frontend Setup (Node.js 18+/20+)
```bash
cd ClassPulse-AI/frontend
npm install
npm run dev
```
Open `http://localhost:5173`. Vite proxies `/api/*` directly to `http://localhost:5000`.

### 4. Demo Login Credentials (Testing Only)
| Role | Email | Password |
|------|-------|----------|
| Teacher | `teacher@classpulse.ai` | `teacher123` |
| Student | `student@classpulse.ai` | `student123` |
| Admin | `admin@classpulse.ai` | `admin123` |

---

## Running Automated Tests

```bash
cd ClassPulse-AI
./backend/.venv/Scripts/pytest -v tests/test_api.py
```
Tests cover: health check, registration/login/RBAC, QR attendance & duplicate prevention, student read-only enforcement, vision consent gating, audio activity analysis & consent, 40/30/30 missing-signal scoring, polls/quizzes, multimodal AI recommendations, and CSV/PDF report exports.

---

## Docker (Local Full-Stack)

```bash
cd ClassPulse-AI
docker compose up --build
```
- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:5000/api/health`
- Database: PostgreSQL 16 (`pgdata` volume)

---

## Production Deployment

### Backend (Render / Railway / Fly.io)
- Root directory: `backend/`
- Build command: `pip install -r requirements.txt`
- Start command: `gunicorn -w 2 -b 0.0.0.0:$PORT --timeout 120 run:app`
- Set environment variables: `FLASK_ENV=production`, `SECRET_KEY`, `JWT_SECRET_KEY`, `DATABASE_URL` (PostgreSQL), `CORS_ORIGINS` (your deployed frontend URL), `SEED_DEMO_DATA=false` (for clean prod).

### Frontend (Vercel / Netlify)
- Root directory: `frontend/`
- Build command: `npm run build`
- Output directory: `dist`
- Set environment variable: `VITE_API_BASE_URL=https://your-backend-url/api`

---

## Privacy & Limitations Note

- Optional OpenCV presence detection uses Haar-cascade frontal face counting **only** — it may under-count occluded/side-profile faces and is intentionally **not** used for identity verification or emotion classification.
- Audio activity relies on simple RMS energy & zero-crossing rate heuristics to estimate speech-like vs ambient noise ratios; it does not transcribe or attribute speech to individuals.
- SQLite is ideal for development; switch `DATABASE_URL` to PostgreSQL for concurrent production workloads.
