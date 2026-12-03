"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/providers";

export default function LoginPage() {
  const [email, setEmail] = useState("admin@rodic.local");
  const [password, setPassword] = useState("password123");
  const [error, setError] = useState("");
  const router = useRouter();
  const { refresh } = useAuth();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const r = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
    const d = await r.json();
    if (!r.ok) { setError(d.error || "Login failed"); return; }
    await refresh();
    router.push("/grievances");
  };

  return (
    <div style={{ maxWidth: 420, margin: "80px auto", padding: 16 }}>
      <div className="card">
        <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 8 }}>Grievance Portal</h1>
        <p style={{ color: "var(--muted)", marginBottom: 16 }}>Sign in to manage contractor grievances.</p>
        <form onSubmit={submit} style={{ display: "grid", gap: 10 }}>
          <label>Email<input value={email} onChange={e => setEmail(e.target.value)} style={{ width: "100%" }} /></label>
          <label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} style={{ width: "100%" }} /></label>
          {error && <div style={{ color: "var(--danger)" }}>{error}</div>}
          <button className="btn" type="submit">Login</button>
        </form>
        <div style={{ marginTop: 16, fontSize: 13, color: "var(--muted)" }}>
          <div>Demo users (password: password123)</div>
          <div>admin@rodic.local, contractor@abc.local, l1@rodic.local, l2@rodic.local, l3@rodic.local</div>
        </div>
      </div>
    </div>
  );
}
