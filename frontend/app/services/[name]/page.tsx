"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, AlertTriangle, Server } from "lucide-react";
export default function ServiceDetail({
  params,
}: {
  params: { name: string };
}) {
  const name = decodeURIComponent(params.name);
  const [data, setData] = useState<any>(null),
    [error, setError] = useState("");
  useEffect(() => {
    fetch(`/api/services/${encodeURIComponent(name)}`)
      .then(async (r) => {
        const x = await r.json();
        if (!r.ok) throw new Error(x.error);
        setData(x);
      })
      .catch((e) => setError(e.message));
  }, [name]);
  const s = data?.summary;
  return (
    <main className="detail-page">
      <Link href="/" className="back-link">
        <ArrowLeft size={15} /> Back to Pulse
      </Link>
      {error ? (
        <p>{error}</p>
      ) : !data ? (
        <p>Loading service…</p>
      ) : (
        <>
          <div className="detail-title">
            <Server size={23} />
            <div>
              <small>SERVICE DETAIL</small>
              <h1>{name}</h1>
              <p>
                {s.region} · {s.days} daily records
              </p>
            </div>
          </div>
          <div className="kpi-grid">
            <article className="kpi-card">
              <small>Requests</small>
              <strong>{s.requests.toLocaleString()}</strong>
            </article>
            <article className="kpi-card">
              <small>Error rate</small>
              <strong>{s.errorRate.toFixed(2)}%</strong>
            </article>
            <article className="kpi-card">
              <small>Average daily p95</small>
              <strong>
                {s.avgP95 === null ? "—" : `${Math.round(s.avgP95)} ms`}
              </strong>
            </article>
            <article className="kpi-card">
              <small>Tracked cost</small>
              <strong>${s.cost.toFixed(2)}</strong>
            </article>
          </div>
          <section className="panel block">
            <h3>Daily service performance</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>DATE</th>
                    <th>REQUESTS</th>
                    <th>ERRORS</th>
                    <th>COST</th>
                  </tr>
                </thead>
                <tbody>
                  {data.daily.map((d: any) => (
                    <tr key={d.date}>
                      <td>{d.date}</td>
                      <td>{d.requests.toLocaleString()}</td>
                      <td>{d.errors.toLocaleString()}</td>
                      <td>${d.cost.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="panel block">
            <h3>
              <AlertTriangle size={16} /> Service anomalies
            </h3>
            {data.anomalies.length ? (
              data.anomalies.map((a: any) => (
                <p key={a.id}>
                  <b>
                    {a.date} · {a.title}
                  </b>{" "}
                  — {a.detail}
                </p>
              ))
            ) : (
              <p>No anomalies detected with current thresholds.</p>
            )}
          </section>
          <section className="panel block">
            <h3>Data quality notes</h3>
            {data.dataQuality.length ? (
              data.dataQuality.map((x: any, i: number) => (
                <p key={i}>
                  {x.type} · {x.date ?? "n/a"}
                </p>
              ))
            ) : (
              <p>No service-specific data-quality flags.</p>
            )}
          </section>
        </>
      )}
    </main>
  );
}
