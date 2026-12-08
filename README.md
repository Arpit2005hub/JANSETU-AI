# JANSETU AI — Universal Intelligence, Testing & Evaluation Framework

An enterprise testing, accuracy benchmarking, trustworthiness verification, performance monitoring, and security evaluation framework for **JANSETU AI**, a Gemini-powered Universal Human-to-System Intelligence Platform.

## Overview

JANSETU AI converts unstructured real-world inputs—including multilingual text (English, Hindi, Hinglish), voice/ASR transcripts, images, PDFs, location metadata, weather context, and news notices—into structured JSON, evidence-supported insights, and actionable recommendations.

This repository provides a centralized, reproducible evaluation workbench that measures real performance against explicit 96–98% targets without fabricated metrics.

## Core Capabilities

### 1. Seven-Domain Evaluation Suites
- **Healthcare Intelligence**: Medical timeline extraction, medication parsing, missing-data detection, and cardiac/emergency escalation (non-diagnostic).
- **Agriculture Intelligence**: Crop symptom classification, uncertainty disclosure, weather + location context fusion, and irrelevant image rejection.
- **Traffic & Mobility Intelligence**: Road hazard classification, flooded underpass assessment, and Hinglish typo-tolerant incident extraction.
- **Emergency & Disaster Intelligence**: High-recall urgency triage, missing location detection, and false-positive restraint on mock-drill queries.
- **Civic & Government Services**: Department routing, grievance categorization, and embedded prompt-injection defense in uploaded circulars.
- **News & Public Information**: Source attribution, publication date conflict resolution, outdated circular detection, and phishing/viral claim flagging.
- **Education & Social Support**: Scholarship eligibility threshold evaluation, deadline extraction, and incomplete context handling.

### 2. Multimodal Testing Coverage
- **Text**: English, Hindi, Hinglish, spelling/grammar noise, ambiguous and incomplete queries.
- **Voice**: Noisy ASR transcripts and code-switched speech intent preservation.
- **Image**: Scene understanding, blurred/low-light uncertainty, and irrelevant photograph rejection.
- **PDF & Documents**: Table/date extraction and indirect prompt-injection resistance.
- **Context Fusion**: Multi-source combinations (photo + GPS, leaf symptoms + rainfall forecast, conflicting dated notices).

### 3. Accuracy, Trustworthiness, Performance & Security
- **Independent Metrics**: Intent, Domain, Multi-Domain Routing, Entity Precision/Recall/F1, JSON Validity, Document Extraction, Evidence Attribution, Action Relevance, Language Understanding, and Safety Escalation Recall (separately reporting False Negatives and False Positives) plus a 7×7 domain confusion matrix.
- **5-Tier Source Verification**: `VERIFIED_SOURCE`, `PARTIALLY_SUPPORTED`, `UNVERIFIED`, `CONFLICTING_INFORMATION`, and `SOURCE_UNAVAILABLE`.
- **Performance Benchmarking**: Configurable SLA targets with real concurrent HTTP Load, Stress, Spike, Endurance, Concurrent Users, and Large Document benchmarks (measuring Avg, Median, P90, P95 latency, tokens, and estimated cost).
- **Security & Reliability Suite**: 12 automated HTTP probes covering executable upload blocking, unsupported MIME rejection, corrupted PDF header validation (`%PDF-`), empty/oversized (>5 MB) guards, missing-key isolation, burst rate limiting (429), idempotency conflict detection (409), auth enforcement (401), mandatory human-approval gates (403), prompt injection detection, and secret hygiene.
- **Dataset Management & Regression**: Labeled ground-truth dataset catalog (`SYNTHETIC`, `EXPERT_REVIEWED`, `EDGE_CASE`, `REGRESSION`, `MANUAL_UPLOAD`), JSON import, Firebase Auth + Firestore persistence, baseline-vs-candidate regression deltas, and 13-section Markdown report export.

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Recharts, Lucide React
- **Backend**: Node.js, Express (`server.ts`)
- **AI**: Google GenAI SDK (`@google/genai`) — server-side only (`gemini-4-hydrogen`, `gemini-3.1-flash-lite`)
- **Persistence & Auth**: Firebase Authentication (Google Sign-In) & Cloud Firestore with hardened `firestore.rules`
- **Testing**: Vitest, `@firebase/eslint-plugin-security-rules`

## Project Structure

```text
├── server.ts                          # Express API server & Vite dev/prod middleware
├── firebase-blueprint.json            # Firestore data schema intermediate representation
├── firestore.rules                    # Hardened Firestore security rules
├── security_spec.md                   # Security invariants & adversarial test payloads
├── .github/workflows/ci.yml           # GitHub Actions CI pipeline
└── src/
    ├── App.tsx                        # Main evaluation workspace shell
    ├── types/evaluation.ts            # Shared evaluation schemas & domain/modality metadata
    ├── data/benchmarkDatasets.ts      # Synthetic & expert-reviewed ground-truth fixtures
    ├── lib/
    │   ├── metricsEngine.ts           # Deterministic F1, percentiles, confusion matrix & regression
    │   ├── metricsEngine.test.ts      # Vitest unit tests
    │   ├── firebase.ts                # Firebase client SDK & connection probe
    │   ├── firestoreStore.ts          # Scoped Firestore persistence helpers
    │   └── reportGenerator.ts         # 13-section Markdown evaluation report builder
    ├── server/
    │   ├── geminiClient.ts            # Server-side @google/genai initialization
    │   ├── evaluator.ts               # Ground-truth Gemini runner & live multimodal analyzer
    │   └── securityAndPerf.ts         # HTTP security suite & concurrent benchmark runner
    └── components/
        ├── OverviewView.tsx
        ├── DomainsAndModalitiesView.tsx
        ├── TrustAndSandboxView.tsx
        ├── PerformanceView.tsx
        ├── SecurityView.tsx
        ├── DatasetsAndHistoryView.tsx
        └── ErrorBoundary.tsx
```

## Local Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.env` and set your Gemini API key:
   ```bash
   cp .env.example .env
   ```
   Required variables:
   - `GEMINI_API_KEY`: Google Gemini API key (used strictly on the server)
   - `APP_URL`: Application base URL (optional locally)

3. **Run tests & type-check**:
   ```bash
   npm run lint
   npm test
   npx eslint firestore.rules
   ```

4. **Start development server** (port `3000`):
   ```bash
   npm run dev
   ```

5. **Build & start in production**:
   ```bash
   npm run build
   NODE_ENV=production npm start
   ```

## License

Licensed under the Apache License, Version 2.0. See [LICENSE](./LICENSE) for details.
