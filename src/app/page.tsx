"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/providers";

export default function Home() {
  const { user, loading } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (loading) return;
    router.push(user ? "/grievances" : "/login");
  }, [user, loading, router]);
  return <div style={{ padding: 24 }}>Loading...</div>;
}
