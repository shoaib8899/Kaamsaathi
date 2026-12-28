export const areas={Kolkata:[22.5726,88.3639],Howrah:[22.5958,88.2636],"Park Circus":[22.542,88.369],"Salt Lake":[22.586,88.417],"Budge Budge":[22.482,88.18],Jadavpur:[22.498,88.371],Behala:[22.499,88.31],"New Town":[22.58,88.47]};
export function nearby(list,origin,limit){
 return list.map(w=>{
 const area=Object.keys(areas).find(a=>a.toLowerCase()===w.city.trim().toLowerCase());
 const km=area?distance(areas[area],areas[origin]):Infinity;
 return {...w,area,km}
 }).filter(w=>w.km<=Number(limit)).sort((a,b)=>a.km-b.km)
}
function distance([a,b],[x,y]){
 const r=Math.PI/180;
 const h=Math.sin((x-a)*r/2)**2+Math.cos(a*r)*Math.cos(x*r)*Math.sin((y-b)*r/2)**2;
 return 12742*Math.asin(Math.sqrt(h))
}
