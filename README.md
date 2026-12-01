# Pulse 2.0 — Next.js + Express

Operations dashboard built on the original October 2026 usage dataset.

## Run locally

Terminal 1:
```bash
cd backend && npm install && npm run dev
```
API: http://localhost:4000

Terminal 2:
```bash
cd frontend && npm install && npm run dev
```
UI: http://localhost:3000

## Features
- Rolling-baseline anomaly detection for traffic, error rate and latency.
- Current-vs-previous equal-duration period comparison.
- Cost per 1,000 requests and service spend share.
- Per-service detail pages at `/services/<service-name>`.
- Configurable error, latency and traffic thresholds.
- Incident lifecycle: open → acknowledged → resolved, with reopen and event history.
- Alert history for signals explicitly added by an operator.
- Suggested dependency map, with editable API-managed edges.
- Service summary CSV export respecting current filters.
- Light/dark theme, auto-refresh and dashboard section visibility preferences.

## API
`/api/dashboard`, `/api/anomalies`, `/api/compare`, `/api/services`, `/api/services/:name`, `/api/thresholds` (GET/PUT), `/api/incidents` (GET/POST), `/api/incidents/:id` (PATCH), `/api/alert-history` (GET/POST), `/api/dependencies` (GET/PUT), `/api/export.csv`, `/api/data-quality`.

## Data and interpretation notes
The source telemetry is preserved in `backend/data.json`. The existing normalization remains in place: service/region casing normalization, exact duplicate removal, invalid-row flags, missing/invalid p95 handling, negative count exclusion, negative cost exclusion and the explicitly flagged inferred 2026-10-19 `payments-api` → `web-gateway` label correction. Check that inferred correction against source telemetry before operational use.

Anomaly detection uses a rolling baseline of up to seven prior daily records and configurable thresholds. It is a heuristic, not a statistical model or incident declaration. Average p95 is the arithmetic mean of available daily p95 values, not a recomputed global percentile. Cost values represent valid tracked dataset values, not necessarily full cloud billing.

The dataset has no request traces or authoritative topology. The initial dependency map is therefore marked `suggested`; validate and edit it before treating it as an observed service graph. Incidents, thresholds, alert history and dependency edits are persisted in `backend/pulse-state.json` on the local API host. This is suitable for a local demo; production deployment should use an authenticated database, role-based access, audit controls and concurrency-safe persistence.

## Tests
```bash
cd backend && npm test
```
