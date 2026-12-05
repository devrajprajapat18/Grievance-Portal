"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Shell } from "@/components/shell";
import { useAuth } from "@/components/providers";
import {
  CATEGORY_LABELS,
  STATUS_LABELS,
  fmtINR,
  fmtIST,
  levelBadgeClass,
  statusBadgeClass,
} from "@/lib/ui-format";

const STATUSES = [
  "",
  "SUBMITTED",
  "ACKNOWLEDGED",
  "UNDER_REVIEW",
  "AWAITING_CONTRACTOR",
  "RESOLVED",
  "CLOSED",
  "REOPENED",
  "BREACHED",
];
const CATEGORIES = [
  "",
  "PAYMENT_DELAY",
  "RFI_INSPECTION_DELAY",
  "DRAWING_APPROVAL_DELAY",
  "LAND_SITE_HINDRANCE",
  "UTILITY_SHIFTING",
  "EXTENSION_OF_TIME",
  "OTHER",
];

interface GrievanceRow {
  id: string;
  grievanceNumber: string;
  subject: string;
  category: string;
  status: string;
  currentLevel: number;
  amountInvolved: string | number | null;
  relatedReference: string | null;
  originalDeadline: string;
  currentDeadline: string;
  pauseStartedAt: string | null;
  company?: { name: string } | null;
  package?: { code: string; name: string } | null;
  currentAssignee?: { name: string } | null;
}

export default function GrievancesPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<GrievanceRow[]>([]);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [level, setLevel] = useState("");
  const [q, setQ] = useState("");
  const [appliedQ, setAppliedQ] = useState("");

  const buildQuery = (searchText = appliedQ) => {
    const p = new URLSearchParams();
    if (status) p.set("status", status);
    if (category) p.set("category", category);
    if (level) p.set("level", level);
    if (searchText.trim()) p.set("q", searchText.trim());
    return p.toString();
  };

  useEffect(() => {
    let active = true;
    const p = new URLSearchParams();
    if (status) p.set("status", status);
    if (category) p.set("category", category);
    if (level) p.set("level", level);
    if (appliedQ.trim()) p.set("q", appliedQ.trim());
    const qs = p.toString();

    fetch(`/api/grievances${qs ? `?${qs}` : ""}`)
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (!active) return;
        if (!ok) setErr(d.error || "Failed to load");
        else {
          setErr("");
          setItems(d.grievances || []);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [status, category, level, appliedQ]);

  const exportUrl = `/api/grievances/export${buildQuery() ? `?${buildQuery()}` : ""}`;
  const openCount = items.filter((g) => !["CLOSED", "RESOLVED"].includes(g.status)).length;
  const pausedCount = items.filter((g) => g.status === "AWAITING_CONTRACTOR").length;
  const breachedCount = items.filter((g) => g.status === "BREACHED" || g.currentLevel > 3).length;

  return (
    <Shell>
      <div className="page-header">
        <div>
          <h1 className="page-title">Grievances</h1>
          <div className="page-subtitle">
            {user?.role === "CONTRACTOR"
              ? "Track your company's submitted grievances and SLA deadlines"
              : "Review assigned grievances, monitor SLAs, and manage escalations"}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <a href={exportUrl} className="btn secondary">
            Export CSV
          </a>
          {user?.role === "CONTRACTOR" && (
            <Link href="/grievances/new" className="btn">
              + Raise Grievance
            </Link>
          )}
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-label">Matching Grievances</div>
          <div className="stat-value">{items.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Active / Open</div>
          <div className="stat-value" style={{ color: "var(--primary)" }}>{openCount}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Paused (Awaiting Info)</div>
          <div className="stat-value" style={{ color: "var(--warn)" }}>{pausedCount}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Breached</div>
          <div className="stat-value" style={{ color: "var(--danger)" }}>{breachedCount}</div>
        </div>
      </div>

      <div
        className="card"
        style={{
          marginBottom: 16,
          padding: 14,
          display: "flex",
          gap: 10,
          flexWrap: "wrap",
          alignItems: "center",
        }}
      >
        <input
          placeholder="Search number, subject, bill/RFI ref..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") setAppliedQ(q);
          }}
          style={{ flex: "1 1 220px" }}
        />
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          {STATUSES.map((s) => (
            <option key={s || "ALL"} value={s}>
              {s ? STATUS_LABELS[s] || s : "All Statuses"}
            </option>
          ))}
        </select>
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          {CATEGORIES.map((c) => (
            <option key={c || "ALL"} value={c}>
              {c ? CATEGORY_LABELS[c] || c : "All Categories"}
            </option>
          ))}
        </select>
        <select value={level} onChange={(e) => setLevel(e.target.value)}>
          <option value="">All Levels</option>
          <option value="1">Level 1</option>
          <option value="2">Level 2</option>
          <option value="3">Level 3</option>
          <option value="4">Breached</option>
        </select>
        <button className="btn secondary" onClick={() => setAppliedQ(q)}>
          Apply
        </button>
        {(status || category || level || appliedQ) && (
          <button
            className="btn secondary"
            onClick={() => {
              setStatus("");
              setCategory("");
              setLevel("");
              setQ("");
              setAppliedQ("");
            }}
          >
            Reset
          </button>
        )}
      </div>

      {err && <div className="alert alert-error">{err}</div>}

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>Grievance</th>
                <th>Package &amp; Category</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Level</th>
                <th>Current Deadline</th>
                <th>Assignee</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={7} style={{ color: "var(--muted)", textAlign: "center", padding: 28 }}>
                    Loading grievances...
                  </td>
                </tr>
              )}
              {!loading &&
                items.map((g) => {
                  const deadlineShifted = g.originalDeadline !== g.currentDeadline;
                  return (
                    <tr key={g.id}>
                      <td>
                        <Link href={`/grievances/${g.id}`} className="mono" style={{ fontWeight: 700, fontSize: 13 }}>
                          {g.grievanceNumber}
                        </Link>
                        <div style={{ fontWeight: 600, color: "var(--text)", marginTop: 2 }}>{g.subject}</div>
                        <div style={{ fontSize: 12, color: "var(--muted)" }}>
                          {g.company?.name}
                          {g.relatedReference ? ` · Ref: ${g.relatedReference}` : ""}
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{g.package?.code}</div>
                        <div style={{ fontSize: 12, color: "var(--muted)" }}>
                          {CATEGORY_LABELS[g.category] || g.category}
                        </div>
                      </td>
                      <td>{fmtINR(g.amountInvolved)}</td>
                      <td>
                        <span className={statusBadgeClass(g.status)}>
                          {STATUS_LABELS[g.status] || g.status}
                        </span>
                      </td>
                      <td>
                        <span className={levelBadgeClass(g.currentLevel)}>
                          {g.currentLevel > 3 ? "Breached" : `L${g.currentLevel}`}
                        </span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{fmtIST(g.currentDeadline)}</div>
                        {deadlineShifted && (
                          <div style={{ fontSize: 11.5, color: "var(--muted)" }}>
                            Orig: {fmtIST(g.originalDeadline)}
                          </div>
                        )}
                      </td>
                      <td>{g.currentAssignee?.name || "-"}</td>
                    </tr>
                  );
                })}
              {!loading && items.length === 0 && (
                <tr>
                  <td colSpan={7} style={{ color: "var(--muted)", textAlign: "center", padding: 28 }}>
                    No grievances match your current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Shell>
  );
}
