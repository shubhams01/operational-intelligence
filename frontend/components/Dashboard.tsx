"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowDownUp,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Download,
  GitBranch,
  RefreshCw,
  Search,
  Settings,
  Sun,
  Moon,
  Wallet,
  Zap,
  Server,
  SlidersHorizontal,
} from "lucide-react";
import type { DashboardData, Anomaly, Incident } from "@/lib/types";
const compact = new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }),
  money = (n: number) =>
    "$" +
    n.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }),
  pct = (n: number) => n.toFixed(2) + "%";
type Thresholds = {
  errorRatePct: number;
  latencyMs: number;
  trafficMultiplier: number;
};
type Edge = { from: string; to: string; label: string; confidence: string };
function Chart({ points }: { points: DashboardData["daily"] }) {
  if (!points.length) return <div className="empty">No data in this range</div>;
  const w = 700,
    h = 190,
    p = 24,
    max = Math.max(...points.map((x) => x.requests), 1),
    xy = (i: number, v: number) => [
      p + (i * (w - 2 * p)) / Math.max(points.length - 1, 1),
      h - p - (v / max) * (h - 2 * p),
    ];
  const d = points
    .map((v, i) => {
      const [x, y] = xy(i, v.requests);
      return `${i ? "L" : "M"}${x},${y}`;
    })
    .join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="chart">
      <path
        d={d}
        fill="none"
        stroke="var(--accent)"
        strokeWidth="3"
        strokeLinecap="round"
      />
      {points.map((v, i) => {
        const [x, y] = xy(i, v.requests);
        return i === 0 || i === points.length - 1 ? (
          <circle
            key={v.date}
            cx={x}
            cy={y}
            r="4"
            fill="var(--surface)"
            stroke="var(--accent)"
            strokeWidth="2"
          />
        ) : null;
      })}
      <text x={p} y={h - 3}>
        {points[0].date}
      </text>
      <text x={w - p} y={h - 3} textAnchor="end">
        {points.at(-1)?.date}
      </text>
    </svg>
  );
}
export default function Dashboard() {
  const [service, setService] = useState("all"),
    [from, setFrom] = useState("2026-10-01"),
    [to, setTo] = useState("2026-10-30"),
    [search, setSearch] = useState(""),
    [services, setServices] = useState<string[]>([]),
    [data, setData] = useState<DashboardData | null>(null),
    [anomalies, setAnomalies] = useState<Anomaly[]>([]),
    [incidents, setIncidents] = useState<Incident[]>([]),
    [history, setHistory] = useState<any[]>([]),
    [edges, setEdges] = useState<Edge[]>([]),
    [thresholds, setThresholds] = useState<Thresholds>({
      errorRatePct: 1,
      latencyMs: 500,
      trafficMultiplier: 1.8,
    }),
    [comparison, setComparison] = useState<any>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [theme, setTheme] = useState("light"),
    [auto, setAuto] = useState(false),
    [interval, setIntervalValue] = useState(60),
    [visible, setVisible] = useState({
      traffic: true,
      insights: true,
      services: true,
      cost: true,
      anomalies: true,
    }),
    [newTitle, setNewTitle] = useState(""),
    [newService, setNewService] = useState(""),
    [newSeverity, setNewSeverity] = useState("medium"),
    [edgeFrom, setEdgeFrom] = useState(""),
    [edgeTo, setEdgeTo] = useState(""),
    [edgeLabel, setEdgeLabel] = useState("Calls"),
    [activeTab, setActiveTab] = useState("overview"),
    [lastUpdated, setLastUpdated] = useState("");
  const query = useMemo(() => {
    const p = new URLSearchParams();
    if (service !== "all") p.set("service", service);
    if (from) p.set("from", from);
    if (to) p.set("to", to);
    if (search) p.set("search", search);
    return p.toString();
  }, [service, from, to, search]);
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [d, a, c, i, h, e, t] = await Promise.all([
        fetch(`/api/dashboard?${query}`),
        fetch(`/api/anomalies?${query}`),
        fetch(`/api/compare?${query}`),
        fetch("/api/incidents"),
        fetch("/api/alert-history"),
        fetch("/api/dependencies"),
        fetch("/api/thresholds"),
      ]);
      for (const r of [d, a, c, i, h, e, t])
        if (!r.ok) throw new Error("Could not load Pulse API data");
      const [dd, aa, cc, ii, hh, ee, tt] = await Promise.all([
        d.json(),
        a.json(),
        c.json(),
        i.json(),
        h.json(),
        e.json(),
        t.json(),
      ]);
      setData(dd);
      setAnomalies(aa);
      setComparison(cc);
      setIncidents(ii);
      setHistory(hh);
      setEdges(ee);
      setThresholds(tt);
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (x) {
      setError(x instanceof Error ? x.message : "Unexpected API error");
    } finally {
      setLoading(false);
    }
  }, [query]);
  useEffect(() => {
    fetch("/api/services")
      .then((r) => r.json())
      .then(setServices)
      .catch(() => {});
    try {
      const p = JSON.parse(localStorage.getItem("pulse-preferences") || "{}");
      if (p.theme) setTheme(p.theme);
      if (typeof p.auto === "boolean") setAuto(p.auto);
      if (p.interval) setIntervalValue(p.interval);
      if (p.visible) setVisible((v) => ({ ...v, ...p.visible }));
    } catch {}
  }, []);
  useEffect(() => {
    const t = setTimeout(load, 180);
    return () => clearTimeout(t);
  }, [load]);
  useEffect(() => {
    localStorage.setItem(
      "pulse-preferences",
      JSON.stringify({ theme, auto, interval, visible }),
    );
    document.documentElement.dataset.theme = theme;
  }, [theme, auto, interval, visible]);
  useEffect(() => {
    if (!auto) return;
    const id = window.setInterval(load, interval * 1000);
    return () => window.clearInterval(id);
  }, [auto, interval, load]);
  const updateIncident = async (id: string, status: string) => {
    await fetch(`/api/incidents/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, note: `Status changed to ${status}` }),
    });
    load();
  };
  const createIncident = async () => {
    if (!newTitle || !newService) return;
    await fetch("/api/incidents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newTitle,
        service: newService,
        severity: newSeverity,
        description: "Created from Pulse alert center",
      }),
    });
    setNewTitle("");
    load();
  };
  const saveThresholds = async () => {
    const r = await fetch("/api/thresholds", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(thresholds),
    });
    if (!r.ok) setError("Thresholds were not saved");
    else load();
  };
  const saveEdge = async () => {
    if (!edgeFrom || !edgeTo || edgeFrom === edgeTo) return;
    const next = [
      ...edges,
      {
        from: edgeFrom,
        to: edgeTo,
        label: edgeLabel,
        confidence: "user-configured",
      },
    ];
    const r = await fetch("/api/dependencies", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ edges: next }),
    });
    if (r.ok) setEdges(await r.json());
  };
  const removeEdge = async (index: number) => {
    const next = edges.filter((_, i) => i !== index);
    const r = await fetch("/api/dependencies", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ edges: next }),
    });
    if (r.ok) setEdges(await r.json());
  };
  const recordAlert = async (a: Anomaly) => {
    await fetch("/api/alert-history", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...a, action: "reviewed" }),
    });
    load();
  };
  const exportUrl = `/api/export.csv?${query}`;
  const delta = (key: string) => comparison?.metrics?.[key];
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">P</span>
          <span>
            pulse<span className="brand-dot">.</span>
          </span>
        </div>
        <div className="workspace-label">OPERATIONS</div>
        {[
          ["overview", "Overview", Activity],
          ["anomalies", "Anomalies", Zap],
          ["incidents", "Incidents", Bell],
          ["dependencies", "Dependencies", GitBranch],
          ["settings", "Settings", Settings],
        ].map(([id, label, Icon]: any) => (
          <button
            key={id}
            className={`nav-item ${activeTab === id ? "active" : ""}`}
            onClick={() => {
              setActiveTab(id);
              document
                .getElementById(id)
                ?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
        <div className="sidebar-bottom">
          <i />{" "}
          <div>
            <b>Snapshot connected</b>
            <small>Oct 2026 · 30 days</small>
          </div>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div className="breadcrumb">
            Workspace <span>/</span> <b>Operations intelligence</b>
          </div>
          <div className="top-actions">
            <span className="live-pill">
              <i /> {auto ? `AUTO · ${interval}s` : "DATA SNAPSHOT"}
            </span>
            <button className="icon-btn" title="Refresh" onClick={load}>
              <RefreshCw size={15} />
            </button>
            <button
              className="icon-btn"
              title="Toggle theme"
              onClick={() => setTheme(theme === "light" ? "dark" : "light")}
            >
              {theme === "light" ? <Moon size={15} /> : <Sun size={15} />}
            </button>
            <a className="export-btn" href={exportUrl}>
              <Download size={14} /> Export CSV
            </a>
          </div>
        </header>
        <section className="page-heading">
          <div>
            <div className="eyebrow">
              PULSE OPERATIONS CENTER <span>/ INTELLIGENCE</span>
            </div>
            <h1>
              Make the next move<span>.</span>
            </h1>
            <p className="subtitle">
              Usage, reliability, incidents and cost — in one operational view.
            </p>
          </div>
          <div className="updated">
            <span>
              LAST UPDATED<strong>{lastUpdated || "Loading"}</strong>
            </span>
          </div>
        </section>
        <section className="filters panel">
          <div className="filter-title">
            <SlidersHorizontal size={15} />
            <b>Explore</b>
          </div>
          <label>
            {" "}
            SERVICE
            <select
              value={service}
              onChange={(e) => setService(e.target.value)}
            >
              <option value="all">All services</option>
              {services.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            {" "}
            FROM
            <input
              type="date"
              value={from}
              max={to}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label>
            {" "}
            TO
            <input
              type="date"
              value={to}
              min={from}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
          <label className="search-field">
            {" "}
            SEARCH
            <div>
              <Search size={14} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Service or region"
              />
            </div>
          </label>
          <button
            className="text-btn"
            onClick={() => {
              setService("all");
              setFrom("2026-10-01");
              setTo("2026-10-30");
              setSearch("");
            }}
          >
            Reset
          </button>
        </section>
        {error && <div className="error-banner">{error}</div>}
        <section id="overview" className="section-head">
          <div>
            <h2>Operational overview</h2>
            <p>
              {data?.meta.services ?? 0} services · {data?.meta.records ?? 0}{" "}
              daily service records · {data?.dataQuality.totalIssues ?? 0}{" "}
              data-quality flags
            </p>
          </div>
          <span className="muted-label">LIVE FILTERED VIEW</span>
        </section>
        <section className="kpi-grid">
          <Kpi
            label="Requests"
            value={data ? compact.format(data.kpis.requests) : "—"}
            sub="Total request volume"
          />
          <Kpi
            label="Error rate"
            value={data ? pct(data.kpis.errorRate) : "—"}
            sub={`${data?.kpis.errors.toLocaleString() ?? "—"} recorded errors`}
          />
          <Kpi
            label="Average daily p95"
            value={
              data?.kpis.avgP95 === null || !data
                ? "—"
                : `${Math.round(data.kpis.avgP95)} ms`
            }
            sub="Mean of available daily p95 values"
          />
          <Kpi
            label="Tracked spend"
            value={data ? money(data.kpis.cost) : "—"}
            sub={
              data
                ? `${money(data.kpis.costPer1k)} / 1K requests`
                : "Valid cost records only"
            }
          />
        </section>
        <section className="two-col">
          {visible.traffic && (
            <article className="panel block">
              <Head
                title="Traffic trend"
                sub="Daily requests across the selected period"
              />
              <Chart points={data?.daily ?? []} />
            </article>
          )}
          {visible.insights && (
            <article className="panel block">
              <Head
                title="Decision signals"
                sub="Highest-impact observations"
              />
              {data?.insights.map((x) => (
                <div className="signal" key={x.title}>
                  <b>{x.title}</b>
                  <p>{x.message}</p>
                </div>
              ))}
            </article>
          )}
        </section>
        <section className="panel block">
          <div className="panel-heading">
            <Head
              title="Period comparison"
              sub={
                comparison
                  ? `${comparison.currentRange.from} → ${comparison.currentRange.to} vs ${comparison.previousRange.from} → ${comparison.previousRange.to}`
                  : "Compare current range with the immediately preceding period"
              }
            />
            <ArrowDownUp size={17} />
          </div>
          <div className="comparison-grid">
            {["requests", "errors", "errorRate", "avgP95", "cost"].map((k) => {
              const d = delta(k);
              return (
                <div className="compare-cell" key={k}>
                  <small>{k === "avgP95" ? "AVG P95" : k.toUpperCase()}</small>
                  <b>
                    {d
                      ? k === "cost"
                        ? money(d.current)
                        : k === "errorRate"
                          ? pct(d.current)
                          : k === "avgP95"
                            ? `${Math.round(d.current)} ms`
                            : compact.format(d.current)
                      : "—"}
                  </b>
                  <span
                    className={
                      d?.changePct > 0
                        ? k === "requests"
                          ? "positive"
                          : "negative"
                        : "positive"
                    }
                  >
                    {d?.changePct === null
                      ? "No prior baseline"
                      : `${d?.changePct > 0 ? "+" : ""}${d?.changePct}% vs prior`}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
        {visible.cost && (
          <section className="panel block">
            <Head
              title="Cost intelligence"
              sub="Service-level spend, unit economics and relative contribution"
            />
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>SERVICE</th>
                    <th>REQUESTS</th>
                    <th>SPEND</th>
                    <th>COST / 1K REQUESTS</th>
                    <th>SPEND SHARE</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {data?.services.map((s) => (
                    <tr key={s.service}>
                      <td>
                        <b>{s.service}</b>
                      </td>
                      <td>{compact.format(s.requests)}</td>
                      <td>{money(s.cost)}</td>
                      <td>{money(s.costPer1k)}</td>
                      <td>
                        <div className="bar">
                          <i
                            style={{
                              width: `${data.kpis.cost ? (s.cost / data.kpis.cost) * 100 : 0}%`,
                            }}
                          />
                        </div>
                      </td>
                      <td>
                        <Link
                          href={`/services/${encodeURIComponent(s.service)}`}
                        >
                          Details <ChevronRight size={12} />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        {visible.services && (
          <section className="panel block">
            <Head
              title="Service health"
              sub="Open a service to inspect its daily performance and signals"
            />
            <div className="service-grid">
              {data?.services.map((s) => (
                <Link
                  className="service-card"
                  href={`/services/${encodeURIComponent(s.service)}`}
                  key={s.service}
                >
                  <div>
                    <Server size={16} />
                    <b>{s.service}</b>
                  </div>
                  <strong>{compact.format(s.requests)}</strong>
                  <small>requests · {pct(s.errorRate)} errors</small>
                  <footer>
                    {s.avgP95 === null
                      ? "No latency data"
                      : `${Math.round(s.avgP95)} ms avg p95`}
                    <ChevronRight size={14} />
                  </footer>
                </Link>
              ))}
            </div>
          </section>
        )}
        <section id="anomalies" className="panel block">
          <Head
            title="Anomaly detection"
            sub={`${anomalies.length} signals detected from rolling seven-day baselines`}
          />
          {anomalies.length === 0 ? (
            <div className="empty">
              No anomalies meet the configured detection rules for this period.
            </div>
          ) : (
            <div className="alert-list">
              {anomalies.map((a) => (
                <div className="alert-row" key={a.id}>
                  <span className={`severity ${a.severity}`}>{a.severity}</span>
                  <div>
                    <b>
                      {a.title} · {a.service}
                    </b>
                    <p>
                      {a.date} — {a.detail}
                    </p>
                  </div>
                  <button className="small-btn" onClick={() => recordAlert(a)}>
                    Add to history
                  </button>
                  <button
                    className="small-btn primary"
                    onClick={() => {
                      setNewTitle(`${a.title}: ${a.service}`);
                      setNewService(a.service);
                      setActiveTab("incidents");
                      document
                        .getElementById("incidents")
                        ?.scrollIntoView({ behavior: "smooth" });
                    }}
                  >
                    Create incident
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
        <section id="incidents" className="panel block">
          <Head
            title="Incident lifecycle"
            sub="Create, acknowledge and resolve operational incidents"
          />
          <div className="incident-create">
            <input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Incident title"
            />
            <select
              value={newService}
              onChange={(e) => setNewService(e.target.value)}
            >
              <option value="">Choose service</option>
              {services.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <select
              value={newSeverity}
              onChange={(e) => setNewSeverity(e.target.value)}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
            <button className="primary-btn" onClick={createIncident}>
              Create incident
            </button>
          </div>
          {incidents.length === 0 ? (
            <div className="empty">No incidents recorded yet.</div>
          ) : (
            incidents.map((i) => (
              <div className="incident-row" key={i.id}>
                <div>
                  <b>{i.title}</b>
                  <p>
                    {i.service} · {i.severity} ·{" "}
                    {new Date(i.createdAt).toLocaleString()}
                  </p>
                  <small>{i.events.length} lifecycle events</small>
                </div>
                <span className={`status ${i.status}`}>{i.status}</span>
                <div className="row-actions">
                  {i.status === "open" && (
                    <button
                      onClick={() => updateIncident(i.id, "acknowledged")}
                    >
                      Acknowledge
                    </button>
                  )}
                  {i.status !== "resolved" && (
                    <button onClick={() => updateIncident(i.id, "resolved")}>
                      Resolve
                    </button>
                  )}
                  {i.status === "resolved" && (
                    <button onClick={() => updateIncident(i.id, "open")}>
                      Reopen
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </section>
        <section className="panel block">
          <Head
            title="Alert history"
            sub="A durable audit trail of signals explicitly added to history"
          />
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>TIME</th>
                  <th>ALERT</th>
                  <th>SERVICE</th>
                  <th>SEVERITY</th>
                  <th>ACTION</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id}>
                    <td>{new Date(h.recordedAt).toLocaleString()}</td>
                    <td>{h.title}</td>
                    <td>{h.service}</td>
                    <td>{h.severity}</td>
                    <td>{h.action}</td>
                  </tr>
                ))}
                {!history.length && (
                  <tr>
                    <td colSpan={5} className="empty">
                      No alert history yet. Add an anomaly to begin.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
        <section id="dependencies" className="panel block">
          <Head
            title="Service dependency map"
            sub="Suggested relationships — validate these against your actual service topology"
          />
          <div className="dependency-map">
            {services.map((s) => (
              <div className="dependency-node" key={s}>
                <Server size={14} />
                {s}
                <small>
                  {edges.filter((e) => e.from === s || e.to === s).length} links
                </small>
              </div>
            ))}
          </div>
          <div className="edge-list">
            {edges.map((e, i) => (
              <span key={i}>
                <b>{e.from}</b> → <b>{e.to}</b>
                <small>
                  {e.label} · {e.confidence}
                </small>
                <button className="edge-remove" onClick={() => removeEdge(i)}>
                  Remove
                </button>
              </span>
            ))}
          </div>
          <div className="incident-create">
            <select
              value={edgeFrom}
              onChange={(e) => setEdgeFrom(e.target.value)}
            >
              <option value="">Source service</option>
              {services.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <select value={edgeTo} onChange={(e) => setEdgeTo(e.target.value)}>
              <option value="">Target service</option>
              {services.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <input
              value={edgeLabel}
              onChange={(e) => setEdgeLabel(e.target.value)}
              placeholder="Relationship label"
            />
            <button className="primary-btn" onClick={saveEdge}>
              Add relationship
            </button>
          </div>
          <p className="note">
            The dataset contains usage metrics, not call traces or topology
            metadata. These are editable suggested links, not observed
            dependencies.
          </p>
        </section>
        <section id="settings" className="panel block">
          <Head
            title="Pulse settings"
            sub="Configure alert thresholds, refresh behavior and dashboard layout"
          />
          <div className="settings-grid">
            <div>
              <h4>Alert thresholds</h4>
              <label>
                Error rate trigger (%)
                <input
                  type="number"
                  min="0.1"
                  step="0.1"
                  value={thresholds.errorRatePct}
                  onChange={(e) =>
                    setThresholds({
                      ...thresholds,
                      errorRatePct: +e.target.value,
                    })
                  }
                />
              </label>
              <label>
                Latency trigger (ms)
                <input
                  type="number"
                  min="1"
                  value={thresholds.latencyMs}
                  onChange={(e) =>
                    setThresholds({ ...thresholds, latencyMs: +e.target.value })
                  }
                />
              </label>
              <label>
                Traffic spike multiplier
                <input
                  type="number"
                  min="1.1"
                  step="0.1"
                  value={thresholds.trafficMultiplier}
                  onChange={(e) =>
                    setThresholds({
                      ...thresholds,
                      trafficMultiplier: +e.target.value,
                    })
                  }
                />
              </label>
              <button className="primary-btn" onClick={saveThresholds}>
                Save thresholds
              </button>
            </div>
            <div>
              <h4>Refresh & appearance</h4>
              <label className="check">
                <input
                  type="checkbox"
                  checked={auto}
                  onChange={(e) => setAuto(e.target.checked)}
                />{" "}
                Auto-refresh dashboard
              </label>
              <label>
                Refresh interval
                <select
                  value={interval}
                  onChange={(e) => setIntervalValue(+e.target.value)}
                >
                  <option value={15}>15 seconds</option>
                  <option value={30}>30 seconds</option>
                  <option value={60}>1 minute</option>
                  <option value={300}>5 minutes</option>
                </select>
              </label>
              <label>
                Theme
                <select
                  value={theme}
                  onChange={(e) => setTheme(e.target.value)}
                >
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                </select>
              </label>
            </div>
            <div>
              <h4>Dashboard customization</h4>
              {Object.entries(visible).map(([k, v]) => (
                <label className="check" key={k}>
                  <input
                    type="checkbox"
                    checked={v}
                    onChange={(e) =>
                      setVisible({ ...visible, [k]: e.target.checked })
                    }
                  />{" "}
                  Show {k}
                </label>
              ))}
              <button
                className="text-btn"
                onClick={() =>
                  setVisible({
                    traffic: true,
                    insights: true,
                    services: true,
                    cost: true,
                    anomalies: true,
                  })
                }
              >
                Restore default layout
              </button>
            </div>
          </div>
        </section>
        <footer>
          <span>Pulse 2.0 · Operations intelligence</span>
          <span>
            {data?.dataQuality.totalIssues ?? 0} data-quality flags ·{" "}
            {loading ? "Refreshing…" : "Ready"}
          </span>
        </footer>
      </main>
    </div>
  );
}
function Kpi({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <article className="kpi-card">
      <small>{label}</small>
      <strong>{value}</strong>
      <span>{sub}</span>
    </article>
  );
}
function Head({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="panel-heading">
      <div>
        <h3>{title}</h3>
        <p>{sub}</p>
      </div>
    </div>
  );
}
