import {randomInt,randomBytes,createHmac,timingSafeEqual} from "node:crypto";
import {db} from "./db.js";
const mode=process.env.MAIL_MODE || "preview";
export const live=mode==="smtp";
if(!["preview","smtp"].includes(mode)) throw Error("Invalid MAIL_MODE");
let transport;
if(live){
  if(!process.env.SMTP_USER || !process.env.SMTP_PASS) throw Error("Missing SMTP_USER or SMTP_PASS");
  const {default:mailer}=await import("nodemailer");
  transport=mailer.createTransport({
    host:"smtp.gmail.com",port:465,secure:true,
    connectionTimeout:10000,greetingTimeout:10000,socketTimeout:15000,
    auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS}
  });
}
export async function send(to,subject,text){
  if(!live) return console.log("[Mail preview]",to,subject,text);
  await transport.sendMail({from:process.env.SMTP_USER,to,subject,text});
}
db.exec("CREATE TABLE IF NOT EXISTS email_checks(user_id INTEGER PRIMARY KEY REFERENCES users(id), delivery TEXT NOT NULL)");
const pending=new Map(),secret=randomBytes(32);
const digest=(email,code)=>createHmac("sha256",secret).update(email+"|"+code).digest();
let sends=[];
export function address(input){
  const email=typeof input==="string"?input.trim().toLowerCase():"";
  return email.length<=254 && /^[a-z0-9_+.-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)?email:null;
}
export async function issue(req,res){
  const email=address(req.body?.email);
  if(!email) return res.status(400).json({message:"Enter a valid email."});
  const reset=req.body.purpose==="reset";
  const key=(reset?"reset:":"signup:")+email;
  const reply={message:live?"Check your inbox if this address is eligible.":"Preview mode · Check the server terminal for an eligible account."};
  if(reset && !db.prepare("SELECT id FROM users JOIN email_checks ON users.id=user_id WHERE email=? AND delivery=?").get(email,mode))
    return res.json(reply);
  if(!reset && db.prepare("SELECT id FROM users WHERE email=?").get(email))
    return res.status(409).json({message:"Email already registered. Sign in instead."});
  const now=Date.now();
  for(const [key,item] of pending) if(item.expires<=now) pending.delete(key);
  sends=sends.filter(time=>time>now-3600000);
  if(sends.length>=40 || pending.get(key)?.retry>now)
    return res.status(429).json({message:"Please wait before requesting another code."});
  const code=String(randomInt(100000,1000000));
  const item={hash:digest(email,code),expires:now+600000,retry:now+60000,left:5};
  pending.set(key,item);
  sends.push(now);
  try{
    await send(email,reset?"KaamSaathi password reset":"KaamSaathi registration","Your code is "+code+". It expires in 10 minutes. Do not share it.");
    res.json(reset?reply:{message:live?"Check your email for the six-digit code.":"Preview mode · Find the six-digit code in the server terminal."});
  }catch{
    if(pending.get(key)===item) pending.delete(key);
    res.status(503).json({message:"Email delivery failed. Check the server mail settings."});
  }
}
export function consume(email,code,reset=false){
  const key=(reset?"reset:":"signup:")+email;
  const item=pending.get(key);
  if(!item || item.expires<=Date.now() || item.left<=0) return false;
  item.left--;
  if(typeof code!=="string" || !timingSafeEqual(item.hash,digest(email,code))) return false;
  pending.delete(key);
  return true;
}
export async function confirmBooking(b){
  const customer=db.prepare("SELECT email,delivery FROM users JOIN email_checks ON users.id=email_checks.user_id WHERE users.id=?").get(b.customer_id);
  if(!customer || (live && customer.delivery!=="smtp")) return "Booking confirmed. In-app alert only for this account.";
  try{
    await send(customer.email,"KaamSaathi booking confirmed #"+b.id,
      "Your booking #"+b.id+" is confirmed for "+b.booking_date+" at "+(b.slot?b.slot+" IST":"an unspecified time")+". Check Bookings for the latest status.");
    return live?"Booking confirmed. Email submitted.":"Booking confirmed. Email preview in server terminal.";
  }catch{
    return "Booking confirmed, but email delivery failed. The in-app alert is available.";
  }
}

export function clearReset(email){pending.delete("reset:"+email)}
