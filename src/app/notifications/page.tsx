"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Shell } from "@/components/shell";
import { fmtIST } from "@/lib/ui-format";

interface NotificationItem {
  id: string;
  grievanceId: string | null;
  type: string;
  channel: string;
  subject: string;
  body: string;
  status: string;
  readAt: string | null;
  createdAt: string;
}

export default function NotificationsPage() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [channel, setChannel] = useState<"ALL" | "IN_APP" | "EMAIL">("ALL");
  const [onlyUnread, setOnlyUnread] = useState(false);

  const reload = useCallback(async () => {
    const r = await fetch("/api/notifications");
    const d = await r.json();
    setItems(d.notifications || []);
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/notifications")
      .then((r) => r.json())
      .then((d) => {
        if (active) setItems(d.notifications || []);
      });
    return () => {
      active = false;
    };
  }, []);

  const markRead = async () => {
    await fetch("/api/notifications", { method: "PATCH" });
    await reload();
  };

  const filtered = items.filter((n) => {
    if (channel !== "ALL" && n.channel !== channel) return false;
    if (onlyUnread && n.readAt) return false;
    return true;
  });

  const unreadCount = items.filter((n) => !n.readAt).length;

  return (
    <Shell>
      <div className="page-header">
        <div>
          <h1 className="page-title">Notifications Outbox</h1>
          <div className="page-subtitle">
            Every status transition and escalation records both In-App and Email outbox messages ({unreadCount} unread)
          </div>
        </div>
        <button className="btn secondary" onClick={markRead} disabled={unreadCount === 0}>
          Mark All Read
        </button>
      </div>

      <div
        className="card"
        style={{ marginBottom: 16, padding: 12, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}
      >
        {(["ALL", "IN_APP", "EMAIL"] as const).map((c) => (
          <button
            key={c}
            className={`btn sm ${channel === c ? "" : "secondary"}`}
            onClick={() => setChannel(c)}
          >
            {c === "ALL" ? "All Channels" : c}
          </button>
        ))}
        <label className="inline-check" style={{ marginLeft: "auto" }}>
          <input
            type="checkbox"
            checked={onlyUnread}
            onChange={(e) => setOnlyUnread(e.target.checked)}
          />
          Unread only
        </label>
      </div>

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>When (IST)</th>
                <th>Channel</th>
                <th>Event</th>
                <th>Subject &amp; Message</th>
                <th>State</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((n) => (
                <tr key={n.id} style={{ background: n.readAt ? undefined : "#f8faff" }}>
                  <td style={{ whiteSpace: "nowrap" }}>{fmtIST(n.createdAt)}</td>
                  <td>
                    <span className={`badge ${n.channel === "EMAIL" ? "badge-indigo" : "badge-cyan"}`}>
                      {n.channel}
                    </span>
                  </td>
                  <td>
                    <span className="badge badge-slate">{n.type}</span>
                  </td>
                  <td>
                    <div style={{ fontWeight: n.readAt ? 500 : 700 }}>
                      {n.grievanceId ? (
                        <Link href={`/grievances/${n.grievanceId}`}>{n.subject}</Link>
                      ) : (
                        n.subject
                      )}
                    </div>
                    <div style={{ fontSize: 12.5, color: "var(--muted)", marginTop: 2 }}>{n.body}</div>
                  </td>
                  <td>
                    {n.readAt ? (
                      <span className="badge badge-slate">Read</span>
                    ) : (
                      <span className="badge badge-blue">Unread</span>
                    )}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} style={{ color: "var(--muted)", textAlign: "center", padding: 28 }}>
                    No notifications match this filter.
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
