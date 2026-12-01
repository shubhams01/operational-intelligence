import rawRows from "../data.json" with { type: "json" };

// Keep the original normalization, duplicate handling, null-latency behavior,
// negative-cost exclusion and explicitly flagged inferred label correction.
const SERVICE_LABEL_FIXES = new Map([
  ["2026-10-19|payments-api|588035|737|46|147.03", "web-gateway"],
]);
const keyFor = (r) =>
  `${r.date}|${String(r.service).trim().toLowerCase()}|${r.requests}|${r.errors}|${r.p95_ms ?? ""}|${r.cost_usd}`;
export function normalizeRows(input = rawRows) {
  const seen = new Set(),
    rows = [],
    issues = [];
  for (const source of input) {
    const row = { ...source };
    row.service = String(row.service ?? "")
      .trim()
      .toLowerCase();
    row.region = String(row.region ?? "")
      .trim()
      .toLowerCase();
    if (!row.date || Number.isNaN(Date.parse(row.date))) {
      issues.push({
        type: "invalid_date",
        date: row.date ?? null,
        service: row.service,
      });
      continue;
    }
    if (!row.service || !row.region) {
      issues.push({
        type: "missing_dimension",
        date: row.date,
        service: row.service,
      });
      continue;
    }
    const dedupeKey = keyFor(row);
    if (seen.has(dedupeKey)) {
      issues.push({
        type: "duplicate_removed",
        date: row.date,
        service: row.service,
      });
      continue;
    }
    seen.add(dedupeKey);
    const fixKey = `${row.date}|${row.service}|${row.requests}|${row.errors}|${row.p95_ms ?? ""}|${row.cost_usd}`;
    if (SERVICE_LABEL_FIXES.has(fixKey)) {
      issues.push({
        type: "inferred_service_label",
        date: row.date,
        from: row.service,
        to: SERVICE_LABEL_FIXES.get(fixKey),
        reason:
          "Gateway-like metrics; web-gateway source row is absent on this date.",
      });
      row.service = SERVICE_LABEL_FIXES.get(fixKey);
    }
    for (const field of ["requests", "errors", "cost_usd"]) {
      const value = Number(row[field]);
      if (!Number.isFinite(value)) {
        issues.push({
          type: "invalid_metric",
          date: row.date,
          service: row.service,
          field,
        });
        row[field] = null;
      } else row[field] = value;
    }
    if (row.p95_ms === null || row.p95_ms === undefined || row.p95_ms === "") {
      row.p95_ms = null;
      issues.push({
        type: "missing_latency",
        date: row.date,
        service: row.service,
      });
    } else {
      const latency = Number(row.p95_ms);
      row.p95_ms = Number.isFinite(latency) && latency >= 0 ? latency : null;
      if (row.p95_ms === null)
        issues.push({
          type: "invalid_latency",
          date: row.date,
          service: row.service,
        });
    }
    if (row.requests < 0 || row.errors < 0) {
      issues.push({
        type: "negative_count",
        date: row.date,
        service: row.service,
      });
      continue;
    }
    if (row.cost_usd < 0) {
      issues.push({
        type: "negative_cost_excluded",
        date: row.date,
        service: row.service,
        value: row.cost_usd,
      });
      row.cost_usd = null;
    }
    rows.push(row);
  }
  return { rows, issues };
}
const average = (xs) =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
const round = (n) => Math.round(n * 100) / 100;
export function buildDashboard(dataset, filters = {}) {
  const { service = "all", from, to, search = "" } = filters;
  const filtered = dataset.rows
    .filter(
      (r) =>
        (service === "all" || r.service === service) &&
        (!from || r.date >= from) &&
        (!to || r.date <= to) &&
        (!search ||
          `${r.service} ${r.region}`
            .toLowerCase()
            .includes(search.toLowerCase())),
    )
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || a.service.localeCompare(b.service),
    );
  const sum = (field) =>
      filtered.reduce(
        (n, r) => n + (Number.isFinite(r[field]) ? r[field] : 0),
        0,
      ),
    requests = sum("requests"),
    errors = sum("errors"),
    cost = sum("cost_usd");
  const map = new Map();
  for (const r of filtered) {
    const s = map.get(r.service) ?? {
      service: r.service,
      region: r.region,
      requests: 0,
      errors: 0,
      cost: 0,
      latencies: [],
      days: 0,
    };
    s.requests += r.requests;
    s.errors += r.errors;
    if (r.cost_usd !== null) s.cost += r.cost_usd;
    if (r.p95_ms !== null) s.latencies.push(r.p95_ms);
    s.days++;
    map.set(r.service, s);
  }
  const services = [...map.values()]
    .map((s) => ({
      service: s.service,
      region: s.region,
      requests: s.requests,
      errors: s.errors,
      errorRate: s.requests ? (s.errors / s.requests) * 100 : 0,
      avgP95: average(s.latencies),
      cost: s.cost,
      days: s.days,
      costPer1k: s.requests ? (s.cost / s.requests) * 1000 : 0,
    }))
    .sort((a, b) => b.requests - a.requests);
  const dm = new Map();
  for (const r of filtered) {
    const d = dm.get(r.date) ?? {
      date: r.date,
      requests: 0,
      errors: 0,
      cost: 0,
    };
    d.requests += r.requests;
    d.errors += r.errors;
    if (r.cost_usd !== null) d.cost += r.cost_usd;
    dm.set(r.date, d);
  }
  const daily = [...dm.values()].sort((a, b) => a.date.localeCompare(b.date));
  const insights = [];
  if (services.length) {
    const worst = [...services].sort((a, b) => b.errorRate - a.errorRate)[0],
      slow = [...services]
        .filter((s) => s.avgP95 !== null)
        .sort((a, b) => b.avgP95 - a.avgP95)[0],
      spend = [...services].sort((a, b) => b.cost - a.cost)[0];
    insights.push({
      level: "warning",
      title: "Highest error rate",
      message: `${worst.service} is at ${worst.errorRate.toFixed(2)}% errors across the selected period.`,
    });
    if (slow)
      insights.push({
        level: "warning",
        title: "Latency to investigate",
        message: `${slow.service} has the highest average daily p95 latency (${Math.round(slow.avgP95)} ms).`,
      });
    insights.push({
      level: "info",
      title: "Largest cost contributor",
      message: `${spend.service} accounts for $${spend.cost.toFixed(2)} in the selected period.`,
    });
  }
  return {
    meta: {
      records: filtered.length,
      services: services.length,
      from: daily[0]?.date ?? null,
      to: daily.at(-1)?.date ?? null,
    },
    kpis: {
      requests,
      errors,
      errorRate: requests ? (errors / requests) * 100 : 0,
      avgP95: average(
        filtered.filter((r) => r.p95_ms !== null).map((r) => r.p95_ms),
      ),
      cost,
      costPer1k: requests ? (cost / requests) * 1000 : 0,
    },
    services,
    daily,
    insights,
    dataQuality: {
      totalIssues: dataset.issues.length,
      relevant: dataset.issues.filter(
        (i) => !i.date || ((!from || i.date >= from) && (!to || i.date <= to)),
      ),
    },
  };
}
export function detectAnomalies(dataset, filters = {}, thresholds = {}) {
  const { service = "all", from, to } = filters,
    rows = dataset.rows.filter(
      (r) =>
        (service === "all" || r.service === service) &&
        (!from || r.date >= from) &&
        (!to || r.date <= to),
    );
  const groups = new Map();
  for (const r of rows) {
    const a = groups.get(r.service) ?? [];
    a.push(r);
    groups.set(r.service, a);
  }
  const out = [];
  for (const [name, items] of groups) {
    items.sort((a, b) => a.date.localeCompare(b.date));
    for (let i = 1; i < items.length; i++) {
      const cur = items[i],
        prev = items[i - 1],
        base = items.slice(Math.max(0, i - 7), i);
      if (base.length < 3) continue;
      const avgReq = average(base.map((x) => x.requests)),
        avgErr = average(
          base.map((x) => (x.requests ? (x.errors / x.requests) * 100 : 0)),
        ),
        lat = average(
          base.filter((x) => x.p95_ms !== null).map((x) => x.p95_ms),
        );
      if (
        avgReq > 0 &&
        cur.requests >= avgReq * (thresholds.trafficMultiplier ?? 1.8)
      )
        out.push({
          id: `traffic-${name}-${cur.date}`,
          date: cur.date,
          service: name,
          type: "traffic_spike",
          severity: "medium",
          title: "Traffic spike",
          detail: `${cur.requests.toLocaleString()} requests vs ${Math.round(avgReq).toLocaleString()} recent daily average (${(cur.requests / avgReq).toFixed(1)}×).`,
        });
      const er = cur.requests ? (cur.errors / cur.requests) * 100 : 0;
      if (
        er >= (thresholds.errorRatePct ?? 1) &&
        er > Math.max(avgErr * 1.8, avgErr + 0.25)
      )
        out.push({
          id: `errors-${name}-${cur.date}`,
          date: cur.date,
          service: name,
          type: "error_rate",
          severity: er > 2 ? "high" : "medium",
          title: "Error rate increased",
          detail: `${er.toFixed(2)}% today vs ${avgErr.toFixed(2)}% recent average.`,
        });
      if (
        cur.p95_ms !== null &&
        lat !== null &&
        cur.p95_ms >= (thresholds.latencyMs ?? 500) &&
        cur.p95_ms > lat * 1.5
      )
        out.push({
          id: `latency-${name}-${cur.date}`,
          date: cur.date,
          service: name,
          type: "latency",
          severity: "high",
          title: "Latency deterioration",
          detail: `p95 is ${cur.p95_ms} ms vs ${Math.round(lat)} ms recent average.`,
        });
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
export function comparePeriods(dataset, filters = {}) {
  const { from, to, service = "all" } = filters;
  if (!from || !to) return { error: "Select both dates to compare periods." };
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
  const priorTo = new Date(Date.parse(from) - 86400000)
      .toISOString()
      .slice(0, 10),
    priorFrom = new Date(Date.parse(from) - days * 86400000)
      .toISOString()
      .slice(0, 10);
  const current = buildDashboard(dataset, { service, from, to }),
    previous = buildDashboard(dataset, {
      service,
      from: priorFrom,
      to: priorTo,
    });
  const delta = (a, b) => ({
    current: a,
    previous: b,
    absolute: round(a - b),
    changePct: b ? round(((a - b) / b) * 100) : null,
  });
  return {
    currentRange: { from, to },
    previousRange: { from: priorFrom, to: priorTo },
    metrics: {
      requests: delta(current.kpis.requests, previous.kpis.requests),
      errors: delta(current.kpis.errors, previous.kpis.errors),
      errorRate: delta(current.kpis.errorRate, previous.kpis.errorRate),
      avgP95: delta(current.kpis.avgP95 ?? 0, previous.kpis.avgP95 ?? 0),
      cost: delta(current.kpis.cost, previous.kpis.cost),
    },
  };
}
export const normalizedData = normalizeRows(rawRows);
