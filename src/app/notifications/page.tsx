"use client";
import { useEffect, useState } from "react";
import { Shell } from "@/components/shell";

export default function NotificationsPage() {
  const [items, setItems] = useState<any[]>([]);
  const load = async () => { const r = await fetch("/api/notifications"); const d = await r.json(); setItems(d.notifications || []); };
  useEffect(() => { load(); }, []);
  const markRead = async () => { await fetch("/api/notifications", { method: "PATCH" }); load(); };
  return (
    <Shell>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <h1 style={{ fontSize: 28, fontWeight: 700 }}>Notifications</h1>
        <button className="btn secondary" onClick={markRead}>Mark all read</button>
      </div>
      <div className="card">
        <table>
          <thead><tr><th>When</th><th>Channel</th><th>Type</th><th>Subject</th><th>Body</th><th>Read</th></tr></thead>
          <tbody>
            {items.map(n => (
              <tr key={n.id}><td>{new Date(n.createdAt).toLocaleString()}</td><td>{n.channel}</td><td>{n.type}</td><td>{n.subject}</td><td>{n.body}</td><td>{n.readAt ? "Yes" : "No"}</td></tr>
            ))}
            {items.length === 0 && <tr><td colSpan={6} style={{ color: "var(--muted)" }}>No notifications.</td></tr>}
          </tbody>
        </table>
      </div>
    </Shell>
  );
}
