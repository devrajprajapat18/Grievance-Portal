"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "./providers";
import { Nav } from "./nav";

export function Shell({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (!loading && !user) router.push("/login");
  }, [loading, user, router]);

  if (loading) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", color: "var(--muted)" }}>
        Loading workspace...
      </div>
    );
  }
  if (!user) return null;

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <Nav />
      <main style={{ width: "100%", maxWidth: 1240, margin: "0 auto", padding: "24px 20px 48px" }}>
        {children}
      </main>
    </div>
  );
}
