"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/shell";
import { CATEGORY_LABELS, STATUS_LABELS } from "@/lib/ui-format";

const CATEGORIES = [
  "PAYMENT_DELAY",
  "RFI_INSPECTION_DELAY",
  "DRAWING_APPROVAL_DELAY",
  "LAND_SITE_HINDRANCE",
  "UTILITY_SHIFTING",
  "EXTENSION_OF_TIME",
  "OTHER",
];

interface PackageItem {
  id: string;
  code: string;
  name: string;
}

interface DuplicateMatch {
  id: string;
  grievanceNumber: string;
  subject: string;
  status: string;
}

export default function NewGrievancePage() {
  const router = useRouter();
  const [packages, setPackages] = useState<PackageItem[]>([]);
  const [form, setForm] = useState({
    packageId: "",
    category: "PAYMENT_DELAY",
    subject: "",
    description: "",
    amountInvolved: "",
    relatedReference: "",
  });
  const [files, setFiles] = useState<File[]>([]);
  const [dup, setDup] = useState<DuplicateMatch | null>(null);
  const [err, setErr] = useState("");
  const [submitting, setSubmitting] = useState(false);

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

  const submit = async (confirmDuplicate = false, linkedToId?: string) => {
    setErr("");
    setDup(null);
    setSubmitting(true);
    try {
      const r = await fetch("/api/grievances", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          amountInvolved: form.amountInvolved || null,
          confirmDuplicate,
          linkedToId,
        }),
      });
      const d = await r.json();
      if (r.status === 409 && d.duplicate) {
        setDup(d.duplicate);
        return;
      }
      if (!r.ok) {
        setErr(d.error || "Failed to submit grievance");
        return;
      }
      for (const f of files) {
        const fd = new FormData();
        fd.append("file", f);
        await fetch(`/api/grievances/${d.grievance.id}/attachments`, { method: "POST", body: fd });
      }
      router.push(`/grievances/${d.grievance.id}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Shell>
      <div style={{ marginBottom: 12 }}>
        <Link href="/grievances" style={{ fontSize: 13.5, fontWeight: 600 }}>
          &larr; Back to Grievances
        </Link>
      </div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Raise New Grievance</h1>
          <div className="page-subtitle">
            Submissions after 18:00 IST count from the next working day (skipping Sundays, 2nd/4th Saturdays, and holidays).
          </div>
        </div>
      </div>

      <div className="card" style={{ maxWidth: 820 }}>
        <div style={{ display: "grid", gap: 14 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
            <label>
              Project Package *
              <select
                value={form.packageId}
                onChange={(e) => setForm({ ...form, packageId: e.target.value })}
              >
                <option value="">Select package...</option>
                {packages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Category *
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABELS[c] || c}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label>
            Subject *
            <input
              placeholder="e.g. Running Bill RA-14 unpaid beyond 60 days"
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
            />
          </label>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
            <label>
              Amount Involved in ₹ (optional)
              <input
                type="number"
                placeholder="e.g. 1250000"
                value={form.amountInvolved}
                onChange={(e) => setForm({ ...form, amountInvolved: e.target.value })}
              />
            </label>
            <label>
              Related Reference (Bill / RFI / Drawing No.)
              <input
                placeholder="e.g. RA-BILL-14 or RFI-209"
                value={form.relatedReference}
                onChange={(e) => setForm({ ...form, relatedReference: e.target.value })}
              />
            </label>
          </div>

          <label>
            Description *
            <textarea
              placeholder="Provide clear details, dates, chainage/location, and impact..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              style={{ minHeight: 120 }}
            />
          </label>

          <label>
            Supporting Attachments (optional, max 10 MB each)
            <input
              type="file"
              multiple
              onChange={(e) => setFiles(e.target.files ? Array.from(e.target.files) : [])}
            />
          </label>
          {files.length > 0 && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {files.map((f, idx) => (
                <span key={`${f.name}-${idx}`} className="badge badge-blue">
                  {f.name} ({Math.ceil(f.size / 1024)} KB)
                </span>
              ))}
            </div>
          )}

          {err && <div className="alert alert-error" style={{ marginBottom: 0 }}>{err}</div>}

          {dup && (
            <div className="alert alert-warn" style={{ marginBottom: 0 }}>
              <div style={{ fontWeight: 700, marginBottom: 4 }}>
                Similar grievance found within the last 30 days
              </div>
              <div style={{ marginBottom: 10 }}>
                <span className="mono" style={{ fontWeight: 700 }}>{dup.grievanceNumber}</span>: {dup.subject}{" "}
                <span className="badge badge-slate">{STATUS_LABELS[dup.status] || dup.status}</span>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn secondary sm"
                  onClick={() => router.push(`/grievances/${dup.id}`)}
                >
                  Open Existing Instead
                </button>
                <button
                  type="button"
                  className="btn sm"
                  disabled={submitting}
                  onClick={() => submit(true, dup.id)}
                >
                  Link to Existing &amp; Submit New
                </button>
              </div>
            </div>
          )}

          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 4 }}>
            <Link href="/grievances" className="btn secondary">
              Cancel
            </Link>
            <button className="btn" disabled={submitting} onClick={() => submit(false)}>
              {submitting ? "Submitting..." : "Submit Grievance"}
            </button>
          </div>
        </div>
      </div>
    </Shell>
  );
}
