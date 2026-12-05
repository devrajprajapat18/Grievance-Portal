"use client";
import { useEffect, useState } from "react";
import { Shell } from "@/components/shell";
import { CATEGORY_LABELS, ROLE_LABELS } from "@/lib/ui-format";

interface BreachRow {
  officerId: string;
  name: string;
  role: string;
  total: number;
  breached: number;
  rate: number;
}

interface DashboardData {
  totalOpen: number;
  resolvedPendingClose: number;
  avgResolutionDays: number;
  openByLevel: Record<string, number>;
  openByCategory: Record<string, number>;
  ageingBuckets: Record<string, number>;
  breachRate: BreachRow[];
}

function BarGroup({
  title,
  entries,
  color = "var(--primary)",
}: {
  title: string;
  entries: Array<{ label: string; value: number; barColor?: string }>;
  color?: string;
}) {
  const max = Math.max(1, ...entries.map((e) => e.value));
  return (
    <div className="card">
      <h3 className="card-title">{title}</h3>
      {entries.length === 0 ? (
        <div style={{ color: "var(--muted)", fontSize: 13.5 }}>No open grievances.</div>
      ) : (
        <div>
          {entries.map((e) => (
            <div key={e.label} className="bar-row">
              <span style={{ fontWeight: 500, color: "#334155" }}>{e.label}</span>
              <div className="bar-track">
                <div
                  className="bar-fill"
                  style={{
                    width: `${Math.round((e.value / max) * 100)}%`,
                    background: e.barColor || color,
                  }}
                />
              </div>
              <span style={{ fontWeight: 700, minWidth: 24, textAlign: "right" }}>{e.value}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function DashboardPage() {
  const [d, setD] = useState<DashboardData | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/dashboard")
      .then((r) => r.json())
      .then((x) => {
        if (!active) return;
        if (x.error) setErr(x.error);
        else setD(x);
      });
    return () => {
      active = false;
    };
  }, []);

  const levelEntries = d
    ? Object.entries(d.openByLevel || {}).map(([k, v]) => ({
        label: k === "Breached" ? "Breached (L4)" : `Level ${k}`,
        value: v,
        barColor: k === "Breached" ? "var(--danger)" : k === "3" ? "#ea580c" : k === "2" ? "var(--warn)" : "var(--primary)",
      }))
    : [];

  const categoryEntries = d
    ? Object.entries(d.openByCategory || {}).map(([k, v]) => ({
        label: CATEGORY_LABELS[k] || k,
        value: v,
      }))
    : [];

  const ageingEntries = d
    ? [
        { label: "0–7 working days", value: d.ageingBuckets["0-7"] ?? 0, barColor: "var(--ok)" },
        { label: "8–15 working days", value: d.ageingBuckets["8-15"] ?? 0, barColor: "var(--primary)" },
        { label: "16–30 working days", value: d.ageingBuckets["16-30"] ?? 0, barColor: "var(--warn)" },
        { label: ">30 working days", value: d.ageingBuckets[">30"] ?? 0, barColor: "var(--danger)" },
      ]
    : [];

  return (
    <Shell>
      <div className="page-header">
        <div>
          <h1 className="page-title">SLA &amp; Escalation Dashboard</h1>
          <div className="page-subtitle">
            Live backlog ageing, escalation levels, and officer SLA compliance in working days
          </div>
        </div>
      </div>

      {err && <div className="alert alert-error">{err}</div>}
      {!d && !err && <div className="card">Loading dashboard metrics...</div>}

      {d && (
        <>
          <div className="stat-grid">
            <div className="stat-card">
              <div className="stat-label">Total Open (incl. Breached)</div>
              <div className="stat-value" style={{ color: "var(--primary)" }}>{d.totalOpen}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Resolved (Awaiting Closure)</div>
              <div className="stat-value" style={{ color: "var(--ok)" }}>{d.resolvedPendingClose ?? 0}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Avg Resolution Time</div>
              <div className="stat-value">
                {Number(d.avgResolutionDays).toFixed(2)}{" "}
                <span style={{ fontSize: 14, fontWeight: 600, color: "var(--muted)" }}>working days</span>
              </div>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
            <BarGroup title="Open Grievances by Level" entries={levelEntries} />
            <BarGroup title="Ageing Buckets (Working Days)" entries={ageingEntries} />
            <BarGroup title="Open Grievances by Category" entries={categoryEntries} color="#4f46e5" />
          </div>

          <div className="card" style={{ marginTop: 16, padding: 0, overflow: "hidden" }}>
            <div style={{ padding: "16px 20px 10px" }}>
              <h3 className="card-title" style={{ marginBottom: 0 }}>SLA Breach Rate per Officer</h3>
            </div>
            <div style={{ overflowX: "auto" }}>
              <table>
                <thead>
                  <tr>
                    <th>Officer</th>
                    <th>Role</th>
                    <th>Handled at Level</th>
                    <th>Missed / Escalated</th>
                    <th>Breach Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {(d.breachRate || []).map((r) => (
                    <tr key={r.officerId}>
                      <td style={{ fontWeight: 600 }}>{r.name}</td>
                      <td>{ROLE_LABELS[r.role] || r.role}</td>
                      <td>{r.total}</td>
                      <td>{r.breached}</td>
                      <td style={{ minWidth: 170 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <div className="bar-track" style={{ flex: 1 }}>
                            <div
                              className="bar-fill"
                              style={{
                                width: `${Math.round(r.rate * 100)}%`,
                                background: r.rate > 0.25 ? "var(--danger)" : r.rate > 0 ? "var(--warn)" : "var(--ok)",
                              }}
                            />
                          </div>
                          <span style={{ fontWeight: 700, minWidth: 46, textAlign: "right" }}>
                            {(r.rate * 100).toFixed(1)}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {d.breachRate.length === 0 && (
                    <tr>
                      <td colSpan={5} style={{ color: "var(--muted)", textAlign: "center" }}>
                        No officer data yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </Shell>
  );
}
