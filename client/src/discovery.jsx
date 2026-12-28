import React,{useEffect,useRef,useState} from "react";
import {Heart} from "lucide-react";
import "./discovery.css";
export const defaults={price:"",rating:"",years:"",saved:false,sort:"Recommended"};
export function rank(rows,f){
 const score=w=>(w.saved?20:0)+40/(1+w.km/5)+5*(w.average||0)+Math.min(15,w.experience||0);
 return rows.filter(w=>(!f.saved||w.saved)&&(!f.price||(w.fee>0&&w.fee<=+f.price))&&(!f.rating||w.average>=+f.rating)&&w.experience>=+f.years)
 .sort((a,b)=>b.available-a.available||(f.sort==="Nearest"?a.km-b.km:f.sort==="Lowest fee"?(a.fee||Infinity)-(b.fee||Infinity):f.sort==="Highest rated"?b.average-a.average:score(b)-score(a)));
}
export function Filters({f,set,clear}){
 const edit=(k,v)=>set({...f,[k]:v});
 return <section className="discover">
 <div className="drow">
 {Object.entries({price:["Max visit fee",250,350,500,750,1000],rating:["Min rating",3,4,4.5,5],years:["Min experience",1,3,5,8,10],sort:["Sort by","Recommended","Nearest","Lowest fee","Highest rated"]}).map(([k,[label,...options]])=>
 <label key={k}>{label}<select value={f[k]} onChange={e=>edit(k,e.target.value)}>
 {k!=="sort"&&<option value="">Any</option>}
 {options.map(v=><option key={v} value={v}>{k==="price"?"₹"+v:k==="years"?v+" years":k==="rating"?v+" ★":v}</option>)}</select></label>)}
 <button type="button" aria-pressed={f.saved} onClick={()=>edit("saved",!f.saved)}><Heart size={16} fill={f.saved?"currentColor":"none"}/> Favourites</button>
 <button onClick={clear}>Reset filters</button></div>
 <small>Available workers appear first. Recommendations use distance, favourites, ratings and experience. A fee limit excludes quotes.</small></section>
}
export function Portrait({w}){
 return w.photo?<img className="portrait9" alt={w.name} src={w.photo}/>:<div className="worker-avatar">{w.name[0]}</div>
}
export function Photo({profile,upload,fail}){
 async function choose(e){
  const file=e.target.files[0];e.target.value="";
  if(!file)return;
  try{
   if(file.size>5000000||!["image/jpeg","image/png","image/webp"].includes(file.type))throw Error("Choose a JPG, PNG or WebP under 5 MB.");
   const img=await createImageBitmap(file),s=Math.min(img.width,img.height);
   const canvas=document.createElement("canvas");canvas.width=canvas.height=180;
   canvas.getContext("2d").drawImage(img,(img.width-s)/2,(img.height-s)/2,s,s,0,0,180,180);
   img.close();await upload(canvas.toDataURL("image/jpeg",.8));
  }catch(err){fail(err)}
 }
 return <div className="photo9"><Portrait w={profile}/><label>Public profile photo · saves immediately<input type="file" accept="image/jpeg,image/png,image/webp" onChange={choose}/></label>
 {profile.photo&&<button type="button" className="text-btn" onClick={()=>upload(null).catch(fail)}>Remove</button>}</div>
}
export function Popup({close,children}){
 const ref=useRef();
 useEffect(()=>{const dialog=ref.current;dialog.showModal();return ()=>dialog.close()},[]);
 return <dialog className="pop9" ref={ref} onCancel={close}><button type="button" className="exit9" aria-label="Close" onClick={close}>×</button>{children}</dialog>
}
export function Details({w,close,book,get}){
 const [data,set]=useState(null);
 useEffect(()=>{get("/workers/"+w.id+"/details").then(set).catch(()=>set({error:true}))},[w.id]);
 return <Popup close={close}><Portrait w={w}/><h2>{w.name}</h2><p>{w.city} · {w.experience?w.experience+" years of experience":"Experience unspecified"}</p>
 <p>{w.bio||"No introduction yet."}</p><strong>{w.skills}</strong><p>{w.fee?"₹"+w.fee+" per visit":"Quote on request"}</p>
 {!data?"Loading…":data.error?"Details unavailable":<><strong>{data.jobs} completed · {w.reviews} reviews</strong>{data.reviews.map((r,i)=><p key={i}>★ {r.score}/5 · {r.comment||"Rating only"}</p>)}</>}
 <button className="primary full" disabled={!w.available||!w.skills.trim()} onClick={book}>{w.available?"Book this worker":"Unavailable"}</button></Popup>
}
