import test from "node:test";
import assert from "node:assert/strict";
import { normalizeRows, buildDashboard } from "../src/analytics.js";

test("normalizes casing and removes exact duplicate rows", () => {
  const input = [
    {
      date: "2026-01-01",
      service: "API",
      region: "x",
      requests: 10,
      errors: 1,
      p95_ms: 20,
      cost_usd: 2,
    },
    {
      date: "2026-01-01",
      service: "api",
      region: "x",
      requests: 10,
      errors: 1,
      p95_ms: 20,
      cost_usd: 2,
    },
  ];
  const result = normalizeRows(input);
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].service, "api");
  assert.equal(result.issues[0].type, "duplicate_removed");
});

test("excludes negative cost and ignores missing latency", () => {
  const result = normalizeRows([
    {
      date: "2026-01-01",
      service: "api",
      region: "x",
      requests: 100,
      errors: 2,
      p95_ms: null,
      cost_usd: -4,
    },
    {
      date: "2026-01-02",
      service: "api",
      region: "x",
      requests: 100,
      errors: 3,
      p95_ms: 50,
      cost_usd: 5,
    },
  ]);
  const dashboard = buildDashboard(result);
  assert.equal(dashboard.kpis.cost, 5);
  assert.equal(dashboard.kpis.avgP95, 50);
  assert.equal(dashboard.kpis.requests, 200);
  assert.equal(dashboard.dataQuality.totalIssues, 2);
});

test("filters by service and date", () => {
  const result = normalizeRows([
    {
      date: "2026-01-01",
      service: "api",
      region: "x",
      requests: 10,
      errors: 1,
      p95_ms: 20,
      cost_usd: 2,
    },
    {
      date: "2026-01-02",
      service: "worker",
      region: "x",
      requests: 30,
      errors: 0,
      p95_ms: 40,
      cost_usd: 3,
    },
  ]);
  const dashboard = buildDashboard(result, {
    service: "api",
    from: "2026-01-01",
    to: "2026-01-01",
  });
  assert.equal(dashboard.meta.records, 1);
  assert.equal(dashboard.kpis.requests, 10);
  assert.equal(dashboard.services[0].service, "api");
});

test("detects traffic anomalies from prior daily baseline", async () => {
  const { detectAnomalies } = await import("../src/analytics.js");
  const rows = [];
  for (let day = 1; day <= 5; day++)
    rows.push({
      date: `2026-01-0${day}`,
      service: "api",
      region: "x",
      requests: 100,
      errors: 0,
      p95_ms: 40,
      cost_usd: 1,
    });
  rows.push({
    date: "2026-01-06",
    service: "api",
    region: "x",
    requests: 300,
    errors: 0,
    p95_ms: 40,
    cost_usd: 1,
  });
  const ds = normalizeRows(rows);
  assert.ok(
    detectAnomalies(ds, {}, { trafficMultiplier: 1.8 }).some(
      (x) => x.type === "traffic_spike",
    ),
  );
});

test("period comparison creates equal adjacent windows", async () => {
  const { comparePeriods } = await import("../src/analytics.js");
  const ds = normalizeRows([
    {
      date: "2026-01-01",
      service: "api",
      region: "x",
      requests: 10,
      errors: 1,
      p95_ms: 20,
      cost_usd: 2,
    },
    {
      date: "2026-01-02",
      service: "api",
      region: "x",
      requests: 20,
      errors: 1,
      p95_ms: 30,
      cost_usd: 3,
    },
  ]);
  const result = comparePeriods(ds, { from: "2026-01-02", to: "2026-01-02" });
  assert.equal(result.previousRange.from, "2026-01-01");
  assert.equal(result.metrics.requests.current, 20);
});
