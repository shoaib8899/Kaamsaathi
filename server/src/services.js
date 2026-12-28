import {randomInt} from "node:crypto";
import {db} from "./db.js";
import PDF from "pdfkit";
const codes=new Map();
export function verifyCompletion(id,code){
 const item=codes.get(id);
 if(!item||item.until<=Date.now()||item.left<=0)return false;
 item.left--;
 if(item.code!==code)return false;
 codes.delete(id);
 return true;
}
db.exec(`
 CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY,booking INTEGER REFERENCES bookings(id),sender INTEGER REFERENCES users(id),body TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP);
 CREATE INDEX IF NOT EXISTS chat_index ON messages(booking,id);
 CREATE TABLE IF NOT EXISTS cases(id INTEGER PRIMARY KEY,booking INTEGER REFERENCES bookings(id),author INTEGER REFERENCES users(id),body TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP,resolution TEXT,closed TEXT,UNIQUE(booking,author));
`);
const clean=s=>typeof s==="string"&&s.trim().length<=600?s.trim():"";
const alert=db.prepare("INSERT INTO alerts(recipient,message) VALUES(?,?)");
export function services(app,auth){
 const root="/api/service/:id";
 function member(req,res,next){
  const b=db.prepare("SELECT * FROM bookings WHERE id=?").get(req.params.id);
  if(!b||![b.customer_id,b.worker_id].includes(req.user.id))return res.status(403).json({message:"Booking participants only."});
  req.booking=b;next();
 }
 app.post(root+"/code",auth,member,(req,res)=>{
  const b=req.booking;
  if(req.user.id!==b.customer_id||b.status!=="confirmed")return res.status(403).json({message:"Only the customer can issue a code for a confirmed booking."});
  for(const [id,c] of codes)if(c.until<=Date.now())codes.delete(id);
  const code=String(randomInt(100000,1000000));
  codes.set(b.id,{code,until:Date.now()+600000,left:5});
  res.set("Cache-Control","no-store").json({code});
 });
 app.get(root+"/chat",auth,member,(req,res)=>{
  res.set("Cache-Control","no-store").json({rows:db.prepare("SELECT * FROM messages WHERE booking=? ORDER BY id DESC LIMIT 100").all(req.booking.id).reverse()});
 });
 app.post(root+"/chat",auth,member,(req,res)=>{
  const b=req.booking,body=clean(req.body.body);
  if(!body||!["pending","confirmed"].includes(b.status))return res.status(400).json({message:"An active booking and a message of 1–600 characters are required."});
  db.prepare("INSERT INTO messages(booking,sender,body) VALUES(?,?,?)").run(b.id,req.user.id,body);
  alert.run(req.user.id===b.customer_id?b.worker_id:b.customer_id,"New message · Booking #"+b.id);
  res.json({ok:true});
 });
 app.post(root+"/complaint",auth,member,(req,res)=>{
  const body=clean(req.body.body);
  if(!body)return res.status(400).json({message:"Describe the issue in 1–600 characters."});
  const result=db.prepare("INSERT OR IGNORE INTO cases(booking,author,body) VALUES(?,?,?)").run(req.booking.id,req.user.id,body);
  if(!result.changes)return res.status(409).json({message:"Already submitted. See Complaints."});
  db.prepare("INSERT INTO alerts(recipient,message) SELECT id,? FROM users WHERE role='admin'").run("Complaint · Booking #"+req.booking.id);
  res.json({ok:true});
 });
 app.get("/api/complaints",auth,(req,res)=>{
  const admin=req.user.role==="admin";
  const rows=db.prepare(`SELECT c.*,b.service,u.name,u.role FROM cases c JOIN bookings b ON c.booking=b.id JOIN users u ON c.author=u.id ${admin?"":"WHERE c.author=?"} ORDER BY c.closed IS NOT NULL,c.id DESC`).all(...(admin?[]:[req.user.id]));
  res.json({rows});
 });
 app.post("/api/complaints/:id",auth,(req,res)=>{
  if(req.user.role!=="admin")return res.status(403).json({message:"Admin only."});
  const body=clean(req.body.body);
  if(!body)return res.status(400).json({message:"Enter a resolution."});
  const row=db.prepare("UPDATE cases SET resolution=?,closed=CURRENT_TIMESTAMP WHERE id=? AND closed IS NULL RETURNING author,booking").get(body,req.params.id);
  if(!row)return res.status(409).json({message:"Case missing or already closed."});
  alert.run(row.author,"Complaint resolved · Booking #"+row.booking);
  res.json({ok:true});
 });
 app.get(root+"/invoice",auth,member,(req,res)=>{
  const b=req.booking;
  const row=db.prepare("SELECT p.*,c.name customer,w.name worker FROM demo_payments p JOIN bookings b ON b.id=p.booking_id JOIN users c ON c.id=b.customer_id JOIN users w ON w.id=b.worker_id WHERE b.id=? AND b.status='completed'").get(b.id);
  if(!row)return res.status(404).json({message:"A completed demo payment is required."});
  res.attachment("KaamSaathi-"+b.id+".pdf");
  const doc=new PDF({size:"A4",margin:48});
  doc.pipe(res);
  doc.rect(0,0,596,155).fill("#103f35").fillColor("white").font("Helvetica-Bold").fontSize(25).text("KaamSaathi",48,48).fontSize(12).text("SERVICE INVOICE    /    KS-"+b.id,48,101);
  let y=192;
  for(const [key,val] of Object.entries({"Customer":row.customer,"Professional":row.worker,"Service":b.service,"Appointment":b.booking_date+"   "+(b.slot||"")+" IST","Demo method":row.method,"Recorded (UTC)":row.paid_at})){
   doc.font("Helvetica").fillColor("#587269").fontSize(11).text(key,48,y).font("Helvetica-Bold").fillColor("#133e34").fontSize(13).text(String(val),200,y,{width:340,height:32,ellipsis:true});
   doc.moveTo(48,y+35).lineTo(544,y+35).strokeColor("#dce9e4").stroke();y+=54;
  }
  doc.rect(48,540,496,72).fill("#e1f5e8").fillColor("#124638").fontSize(16).text("Visit fee",65,567).text("INR "+row.amount+".00",290,567,{width:230,align:"right"});
  doc.font("Helvetica").fontSize(11).text("Simulation only. No money was transferred. This is not a tax invoice.",48,650);
  doc.end();
 });
}
