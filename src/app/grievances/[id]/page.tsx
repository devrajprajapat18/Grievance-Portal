"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Shell } from "@/components/shell";
import { useAuth } from "@/components/providers";

async function post(url: string, body?: any) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Request failed");
  return d;
}

export default function GrievanceDetail() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [g, setG] = useState<any>(null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [note, setNote] = useState("");
  const [isInternal, setIsInternal] = useState(false);
  const [resolution, setResolution] = useState("");

  const load = async () => {
    setErr("");
    const r = await fetch(`/api/grievances/${id}`);
    const d = await r.json();
    if (!r.ok) setErr(d.error || "Failed"); else setG(d.grievance);
  };
  useEffect(() => { if (id) load(); }, [id]);

  const act = async (fn: () => Promise<any>) => {
    try { setErr(""); await fn(); await load(); }
    catch (e: any) { setErr(e.message); }
  };

  if (!g) return <Shell><div>{err || "Loading..."}</div></Shell>;
  const role = user?.role;
  const isAssignee = user?.id === g.currentAssigneeId;
  const isContractorOwner = role === "CONTRACTOR" && user?.id === g.raisedById;
  const canOfficerAct = isAssignee && ["L1_OFFICER","L2_OFFICER","L3_OFFICER","ADMIN"].includes(role || "");

  return (
    <Shell>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div>
          <h1 style={{ fontSize: 28, fontWeight: 700 }}>{g.grievanceNumber}</h1>
          <div style={{ color: "var(--muted)" }}>{g.subject}</div>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span className="badge">{g.status}</span>
          <span className="badge">{g.currentLevel > 3 ? "Breached" : `Level ${g.currentLevel}`}</span>
        </div>
      </div>
      {err && <div style={{ color: "var(--danger)", marginTop: 8 }}>{err}</div>}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 16, marginTop: 16 }}>
        <div className="card">
          <h3 style={{ fontWeight: 700, marginBottom: 8 }}>Details</h3>
          <div><b>Company:</b> {g.company?.name}</div>
          <div><b>Package:</b> {g.package?.code} - {g.package?.name}</div>
          <div><b>Category:</b> {g.category}</div>
          <div><b>Amount:</b> {g.amountInvolved ?? "-"}</div>
          <div><b>Reference:</b> {g.relatedReference || "-"}</div>
          <div><b>Submitted:</b> {new Date(g.submittedAt).toLocaleString()}</div>
          <div><b>Acknowledged:</b> {g.acknowledgedAt ? new Date(g.acknowledgedAt).toLocaleString() : "-"}</div>
          <div><b>Description:</b> {g.description}</div>
        </div>
        <div className="card">
          <h3 style={{ fontWeight: 700, marginBottom: 8 }}>SLA / Deadlines</h3>
          <div><b>Original Deadline:</b> {new Date(g.originalDeadline).toLocaleString()}</div>
          <div><b>Current Deadline:</b> {new Date(g.currentDeadline).toLocaleString()}</div>
          <div><b>Ack Deadline:</b> {g.ackDeadline ? new Date(g.ackDeadline).toLocaleString() : "-"}</div>
          <div><b>Paused:</b> {g.pauseStartedAt ? `Yes, since ${new Date(g.pauseStartedAt).toLocaleString()}` : "No"}</div>
          <div><b>Total Paused Working Days:</b> {g.totalPausedWorkingDays}</div>
          <div><b>Current Assignee:</b> {g.currentAssignee?.name || "-"}</div>
          <div><b>Resolved At:</b> {g.resolvedAt ? new Date(g.resolvedAt).toLocaleString() : "-"}</div>
          <div><b>Auto Close At:</b> {g.autoCloseAt ? new Date(g.autoCloseAt).toLocaleString() : "-"}</div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h3 style={{ fontWeight: 700, marginBottom: 8 }}>Actions</h3>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
          {canOfficerAct && g.status === "SUBMITTED" && <button className="btn" onClick={() => act(() => post(`/api/grievances/${g.id}/acknowledge`))}>Acknowledge</button>}
          {canOfficerAct && ["ACKNOWLEDGED","REOPENED"].includes(g.status) && <button className="btn" onClick={() => act(() => post(`/api/grievances/${g.id}/review`))}>Mark Under Review</button>}
          {canOfficerAct && ["ACKNOWLEDGED","UNDER_REVIEW","REOPENED"].includes(g.status) && <button className="btn secondary" onClick={() => act(() => post(`/api/grievances/${g.id}/request-info`, { message: msg || "Please provide more information." }))}>Request Info (Pause)</button>}
          {canOfficerAct && ["ACKNOWLEDGED","UNDER_REVIEW","REOPENED"].includes(g.status) && <button className="btn" onClick={() => act(() => post(`/api/grievances/${g.id}/resolve`, { resolutionText: resolution || "Resolved by officer." }))}>Resolve</button>}
          {isContractorOwner && g.status === "AWAITING_CONTRACTOR" && <button className="btn" onClick={() => act(() => post(`/api/grievances/${g.id}/reply`, { message: msg || "Information provided." }))}>Reply (Resume Clock)</button>}
          {isContractorOwner && g.status === "RESOLVED" && <button className="btn" onClick={() => act(() => post(`/api/grievances/${g.id}/close`))}>Accept & Close</button>}
          {isContractorOwner && g.status === "RESOLVED" && <button className="btn danger" onClick={() => act(() => post(`/api/grievances/${g.id}/reopen`, { reason: msg || "Disputed by contractor" }))}>Reopen</button>}
        </div>
        <div style={{ display: "grid", gap: 8, maxWidth: 700 }}>
          <textarea placeholder="Message / reason / resolution text" value={msg} onChange={e => setMsg(e.target.value)} style={{ width: "100%", minHeight: 70 }} />
          <input placeholder="Resolution text (for Resolve action)" value={resolution} onChange={e => setResolution(e.target.value)} />
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h3 style={{ fontWeight: 700, marginBottom: 8 }}>Notes</h3>
        <div style={{ display: "grid", gap: 8, marginBottom: 12 }}>
          <textarea placeholder="Add note" value={note} onChange={e => setNote(e.target.value)} style={{ width: "100%", minHeight: 60 }} />
          {role !== "CONTRACTOR" && <label><input type="checkbox" checked={isInternal} onChange={e => setIsInternal(e.target.checked)} /> Internal note (hidden from contractor)</label>}
          <div><button className="btn secondary" onClick={() => act(async () => { await post(`/api/grievances/${g.id}/notes`, { content: note, isInternal }); setNote(""); })}>Add Note</button></div>
        </div>
        {(g.notes || []).map((n: any) => (
          <div key={n.id} style={{ borderTop: "1px solid var(--line)", padding: "8px 0" }}>
            <div style={{ fontSize: 12, color: "var(--muted)" }}>{n.author?.name} {n.isInternal ? <span className="badge">INTERNAL</span> : null} - {new Date(n.createdAt).toLocaleString()}</div>
            <div>{n.content}</div>
          </div>
        ))}
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h3 style={{ fontWeight: 700, marginBottom: 8 }}>Audit Trail</h3>
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Old</th><th>New</th></tr></thead>
            <tbody>
              {(g.auditLogs || []).map((a: any) => (
                <tr key={a.id}><td>{new Date(a.createdAt).toLocaleString()}</td><td>{a.actor?.name || "System"}</td><td>{a.action}</td><td style={{ fontSize: 12 }}>{a.oldValue}</td><td style={{ fontSize: 12 }}>{a.newValue}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Shell>
  );
}
