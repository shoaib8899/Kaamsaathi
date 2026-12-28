import {services,verifyCompletion} from "./services.js";
import "dotenv/config";
import express from "express";
import cors from "cors";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { db } from "./db.js";

import {clearReset,issue,consume,address,confirmBooking,live} from "./mail.js";
if(!db.prepare("PRAGMA table_info(users)").all().some(c=>c.name==="session_version"))
  db.exec("ALTER TABLE users ADD COLUMN session_version INTEGER DEFAULT 0 NOT NULL");
const app = express();
app.use(cors({ origin: "http://localhost:5173" }));
app.use(express.json());
const SECRET =
  process.env.JWT_SECRET || crypto.randomUUID() + crypto.randomUUID();

function publicUser(u) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    photo:u.photo,phone:u.phone||"",
    role: u.role,
    city: u.city,
    experience: u.experience,
    fee: u.fee,
    bio: u.bio,
    available: !!u.available,
    skills: u.skills,
    verified: Boolean(u.verified),
  };
}
function auth(req, res, next) {
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  try {
    req.user = jwt.verify(token, SECRET);
    if(db.prepare("SELECT session_version FROM users WHERE id=?").get(req.user.id)?.session_version!==req.user.version)
      return res.status(401).json({message:"Session expired. Sign in again."});
    next();
  } catch {
    res.status(401).json({ message: "Please log in again." });
  }
}
function allow(...roles) {
  return (req, res, next) =>
    roles.includes(req.user.role)
      ? next()
      : res
          .status(403)
          .json({ message: "You do not have permission for this action." });
}
app.get("/api/health", (_req, res) =>
  res.json({ ok: true, app: "KaamSaathi API" }),
);

app.post("/api/auth/code",issue);
app.post("/api/auth/register", (req, res) => {
  const { name, email, password, role, phone, city, skills } = req.body;
  if (!name || !email || !password || !["customer", "worker"].includes(role))
    return res
      .status(400)
      .json({
        message: "Name, email, password and a valid role are required.",
      });
  if (!validPassword(password))
    return res
      .status(400)
      .json({ message: "Use at least 8 characters and at most 72 bytes." });
  if(!address(email) || !consume(address(email),req.body.code))
    return res.status(400).json({message:"Invalid or expired code. Request a new one after five failed attempts."});
  try {
    db.exec("BEGIN");
    const info = db
      .prepare(
        `INSERT INTO users(name,email,password_hash,role,phone,city,skills,verified)
      VALUES(?,?,?,?,?,?,?,?)`,
      )
      .run(
        name.trim(),
        email.toLowerCase().trim(),
        bcrypt.hashSync(password, 10),
        role,
        phone || "",
        city || "Kolkata",
        skills || "",
        role === "customer" ? 1 : 0,
      );
    db.prepare("INSERT INTO email_checks VALUES(?,?)").run(info.lastInsertRowid,live?"smtp":"preview");
    db.exec("COMMIT");
    const user = db
      .prepare("SELECT * FROM users WHERE id=?")
      .get(info.lastInsertRowid);
    const token = jwt.sign({ id: user.id, role: user.role, version:user.session_version }, SECRET, {
      expiresIn: "2d",
    });
    res.status(201).json({ token, user: publicUser(user) });
  } catch {
    if(db.isTransaction) db.exec("ROLLBACK");
    res.status(409).json({ message: "This email is already registered." });
  }
});

app.post("/api/auth/login", (req, res) => {
  const user = db
    .prepare("SELECT * FROM users WHERE email=?")
    .get((req.body.email || "").toLowerCase().trim());
  if (!user || !bcrypt.compareSync(req.body.password || "", user.password_hash))
    return res.status(401).json({ message: "Incorrect email or password." });
  const token = jwt.sign({ id: user.id, role: user.role, version:user.session_version }, SECRET, {
    expiresIn: "2d",
  });
  res.json({ token, user: publicUser(user) });
});
app.get("/api/me", auth, (req, res) => {
  const u = db.prepare("SELECT * FROM users WHERE id=?").get(req.user.id);
  res.json({ user: publicUser(u) });
});

app.patch("/api/profile", auth, allow("worker","customer"), (req, res) => {
  const {name,phone=""}=req.body;
  if(typeof name!=="string" || !name.trim() || name.trim().length>80 ||
     typeof phone!=="string" || (phone.trim() && !/^[+]?[0-9 ()-]{7,20}$/.test(phone.trim())) ||
     typeof req.body.city!=="string" || !req.body.city.trim() || req.body.city.length>300)
    return res.status(400).json({message:"Check your name, city and optional phone number."});
  if(req.user.role==="customer"){
    db.prepare("UPDATE users SET name=?,phone=?,city=? WHERE id=?").run(name.trim(),phone.trim(),req.body.city.trim(),req.user.id);
    return res.json({message:"Profile saved."});
  }
  const { city, skills, bio, fee, experience, available } = req.body;
  if (
    ![city, skills, bio].every(
      (x) => typeof x === "string" && x.length <= 300,
    ) ||
    !city.trim() ||
    !skills.trim() ||
    typeof available !== "boolean" ||
    !Number.isInteger(fee) ||
    fee < 0 ||
    fee > 100000 ||
    !Number.isInteger(experience) ||
    experience < 0 ||
    experience > 80
  )
    return res
      .status(400)
      .json({ message: "Check profile fields and enter whole numbers." });
  db.prepare(
    "UPDATE users SET name=?,phone=?,city=?,skills=?,bio=?,fee=?,experience=?,available=? WHERE id=?",
  ).run(
    name.trim(),phone.trim(),city.trim(),
    skills.trim(),
    bio.trim(),
    fee,
    experience,
    +available,
    req.user.id,
  );
  res.json({ message: "Profile saved." });
});
app.get("/api/workers", auth, (req, res) => {
  const term = `%${(req.query.skill || "").trim()}%`;
  const workers = db
    .prepare(
      `SELECT id,name,city,skills,verified,bio,experience,fee,available,photo, EXISTS(SELECT 1 FROM favourites WHERE customer=? AND worker=users.id) saved,
 (SELECT round(avg(score),1) FROM ratings WHERE worker_id=users.id) average,
 (SELECT count(*) FROM ratings WHERE worker_id=users.id) reviews FROM users
    WHERE role='worker' AND verified=1 AND (skills LIKE ? OR name LIKE ?) ORDER BY name`,
    )
    .all(req.user.id,term, term);
  res.json({
    workers: workers.map((w) => ({ ...w, verified: Boolean(w.verified) })),
  });
});
app.get("/api/bookings", auth, (req, res) => {
  const field = { worker: "worker_id", customer: "customer_id" }[req.user.role];
  const bookings = db
    .prepare(
      `SELECT b.*,c.name customer_name,w.name worker_name,r.score,r.comment,p.method,p.amount,p.paid_at
 FROM bookings b JOIN users c ON c.id=b.customer_id JOIN users w ON w.id=b.worker_id
 LEFT JOIN demo_payments p ON p.booking_id=b.id LEFT JOIN ratings r ON r.booking_id=b.id ${field ? "WHERE b." + field + "=?" : ""} ORDER BY b.id DESC`,
    )
    .all(...(field ? [req.user.id] : []));
  res.json({ bookings });
});
function validSlot(date, slot) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !["09:00", "11:00", "14:00", "16:00"].includes(slot)
  )
    return false;
  const start = new Date(date + "T" + slot + ":00+05:30");
  return start > Date.now() && start.toISOString().slice(0, 10) === date;
}
app.post("/api/bookings", auth, allow("customer"), (req, res) => {
  const {
    workerId,
    service,
    bookingDate,
    address,
    notes = "",
    slot,
  } = req.body;
  const worker = db
    .prepare(
      "SELECT * FROM users WHERE id=? AND role='worker' AND verified=1 AND available=1",
    )
    .get(workerId);
  if (
    !worker ||
    !worker.skills
      .split(",")
      .map((x) => x.trim())
      .includes(service) ||
    !service ||
    !validSlot(bookingDate, slot) ||
    typeof address !== "string" ||
    !address.trim() ||
    typeof notes !== "string"
  )
    return res
      .status(400)
      .json({
        message:
          "Check worker availability, service, address and future time (IST).",
      });
  try {
    const info = db
      .prepare(
        "INSERT INTO bookings(customer_id,worker_id,service,booking_date,address,notes,slot,price) VALUES(?,?,?,?,?,?,?,?)",
      )
      .run(
        req.user.id,
        workerId,
        service,
        bookingDate,
        address.trim(),
        notes,
        slot,
        worker.fee,
      );
    res.status(201).json({ id: info.lastInsertRowid });
  } catch (e) {
    if (e.errcode !== 2067) throw e;
    res.status(409).json({ message: "Slot taken. Choose a different time." });
  }
});
app.patch("/api/bookings/:id/status", auth, async (req, res) => {
  const { status } = req.body;
  const b = db.prepare("SELECT * FROM bookings WHERE id=?").get(req.params.id);
  if (!b) return res.status(404).json({ message: "Booking missing." });
  const worker = req.user.role === "worker" && b.worker_id === req.user.id;
  const customer =
    req.user.role === "customer" && b.customer_id === req.user.id;
  const active = ["pending", "confirmed"].includes(b.status);
  if (!(
    ((worker || customer) && active && status === "cancelled") ||
    (worker &&
      ((b.status === "pending" && status === "confirmed") ||
        (b.status === "confirmed" && status === "completed")))
  ))
    return res
      .status(403)
      .json({ message: "Action unavailable. Refresh the dashboard." });
  if(status==="completed" && !verifyCompletion(b.id,req.body.code)) return res.status(400).json({message:"Invalid or expired completion code. Ask the customer for a fresh code."});
  const reason=status==="cancelled"?String(req.body.reason||"").trim():null;
  if(status==="cancelled" && (!reason||reason.length>180))return res.status(400).json({message:"Give a cancellation reason (1–180 characters)."});
  db.prepare("UPDATE bookings SET status=?,cancellation=? WHERE id=?").run(status,reason,b.id);
  res.json({message:status==="confirmed"?await confirmBooking(b):"Booking status updated."});
});
app.get("/api/admin/overview", auth, allow("admin"), (_req, res) => {
  res.json({
    users: db.prepare("SELECT COUNT(*) n FROM users").get().n,
    workers: db
      .prepare("SELECT COUNT(*) n FROM users WHERE role='worker'")
      .get().n,
    pendingWorkers: db
      .prepare(
        "SELECT COUNT(*) n FROM users WHERE role='worker' AND verified=0",
      )
      .get().n,
    bookings: db.prepare("SELECT COUNT(*) n FROM bookings").get().n,
  });
});
app.get("/api/admin/workers", auth, allow("admin"), (_req, res) => {
  res.json({
    workers: db
      .prepare(
        "SELECT id,name,email,city,skills,verified FROM users WHERE role='worker' ORDER BY id DESC",
      )
      .all()
      .map((w) => ({ ...w, verified: Boolean(w.verified) })),
  });
});
app.patch("/api/admin/workers/:id/verify", auth, allow("admin"), (req, res) => {
  db.prepare("UPDATE users SET verified=? WHERE id=? AND role='worker'").run(
    req.body.verified ? 1 : 0,
    req.params.id,
  );
  res.json({ message: "Worker verification updated." });
});
app.post("/api/ratings", auth, allow("customer"), (req, res) => {
  const { bookingId, score, comment = "" } = req.body;
  if (
    !Number.isInteger(score) ||
    score < 1 ||
    score > 5 ||
    typeof comment !== "string" ||
    comment.length > 500
  )
    return res.status(400).json({ message: "Invalid review." });
  const b = db
    .prepare(
      "SELECT * FROM bookings WHERE id=? AND customer_id=? AND status='completed'",
    )
    .get(bookingId, req.user.id);
  if (!b)
    return res
      .status(400)
      .json({ message: "Only your completed bookings can be rated." });
  try {
    db.prepare(
      "INSERT INTO ratings(booking_id,customer_id,worker_id,score,comment) VALUES(?,?,?,?,?)",
    ).run(b.id, req.user.id, b.worker_id, score, comment || "");
    res.status(201).json({ message: "Thank you for your feedback." });
  } catch {
    res.status(409).json({ message: "This booking has already been rated." });
  }
});

app.post("/api/payments",auth,allow("customer"),(req,res)=>{
  const {bookingId,method}=req.body;
  if(!Number.isSafeInteger(bookingId)||!["UPI","Cash"].includes(method))
    return res.status(400).json({message:"Select a demo payment method."});
  const result=db.prepare(`INSERT INTO demo_payments(booking_id,method,amount)
    SELECT id,?,price FROM bookings WHERE id=? AND customer_id=?
    AND status='completed' AND price>0 ON CONFLICT(booking_id) DO NOTHING`)
    .run(method,bookingId,req.user.id);
  if(!result.changes)return res.status(409).json({message:"No unpaid completed visit with a fixed fee. Refresh Bookings."});
  res.status(201).json({message:"Demo receipt saved."});
});
app.listen(process.env.PORT || 5000, "127.0.0.1", () =>
  console.log(
    `KaamSaathi API running on http://localhost:${process.env.PORT || 5000}`,
  ),
);

app.get("/api/alerts", auth, (req,res)=>{
  const items=db.prepare("SELECT id,message,created,seen FROM alerts WHERE recipient=? ORDER BY id DESC LIMIT 30").all(req.user.id);
  res.json({items});
});
app.post("/api/alerts/read", auth, (req,res)=>{
  const through=req.body?.through;
  if(!Number.isSafeInteger(through)) return res.status(400).json({message:"Invalid event"});
  db.prepare("UPDATE alerts SET seen=1 WHERE recipient=? AND id<=?").run(req.user.id,through);
  res.json({ok:true});
});

function validPassword(value){
  return typeof value==="string" && value.length>=8 && Buffer.byteLength(value)<=72;
}
function replacePassword(user,password,res){
  db.prepare("UPDATE users SET password_hash=?,session_version=session_version+1 WHERE id=?")
    .run(bcrypt.hashSync(password,10),user.id);
  clearReset(user.email);
  res.json({message:"Password updated. Sign in again."});
}
app.post("/api/auth/reset",(req,res)=>{
  const email=address(req.body?.email);
  const {password,code}=req.body||{};
  if(!validPassword(password)) return res.status(400).json({message:"Use at least 8 characters and at most 72 bytes."});
  const user=email && db.prepare("SELECT id,email FROM users WHERE email=?").get(email);
  if(!user || !consume(email,code,true))
    return res.status(400).json({message:"Invalid or expired reset code. Use the account you registered in this mail mode."});
  replacePassword(user,password,res);
});
app.post("/api/password",auth,(req,res)=>{
  const user=db.prepare("SELECT * FROM users WHERE id=?").get(req.user.id);
  const {current,password}=req.body||{};
  if(typeof current!=="string" || !bcrypt.compareSync(current,user.password_hash))
    return res.status(403).json({message:"Current password is incorrect."});
  if(!validPassword(password)||password===current)
    return res.status(400).json({message:"Choose a different password with at least 8 characters and at most 72 bytes."});
  replacePassword(user,password,res);
});

app.put("/api/favourites/:id",auth,allow("customer"),(req,res)=>{
 const id=Number(req.params.id);
 if(typeof req.body.saved!=="boolean"||!db.prepare("SELECT id FROM users WHERE id=? AND role='worker' AND verified=1").get(id))
   return res.status(400).json({message:"Invalid worker or selection."});
 db.prepare(req.body.saved?"INSERT OR IGNORE INTO favourites VALUES(?,?)":"DELETE FROM favourites WHERE customer=? AND worker=?").run(req.user.id,id);
 res.json({saved:req.body.saved});
});
app.put("/api/photo",auth,allow("worker"),(req,res)=>{
 const {photo}=req.body;
 if(photo!==null && (typeof photo!=="string"||photo.length>85000||!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(photo)))
   return res.status(400).json({message:"Choose a smaller photo."});
 db.prepare("UPDATE users SET photo=? WHERE id=?").run(photo,req.user.id);
 res.json({photo});
});
app.get("/api/workers/:id/details",auth,allow("customer"),(req,res)=>{
 const id=Number(req.params.id);
 const w=db.prepare("SELECT available FROM users WHERE role='worker' AND verified=1 AND id=?").get(id);
 if(!w)return res.status(404).json({message:"Worker unavailable."});
 res.set("Cache-Control","no-store");
 if(req.query.date){
   const date=String(req.query.date);
   const taken=db.prepare("SELECT slot FROM bookings WHERE worker_id=? AND booking_date=? AND status IN ('pending','confirmed')").all(id,date);
   return res.json({slots:["09:00","11:00","14:00","16:00"].filter(t=>w.available&&validSlot(date,t)&&!taken.some(b=>b.slot===t))});
 }
 const reviews=db.prepare("SELECT score,comment FROM ratings WHERE worker_id=? ORDER BY rowid DESC LIMIT 8").all(id);
 const jobs=db.prepare("SELECT COUNT(*) n FROM bookings WHERE worker_id=? AND status='completed'").get(id).n;
 res.json({jobs,reviews});
});
services(app,auth);
