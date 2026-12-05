"use client";
import { useCallback, useEffect, useState } from "react";
import { Shell } from "@/components/shell";
import { CATEGORY_LABELS, ROLE_LABELS, fmtIST } from "@/lib/ui-format";

const CATEGORIES = [
  "PAYMENT_DELAY",
  "RFI_INSPECTION_DELAY",
  "DRAWING_APPROVAL_DELAY",
  "LAND_SITE_HINDRANCE",
  "UTILITY_SHIFTING",
  "EXTENSION_OF_TIME",
  "OTHER",
];
const ROLES = ["ADMIN", "CONTRACTOR", "L1_OFFICER", "L2_OFFICER", "L3_OFFICER"];

const TABS = [
  { id: "clock", label: "Test Clock" },
  { id: "routing", label: "Routing Table" },
  { id: "holidays", label: "Holidays" },
  { id: "users", label: "Users" },
  { id: "packages", label: "Packages" },
  { id: "companies", label: "Companies" },
] as const;

type TabId = (typeof TABS)[number]["id"];

interface PanelProps {
  setMsg: (s: string) => void;
  setErr: (s: string) => void;
}

interface PackageItem {
  id: string;
  code: string;
  name: string;
}

interface CompanyItem {
  id: string;
  name: string;
}

interface UserItem {
  id: string;
  email: string;
  name: string;
  role: string;
  companyId: string | null;
  company?: { name: string } | null;
}

interface RoutingRuleItem {
  id: string;
  packageId: string;
  category: string;
  l1OfficerId: string;
  l2OfficerId: string;
  l3OfficerId: string;
  package?: { code: string } | null;
  l1Officer?: { name: string } | null;
  l2Officer?: { name: string } | null;
  l3Officer?: { name: string } | null;
}

interface HolidayItem {
  id: string;
  date: string;
  dateKey?: string;
  name: string;
}

export default function AdminPage() {
  const [tab, setTab] = useState<TabId>("clock");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  return (
    <Shell>
      <div className="page-header">
        <div>
          <h1 className="page-title">Admin Console</h1>
          <div className="page-subtitle">
            Manage dev test clock, routing rules, holiday calendar, users, packages, and contractor companies
          </div>
        </div>
      </div>

      <div
        className="card"
        style={{ padding: 8, marginBottom: 16, display: "flex", gap: 6, flexWrap: "wrap" }}
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`btn sm ${tab === t.id ? "" : "secondary"}`}
            style={tab === t.id ? undefined : { borderColor: "transparent" }}
            onClick={() => {
              setMsg("");
              setErr("");
              setTab(t.id);
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {msg && <div className="alert alert-success">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}

      {tab === "clock" && <ClockPanel setMsg={setMsg} setErr={setErr} />}
      {tab === "routing" && <RoutingPanel setMsg={setMsg} setErr={setErr} />}
      {tab === "holidays" && <HolidaysPanel setMsg={setMsg} setErr={setErr} />}
      {tab === "users" && <UsersPanel setMsg={setMsg} setErr={setErr} />}
      {tab === "packages" && <PackagesPanel setMsg={setMsg} setErr={setErr} />}
      {tab === "companies" && <CompaniesPanel setMsg={setMsg} setErr={setErr} />}
    </Shell>
  );
}

function ClockPanel({ setMsg, setErr }: PanelProps) {
  const [clock, setClock] = useState<string | null>(null);
  const [nowIST, setNowIST] = useState("");
  const [nowISO, setNowISO] = useState("");
  const [value, setValue] = useState("");

  const reload = useCallback(async () => {
    const r = await fetch("/api/admin/clock");
    const d = await r.json();
    if (!r.ok) {
      setErr(d.error);
      return;
    }
    setClock(d.testClock);
    setNowIST(d.nowIST || fmtIST(d.now));
    setNowISO(d.now);
    setValue(d.istInput || "");
  }, [setErr]);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/clock")
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (!active) return;
        if (!ok) {
          setErr(d.error);
          return;
        }
        setClock(d.testClock);
        setNowIST(d.nowIST || fmtIST(d.now));
        setNowISO(d.now);
        setValue(d.istInput || "");
      });
    return () => {
      active = false;
    };
  }, [setErr]);

  const applyClock = async (val: string | null) => {
    setErr("");
    setMsg("");
    const r = await fetch("/api/admin/clock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ value: val }),
    });
    const d = await r.json();
    if (!r.ok) {
      setErr(d.error);
      return;
    }
    setMsg(
      val === null
        ? "Clock reset to real system time."
        : `Clock set to ${d.nowIST}. Escalation check: escalated=${d.checks?.escalated ?? 0}, auto-closed=${d.checks?.closed ?? 0}.`
    );
    await reload();
  };

  const jumpDays = async (days: number) => {
    if (!nowISO) return;
    const next = new Date(new Date(nowISO).getTime() + days * 24 * 60 * 60 * 1000);
    await applyClock(next.toISOString());
  };

  const runChecks = async () => {
    setErr("");
    setMsg("");
    const r = await fetch("/api/admin/checks", { method: "POST" });
    const d = await r.json();
    if (!r.ok) {
      setErr(d.error);
      return;
    }
    setMsg(`Scheduled checks ran: escalated=${d.escalated}, auto-closed=${d.closed}`);
    await reload();
  };

  return (
    <div className="card">
      <h3 className="card-title">Dev Test Clock (IST · Asia/Kolkata)</h3>
      <div className="kv-list" style={{ maxWidth: 540, marginBottom: 16 }}>
        <div className="kv-row">
          <span className="kv-key">Current Server Time</span>
          <span className="kv-val mono">{nowIST || "..."}</span>
        </div>
        <div className="kv-row">
          <span className="kv-key">Test Clock Override</span>
          <span className="kv-val">
            {clock ? (
              <span className="badge badge-amber">{fmtIST(clock)}</span>
            ) : (
              <span className="badge badge-slate">Real System Time</span>
            )}
          </span>
        </div>
      </div>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
        <label>
          Set IST Wall Time
          <input type="datetime-local" value={value} onChange={(e) => setValue(e.target.value)} />
        </label>
        <button className="btn" onClick={() => applyClock(value || null)}>
          Set Clock (IST)
        </button>
        <button className="btn secondary" onClick={() => jumpDays(1)}>
          +1 Day
        </button>
        <button className="btn secondary" onClick={() => jumpDays(2)}>
          +2 Days
        </button>
        <button className="btn secondary" onClick={() => jumpDays(7)}>
          +7 Days
        </button>
        <button className="btn secondary" onClick={() => applyClock(null)}>
          Reset to Real Time
        </button>
        <button className="btn secondary" onClick={runChecks}>
          Run Escalation Checks
        </button>
      </div>
    </div>
  );
}

function RoutingPanel({ setMsg, setErr }: PanelProps) {
  const [rules, setRules] = useState<RoutingRuleItem[]>([]);
  const [packages, setPackages] = useState<PackageItem[]>([]);
  const [users, setUsers] = useState<UserItem[]>([]);
  const [form, setForm] = useState<{
    id?: string;
    packageId: string;
    category: string;
    l1OfficerId: string;
    l2OfficerId: string;
    l3OfficerId: string;
  }>({
    packageId: "",
    category: "PAYMENT_DELAY",
    l1OfficerId: "",
    l2OfficerId: "",
    l3OfficerId: "",
  });

  const reload = useCallback(async () => {
    const [r1, r2, r3] = await Promise.all([
      fetch("/api/admin/routing"),
      fetch("/api/admin/packages"),
      fetch("/api/admin/users"),
    ]);
    const [d1, d2, d3] = await Promise.all([r1.json(), r2.json(), r3.json()]);
    setRules(d1.rules || []);
    setPackages(d2.packages || []);
    setUsers(d3.users || []);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/admin/routing").then((r) => r.json()),
      fetch("/api/admin/packages").then((r) => r.json()),
      fetch("/api/admin/users").then((r) => r.json()),
    ]).then(([d1, d2, d3]) => {
      if (!active) return;
      setRules(d1.rules || []);
      setPackages(d2.packages || []);
      setUsers(d3.users || []);
    });
    return () => {
      active = false;
    };
  }, []);

  const l1s = users.filter((u) => u.role === "L1_OFFICER");
  const l2s = users.filter((u) => u.role === "L2_OFFICER");
  const l3s = users.filter((u) => u.role === "L3_OFFICER");

  const save = async () => {
    setErr("");
    setMsg("");
    const r = await fetch("/api/admin/routing", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const d = await r.json();
    if (!r.ok) {
      setErr(d.error || "Failed");
      return;
    }
    setMsg("Routing rule saved (applies to new grievances only).");
    setForm({ packageId: "", category: "PAYMENT_DELAY", l1OfficerId: "", l2OfficerId: "", l3OfficerId: "" });
    await reload();
  };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div className="card">
        <h3 className="card-title">{form.id ? "Edit Routing Rule" : "Add / Update Routing Rule"}</h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 10 }}>
          <label>
            Package
            <select value={form.packageId} onChange={(e) => setForm({ ...form, packageId: e.target.value })}>
              <option value="">Select package</option>
              {packages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code}
                </option>
              ))}
            </select>
          </label>
          <label>
            Category
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABELS[c] || c}
                </option>
              ))}
            </select>
          </label>
          <label>
            Level 1 Officer
            <select value={form.l1OfficerId} onChange={(e) => setForm({ ...form, l1OfficerId: e.target.value })}>
              <option value="">Select L1</option>
              {l1s.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Level 2 Officer
            <select value={form.l2OfficerId} onChange={(e) => setForm({ ...form, l2OfficerId: e.target.value })}>
              <option value="">Select L2</option>
              {l2s.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Level 3 Officer
            <select value={form.l3OfficerId} onChange={(e) => setForm({ ...form, l3OfficerId: e.target.value })}>
              <option value="">Select L3</option>
              {l3s.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div style={{ marginTop: 12, display: "flex", gap: 8 }}>
          <button className="btn" onClick={save}>
            Save Routing Rule
          </button>
          {form.id && (
            <button
              className="btn secondary"
              onClick={() =>
                setForm({ packageId: "", category: "PAYMENT_DELAY", l1OfficerId: "", l2OfficerId: "", l3OfficerId: "" })
              }
            >
              Cancel Edit
            </button>
          )}
        </div>
      </div>

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <table>
          <thead>
            <tr>
              <th>Package</th>
              <th>Category</th>
              <th>L1 Officer</th>
              <th>L2 Officer</th>
              <th>L3 Officer</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rules.map((r) => (
              <tr key={r.id}>
                <td style={{ fontWeight: 600 }}>{r.package?.code}</td>
                <td>{CATEGORY_LABELS[r.category] || r.category}</td>
                <td>{r.l1Officer?.name}</td>
                <td>{r.l2Officer?.name}</td>
                <td>{r.l3Officer?.name}</td>
                <td style={{ textAlign: "right" }}>
                  <button
                    className="btn secondary sm"
                    onClick={() =>
                      setForm({
                        id: r.id,
                        packageId: r.packageId,
                        category: r.category,
                        l1OfficerId: r.l1OfficerId,
                        l2OfficerId: r.l2OfficerId,
                        l3OfficerId: r.l3OfficerId,
                      })
                    }
                  >
                    Edit
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function HolidaysPanel({ setMsg, setErr }: PanelProps) {
  const [holidays, setHolidays] = useState<HolidayItem[]>([]);
  const [date, setDate] = useState("");
  const [name, setName] = useState("");

  const reload = useCallback(async () => {
    const r = await fetch("/api/admin/holidays");
    const d = await r.json();
    setHolidays(d.holidays || []);
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/holidays")
      .then((r) => r.json())
      .then((d) => {
        if (active) setHolidays(d.holidays || []);
      });
    return () => {
      active = false;
    };
  }, []);

  const add = async () => {
    setErr("");
    setMsg("");
    const r = await fetch("/api/admin/holidays", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date, name }),
    });
    const d = await r.json();
    if (!r.ok) {
      setErr(d.error);
      return;
    }
    setMsg("Holiday added.");
    setDate("");
    setName("");
    await reload();
  };

  const del = async (id: string) => {
    await fetch(`/api/admin/holidays/${id}`, { method: "DELETE" });
    await reload();
  };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div className="card">
        <h3 className="card-title">Add Holiday (IST)</h3>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
          <label>
            Date
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label style={{ flex: "1 1 220px" }}>
            Holiday Name
            <input placeholder="e.g. Republic Day" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <button className="btn" onClick={add}>
            Add Holiday
          </button>
        </div>
      </div>

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <table>
          <thead>
            <tr>
              <th>Date (IST)</th>
              <th>Holiday Name</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {holidays.map((h) => (
              <tr key={h.id}>
                <td className="mono">{h.dateKey || new Date(h.date).toISOString().slice(0, 10)}</td>
                <td style={{ fontWeight: 600 }}>{h.name}</td>
                <td style={{ textAlign: "right" }}>
                  <button className="btn danger sm" onClick={() => del(h.id)}>
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {holidays.length === 0 && (
              <tr>
                <td colSpan={3} style={{ color: "var(--muted)", textAlign: "center" }}>
                  No holidays configured.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function UsersPanel({ setMsg, setErr }: PanelProps) {
  const [users, setUsers] = useState<UserItem[]>([]);
  const [companies, setCompanies] = useState<CompanyItem[]>([]);
  const [form, setForm] = useState({
    email: "",
    name: "",
    password: "password123",
    role: "CONTRACTOR",
    companyId: "",
  });

  const reload = useCallback(async () => {
    const [r1, r2] = await Promise.all([fetch("/api/admin/users"), fetch("/api/admin/companies")]);
    setUsers((await r1.json()).users || []);
    setCompanies((await r2.json()).companies || []);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([fetch("/api/admin/users").then((r) => r.json()), fetch("/api/admin/companies").then((r) => r.json())]).then(
      ([d1, d2]) => {
        if (!active) return;
        setUsers(d1.users || []);
        setCompanies(d2.companies || []);
      }
    );
    return () => {
      active = false;
    };
  }, []);

  const add = async () => {
    setErr("");
    setMsg("");
    const r = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const d = await r.json();
    if (!r.ok) {
      setErr(d.error);
      return;
    }
    setMsg("User created.");
    setForm({ email: "", name: "", password: "password123", role: "CONTRACTOR", companyId: "" });
    await reload();
  };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div className="card">
        <h3 className="card-title">Create User</h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 10 }}>
          <label>
            Name
            <input placeholder="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <label>
            Email
            <input placeholder="user@domain.local" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </label>
          <label>
            Password
            <input value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </label>
          <label>
            Role
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r] || r}
                </option>
              ))}
            </select>
          </label>
          <label>
            Company (contractors)
            <select value={form.companyId} onChange={(e) => setForm({ ...form, companyId: e.target.value })}>
              <option value="">None</option>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div style={{ marginTop: 12 }}>
          <button className="btn" onClick={add}>
            Create User
          </button>
        </div>
      </div>

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Company</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td style={{ fontWeight: 600 }}>{u.name}</td>
                <td className="mono" style={{ fontSize: 12.5 }}>{u.email}</td>
                <td><span className="badge badge-slate">{ROLE_LABELS[u.role] || u.role}</span></td>
                <td>{u.company?.name || "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PackagesPanel({ setMsg, setErr }: PanelProps) {
  const [packages, setPackages] = useState<PackageItem[]>([]);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");

  const reload = useCallback(async () => {
    const r = await fetch("/api/admin/packages");
    setPackages((await r.json()).packages || []);
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/packages")
      .then((r) => r.json())
      .then((d) => {
        if (active) setPackages(d.packages || []);
      });
    return () => {
      active = false;
    };
  }, []);

  const add = async () => {
    setErr("");
    setMsg("");
    const r = await fetch("/api/admin/packages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, code }),
    });
    const d = await r.json();
    if (!r.ok) {
      setErr(d.error);
      return;
    }
    setMsg("Package added.");
    setName("");
    setCode("");
    await reload();
  };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div className="card">
        <h3 className="card-title">Add Project Package</h3>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
          <label>
            Code
            <input placeholder="e.g. PKG-C" value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
          <label style={{ flex: "1 1 260px" }}>
            Package Name
            <input placeholder="e.g. Package C - Tunnel Works" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <button className="btn" onClick={add}>
            Add Package
          </button>
        </div>
      </div>

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <table>
          <thead>
            <tr>
              <th>Code</th>
              <th>Name</th>
            </tr>
          </thead>
          <tbody>
            {packages.map((p) => (
              <tr key={p.id}>
                <td className="mono" style={{ fontWeight: 700 }}>{p.code}</td>
                <td>{p.name}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CompaniesPanel({ setMsg, setErr }: PanelProps) {
  const [companies, setCompanies] = useState<CompanyItem[]>([]);
  const [name, setName] = useState("");

  const reload = useCallback(async () => {
    const r = await fetch("/api/admin/companies");
    setCompanies((await r.json()).companies || []);
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/companies")
      .then((r) => r.json())
      .then((d) => {
        if (active) setCompanies(d.companies || []);
      });
    return () => {
      active = false;
    };
  }, []);

  const add = async () => {
    setErr("");
    setMsg("");
    const r = await fetch("/api/admin/companies", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const d = await r.json();
    if (!r.ok) {
      setErr(d.error);
      return;
    }
    setMsg("Company added.");
    setName("");
    await reload();
  };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div className="card">
        <h3 className="card-title">Add Contractor Company</h3>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
          <label style={{ flex: "1 1 260px" }}>
            Company Name
            <input placeholder="e.g. L&T Highways Ltd" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <button className="btn" onClick={add}>
            Add Company
          </button>
        </div>
      </div>

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <table>
          <thead>
            <tr>
              <th>Company Name</th>
            </tr>
          </thead>
          <tbody>
            {companies.map((c) => (
              <tr key={c.id}>
                <td style={{ fontWeight: 600 }}>{c.name}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
