"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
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

interface GrievanceNoteItem {
  id: string;
  content: string;
  isInternal: boolean;
  createdAt: string;
  author?: { id: string; name: string; role: string } | null;
}

interface AttachmentItem {
  id: string;
  filename: string;
  size: number;
  isInternal: boolean;
  createdAt: string;
  uploadedBy?: { id: string; name: string } | null;
}

interface AuditLogItem {
  id: string;
  action: string;
  oldValue: string | null;
  newValue: string | null;
  createdAt: string;
  actor?: { id: string; name: string } | null;
}

interface EscalationLogItem {
  id: string;
  fromLevel: number;
  toLevel: number;
  reason: string;
  createdAt: string;
}

interface GrievanceDetailData {
  id: string;
  grievanceNumber: string;
  subject: string;
  description: string;
  category: string;
  status: string;
  currentLevel: number;
  amountInvolved: string | number | null;
  relatedReference: string | null;
  raisedById: string;
  currentAssigneeId: string | null;
  submittedAt: string;
  acknowledgedAt: string | null;
  ackDeadline: string | null;
  ackBreached: boolean;
  originalDeadline: string;
  currentDeadline: string;
  pauseStartedAt: string | null;
  totalPausedWorkingDays: number;
  resolvedAt: string | null;
  resolutionText: string | null;
  autoCloseAt: string | null;
  closedAt: string | null;
  reopenCount: number;
  company?: { name: string } | null;
  package?: { code: string; name: string } | null;
  raisedBy?: { id: string; name: string; email: string } | null;
  assignedL1?: { name: string } | null;
  assignedL2?: { name: string } | null;
  assignedL3?: { name: string } | null;
  currentAssignee?: { name: string } | null;
  linkedTo?: { id: string; grievanceNumber: string; subject: string; status: string } | null;
  linkedFrom?: Array<{ id: string; grievanceNumber: string; subject: string; status: string }>;
  attachments?: AttachmentItem[];
  notes?: GrievanceNoteItem[];
  auditLogs?: AuditLogItem[];
  escalationLogs?: EscalationLogItem[];
}

async function post(url: string, body?: unknown) {
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Request failed");
  return d;
}

const FLOW_STEPS = ["SUBMITTED", "ACKNOWLEDGED", "UNDER_REVIEW", "RESOLVED", "CLOSED"];

export default function GrievanceDetail() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [g, setG] = useState<GrievanceDetailData | null>(null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [note, setNote] = useState("");
  const [isInternal, setIsInternal] = useState(false);
  const [resolution, setResolution] = useState("");
  const [rating, setRating] = useState("5");
  const [attFile, setAttFile] = useState<File | null>(null);
  const [attInternal, setAttInternal] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    const r = await fetch(`/api/grievances/${id}`);
    const d = await r.json();
    if (!r.ok) setErr(d.error || "Failed");
    else {
      setErr("");
      setG(d.grievance);
    }
  }, [id]);

  useEffect(() => {
    let active = true;
    if (!id) return;
    fetch(`/api/grievances/${id}`)
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (!active) return;
        if (!ok) setErr(d.error || "Failed");
        else setG(d.grievance);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      setErr("");
      await fn();
      await load();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Action failed");
    } finally {
      setBusy(false);
    }
  };

  const uploadAttachment = async () => {
    if (!attFile) return;
    const fd = new FormData();
    fd.append("file", attFile);
    if (attInternal) fd.append("isInternal", "true");
    const r = await fetch(`/api/grievances/${id}/attachments`, { method: "POST", body: fd });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "Upload failed");
    setAttFile(null);
    setAttInternal(false);
  };

  if (!g) {
    return (
      <Shell>
        <div className="card">{err ? <div className="alert alert-error" style={{ marginBottom: 0 }}>{err}</div> : "Loading grievance..."}</div>
      </Shell>
    );
  }

  const role = user?.role;
  const isAssignee = user?.id === g.currentAssigneeId;
  const isContractorOwner = role === "CONTRACTOR" && user?.id === g.raisedById;
  const canOfficerAct = isAssignee && ["L1_OFFICER", "L2_OFFICER", "L3_OFFICER", "ADMIN"].includes(role || "");
  const deadlineMoved = g.originalDeadline !== g.currentDeadline;
  const activeFlowIndex = FLOW_STEPS.indexOf(
    g.status === "AWAITING_CONTRACTOR" || g.status === "REOPENED" ? "UNDER_REVIEW" : g.status
  );

  return (
    <Shell>
      <div style={{ marginBottom: 12 }}>
        <Link href="/grievances" style={{ fontSize: 13.5, fontWeight: 600 }}>
          &larr; Back to Grievances
        </Link>
      </div>

      <div className="page-header">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span className="mono" style={{ fontSize: 14, fontWeight: 700, color: "var(--primary)" }}>
              {g.grievanceNumber}
            </span>
            <span className={statusBadgeClass(g.status)}>{STATUS_LABELS[g.status] || g.status}</span>
            <span className={levelBadgeClass(g.currentLevel)}>
              {g.currentLevel > 3 ? "Breached" : `Level ${g.currentLevel}`}
            </span>
            {g.ackBreached && <span className="badge badge-red">Ack SLA Breached</span>}
            {g.pauseStartedAt && <span className="badge badge-amber">Clock Paused</span>}
          </div>
          <h1 className="page-title" style={{ marginTop: 6 }}>{g.subject}</h1>
          <div className="page-subtitle">
            {g.company?.name} · {g.package?.code} ({g.package?.name}) · {CATEGORY_LABELS[g.category] || g.category}
          </div>
        </div>
        <a
          className="btn secondary"
          href={`/api/grievances/${g.id}/ack-letter`}
          target="_blank"
          rel="noreferrer"
        >
          Download Ack Letter (PDF)
        </a>
      </div>

      {/* Workflow Stepper */}
      <div className="card" style={{ marginBottom: 16, padding: "14px 18px" }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {FLOW_STEPS.map((step, i) => {
            const done = activeFlowIndex >= i && g.status !== "BREACHED";
            const isCurrent = FLOW_STEPS[activeFlowIndex] === step;
            return (
              <div key={step} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div
                  style={{
                    padding: "5px 12px",
                    borderRadius: 999,
                    fontSize: 12,
                    fontWeight: 700,
                    background: done ? (isCurrent ? "var(--primary)" : "#dbeafe") : "#f1f5f9",
                    color: done ? (isCurrent ? "#ffffff" : "#1d4ed8") : "#64748b",
                  }}
                >
                  {i + 1}. {STATUS_LABELS[step]}
                </div>
                {i < FLOW_STEPS.length - 1 && <span style={{ color: "#cbd5e1" }}>&rarr;</span>}
              </div>
            );
          })}
          {g.status === "AWAITING_CONTRACTOR" && (
            <span className="badge badge-amber">Paused: Awaiting Contractor</span>
          )}
          {g.status === "REOPENED" && (
            <span className="badge badge-orange">Reopened (#{g.reopenCount})</span>
          )}
          {g.status === "BREACHED" && (
            <span className="badge badge-red">Escalated Past L3: Breached</span>
          )}
        </div>
      </div>

      {err && <div className="alert alert-error">{err}</div>}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
        <div className="card">
          <h3 className="card-title">Grievance Details</h3>
          <div className="kv-list">
            <div className="kv-row"><span className="kv-key">Company</span><span className="kv-val">{g.company?.name}</span></div>
            <div className="kv-row"><span className="kv-key">Raised By</span><span className="kv-val">{g.raisedBy?.name} ({g.raisedBy?.email})</span></div>
            <div className="kv-row"><span className="kv-key">Package</span><span className="kv-val">{g.package?.code} — {g.package?.name}</span></div>
            <div className="kv-row"><span className="kv-key">Category</span><span className="kv-val">{CATEGORY_LABELS[g.category] || g.category}</span></div>
            <div className="kv-row"><span className="kv-key">Amount Involved</span><span className="kv-val">{fmtINR(g.amountInvolved)}</span></div>
            <div className="kv-row"><span className="kv-key">Related Reference</span><span className="kv-val mono">{g.relatedReference || "-"}</span></div>
            {g.linkedTo && (
              <div className="kv-row">
                <span className="kv-key">Linked To</span>
                <span className="kv-val">
                  <Link href={`/grievances/${g.linkedTo.id}`}>{g.linkedTo.grievanceNumber}</Link>
                </span>
              </div>
            )}
            {g.linkedFrom && g.linkedFrom.length > 0 && (
              <div className="kv-row">
                <span className="kv-key">Linked Follow-ups</span>
                <span className="kv-val">
                  {g.linkedFrom.map((x, idx) => (
                    <span key={x.id}>
                      {idx > 0 ? ", " : ""}
                      <Link href={`/grievances/${x.id}`}>{x.grievanceNumber}</Link>
                    </span>
                  ))}
                </span>
              </div>
            )}
          </div>
          <div style={{ marginTop: 14, padding: 12, background: "var(--surface-subtle)", borderRadius: 8, fontSize: 13.5 }}>
            <div style={{ fontWeight: 700, fontSize: 12, color: "var(--muted)", textTransform: "uppercase", marginBottom: 4 }}>
              Description
            </div>
            <div style={{ whiteSpace: "pre-wrap" }}>{g.description}</div>
          </div>
          {g.resolutionText && (
            <div style={{ marginTop: 12, padding: 12, background: "var(--ok-soft)", border: "1px solid #a7f3d0", borderRadius: 8, fontSize: 13.5 }}>
              <div style={{ fontWeight: 700, fontSize: 12, color: "#065f46", textTransform: "uppercase", marginBottom: 4 }}>
                Official Resolution
              </div>
              <div style={{ whiteSpace: "pre-wrap", color: "#065f46" }}>{g.resolutionText}</div>
            </div>
          )}
        </div>

        <div className="card">
          <h3 className="card-title">SLA Timeline &amp; Ownership (IST)</h3>
          <div className="kv-list">
            <div className="kv-row"><span className="kv-key">Submitted</span><span className="kv-val">{fmtIST(g.submittedAt)}</span></div>
            <div className="kv-row"><span className="kv-key">Ack Deadline (L1: 2d)</span><span className="kv-val">{fmtIST(g.ackDeadline)}</span></div>
            <div className="kv-row"><span className="kv-key">Acknowledged At</span><span className="kv-val">{fmtIST(g.acknowledgedAt)}</span></div>
            <div className="kv-row"><span className="kv-key">Original Deadline</span><span className="kv-val">{fmtIST(g.originalDeadline)}</span></div>
            <div className="kv-row">
              <span className="kv-key">Current Deadline</span>
              <span className="kv-val" style={{ color: deadlineMoved ? "var(--primary)" : undefined }}>
                {fmtIST(g.currentDeadline)}
              </span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Clock Paused</span>
              <span className="kv-val">{g.pauseStartedAt ? `Yes (since ${fmtIST(g.pauseStartedAt)})` : "No"}</span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Total Paused Working Days</span>
              <span className="kv-val">{g.totalPausedWorkingDays} day(s)</span>
            </div>
            <div className="kv-row"><span className="kv-key">Current Assignee</span><span className="kv-val">{g.currentAssignee?.name || "-"}</span></div>
            <div className="kv-row">
              <span className="kv-key">Routing Chain (L1 / L2 / L3)</span>
              <span className="kv-val" style={{ fontSize: 12.5 }}>
                {g.assignedL1?.name || "-"} &rarr; {g.assignedL2?.name || "-"} &rarr; {g.assignedL3?.name || "-"}
              </span>
            </div>
            <div className="kv-row"><span className="kv-key">Resolved At</span><span className="kv-val">{fmtIST(g.resolvedAt)}</span></div>
            <div className="kv-row"><span className="kv-key">Auto-Close At</span><span className="kv-val">{fmtIST(g.autoCloseAt)}</span></div>
            <div className="kv-row"><span className="kv-key">Closed At</span><span className="kv-val">{fmtIST(g.closedAt)}</span></div>
          </div>
          {g.escalationLogs && g.escalationLogs.length > 0 && (
            <div style={{ marginTop: 12, padding: 10, background: "var(--danger-soft)", borderRadius: 8, fontSize: 12.5 }}>
              <div style={{ fontWeight: 700, color: "#991b1b", marginBottom: 4 }}>Escalation History</div>
              {g.escalationLogs.map((e) => (
                <div key={e.id} style={{ color: "#7f1d1d" }}>
                  L{e.fromLevel} &rarr; {e.toLevel > 3 ? "Breached" : `L${e.toLevel}`}: {e.reason} ({fmtIST(e.createdAt)})
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Action Center */}
      {(canOfficerAct || isContractorOwner) && !["CLOSED", "BREACHED"].includes(g.status) && (
        <div className="card" style={{ marginTop: 16 }}>
          <h3 className="card-title">Workflow Actions</h3>
          <div style={{ display: "grid", gap: 10, maxWidth: 780 }}>
            <textarea
              placeholder="Message / clarification / reopen reason / closure feedback..."
              value={msg}
              onChange={(e) => setMsg(e.target.value)}
              style={{ minHeight: 72 }}
            />
            {canOfficerAct && ["ACKNOWLEDGED", "UNDER_REVIEW", "REOPENED"].includes(g.status) && (
              <input
                placeholder="Written resolution reply (required when resolving)..."
                value={resolution}
                onChange={(e) => setResolution(e.target.value)}
              />
            )}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              {canOfficerAct && g.status === "SUBMITTED" && (
                <button className="btn" disabled={busy} onClick={() => act(() => post(`/api/grievances/${g.id}/acknowledge`))}>
                  Acknowledge Grievance
                </button>
              )}
              {canOfficerAct && ["ACKNOWLEDGED", "REOPENED"].includes(g.status) && (
                <button className="btn secondary" disabled={busy} onClick={() => act(() => post(`/api/grievances/${g.id}/review`))}>
                  Mark Under Review
                </button>
              )}
              {canOfficerAct && ["ACKNOWLEDGED", "UNDER_REVIEW", "REOPENED"].includes(g.status) && (
                <button
                  className="btn secondary"
                  disabled={busy}
                  onClick={() =>
                    act(() =>
                      post(`/api/grievances/${g.id}/request-info`, {
                        message: msg || "Please provide additional information.",
                      })
                    )
                  }
                >
                  Request Contractor Info (Pause Clock)
                </button>
              )}
              {canOfficerAct && ["ACKNOWLEDGED", "UNDER_REVIEW", "REOPENED"].includes(g.status) && (
                <button
                  className="btn ok"
                  disabled={busy}
                  onClick={() =>
                    act(() =>
                      post(`/api/grievances/${g.id}/resolve`, {
                        resolutionText: resolution || "Resolved by officer.",
                      })
                    )
                  }
                >
                  Resolve Grievance
                </button>
              )}
              {isContractorOwner && g.status === "AWAITING_CONTRACTOR" && (
                <button
                  className="btn"
                  disabled={busy}
                  onClick={() =>
                    act(() =>
                      post(`/api/grievances/${g.id}/reply`, {
                        message: msg || "Requested information provided.",
                      })
                    )
                  }
                >
                  Submit Reply (Resume Clock)
                </button>
              )}
              {isContractorOwner && g.status === "RESOLVED" && (
                <>
                  <select value={rating} onChange={(e) => setRating(e.target.value)}>
                    <option value="5">Satisfaction: 5/5 (Excellent)</option>
                    <option value="4">Satisfaction: 4/5 (Good)</option>
                    <option value="3">Satisfaction: 3/5 (Fair)</option>
                    <option value="2">Satisfaction: 2/5 (Poor)</option>
                    <option value="1">Satisfaction: 1/5 (Very Poor)</option>
                  </select>
                  <button
                    className="btn ok"
                    disabled={busy}
                    onClick={() =>
                      act(() =>
                        post(`/api/grievances/${g.id}/close`, {
                          satisfactionRating: Number(rating),
                          closureFeedback: msg || undefined,
                        })
                      )
                    }
                  >
                    Accept &amp; Close
                  </button>
                  <button
                    className="btn danger"
                    disabled={busy}
                    onClick={() =>
                      act(() =>
                        post(`/api/grievances/${g.id}/reopen`, {
                          reason: msg || "Disputed by contractor",
                        })
                      )
                    }
                  >
                    Dispute &amp; Reopen
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16, marginTop: 16 }}>
        {/* Attachments */}
        <div className="card">
          <h3 className="card-title">Attachments</h3>
          <div style={{ display: "grid", gap: 8, marginBottom: 14 }}>
            <input type="file" onChange={(e) => setAttFile(e.target.files?.[0] || null)} />
            {role !== "CONTRACTOR" && (
              <label className="inline-check">
                <input
                  type="checkbox"
                  checked={attInternal}
                  onChange={(e) => setAttInternal(e.target.checked)}
                />
                Internal attachment (hidden from contractor)
              </label>
            )}
            <div>
              <button className="btn secondary sm" disabled={!attFile || busy} onClick={() => act(uploadAttachment)}>
                Upload Attachment
              </button>
            </div>
          </div>
          {(g.attachments || []).length === 0 ? (
            <div style={{ color: "var(--muted)", fontSize: 13.5 }}>No attachments uploaded yet.</div>
          ) : (
            <div style={{ display: "grid", gap: 8 }}>
              {(g.attachments || []).map((a) => (
                <div
                  key={a.id}
                  style={{
                    padding: 10,
                    borderRadius: 8,
                    border: "1px solid var(--line)",
                    background: a.isInternal ? "var(--warn-soft)" : "var(--surface-subtle)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <div>
                    <a href={`/api/attachments/${a.id}`} style={{ fontWeight: 600, fontSize: 13.5 }}>
                      {a.filename}
                    </a>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>
                      {Math.ceil(a.size / 1024)} KB · {a.uploadedBy?.name} · {fmtIST(a.createdAt)}
                    </div>
                  </div>
                  {a.isInternal && <span className="badge badge-amber">INTERNAL</span>}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Notes */}
        <div className="card">
          <h3 className="card-title">Notes &amp; Correspondence</h3>
          <div style={{ display: "grid", gap: 8, marginBottom: 14 }}>
            <textarea
              placeholder="Write a public note or internal officer remark..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              style={{ minHeight: 72 }}
            />
            {role !== "CONTRACTOR" && (
              <label className="inline-check">
                <input
                  type="checkbox"
                  checked={isInternal}
                  onChange={(e) => setIsInternal(e.target.checked)}
                />
                Internal note (officers/admin only)
              </label>
            )}
            <div>
              <button
                className="btn secondary sm"
                disabled={!note.trim() || busy}
                onClick={() =>
                  act(async () => {
                    await post(`/api/grievances/${g.id}/notes`, { content: note, isInternal });
                    setNote("");
                  })
                }
              >
                Post Note
              </button>
            </div>
          </div>
          {(g.notes || []).length === 0 ? (
            <div style={{ color: "var(--muted)", fontSize: 13.5 }}>No notes yet.</div>
          ) : (
            <div style={{ display: "grid", gap: 8 }}>
              {(g.notes || []).map((n) => (
                <div
                  key={n.id}
                  style={{
                    padding: 10,
                    borderRadius: 8,
                    border: n.isInternal ? "1px solid #fde68a" : "1px solid var(--line)",
                    background: n.isInternal ? "var(--warn-soft)" : "var(--surface-subtle)",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12, color: "var(--muted)", marginBottom: 4 }}>
                    <span>
                      <b style={{ color: "var(--text)" }}>{n.author?.name}</b> ({n.author?.role})
                    </span>
                    <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      {n.isInternal && <span className="badge badge-amber">INTERNAL</span>}
                      <span>{fmtIST(n.createdAt)}</span>
                    </span>
                  </div>
                  <div style={{ fontSize: 13.5, whiteSpace: "pre-wrap" }}>{n.content}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Audit Trail */}
      <div className="card" style={{ marginTop: 16, padding: 0, overflow: "hidden" }}>
        <div style={{ padding: "16px 20px 10px" }}>
          <h3 className="card-title" style={{ marginBottom: 0 }}>Audit Trail</h3>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>When (IST)</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Previous Value</th>
                <th>New Value</th>
              </tr>
            </thead>
            <tbody>
              {(g.auditLogs || []).map((a) => (
                <tr key={a.id}>
                  <td style={{ whiteSpace: "nowrap" }}>{fmtIST(a.createdAt)}</td>
                  <td>{a.actor?.name || "System Scheduler"}</td>
                  <td><span className="badge badge-slate">{a.action}</span></td>
                  <td className="mono" style={{ fontSize: 11.5, color: "var(--muted)", maxWidth: 280, wordBreak: "break-word" }}>
                    {a.oldValue || "-"}
                  </td>
                  <td className="mono" style={{ fontSize: 11.5, maxWidth: 280, wordBreak: "break-word" }}>
                    {a.newValue || "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Shell>
  );
}
