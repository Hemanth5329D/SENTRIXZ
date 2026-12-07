import Link from "next/link";
import { ShieldCheck, ScanSearch, Ban, CheckCircle2, Clock3, ArrowUpRight, Activity, ChartNoAxesCombined } from "lucide-react";
import { StatCard } from "@/components/stat-card";
import { getDb } from "@/lib/server/db";

export const dynamic = "force-dynamic";
function getDashboardData() {
  try {
    const db = getDb();
    const totals = db.prepare(`SELECT COUNT(*) total, SUM(CASE WHEN decision IN ('BLOCK','HUMAN_REVIEW') THEN 1 ELSE 0 END) suspicious,
      SUM(CASE WHEN decision='ALLOW' THEN 1 ELSE 0 END) allowed, SUM(CASE WHEN decision='BLOCK' THEN 1 ELSE 0 END) blocked,
      COALESCE(AVG(latency_ms),0) avgLatency FROM scan_events`).get() as Record<string, number>;
    const recent = db.prepare("SELECT id,created_at,decision,score,categories_json FROM scan_events ORDER BY created_at DESC LIMIT 5").all() as {id:string;created_at:string;decision:string;score:number;categories_json:string}[];
    const distRows = db.prepare("SELECT categories_json FROM scan_events ORDER BY created_at DESC LIMIT 5000").all() as {categories_json:string}[];
    const dist: Record<string,number> = {};
    for (const row of distRows) for (const category of JSON.parse(row.categories_json) as string[]) dist[category]=(dist[category]??0)+1;
    return { totals: Object.fromEntries(Object.entries(totals).map(([k,v])=>[k,Number(v??0)])), recent, dist:Object.entries(dist).map(([category,count])=>({category,count})).sort((a,b)=>b.count-a.count).slice(0,6) };
  } catch { return { totals:{total:0,suspicious:0,allowed:0,blocked:0,avgLatency:0}, recent:[], dist:[] }; }
}
export default function HomePage() {
  const data = getDashboardData();
  const t = data.totals;
  return <>
    <div className="page-heading"><div><div className="eyebrow">SECURITY OVERVIEW / LIVE TELEMETRY</div><h1>Prompt security, at a glance.</h1><p>Monitor prompt risk, enforce policy decisions, and inspect real scan activity.</p></div><Link href="/scanner" className="button-primary"><ScanSearch size={16}/> New prompt scan <ArrowUpRight size={14}/></Link></div>
    <div className="stat-grid">
      <StatCard label="Total prompts scanned" value={t.total.toLocaleString()} helper="Persisted scan events" icon={<Activity/>} tone="blue"/>
      <StatCard label="Suspicious / review" value={t.suspicious.toLocaleString()} helper="Blocked + sent for review" icon={<ShieldCheck/>} tone="red"/>
      <StatCard label="Allowed" value={t.allowed.toLocaleString()} helper="Passed input policy" icon={<CheckCircle2/>} tone="green"/>
      <StatCard label="Average scan latency" value={`${t.avgLatency.toFixed(1)} ms`} helper="Recorded server-side average" icon={<Clock3/>} tone="amber"/>
    </div>
    <div className="content-grid">
      <section className="panel"><div className="panel-head"><div><h2>Recent scan activity</h2><p>Latest events recorded by the backend</p></div><Link className="text-link" href="/analytics">View analytics →</Link></div>
        {data.recent.length===0?<div className="empty-state"><div className="empty-icon"><ScanSearch size={19}/></div><strong>No scans recorded yet</strong><p>Run your first prompt scan. Dashboard metrics will update from actual backend events, not sample numbers.</p><div style={{marginTop:14}}><Link href="/scanner" className="button-secondary">Open scanner <ArrowUpRight size={13}/></Link></div></div>:<div className="activity-list">{data.recent.map((row)=><div className="activity-item" key={row.id}><div className="activity-left"><div className="activity-symbol"><ShieldCheck size={15}/></div><div><b>{row.categories_json?JSON.parse(row.categories_json).join(", ")||"No threat pattern" : "Scan event"}</b><small>{new Date(row.created_at).toLocaleString()}</small></div></div><div style={{display:"flex",alignItems:"center",gap:10}}><span className="activity-score">{row.score}/100</span><span className={`decision ${row.decision}`}>{row.decision.replace("_"," ")}</span></div></div>)}</div>}
      </section>
      <section className="panel"><div className="panel-head"><div><h2>Threat category signals</h2><p>Counts from actual stored scan events</p></div><ChartNoAxesCombined size={17} color="#79b7ff"/></div>
        {data.dist.length===0?<div className="empty-state"><div className="empty-icon"><ChartNoAxesCombined size={18}/></div><strong>Nothing to chart yet</strong><p>Category counts appear after prompts have been scanned.</p></div>:<div className="distribution">{data.dist.map((item)=><div className="dist-row" key={item.category}><span>{item.category}</span><div className="bar-track"><div className="bar-fill" style={{width:`${Math.max(4,item.count/Math.max(...data.dist.map(x=>x.count))*100)}%`}}/></div><b>{item.count}</b></div>)}</div>}
        <div className="alert-note" style={{marginTop:18}}><b>Policy reminder</b><br/>BLOCK and HUMAN_REVIEW decisions stop before provider invocation. Provider calls remain disabled until configured server-side.</div>
      </section>
    </div>
    <div className="content-grid" style={{marginTop:15}}>
      <section className="panel"><div className="panel-head"><div><h2>Gateway policy</h2><p>Backend-enforced outcomes</p></div><span className="tag">SERVER SIDE</span></div><div className="distribution">
        {[{name:"ALLOW",desc:"Pass the prompt through policy checks",color:"#55d7a3"},{name:"SANITIZE",desc:"Forward only a normalized, re-scanned string",color:"#7ccaff"},{name:"HUMAN REVIEW",desc:"Pause and require review before provider call",color:"#f0c270"},{name:"BLOCK",desc:"Stop the request; provider is not invoked",color:"#ff8294"}].map(x=><div className="row-between" key={x.name}><div><b style={{fontSize:11,color:x.color}}>{x.name}</b><div className="muted" style={{fontSize:10,marginTop:3}}>{x.desc}</div></div><span className="live-dot" style={{background:x.color,boxShadow:"none"}}/></div>)}
      </div></section>
      <section className="panel"><div className="panel-head"><div><h2>Validation lab</h2><p>Measure the detector against labeled cases</p></div><FlaskConicalIcon/></div><p className="muted" style={{fontSize:11,lineHeight:1.7}}>Run the included 120-case synthetic benchmark to calculate precision, recall, F1, false-positive rate, and category-level recall. The app reports the actual run, including weaknesses.</p><Link className="button-secondary" href="/benchmark">Open benchmark <ArrowUpRight size={13}/></Link></section>
    </div>
  </>;
}
function FlaskConicalIcon(){return <Ban size={17} color="#79b7ff"/>;}
