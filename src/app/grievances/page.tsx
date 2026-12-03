"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Shell } from "@/components/shell";
import { useAuth } from "@/components/providers";

export default function GrievancesPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [err, setErr] = useState("");
  const load = async () => {
    const r = await fetch("/api/grievances");
    const d = await r.json();
    if (!r.ok) setErr(d.error); else setItems(d.grievances || []);
  };
  useEffect(() => { load(); }, []);
  return (
    <Shell>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <h1 style={{ fontSize: 28, fontWeight: 700 }}>Grievances</h1>
        {user?.role === "CONTRACTOR" && <Link href="/grievances/new" className="btn">Raise Grievance</Link>}
      </div>
      {err && <div style={{ color: "var(--danger)" }}>{err}</div>}
      <div className="card" style={{ overflowX: "auto" }}>
        <table>
          <thead><tr><th>No.</th><th>Subject</th><th>Category</th><th>Package</th><th>Status</th><th>Level</th><th>Current Deadline</th><th>Assignee</th></tr></thead>
          <tbody>
            {items.map(g => (
              <tr key={g.id}>
                <td><Link href={`/grievances/${g.id}`}>{g.grievanceNumber}</Link></td>
                <td>{g.subject}</td>
                <td>{g.category}</td>
                <td>{g.package?.code}</td>
                <td><span className="badge">{g.status}</span></td>
                <td>{g.currentLevel > 3 ? "Breached" : `L${g.currentLevel}`}</td>
                <td>{new Date(g.currentDeadline).toLocaleString()}</td>
                <td>{g.currentAssignee?.name || "-"}</td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={8} style={{ color: "var(--muted)" }}>No grievances found.</td></tr>}
          </tbody>
        </table>
      </div>
    </Shell>
  );
}
