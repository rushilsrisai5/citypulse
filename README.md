# CityPulse — Vijayawada Smart City Digital Twin

CityPulse is a React + TypeScript + Vite Smart City Digital Twin and Civic Operations platform for **Vijayawada, Andhra Pradesh, India** (`16.5062, 80.6480`), backed by Firebase Authentication (custom-claim RBAC), Cloud Firestore, live Open-Meteo Weather & Air Quality feeds, OpenStreetMap Overpass POIs, and an AI Intelligence layer.

## Architecture & Data Provenance

CityPulse enforces strict visual and programmatic separation across data sources:

- **`LIVE DATABASE`:** Authenticated Firebase Firestore records (`users`, `departments`, `complaints`, `operational_dispatches`).
- **`EXTERNAL API`:** Open-Meteo gridded weather/AQI (`environmentService.ts`), OpenStreetMap Overpass POIs (`overpassService.ts`), and optional authenticated Claude/Gemini AI gateway responses.
- **`AI ADVISORY` / `AI FALLBACK`:** Advisory triage insights generated either through an optional server-side Claude/Gemini gateway (`VITE_AI_PROXY_URL`) or deterministic client-side rules (`cityAiEngine.ts`). **AI never automatically resolves complaints, assigns field workers, or alters official priorities without explicit human approval.**
- **`SIMULATED`:** Clearly badged demonstration datasets (`vijayawadaData.ts`, 6-hour forecast chart, and unconnected municipal sensor benchmarks).
- **`UNAVAILABLE`:** Explicit unavailable notice when an upstream API rejects, times out, or fails validation.

## AI Intelligence Upgrade

Modules under `src/features/ai/`:

- `types.ts`: Strict TypeScript interfaces for AI providers, classification, priority scoring, officer complaint summaries, citizen guidance, department performance summaries, and RBAC actor contexts.
- `cityAiEngine.ts`: Deterministic local engine (`classifyComplaintDeterministic`, `recommendPriorityDeterministic`, `buildOfficerComplaintSummaryDeterministic`, `buildCitizenAssistantDeterministic`, `buildDepartmentPerformanceSummaryDeterministic`).
- `cityAiService.ts`: Hybrid AI service with Firebase role-based access enforcement (`citizen` vs `field_worker` vs `department_officer` vs `super_admin`) and optional authenticated proxy gateway support for **Claude** and **Gemini** (`VITE_AI_PROXY_URL` public gateway URL + Firebase Bearer ID token, `AbortController` timeout, response schema validation, and safe automatic fallback).
- `CitizenAiAssistant.tsx`: Embedded into `SubmitComplaintPage.tsx` (`/complaints/new`) and `MyComplaintsPage.tsx` (`/my-complaints`) for citizen-only category guidance, submission checklists, and own-complaint status explanations.
- **Officer & Admin Integration:** Embedded into `IncidentsComplaintsPage.tsx` (`/incidents`, officer/admin only) and `AiIntelligencePage.tsx` (`/ai-intelligence`, protected by `OFFICER_ROLES`).

### Claude & Gemini Security Policy

- **Zero API keys in frontend code:** Never place Anthropic Claude, Google Gemini, or OpenAI API keys in `VITE_*` variables.
- Configure `VITE_AI_PROXY_URL` only if you run a server-side authenticated gateway that verifies Firebase ID tokens (`Authorization: Bearer <token>`) and holds model provider keys securely server-side.
- When `VITE_AI_PROXY_URL` is unset or an upstream gateway fails, CityPulse automatically uses `cityAiEngine.ts` (`AI FALLBACK`) without blocking civic workflows.

## Commands

```bash
npm run dev         # Local development server
npm run build       # TypeScript check + Vite production build
npm run lint        # Repo-wide ESLint
npm run test:rules  # Firebase Firestore Emulator rules suite
node --test tests/*.test.mjs  # Run unit & service tests (excluding emulator runner)
```
