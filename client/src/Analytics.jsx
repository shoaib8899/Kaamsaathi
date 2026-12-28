import {CalendarDays,CheckCircle2,XCircle,Wallet} from "lucide-react";
import React,{useState} from "react";
import {forecast} from "./forecast";
import "./analytics.css";

function Bars({items}){
 const max=Math.max(1,...items.map(x=>x.value));
 return <div>{items.map(({date,value})=><div className="ksbar" key={date}>
 <span>{date}</span><div><i style={{width:100*value/max+"%"}}/></div><b>{value}</b>
 </div>)}</div>
}

export default function Analytics({rows}){
 const [sample,setSample]=useState(false);
 const [service,choose]=useState("");
 const services=[...new Set(rows.map(r=>r.service))];
 const selected=service?rows.filter(r=>r.service===service):rows;
 const f=forecast(selected,sample);
 const completed=selected.filter(r=>r.status==="completed").length;
 const paid=selected.reduce((sum,r)=>sum+(r.amount||0),0);
 const total=f.future?.reduce((sum,r)=>sum+r.value,0);
 return <div className="insights">
 <div className="filters"><strong>Database records · all dates</strong>
 <select aria-label="Filter service" value={service} onChange={e=>choose(e.target.value)}>
 <option value="">All services</option>{services.map(s=><option key={s}>{s}</option>)}</select></div>
 <div className="stat-grid">{[["Requests",selected.length],["Completed",completed],["Cancelled",selected.filter(r=>r.status==="cancelled").length],["Simulated payments","₹"+paid.toLocaleString("en-IN")]].map(([label,value],i)=><div className="stat" key={label}>{React.createElement([CalendarDays,CheckCircle2,XCircle,Wallet][i],{size:21})}<small>{label}</small><b>{value}</b></div>)}</div>
 <section className="worker-card"><h2>Requests by service</h2>
 {selected.length?<Bars items={services.map(date=>({date,value:selected.filter(r=>r.service===date).length})).filter(x=>x.value).sort((a,b)=>b.value-a.value)}/>:<p>No bookings recorded.</p>}</section>
 <section className="worker-card">
 <div className="filters"><h2>Seven-day demand forecast</h2>
 <button className="primary" onClick={()=>setSample(!sample)}>{sample?"Use database history":"Try sample forecast"}</button></div>
 <p className={sample?"sampleNotice":"details"}>{sample?"Synthetic example · all services. Only this forecast uses generated data.":(service||"All services")+" · "+f.active+" active days in the previous 42 days"}</p>
 {f.future?<><div className="trend"><strong>{total} estimated requests</strong> · Today and the next six days (IST)</div>
 <div className="week">{f.future.map(day=><div key={day.date} title={day.date+" · "+day.value+" requests"}><b>{day.value}</b><i className={day.value===Math.max(...f.future.map(x=>x.value))?"peak":""} style={{height:125*day.value/Math.max(1,...f.future.map(x=>x.value))}}/><span>{new Date(day.date).toLocaleDateString("en-GB",{day:"numeric",month:"short",timeZone:"UTC"})}</span></div>)}</div>
 <p className="details">Last week’s test error averaged {f.mae.toFixed(2)} requests per day. This measures the model on the last seven full days after training on the preceding 35 days.</p></>:<p>Too little recent history. The model needs 14 active days in the last 42 full days, with activity in both the first two weeks and the final week.</p>}
 <details><summary>How the forecast works</summary><p>We count requests by creation date in India, including later cancellations. Linear regression estimates the trend. Average weekday deviations adjust it for weekly patterns. Each estimate is rounded and limited to zero or above. Missing days count as zero. Sparse records can make the estimates unreliable.</p></details>
 </section></div>
}
