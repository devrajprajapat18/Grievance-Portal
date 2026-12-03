"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/shell";

const CATEGORIES = [
  "PAYMENT_DELAY","RFI_INSPECTION_DELAY","DRAWING_APPROVAL_DELAY","LAND_SITE_HINDRANCE","UTILITY_SHIFTING","EXTENSION_OF_TIME","OTHER"
];

export default function NewGrievancePage() {
  const router = useRouter();
  const [packages, setPackages] = useState<any[]>([]);
  const [form, setForm] = useState({ packageId: "", category: "PAYMENT_DELAY", subject: "", description: "", amountInvolved: "", relatedReference: "" });
  const [dup, setDup] = useState<any>(null);
  const [err, setErr] = useState("");
  useEffect(() => { fetch("/api/admin/packages").then(r=>r.json()).then(d=>setPackages(d.packages||[])); }, []);
  const submit = async (confirmDuplicate=false, linkedToId?: string) => {
    setErr(""); setDup(null);
    const r = await fetch("/api/grievances", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, amountInvolved: form.amountInvolved || null, confirmDuplicate, linkedToId }) });
    const d = await r.json();
    if (r.status === 409 && d.duplicate) { setDup(d.duplicate); return; }
    if (!r.ok) { setErr(d.error || "Failed"); return; }
    router.push(`/grievances/${d.grievance.id}`);
  };
  return (
    <Shell>
      <h1 style={{ fontSize: 28, fontWeight: 700, marginBottom: 16 }}>Raise Grievance</h1>
      <div className="card" style={{ maxWidth: 720 }}>
        <div style={{ display: "grid", gap: 10 }}>
          <label>Package<select value={form.packageId} onChange={e=>setForm({...form, packageId:e.target.value})} style={{ width:"100%" }}><option value="">Select package</option>{packages.map(p=><option key={p.id} value={p.id}>{p.code} - {p.name}</option>)}</select></label>
          <label>Category<select value={form.category} onChange={e=>setForm({...form, category:e.target.value})} style={{ width:"100%" }}>{CATEGORIES.map(c=><option key={c} value={c}>{c}</option>)}</select></label>
          <label>Subject<input value={form.subject} onChange={e=>setForm({...form, subject:e.target.value})} style={{ width:"100%" }} /></label>
          <label>Description<textarea value={form.description} onChange={e=>setForm({...form, description:e.target.value})} style={{ width:"100%", minHeight: 100 }} /></label>
          <label>Amount Involved (optional)<input type="number" value={form.amountInvolved} onChange={e=>setForm({...form, amountInvolved:e.target.value})} style={{ width:"100%" }} /></label>
          <label>Related Reference (Bill/RFI number)<input value={form.relatedReference} onChange={e=>setForm({...form, relatedReference:e.target.value})} style={{ width:"100%" }} /></label>
          {err && <div style={{ color: "var(--danger)" }}>{err}</div>}
          {dup && (
            <div style={{ background: "#fff7ed", border: "1px solid #fdba74", padding: 12, borderRadius: 8 }}>
              <div style={{ fontWeight: 600 }}>Possible duplicate found</div>
              <div>{dup.grievanceNumber}: {dup.subject} ({dup.status})</div>
              <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                <button className="btn secondary" onClick={()=>router.push(`/grievances/${dup.id}`)}>View Existing</button>
                <button className="btn" onClick={()=>submit(true, dup.id)}>Link & Submit Anyway</button>
              </div>
            </div>
          )}
          <button className="btn" onClick={()=>submit(false)}>Submit Grievance</button>
        </div>
      </div>
    </Shell>
  );
}
