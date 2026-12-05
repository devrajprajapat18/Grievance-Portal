"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/providers";

const DEMO_ACCOUNTS = [
  { label: "Admin", email: "admin@rodic.local", tag: "System" },
  { label: "ABC Contractor", email: "contractor@abc.local", tag: "Company A" },
  { label: "XYZ Contractor", email: "contractor@xyz.local", tag: "Company B" },
  { label: "L1 Engineer", email: "l1@rodic.local", tag: "Level 1" },
  { label: "L2 Director", email: "l2@rodic.local", tag: "Level 2" },
  { label: "L3 Chief Eng.", email: "l3@rodic.local", tag: "Level 3" },
];

export default function LoginPage() {
  const [email, setEmail] = useState("admin@rodic.local");
  const [password, setPassword] = useState("password123");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const { refresh } = useAuth();

  const doLogin = async (loginEmail: string, loginPassword: string) => {
    setError("");
    setBusy(true);
    try {
      const r = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const d = await r.json();
      if (!r.ok) {
        setError(d.error || "Login failed");
        return;
      }
      await refresh();
      router.push("/grievances");
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    await doLogin(email, password);
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: 20,
        background: "linear-gradient(135deg, #0f172a 0%, #1e293b 48%, #eff6ff 48%, #f4f6fa 100%)",
      }}
    >
      <div
        className="card"
        style={{
          width: "100%",
          maxWidth: 460,
          padding: 28,
          boxShadow: "0 20px 45px rgba(15, 23, 42, 0.16)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
          <span
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              background: "#2563eb",
              color: "#ffffff",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 800,
              fontSize: 15,
            }}
          >
            GR
          </span>
          <div>
            <h1 style={{ fontSize: 21, fontWeight: 800, margin: 0, color: "var(--navy)" }}>
              Contractor Grievance Portal
            </h1>
            <div style={{ fontSize: 12.5, color: "var(--muted)" }}>
              Working-day SLA tracking &amp; automated escalation
            </div>
          </div>
        </div>

        <form onSubmit={submit} style={{ display: "grid", gap: 12, marginTop: 18 }}>
          <label>
            Email Address
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.local"
              required
            />
          </label>
          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          {error && <div className="alert alert-error" style={{ marginBottom: 0 }}>{error}</div>}
          <button className="btn" type="submit" disabled={busy} style={{ width: "100%", padding: "10px 14px" }}>
            {busy ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <div style={{ marginTop: 22, paddingTop: 16, borderTop: "1px solid var(--line)" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.04em", marginBottom: 8 }}>
            Quick Sign-In (Demo Password: password123)
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                disabled={busy}
                onClick={() => {
                  setEmail(acc.email);
                  setPassword("password123");
                  void doLogin(acc.email, "password123");
                }}
                className="btn secondary sm"
                style={{ justifyContent: "space-between", textAlign: "left" }}
              >
                <span>{acc.label}</span>
                <span style={{ fontSize: 11, color: "var(--muted)", fontWeight: 500 }}>{acc.tag}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
