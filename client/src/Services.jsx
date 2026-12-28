import React,{useState,useEffect,useRef} from "react";
import {Popup} from "./discovery.jsx";
import "./services.css";
const ist=value=>new Date((value?Date.parse(value.replace(" ","T")+"Z"):Date.now())+19800000).toISOString().slice(0,10);
const money=n=>"₹"+n.toLocaleString("en-IN");
export function Earnings({rows}){
 const paid=rows.filter(b=>b.amount&&b.paid_at),today=ist();
 const sum=prefix=>money(paid.reduce((a,b)=>a+(ist(b.paid_at).startsWith(prefix)?b.amount:0),0));
 return <section className="panel10"><h2>Demo earnings</h2><p>Recorded payments only · India time · No real transfers</p>
 <div className="stats10">{[["Today",today],["This month",today.slice(0,7)],["All time",""]].map(([label,p])=><div key={label}>{label}<strong>{sum(p)}</strong></div>)}</div>
 <h3>Payment history</h3>{!paid.length&&<p>No payments recorded yet.</p>}
 {paid.sort((a,b)=>b.paid_at.localeCompare(a.paid_at)).map(b=><p key={b.id}>{ist(b.paid_at)} · #{b.id} {b.service} · {b.method} · <b>{money(b.amount)}</b></p>)}</section>
}
function Entry({label,submit}){
 const [value,set]=useState(""),[busy,wait]=useState(false),[err,fail]=useState("");
 return <form className="form" onSubmit={async e=>{e.preventDefault();wait(true);fail("");try{await submit(value);set("")}catch(e){fail(e.message)}finally{wait(false)}}}>
 <textarea aria-label={label} placeholder={label} required maxLength={600} value={value} onChange={e=>set(e.target.value)}/>
 {err&&<p role="alert">{err}</p>}<button className="primary" disabled={busy||!value.trim()}>{label}</button></form>
}
export function Cases({api,admin}){
 const [rows,set]=useState([]),[error,warn]=useState("");
 async function refresh(){try{set((await api("/complaints")).rows);warn("")}catch(e){warn(e.message)}}
 useEffect(()=>{refresh()},[]);
 return <section className="panel10"><button className="text-btn" onClick={refresh}>Refresh complaints</button>
 <h2>{rows.filter(r=>!r.closed).length} open · {rows.filter(r=>r.closed).length} resolved</h2>
 {error||(!rows.length&&<p>No complaints. Open a booking’s service details to report a problem.</p>)}
 {rows.map(r=><article key={r.id}><b>Case #{r.id} · {r.service} · Booking #{r.booking}</b><p>{r.name} ({r.role}) · {r.created} UTC</p><p>{r.body}</p>
 {r.closed?<p><b>Resolved</b> · {r.resolution}</p>:admin?<Entry label="Resolve with response" submit={async body=>{await api("/complaints/"+r.id,{body});await refresh()}}/>:<b>Awaiting review</b>}</article>)}</section>
}
export function Service({b,user,close,api,rebook,load,download}){
 const [code,setCode]=useState(""),[error,warn]=useState(""),[rows,set]=useState([]),[sent,mark]=useState(false),[tab,select]=useState("Progress");
 const customer=user.role==="customer",active=["pending","confirmed"].includes(b.status);
 const path="/service/"+b.id,box=useRef(null);
 useEffect(()=>{
  if(tab!=="Chat")return;
  let stop=false;
  async function read(){try{const data=await api(path+"/chat");if(!stop)set(data.rows)}catch(e){if(!stop)warn(e.message)}}
  read();const t=setInterval(read,4000);return ()=>{stop=true;clearInterval(t)};
 },[tab,b.id]);
 useEffect(()=>{if(box.current)box.current.scrollTop=box.current.scrollHeight},[rows.at(-1)?.id,tab]);
 const steps=["Requested","Confirmed","Completed","Demo paid"];
 const stage=b.amount?3:["pending","confirmed","completed"].indexOf(b.status);
 return <Popup close={close}><div className="work10">
 <small>BOOKING #{b.id}</small><h2>{b.service}</h2><p>{customer?b.worker_name:b.customer_name} · {b.booking_date} {b.slot}</p>
 <div className="tabs10">{["Progress","Chat","Report issue"].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>{warn("");select(t)}}>{t}</button>)}</div>
 {error&&<p role="alert">{error}</p>}
 {tab==="Progress"&&<>
 {b.status==="cancelled"?<p>Cancelled · {b.cancellation}</p>:<ol>{steps.slice(0,b.price?4:3).map((s,i)=><li key={s} className={stage>=i?"done10":""}>{stage>=i?"✓ ":"○ "}{s}</li>)}</ol>}
 {b.status==="confirmed"&&(customer?<><p>Share this code with the worker only after the work is complete. Valid for 10 minutes. A new code replaces the previous one.</p>
 {code&&<strong className="code10">{code}</strong>}
 <button className="primary" onClick={async()=>{try{setCode((await api(path+"/code",{})).code)}catch(e){warn(e.message)}}}>{code?"Replace code":"Generate completion code"}</button></>:
 <form className="form" onSubmit={async e=>{e.preventDefault();try{await api("/bookings/"+b.id+"/status",{status:"completed",code},"PATCH");close();load()}catch(e){warn(e.message)}}}>
 <label>Customer completion code<input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={e=>setCode(e.target.value)}/></label><button className="primary">Verify and complete</button></form>)}
 {!!b.amount&&<button className="primary" onClick={()=>download(b.id).catch(e=>warn(e.message))}>Download PDF invoice</button>}
 {customer&&!active&&<button className="text-btn" onClick={rebook}>Book again</button>}
 </>}
 {tab==="Chat"&&<><div ref={box} className="thread10">{!rows.length&&<p>No messages yet.</p>}{rows.map(r=><p className={r.sender===user.id?"mine10":""} key={r.id}><small>{r.sender===user.id?"You":customer?b.worker_name:b.customer_name} · {r.created.slice(11,16)} UTC</small>{r.body}</p>)}</div>
 {active?<Entry label="Send message" submit={async body=>{await api(path+"/chat",{body});set((await api(path+"/chat")).rows)}}/>:<p>Conversation closed</p>}</>}
 {tab==="Report issue"&&(sent?<p>Submitted. Track the response under Complaints.</p>:<><p>Describe the issue for the admin. One report per participant per booking.</p><Entry label="Submit complaint" submit={async body=>{await api(path+"/complaint",{body});mark(true)}}/></>)}
 </div></Popup>
}
