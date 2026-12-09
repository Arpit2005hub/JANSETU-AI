# JANSETU AI — Universal Multilingual Multimodal Societal Intelligence Platform

**Tagline**: *One Platform. Every Language. Smarter Actions.*

An enterprise-grade multilingual, multimodal AI platform powered by Google Gemini AI, paired with an automated ground-truth testing, verification, security, and performance monitoring suite.

## Core Capabilities

### 1. 15-Page Enterprise Platform
1. **Overview**: Brand hub, universal quick-input launcher, 7-domain workspace cards, real API telemetry stats, recent analyses, and system health.
2. **Universal AI Assistant**: Accepts text, Web Speech API voice input, multiple images/PDFs/audio, extra context, 16-language routing, Original vs Translated toggle, speech output, `"Not independently verified."` guard, and human approval gate.
3. **Healthcare Intelligence**: Medical summary, prescription timeline, plain-language terminology explainer, doctor appointment prep, and non-diagnostic emergency red-flag check (108/112).
4. **Agriculture Intelligence**: Crop symptom/image analyzer, weather & location context, disease risk indicators, and KVK verification checklists.
5. **Education Intelligence**: Syllabus & PDF analysis, multilingual concept explainer, and structured study plan builder.
6. **Emergency Intelligence**: Incident intake, urgency triage, missing GPS location alerts, safety steps, and official helpline directory (112, 108, 100, 101, 1078).
7. **Traffic Intelligence**: Corridor hazard extraction, waterlogging precautions, and citizen road-issue formatting.
8. **Civic Services**: Government department routing, scheme eligibility review, and document checklists (without fabricated URLs).
9. **Public Information**: Circular verification, multi-source claim comparison, and phishing/scam detection.
10. **Multilingual Center**: 16-language text & document translation, side-by-side Original vs Translated comparison, Urdu RTL layout (`dir="rtl"`), voice input/output, and centralized dictionary inspector.
11. **Verification Center**: 5-tier verification engine (`VERIFIED_SOURCE`, `PARTIALLY_SUPPORTED`, `UNVERIFIED`, `CONFLICTING_INFORMATION`, `SOURCE_UNAVAILABLE`), filterable claim audit log, and live verification probe.
12. **Evaluation Lab**: Independent 7-domain, 5-modality, and per-language evaluation against explicit 96–98% targets (never fabricated), 7×7 confusion matrix, regression comparator, 12 HTTP security probes, and custom datasets.
13. **Performance Monitor**: Live `/api/telemetry` tracking (volume, success/error rates, P50/P90/P95 latency, tokens, cost) plus 6 concurrent HTTP load/stress/spike/endurance/large-document benchmark profiles.
14. **Reports & History**: Searchable saved analyses, side-by-side 2-record comparison, Original vs Translated viewer, Print/PDF export, JSON export, Markdown export, user approval tracking, and deletion.
15. **Settings**: Persistent 16-language preference (with Urdu RTL), Light/Dark theme switcher, Gemini model/prompt selection, and Firebase Google Auth sync.

### 2. Supported Languages (16 Total)
English (`en`), Hindi (`hi`), Hinglish (`hinglish`), Bengali (`bn`), Marathi (`mr`), Tamil (`ta`), Telugu (`te`), Gujarati (`gu`), Kannada (`kn`), Malayalam (`ml`), Punjabi (`pa`), Urdu (`ur` — full RTL layout), Odia (`or`), Assamese (`as`), Spanish (`es`), French (`fr`).

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4 (`@custom-variant dark`), Recharts, Lucide React
- **Backend**: Node.js, Express (`server.ts`)
- **AI**: Google GenAI SDK (`@google/genai`) — server-side only (`gemini-4-hydrogen`, `gemini-3.1-flash-lite`)
- **Persistence & Auth**: Firebase Authentication (Google Sign-In) & Cloud Firestore (`firebase-applet-config.json`, hardened `firestore.rules`)
- **Testing**: Vitest, `@firebase/eslint-plugin-security-rules`

## Project Structure

```text
├── server.ts                            # Express API server, telemetry & Vite middleware
├── firebase-blueprint.json              # Firestore schema IR
├── firestore.rules                      # Hardened owner-scoped Firestore security rules
├── firebase-applet-config.json          # Firebase client configuration
├── security_spec.md                     # Security invariants & adversarial test specs
└── src/
    ├── App.tsx                          # 15-page application shell, i18n RTL & Dark Mode
    ├── types/
    │   ├── assistant.ts                 # Assistant, multilingual & telemetry contracts
    │   └── evaluation.ts                # 7-domain / 5-modality evaluation schemas
    ├── i18n/
    │   ├── translations.ts              # 16-language localization & RTL metadata
    │   └── translations.test.ts         # Vitest i18n & RTL tests
    ├── data/benchmarkDatasets.ts        # Ground-truth evaluation test catalog
    ├── lib/
    │   ├── firebase.ts                  # Firebase Auth & Firestore client SDK
    │   ├── firestoreStore.ts            # Persisted analyses, preferences & test runs
    │   ├── metricsEngine.ts             # F1, percentiles, confusion matrix & regression
    │   ├── metricsEngine.test.ts        # Vitest metrics tests
    │   └── reportGenerator.ts           # Markdown evaluation report generator
    ├── server/
    │   ├── geminiClient.ts              # Server-side @google/genai client
    │   ├── assistantService.ts          # Universal AI & translation pipelines
    │   ├── evaluator.ts                 # Ground-truth evaluator & sandbox probe
    │   └── securityAndPerf.ts           # 12 HTTP security probes & 6 load profiles
    └── components/
        ├── PlatformOverviewView.tsx
        ├── AssistantAndDomainsView.tsx
        ├── MultilingualCenterView.tsx
        ├── VerificationCenterView.tsx
        ├── EvaluationLabView.tsx
        ├── OverviewView.tsx
        ├── DomainsAndModalitiesView.tsx
        ├── TrustAndSandboxView.tsx
        ├── PerformanceView.tsx
        ├── SecurityView.tsx
        ├── DatasetsAndHistoryView.tsx
        ├── ReportsAndHistoryView.tsx
        ├── SettingsView.tsx
        └── ErrorBoundary.tsx
```

## Local Setup & Zero-Key Demo Mode

JANSETU AI starts and runs cleanly **without any external API keys**. When `GEMINI_API_KEY` is omitted, the platform displays **"AI Integration Pending"** and runs the Universal AI Assistant, all 7 domain pages, 16-language localization (including Urdu RTL), and translation preview in **Demo Mode** using clearly labelled sample responses.

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Environment variables** (optional — `.env.example`):
   - `GEMINI_API_KEY`: Optional on backend; enables live Gemini AI when configured later.
   - `APP_URL`: Canonical origin of the deployed application (automatically added to CORS allowlist).
   - `ALLOWED_ORIGINS`: Optional comma-separated list of additional trusted CORS origins (e.g., `https://staging.example.com`). Arbitrary wildcard subdomains are not trusted in production; `localhost` is permitted only when `NODE_ENV !== 'production'`.
   - `PORT`: Server port (automatically provided by hosts such as Render; defaults to `3000`).
3. **Run type-check, tests, Firestore rules lint, and production dependency audit**:
   ```bash
   npm run lint
   npm test
   npx eslint firestore.rules
   npm audit --omit=dev --audit-level=critical
   ```
   (GitHub Actions CI enforces `npm ci`, `npm run lint`, `npm test`, `npx eslint firestore.rules`, `npm audit --omit=dev --audit-level=critical`, and `npm run build` on pushes and PRs to `main`.)
4. **Start development server**:
   ```bash
   npm run dev
   ```
5. **Single Render Web Service Deployment (Build & Start)**:
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start`
   - Express automatically reads `process.env.PORT` and serves the compiled Vite `dist/` bundle in production.
