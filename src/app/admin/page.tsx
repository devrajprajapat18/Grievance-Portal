"use client";
import { useEffect, useState } from "react";
import { Shell } from "@/components/shell";

const CATEGORIES = ["PAYMENT_DELAY","RFI_INSPECTION_DELAY","DRAWING_APPROVAL_DELAY","LAND_SITE_HINDRANCE","UTILITY_SHIFTING","EXTENSION_OF_TIME","OTHER"];
const ROLES = ["ADMIN","CONTRACTOR","L1_OFFICER","L2_OFFICER","L3_OFFICER"];

export default function AdminPage() {
  const [tab, setTab] = useState("clock");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  return (
    <Shell>
      <h1 style={{ fontSize: 28, fontWeight: 700, marginBottom: 16 }}>Admin</h1>
      <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
        {["clock","routing","holidays","users","packages","companies"].map(t => <button key={t} className={`btn ${tab===t?"":"secondary"}`} onClick={()=>setTab(t)}>{t}</button>)}
      </div>
      {msg && <div style={{ color: "var(--ok)", marginBottom: 8 }}>{msg}</div>}
      {err && <div style={{ color: "var(--danger)", marginBottom: 8 }}>{err}</div>}
      {tab==="clock" && <ClockPanel setMsg={setMsg} setErr={setErr} />}
      {tab==="routing" && <RoutingPanel setMsg={setMsg} setErr={setErr} />}
      {tab==="holidays" && <HolidaysPanel setMsg={setMsg} setErr={setErr} />}
      {tab==="users" && <UsersPanel setMsg={setMsg} setErr={setErr} />}
      {tab==="packages" && <PackagesPanel setMsg={setMsg} setErr={setErr} />}
      {tab==="companies" && <CompaniesPanel setMsg={setMsg} setErr={setErr} />}
    </Shell>
  );
}

function ClockPanel({setMsg,setErr}:any){
  const [clock,setClock]=useState<string|null>(null);
  const [now,setNow]=useState("");
  const [value,setValue]=useState("");
  const load=async()=>{const r=await fetch("/api/admin/clock");const d=await r.json(); if(!r.ok){setErr(d.error);return;} setClock(d.testClock); setNow(d.now); setValue(d.testClock?d.testClock.slice(0,16):"");};
  useEffect(()=>{load();},[]);
  const set=async()=>{setErr("");setMsg(""); const iso=value?new Date(value).toISOString():null; const r=await fetch("/api/admin/clock",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({value:iso})}); const d=await r.json(); if(!r.ok){setErr(d.error);return;} setMsg(`Clock set. Escalations checked: ${JSON.stringify(d.checks)}`); load();};
  const clear=async()=>{setValue(""); const r=await fetch("/api/admin/clock",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({value:null})}); const d=await r.json(); if(!r.ok){setErr(d.error);return;} setMsg("Clock cleared to real time."); load();};
  const runChecks=async()=>{const r=await fetch("/api/admin/checks",{method:"POST"}); const d=await r.json(); if(!r.ok){setErr(d.error);return;} setMsg(`Checks: ${JSON.stringify(d)}`); load();};
  return <div className="card"><h3 style={{fontWeight:700}}>Test Clock</h3><div>Current server time: {now?new Date(now).toLocaleString():""}</div><div>Test clock: {clock?new Date(clock).toLocaleString():"Not set (real time)"}</div><div style={{display:"flex",gap:8,marginTop:8,flexWrap:"wrap"}}><input type="datetime-local" value={value} onChange={e=>setValue(e.target.value)} /><button className="btn" onClick={set}>Set Clock</button><button className="btn secondary" onClick={clear}>Clear</button><button className="btn secondary" onClick={runChecks}>Run Checks</button></div></div>;
}

function RoutingPanel({setMsg,setErr}:any){
  const [rules,setRules]=useState<any[]>([]); const [packages,setPackages]=useState<any[]>([]); const [users,setUsers]=useState<any[]>([]);
  const [form,setForm]=useState<any>({packageId:"",category:"PAYMENT_DELAY",l1OfficerId:"",l2OfficerId:"",l3OfficerId:""});
  const load=async()=>{const [r1,r2,r3]=await Promise.all([fetch("/api/admin/routing"),fetch("/api/admin/packages"),fetch("/api/admin/users")]); const d1=await r1.json(); const d2=await r2.json(); const d3=await r3.json(); setRules(d1.rules||[]); setPackages(d2.packages||[]); setUsers(d3.users||[]);};
  useEffect(()=>{load();},[]);
  const officers=users.filter((u:any)=>["L1_OFFICER","L2_OFFICER","L3_OFFICER"].includes(u.role));
  const l1s=users.filter((u:any)=>u.role==="L1_OFFICER"); const l2s=users.filter((u:any)=>u.role==="L2_OFFICER"); const l3s=users.filter((u:any)=>u.role==="L3_OFFICER");
  const save=async()=>{setErr(""); const r=await fetch("/api/admin/routing",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(form)}); const d=await r.json(); if(!r.ok){setErr(d.error);return;} setMsg("Routing rule saved (applies to new grievances)."); load();};
  return <div className="card"><h3 style={{fontWeight:700}}>Routing Table</h3>
    <div style={{display:"grid",gap:8,maxWidth:700,marginBottom:16}}>
      <select value={form.packageId} onChange={e=>setForm({...form,packageId:e.target.value})}><option value="">Package</option>{packages.map((p:any)=><option key={p.id} value={p.id}>{p.code}</option>)}</select>
      <select value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>{CATEGORIES.map(c=><option key={c} value={c}>{c}</option>)}</select>
      <select value={form.l1OfficerId} onChange={e=>setForm({...form,l1OfficerId:e.target.value})}><option value="">L1 Officer</option>{l1s.map((u:any)=><option key={u.id} value={u.id}>{u.name}</option>)}</select>
      <select value={form.l2OfficerId} onChange={e=>setForm({...form,l2OfficerId:e.target.value})}><option value="">L2 Officer</option>{l2s.map((u:any)=><option key={u.id} value={u.id}>{u.name}</option>)}</select>
      <select value={form.l3OfficerId} onChange={e=>setForm({...form,l3OfficerId:e.target.value})}><option value="">L3 Officer</option>{l3s.map((u:any)=><option key={u.id} value={u.id}>{u.name}</option>)}</select>
      <button className="btn" onClick={save}>Create/Update Rule</button>
    </div>
    <table><thead><tr><th>Package</th><th>Category</th><th>L1</th><th>L2</th><th>L3</th><th>Edit</th></tr></thead><tbody>
      {rules.map((r:any)=><tr key={r.id}><td>{r.package?.code}</td><td>{r.category}</td><td>{r.l1Officer?.name}</td><td>{r.l2Officer?.name}</td><td>{r.l3Officer?.name}</td><td><button className="btn secondary" onClick={()=>setForm({id:r.id,packageId:r.packageId,category:r.category,l1OfficerId:r.l1OfficerId,l2OfficerId:r.l2OfficerId,l3OfficerId:r.l3OfficerId})}>Edit</button></td></tr>)}
    </tbody></table>
  </div>;
}

function HolidaysPanel({setMsg,setErr}:any){
  const [holidays,setHolidays]=useState<any[]>([]); const [date,setDate]=useState(""); const [name,setName]=useState("");
  const load=async()=>{const r=await fetch("/api/admin/holidays"); const d=await r.json(); setHolidays(d.holidays||[]);};
  useEffect(()=>{load();},[]);
  const add=async()=>{setErr(""); const r=await fetch("/api/admin/holidays",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({date,name})}); const d=await r.json(); if(!r.ok){setErr(d.error);return;} setMsg("Holiday added."); setDate(""); setName(""); load();};
  const del=async(id:string)=>{await fetch(`/api/admin/holidays/${id}`,{method:"DELETE"}); load();};
  return <div className="card"><h3 style={{fontWeight:700}}>Holidays</h3>
    <div style={{display:"flex",gap:8,marginBottom:12}}><input type="date" value={date} onChange={e=>setDate(e.target.value)} /><input placeholder="Name" value={name} onChange={e=>setName(e.target.value)} /><button className="btn" onClick={add}>Add</button></div>
    <table><thead><tr><th>Date</th><th>Name</th><th></th></tr></thead><tbody>{holidays.map((h:any)=><tr key={h.id}><td>{new Date(h.date).toISOString().slice(0,10)}</td><td>{h.name}</td><td><button className="btn danger" onClick={()=>del(h.id)}>Delete</button></td></tr>)}</tbody></table>
  </div>;
}

function UsersPanel({setMsg,setErr}:any){
  const [users,setUsers]=useState<any[]>([]); const [companies,setCompanies]=useState<any[]>([]);
  const [form,setForm]=useState<any>({email:"",name:"",password:"password123",role:"CONTRACTOR",companyId:""});
  const load=async()=>{const [r1,r2]=await Promise.all([fetch("/api/admin/users"),fetch("/api/admin/companies")]); setUsers((await r1.json()).users||[]); setCompanies((await r2.json()).companies||[]);};
  useEffect(()=>{load();},[]);
  const add=async()=>{setErr(""); const r=await fetch("/api/admin/users",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(form)}); const d=await r.json(); if(!r.ok){setErr(d.error);return;} setMsg("User created."); load();};
  return <div className="card"><h3 style={{fontWeight:700}}>Users</h3>
    <div style={{display:"grid",gap:8,maxWidth:700,marginBottom:12}}>
      <input placeholder="Email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} />
      <input placeholder="Name" value={form.name} onChange={e=>setForm({...form,name:e.target.value})} />
      <input placeholder="Password" value={form.password} onChange={e=>setForm({...form,password:e.target.value})} />
      <select value={form.role} onChange={e=>setForm({...form,role:e.target.value})}>{ROLES.map(r=><option key={r} value={r}>{r}</option>)}</select>
      <select value={form.companyId} onChange={e=>setForm({...form,companyId:e.target.value})}><option value="">Company (for contractor)</option>{companies.map((c:any)=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
      <button className="btn" onClick={add}>Add User</button>
    </div>
    <table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Company</th></tr></thead><tbody>{users.map((u:any)=><tr key={u.id}><td>{u.name}</td><td>{u.email}</td><td>{u.role}</td><td>{u.company?.name||"-"}</td></tr>)}</tbody></table>
  </div>;
}

function PackagesPanel({setMsg,setErr}:any){
  const [packages,setPackages]=useState<any[]>([]); const [name,setName]=useState(""); const [code,setCode]=useState("");
  const load=async()=>{const r=await fetch("/api/admin/packages"); setPackages((await r.json()).packages||[]);};
  useEffect(()=>{load();},[]);
  const add=async()=>{setErr(""); const r=await fetch("/api/admin/packages",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name,code})}); const d=await r.json(); if(!r.ok){setErr(d.error);return;} setMsg("Package added."); setName(""); setCode(""); load();};
  return <div className="card"><h3 style={{fontWeight:700}}>Packages</h3><div style={{display:"flex",gap:8,marginBottom:12}}><input placeholder="Code" value={code} onChange={e=>setCode(e.target.value)} /><input placeholder="Name" value={name} onChange={e=>setName(e.target.value)} /><button className="btn" onClick={add}>Add</button></div><table><thead><tr><th>Code</th><th>Name</th></tr></thead><tbody>{packages.map((p:any)=><tr key={p.id}><td>{p.code}</td><td>{p.name}</td></tr>)}</tbody></table></div>;
}

function CompaniesPanel({setMsg,setErr}:any){
  const [companies,setCompanies]=useState<any[]>([]); const [name,setName]=useState("");
  const load=async()=>{const r=await fetch("/api/admin/companies"); setCompanies((await r.json()).companies||[]);};
  useEffect(()=>{load();},[]);
  const add=async()=>{setErr(""); const r=await fetch("/api/admin/companies",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name})}); const d=await r.json(); if(!r.ok){setErr(d.error);return;} setMsg("Company added."); setName(""); load();};
  return <div className="card"><h3 style={{fontWeight:700}}>Companies</h3><div style={{display:"flex",gap:8,marginBottom:12}}><input placeholder="Name" value={name} onChange={e=>setName(e.target.value)} /><button className="btn" onClick={add}>Add</button></div><table><thead><tr><th>Name</th></tr></thead><tbody>{companies.map((c:any)=><tr key={c.id}><td>{c.name}</td></tr>)}</tbody></table></div>;
}
