import express from "express";
import cors from "cors";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  normalizedData,
  buildDashboard,
  detectAnomalies,
  comparePeriods,
} from "./analytics.js";
const app = express(),
  PORT = Number(process.env.PORT || 4000),
  dir = path.dirname(fileURLToPath(import.meta.url));
const stateFile = path.join(dir, "../pulse-state.json");
const defaults = {
  thresholds: { errorRatePct: 1, latencyMs: 500, trafficMultiplier: 1.8 },
  incidents: [],
  alertHistory: [],
  dependencies: [
    {
      from: "web-gateway",
      to: "auth-api",
      label: "Authentication",
      confidence: "suggested",
    },
    {
      from: "web-gateway",
      to: "payments-api",
      label: "Payments",
      confidence: "suggested",
    },
    {
      from: "web-gateway",
      to: "search",
      label: "Search",
      confidence: "suggested",
    },
    {
      from: "payments-api",
      to: "ledger",
      label: "Ledger posting",
      confidence: "suggested",
    },
    {
      from: "web-gateway",
      to: "media-resize",
      label: "Media",
      confidence: "suggested",
    },
    {
      from: "web-gateway",
      to: "reports",
      label: "Reporting",
      confidence: "suggested",
    },
    {
      from: "web-gateway",
      to: "notifications",
      label: "Notifications",
      confidence: "suggested",
    },
  ],
};
function loadState() {
  try {
    return { ...defaults, ...JSON.parse(fs.readFileSync(stateFile, "utf8")) };
  } catch {
    return structuredClone(defaults);
  }
}
let state = loadState();
function save() {
  fs.writeFileSync(stateFile, JSON.stringify(state, null, 2));
}
app.use(
  cors({ origin: process.env.FRONTEND_ORIGIN || "http://localhost:3000" }),
);
app.use(express.json({ limit: "1mb" }));
function parseFilters(req, res, next) {
  const { from = "", to = "", service = "all", search = "" } = req.query;
  if (
    (from && Number.isNaN(Date.parse(from))) ||
    (to && Number.isNaN(Date.parse(to))) ||
    (from && to && from > to)
  )
    return res
      .status(400)
      .json({
        error:
          "Invalid date range. Use YYYY-MM-DD and ensure from is not after to.",
      });
  req.filters = { from, to, service, search };
  next();
}
const services = () =>
  [...new Set(normalizedData.rows.map((r) => r.service))].sort();
app.get("/api/health", (_q, s) => s.json({ ok: true }));
app.get("/api/services", (_q, s) => s.json(services()));
app.get("/api/dashboard", parseFilters, (q, s) =>
  s.json(buildDashboard(normalizedData, q.filters)),
);
app.get("/api/data-quality", (_q, s) => s.json(normalizedData.issues));
app.get("/api/anomalies", parseFilters, (q, s) =>
  s.json(detectAnomalies(normalizedData, q.filters, state.thresholds)),
);
app.get("/api/compare", parseFilters, (q, s) =>
  s.json(comparePeriods(normalizedData, q.filters)),
);
app.get("/api/thresholds", (_q, s) => s.json(state.thresholds));
app.put("/api/thresholds", (q, s) => {
  const v = q.body ?? {},
    next = {
      errorRatePct: Number(v.errorRatePct),
      latencyMs: Number(v.latencyMs),
      trafficMultiplier: Number(v.trafficMultiplier),
    };
  if (Object.values(next).some((n) => !Number.isFinite(n) || n <= 0))
    return s
      .status(400)
      .json({ error: "Thresholds must be positive numbers." });
  state.thresholds = next;
  save();
  s.json(next);
});
app.get("/api/incidents", (_q, s) => s.json(state.incidents));
app.post("/api/incidents", (q, s) => {
  const {
    title,
    service,
    severity = "medium",
    sourceAlertId = null,
    description = "",
  } = q.body ?? {};
  if (!title || !service)
    return s.status(400).json({ error: "title and service are required" });
  const item = {
    id: randomUUID(),
    title,
    service,
    severity,
    description,
    sourceAlertId,
    status: "open",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    events: [
      {
        status: "open",
        at: new Date().toISOString(),
        note: "Incident created",
      },
    ],
  };
  state.incidents.unshift(item);
  save();
  s.status(201).json(item);
});
app.patch("/api/incidents/:id", (q, s) => {
  const item = state.incidents.find((x) => x.id === q.params.id);
  if (!item) return s.status(404).json({ error: "Incident not found" });
  const { status, note = "" } = q.body ?? {};
  if (!["open", "acknowledged", "resolved"].includes(status))
    return s.status(400).json({ error: "Invalid incident status" });
  item.status = status;
  item.updatedAt = new Date().toISOString();
  item.events.push({ status, at: item.updatedAt, note });
  save();
  s.json(item);
});
app.get("/api/alert-history", (_q, s) => s.json(state.alertHistory));
app.post("/api/alert-history", (q, s) => {
  const item = {
    id: randomUUID(),
    ...q.body,
    recordedAt: new Date().toISOString(),
  };
  state.alertHistory.unshift(item);
  state.alertHistory = state.alertHistory.slice(0, 500);
  save();
  s.status(201).json(item);
});
app.get("/api/dependencies", (_q, s) => s.json(state.dependencies));
app.put("/api/dependencies", (q, s) => {
  const edges = q.body?.edges;
  if (
    !Array.isArray(edges) ||
    edges.some(
      (e) =>
        !services().includes(e.from) ||
        !services().includes(e.to) ||
        e.from === e.to,
    )
  )
    return s
      .status(400)
      .json({
        error: "Dependencies must connect two known, different services.",
      });
  state.dependencies = edges.map((e) => ({
    ...e,
    confidence: "user-configured",
  }));
  save();
  s.json(state.dependencies);
});
app.get("/api/services/:name", (q, s) => {
  const name = String(q.params.name).toLowerCase();
  if (!services().includes(name))
    return s.status(404).json({ error: "Service not found" });
  const rows = normalizedData.rows.filter((r) => r.service === name),
    data = buildDashboard({ rows, issues: normalizedData.issues });
  s.json({
    service: name,
    summary: data.services[0],
    daily: data.daily,
    anomalies: detectAnomalies({ rows, issues: [] }, {}, state.thresholds),
    dataQuality: normalizedData.issues.filter((i) => i.service === name),
  });
});
app.get("/api/export.csv", parseFilters, (q, s) => {
  const data = buildDashboard(normalizedData, q.filters),
    header = [
      "service",
      "region",
      "requests",
      "errors",
      "error_rate_pct",
      "avg_daily_p95_ms",
      "cost_usd",
      "cost_per_1000_requests",
    ];
  const lines = [
    header.join(","),
    ...data.services.map((x) =>
      [
        x.service,
        x.region,
        x.requests,
        x.errors,
        x.errorRate.toFixed(4),
        x.avgP95 ?? "",
        x.cost.toFixed(2),
        x.costPer1k.toFixed(4),
      ]
        .map((v) => `"${String(v).replaceAll('"', '""')}"`)
        .join(","),
    ),
  ];
  s.setHeader("Content-Type", "text/csv; charset=utf-8");
  s.setHeader(
    "Content-Disposition",
    "attachment; filename=pulse-service-summary.csv",
  );
  s.send(lines.join("\n"));
});
app.use((_q, s) => s.status(404).json({ error: "API route not found" }));
app.listen(PORT, () =>
  console.log(`Express API listening on http://localhost:${PORT}`),
);
