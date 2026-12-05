"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "./providers";
import { ROLE_LABELS } from "@/lib/ui-format";

export function Nav() {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetch("/api/notifications")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d?.notifications) return;
        const count = d.notifications.filter((n: { readAt: string | null }) => !n.readAt).length;
        setUnread(count);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user, pathname]);

  if (!user) return null;
  const role = user.role;
  const links = [
    { href: "/grievances", label: "Grievances", show: true },
    { href: "/grievances/new", label: "Raise Grievance", show: role === "CONTRACTOR" },
    {
      href: "/dashboard",
      label: "Dashboard",
      show: role === "ADMIN" || role === "L1_OFFICER" || role === "L2_OFFICER" || role === "L3_OFFICER",
    },
    { href: "/notifications", label: "Notifications", show: true, badge: unread },
    { href: "/admin", label: "Admin", show: role === "ADMIN" },
  ].filter((l) => l.show);

  return (
    <header
      style={{
        background: "linear-gradient(90deg, #0f172a 0%, #1e293b 100%)",
        color: "#ffffff",
        borderBottom: "1px solid rgba(255,255,255,0.08)",
        position: "sticky",
        top: 0,
        zIndex: 30,
      }}
    >
      <div
        style={{
          maxWidth: 1240,
          margin: "0 auto",
          padding: "0 20px",
          minHeight: 58,
          display: "flex",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        <Link
          href="/grievances"
          style={{
            color: "#ffffff",
            fontWeight: 800,
            fontSize: 16,
            letterSpacing: "-0.02em",
            textDecoration: "none",
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginRight: 14,
          }}
        >
          <span
            style={{
              width: 28,
              height: 28,
              borderRadius: 8,
              background: "#2563eb",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 13,
              fontWeight: 800,
            }}
          >
            GR
          </span>
          <span>Grievance Portal</span>
        </Link>

        <nav style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
          {links.map((l) => {
            const isActive =
              l.href === "/grievances"
                ? pathname === "/grievances" || (pathname.startsWith("/grievances/") && pathname !== "/grievances/new")
                : pathname.startsWith(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                style={{
                  color: isActive ? "#ffffff" : "#cbd5e1",
                  background: isActive ? "rgba(255,255,255,0.14)" : "transparent",
                  padding: "6px 12px",
                  borderRadius: 8,
                  fontSize: 13.5,
                  fontWeight: isActive ? 700 : 500,
                  textDecoration: "none",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <span>{l.label}</span>
                {typeof l.badge === "number" && l.badge > 0 && (
                  <span
                    style={{
                      background: "#ef4444",
                      color: "#ffffff",
                      fontSize: 11,
                      fontWeight: 700,
                      padding: "1px 6px",
                      borderRadius: 999,
                    }}
                  >
                    {l.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div style={{ marginLeft: "auto", display: "flex", gap: 12, alignItems: "center" }}>
          <div style={{ textAlign: "right", lineHeight: 1.2 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: "#ffffff" }}>{user.name}</div>
            <div style={{ fontSize: 11, color: "#94a3b8" }}>{ROLE_LABELS[role] || role}</div>
          </div>
          <button
            onClick={logout}
            className="btn secondary sm"
            style={{
              background: "rgba(255,255,255,0.1)",
              color: "#ffffff",
              borderColor: "rgba(255,255,255,0.18)",
            }}
          >
            Logout
          </button>
        </div>
      </div>
    </header>
  );
}
