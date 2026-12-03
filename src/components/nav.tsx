"use client";
import Link from "next/link";
import { useAuth } from "./providers";

export function Nav() {
  const { user, logout } = useAuth();
  if (!user) return null;
  const role = user.role;
  return (
    <div style={{ background: "#142033", color: "white", padding: "12px 20px", display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
      <Link href="/" style={{ color: "white", fontWeight: 700, textDecoration: "none" }}>Grievance Portal</Link>
      <Link href="/grievances" style={{ color: "white" }}>Grievances</Link>
      {(role === "ADMIN" || role === "L1_OFFICER" || role === "L2_OFFICER" || role === "L3_OFFICER") && <Link href="/dashboard" style={{ color: "white" }}>Dashboard</Link>}
      <Link href="/notifications" style={{ color: "white" }}>Notifications</Link>
      {role === "ADMIN" && <Link href="/admin" style={{ color: "white" }}>Admin</Link>}
      <div style={{ marginLeft: "auto", display: "flex", gap: 12, alignItems: "center" }}>
        <span style={{ fontSize: 13, opacity: 0.85 }}>{user.name} ({role})</span>
        <button onClick={logout} className="btn secondary" style={{ padding: "4px 10px" }}>Logout</button>
      </div>
    </div>
  );
}
