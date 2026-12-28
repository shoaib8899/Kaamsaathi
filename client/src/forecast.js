const DAY=86400000;
const istDate=t=>new Date(t+19800000).toISOString().slice(0,10);
const mean=xs=>xs.reduce((sum,x)=>sum+x,0)/xs.length;

// Fit a least-squares trend and estimate weekday effects from its residuals.
function fit(y){
 const centre=(y.length-1)/2, avg=mean(y);
 const slope=mean(y.map((v,i)=>(i-centre)*(v-avg)))/mean(y.map((_,i)=>(i-centre)**2));
 const trend=i=>avg+slope*(i-centre);
 const residuals=y.map((v,i)=>v-trend(i));
 return Array.from({length:7},(_,j)=>{
  const i=y.length+j;
  const adjustment=mean(residuals.filter((_,k)=>k%7===i%7));
  return Math.max(0,Math.round(trend(i)+adjustment));
 });
}

export function forecast(rows,sample=false,now=Date.now()){
 const date=i=>istDate(now+i*DAY);
 const days=Array.from({length:42},(_,i)=>date(i-42));
 const counts=new Map();
 for(const row of rows){
  const t=Date.parse(row.created_at.replace(" ","T")+"Z");
  if(!Number.isFinite(t))continue;
  const key=istDate(t);
  counts.set(key,(counts.get(key)||0)+1);
 }
 const history=days.map((d,i)=>sample?
  Math.round(6+i*.16+[0,2,1,3,0,6,5][i%7]+Math.sin(i*4)*2):counts.get(d)||0);
 const active=history.filter(Boolean).length;
 const result={active,history,days};
 if(active<14||!history.slice(0,14).some(Boolean)||!history.slice(-7).some(Boolean))return result;
 const test=fit(history.slice(0,-7));
 const mae=mean(test.map((v,i)=>Math.abs(v-history[i+35])));
 return {...result,mae,future:fit(history).map((value,i)=>({date:date(i),value}))};
}
