import React,{useEffect,useRef,useState} from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {areas} from "./areas";
export function MapPanel({workers,origin,setOrigin,limit,setLimit}){
 const box=useRef(null);
 const [failed,warning]=useState(false);
 const points=JSON.stringify(workers.filter(w=>w.area).map(w=>[w.area,w.name]));
 useEffect(()=>{
  warning(false);
  const map=L.map(box.current,{scrollWheelZoom:false});
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).on("tileerror",()=>warning(true)).addTo(map);
  const bounds=L.latLngBounds([areas[origin]]);
  const groups=new Map();
  for(const [area,name] of JSON.parse(points)) groups.set(area,[...(groups.get(area)||[]),name]);
  L.circleMarker(areas[origin],{radius:15,color:"#b95b10",fillOpacity:.2}).addTo(map).bindTooltip("Search centre");
  for(const [area,names] of groups){
   const label=document.createElement("span");
   label.textContent=area+" · "+names.join(", ");
   bounds.extend(areas[area]);
   L.circleMarker(areas[area],{radius:8,color:"white",fillColor:"#176043",fillOpacity:1}).addTo(map).bindTooltip(label,{permanent:true,className:"ks-label",direction:"top"});
  }
  map.fitBounds(bounds,{padding:[45,48],maxZoom:13});
  return ()=>map.remove()
 },[points,origin]);
 return <section className="worker-card geo"><div className="filters">
 <label>Search from <select value={origin} onChange={e=>setOrigin(e.target.value)}>{Object.keys(areas).map(a=><option key={a}>{a}</option>)}</select></label>
 <label>Radius <select value={limit} onChange={e=>setLimit(e.target.value)}><option value="Infinity">Any distance</option>{[3,5,10,20].map(n=><option key={n} value={n}>{n} km</option>)}</select></label>
 <b>{workers.length} matches</b></div>
 <div ref={box} style={{height:255,zIndex:0,borderRadius:10}}/>
 <p className="details">{failed?"Map tiles unavailable. Distance filters still work. ":""}Orange marks your search centre. Green marks worker service areas. Distances are straight-line estimates between area centres.</p></section>
}
function receipt(b){
 const text=["KaamSaathi | SIMULATION ONLY • No money transferred","Receipt KS-"+b.id,b.service+" • "+b.booking_date,b.worker_name+" / "+b.customer_name,"Visit fee ₹"+b.amount+" • "+b.method,b.paid_at+" UTC"].join("\n");
 const url=URL.createObjectURL(new Blob([text],{type:"text/plain;charset=utf-8"}));
 const a=document.createElement("a");a.href=url;a.download="KS-"+b.id+"-demo.txt";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
export function Payment({b,role,save}){
 if(b.status!=="completed")return null;
 if(b.method)return <div className="payment">Demo paid · ₹{b.amount} via {b.method}<br/><button className="text-btn" onClick={()=>receipt(b)}>Download receipt</button></div>;
 if(!b.price)return <small>No fixed fee · demo payment unavailable</small>;
 if(role!=="customer")return <small>Demo payment pending</small>;
 return <form className="form review payment" onSubmit={e=>save(e,"/payments",{bookingId:b.id,method:e.target.elements.method.value})}>
 <b>Simulation only</b><select name="method" aria-label="Demo method"><option>UPI</option><option>Cash</option></select><button className="primary">Simulate ₹{b.price}</button></form>
}
