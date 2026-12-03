"use client";
import { useEffect, useState } from "react";
import { Shell } from "@/components/shell";

export default function DashboardPage() {
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState("");
  useEffect(() => { fetch("/api/dashboard").then(r=>r.json()).then(x=>{ if(x.error) setErr(x.error); else setD(x); }); }, []);
  return (
    <Shell>
      <h1 style={{ fontSize: 28, fontWeight: 700, marginBottom: 16 }}>Dashboard</h1>
      {err && <div style={{ color: "var(--danger)" }}>{err}</div>}
      {d && <>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px,1fr))", gap: 16 }}>
          <div className="card"><div style={{ color: "var(--muted)" }}>Total Open</div><div style={{ fontSize: 32, fontWeight: 700 }}>{d.totalOpen}</div></div>
          <div className="card"><div style={{ color: "var(--muted)" }}>Avg Resolution (working days)</div><div style={{ fontSize: 32, fontWeight: 700 }}>{Number(d.avgResolutionDays).toFixed(2)}</div></div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px,1fr))", gap: 16, marginTop: 16 }}>
          <div className="card"><h3 style={{ fontWeight: 700 }}>Open by Level</h3>{Object.entries(d.openByLevel||{}).map(([k,v]:any)=><div key={k}>Level {k}: {v}</div>)}</div>
          <div className="card"><h3 style={{ fontWeight: 700 }}>Open by Category</h3>{Object.entries(d.openByCategory||{}).map(([k,v]:any)=><div key={k}>{k}: {v}</div>)}</div>
          <div className="card"><h3 style={{ fontWeight: 700 }}>Ageing Buckets (working days)</h3>{Object.entries(d.ageingBuckets||{}).map(([k,v]:any)=><div key={k}>{k}: {v}</div>)}</div>
        </div>
        <div className="card" style={{ marginTop: 16 }}>
          <h3 style={{ fontWeight: 700, marginBottom: 8 }}>Breach Rate per Officer</h3>
          <table><thead><tr><th>Officer</th><th>Total</th><th>Breached</th><th>Rate</th></tr></thead>
            <tbody>{(d.breachRate||[]).map((r:any)=><tr key={r.officerId}><td>{r.name}</td><td>{r.total}</td><td>{r.breached}</td><td>{(r.rate*100).toFixed(1)}%</td></tr>)}</tbody>
          </table>
        </div>
      </>}
    </Shell>
  );
}
