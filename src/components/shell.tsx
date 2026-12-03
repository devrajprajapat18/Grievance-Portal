"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "./providers";
import { Nav } from "./nav";

export function Shell({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  useEffect(() => { if (!loading && !user) router.push("/login"); }, [loading, user, router]);
  if (loading) return <div style={{ padding: 24 }}>Loading...</div>;
  if (!user) return null;
  return <div><Nav /><div style={{ maxWidth: 1200, margin: "0 auto", padding: 20 }}>{children}</div></div>;
}
