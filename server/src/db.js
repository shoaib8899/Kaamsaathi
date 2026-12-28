import sqlite from "node:sqlite";
const Database = sqlite.Database ?? sqlite.DatabaseSync;
import bcrypt from "bcryptjs";

export const db = new Database("kaamsaathi.db");
db.exec("PRAGMA journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 name TEXT NOT NULL,
 email TEXT NOT NULL UNIQUE,
 password_hash TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('customer','worker','admin')),
 phone TEXT DEFAULT '',
 city TEXT DEFAULT 'Kolkata',
 skills TEXT DEFAULT '',
 verified INTEGER DEFAULT 0,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS bookings (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 customer_id INTEGER NOT NULL REFERENCES users(id),
 worker_id INTEGER NOT NULL REFERENCES users(id),
 service TEXT NOT NULL,
 booking_date TEXT NOT NULL,
 address TEXT NOT NULL,
 notes TEXT DEFAULT '',
 status TEXT NOT NULL DEFAULT 'pending',
 created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS ratings (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 booking_id INTEGER NOT NULL UNIQUE REFERENCES bookings(id),
 customer_id INTEGER NOT NULL REFERENCES users(id),
 worker_id INTEGER NOT NULL REFERENCES users(id),
 score INTEGER NOT NULL CHECK(score BETWEEN 1 AND 5),
 comment TEXT DEFAULT ''
);
`);

const seedUser = db.prepare(
  "INSERT OR IGNORE INTO users(name,email,password_hash,role,city,skills,verified) VALUES(?,?,?,?,?,?,?)",
);
seedUser.run(
  "KaamSaathi Admin",
  "admin@kaamsaathi.local",
  bcrypt.hashSync("Admin123!", 10),
  "admin",
  "Kolkata",
  "",
  1,
);
seedUser.run(
  "Amit Das",
  "worker@kaamsaathi.local",
  bcrypt.hashSync("Worker123!", 10),
  "worker",
  "Kolkata",
  "Plumbing, Electrical",
  1,
);
seedUser.run(
  "Demo Customer",
  "customer@kaamsaathi.local",
  bcrypt.hashSync("Customer123!", 10),
  "customer",
  "Kolkata",
  "",
  1,
);

const count = db
  .prepare("SELECT COUNT(*) AS n FROM users WHERE role='worker'")
  .get().n;
if (count < 2) {
  const add = db.prepare(
    "INSERT INTO users(name,email,password_hash,role,city,skills,verified) VALUES(?,?,?,?,?,?,?)",
  );
  add.run(
    "Ravi Sharma",
    "ravi@kaamsaathi.local",
    bcrypt.hashSync("Worker123!", 10),
    "worker",
    "Kolkata",
    "Cleaning, Painting",
    1,
  );
  add.run(
    "Suman Roy",
    "suman@kaamsaathi.local",
    bcrypt.hashSync("Worker123!", 10),
    "worker",
    "Howrah",
    "Carpentry, Plumbing",
    0,
  );
}

// Additive migration for existing installations.
db.exec("BEGIN IMMEDIATE");
for (const [table, fields] of Object.entries({
  users: {
    experience: "INTEGER DEFAULT 0",
    fee: "INTEGER DEFAULT 0",
    photo:"TEXT DEFAULT NULL",
    available: "INTEGER DEFAULT 1",
    bio: "TEXT DEFAULT ''",
  },
  bookings: { cancellation:"TEXT", slot: "TEXT", price: "INTEGER" },
})) {
  const existing = db.prepare(`PRAGMA table_info(${table})`).all();
  for (const [key, type] of Object.entries(fields))
    if (!existing.some((c) => c.name === key))
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${key} ${type}`);
}
db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS active_slot ON bookings(worker_id,booking_date,slot)
 WHERE status IN ('pending','confirmed') AND slot IS NOT NULL; COMMIT;`);
db.exec(`CREATE TABLE IF NOT EXISTS demo_payments(
 booking_id INTEGER PRIMARY KEY REFERENCES bookings(id),
 method TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0),
 paid_at TEXT DEFAULT CURRENT_TIMESTAMP)`);

db.exec(`
CREATE TABLE IF NOT EXISTS alerts(
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 recipient INTEGER NOT NULL,
 message TEXT NOT NULL,
 created TEXT DEFAULT CURRENT_TIMESTAMP,
 seen INTEGER DEFAULT 0
);
CREATE INDEX IF NOT EXISTS recipient_events ON alerts(recipient,id);
CREATE TRIGGER IF NOT EXISTS booking_request AFTER INSERT ON bookings BEGIN
 INSERT INTO alerts(recipient,message) VALUES(NEW.worker_id,'New request · '||NEW.service||' #'||NEW.id||' · '||NEW.booking_date);
END;
CREATE TRIGGER IF NOT EXISTS booking_change AFTER UPDATE OF status ON bookings WHEN OLD.status<>NEW.status BEGIN
 INSERT INTO alerts(recipient,message) VALUES
 (NEW.customer_id,NEW.service||' #'||NEW.id||' · '||NEW.status),
 (NEW.worker_id,NEW.service||' #'||NEW.id||' · '||NEW.status);
END;
CREATE TRIGGER IF NOT EXISTS payment_notice AFTER INSERT ON demo_payments BEGIN
 INSERT INTO alerts(recipient,message) SELECT worker_id,'Demo payment · ₹'||NEW.amount||' · Booking #'||id FROM bookings WHERE id=NEW.booking_id;
END;
`);

db.exec(`CREATE TABLE IF NOT EXISTS favourites(
 customer INTEGER REFERENCES users(id),worker INTEGER REFERENCES users(id),PRIMARY KEY(customer,worker))`);
const examples=[
 ["Ananya Sen","Salt Lake","Cleaning, Painting",450,6,"Deep cleaning for kitchens and flats, plus small paint touch-ups."],
 ["Arif Ali","Park Circus","Electrical",300,4,"Fan installation, switch repairs and lighting for homes."],
 ["Mita Paul","Jadavpur","Carpentry",550,9,"Custom shelves, cupboard hinges and furniture repairs."],
 ["Deb Roy","Behala","Plumbing",250,3,"Tap replacements, leaking pipes and bathroom fittings."],
 ["Neha Das","New Town","Painting",600,8,"Interior walls, colour consultation and move-in painting."],
 ["Rohan Singh","Budge Budge","Electrical, Plumbing",400,7,"Small household repairs, fixtures and pump connections."]
];
for(const [i,[name,city,skills,fee,experience,bio]] of examples.entries()){
 const email="demo9-"+i+"@kaamsaathi.local";
 if(!db.prepare("SELECT id FROM users WHERE email=?").get(email))
 db.prepare("INSERT INTO users(name,email,password_hash,role,city,skills,verified,fee,experience,bio) VALUES(?,?,?,'worker',?,?,1,?,?,?)")
 .run(name,email,bcrypt.hashSync("Worker123!",10),city,skills,fee,experience,bio);
}
