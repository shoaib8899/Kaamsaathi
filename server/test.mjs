import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
process.chdir(mkdtempSync(join(tmpdir(), "ks-test-")));
process.env.PORT = "51239";
process.env.MAIL_MODE="preview";
const mail=[];
const log=console.log;
console.log=(...args)=>args[0]==="[Mail preview]"?mail.push(args):log(...args);
await import("./src/index.js");
async function api(
  path,
  token,
  data,
  expected = 200,
  method = data ? "POST" : "GET",
) {
  const r = await fetch("http://127.0.0.1:51239/api/" + path, {
    method,
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
  });
  const result = await r.text();
  assert.equal(r.status, expected, path + result);
  return JSON.parse(result);
}
const email="test@example.org";
const draft={email,password:"Test1234",name:"Tester",role:"customer"};
await api("auth/register",null,draft,400);
await api("auth/code",null,{email});
await api("auth/code",null,{email},429);
const code=mail[0][3].match(/[0-9]{6}/)[0];
await api("auth/register",null,{...draft,code:"000000"},400);
await api("auth/register",null,{...draft,email:"other@example.org",code},400);
const { token: c } = await api(
  "auth/register",
  null,
  {
    email,code,
    password: "Test1234",
    name: "Tester",
    role: "customer",
  },
  201,
);
await api("auth/register",null,{...draft,code},400);
const { token: w, user } = await api("auth/login", null, {
  email: "worker@kaamsaathi.local",
  password: "Worker123!",
});
const data = {
  workerId: user.id,
  service: "Plumbing",
  bookingDate: "2099-12-30",
  address: "Demo",
  slot: "09:00",
};
for (const available of [false, true]) {
  await api("profile", w, { ...user, fee: 450, available }, 200, "PATCH");
  if (!available) await api("bookings", c, data, 400);
}
const change = (id, t, status, code = 200) =>
  api("bookings/" + id + "/status", t, { status,reason:"Schedule changed" }, code, "PATCH");
const slots=async()=> (await api("workers/"+user.id+"/details?date="+data.bookingDate,c)).slots;
assert.ok((await slots()).includes(data.slot));
await api("favourites/"+user.id,w,{saved:true},403,"PUT");
await api("favourites/"+user.id,c,{saved:true},200,"PUT");
assert.equal((await api("workers",c)).workers.find(x=>x.id===user.id).saved,1);
await api("photo",c,{photo:null},403,"PUT");
await api("photo",w,{photo:"invalid"},400,"PUT");
const booking = await api("bookings", c, data, 201);
await api("bookings", c, data, 409);
assert.ok(!(await slots()).includes(data.slot));
await api("bookings/"+booking.id+"/status",c,{status:"cancelled"},400,"PATCH");
await change(booking.id, c, "cancelled");
assert.ok((await slots()).includes(data.slot));
assert.equal((await api("bookings",w)).bookings[0].cancellation,"Schedule changed");
const { id } = await api("bookings", c, data, 201);
await change(id, w, "completed", 403);
await change(id, w, "confirmed");
await api("service/"+id+"/chat",c,{body:"Hello"});
assert.equal((await api("service/"+id+"/chat",w)).rows[0].body,"Hello");
await api("payments",c,{bookingId:id,method:"Cash"},409);
const route="service/"+id;
await change(id,w,"completed",400);
await api(route+"/code",w,{},403);
const pass=(await api(route+"/code",c,{})).code;
await api("bookings/"+id+"/status",w,{status:"completed",code:pass},200,"PATCH");
await change(id,w,"completed",403);
await change(id, c, "cancelled", 403);
for (const code of [201, 409])
  await api(
    "ratings",
    c,
    { bookingId: id, score: 5, comment: "Excellent" },
    code,
  );
assert.equal(
  (await api("workers", c)).workers.find((x) => x.id === user.id).average,
  5,
);
assert.equal((await api("bookings", w)).bookings[0].price, 450);
await api("payments",w,{bookingId:id,method:"Cash"},403);
for(const code of [201,409]) await api("payments",c,{bookingId:id,method:"UPI",amount:1},code);
assert.equal((await api("bookings",w)).bookings[0].amount,450);
const alerts=async token=>(await api("alerts",token)).items;
const events=await alerts(w);
assert.match(events[0].message,/Demo payment/);
assert.equal(events.length,7);
await api("alerts/read",w,{through:events[0].id});
assert.ok((await alerts(w)).every(x=>x.seen));
assert.deepEqual((await alerts(c)).map(x=>x.seen),[0,0,0]);
assert.equal(mail.length,2);
const admin=(await api("auth/login",null,{email:"admin@kaamsaathi.local",password:"Admin123!"})).token;
await api(route+"/chat",admin,undefined,403);
await api(route+"/chat",w,{body:"closed"},400);
await api(route+"/complaint",c,{body:"Follow up"});
await api(route+"/complaint",c,{body:"Duplicate"},409);
const ticket=(await api("complaints",admin)).rows[0];
assert.equal((await api("complaints",w)).rows.length,0);
await api("complaints/"+ticket.id,c,{body:"bad"},403);
await api("complaints/"+ticket.id,admin,{body:"Resolved"});
assert.equal((await api("complaints",c)).rows[0].resolution,"Resolved");
const invoice=await fetch("http://127.0.0.1:51239/api/"+route+"/invoice",{headers:{Authorization:"Bearer "+c}});
assert.equal(Buffer.from(await invoice.arrayBuffer()).subarray(0,5).toString(),"%PDF-");
assert.equal(mail[1][1],email);
assert.match(mail[1][3],/2099-12-30 at 09:00 IST/);
await api("profile",c,{name:"Updated",city:"Patna",phone:"9876543210",role:"admin"},200,"PATCH");
const me=(await api("me",c)).user;
assert.equal(me.role,"customer");
assert.equal(me.name,"Updated");
assert.equal(me.phone,"9876543210");
await api("profile",c,{name:" ",city:"Patna"},400,"PATCH");
await api("password",c,{current:"bad",password:"Change123!"},403);
await api("password",c,{current:draft.password,password:"Change123!"});
await api("me",c,undefined,401);
const login=async password=>api("auth/login",null,{email,password});
const changed=await login("Change123!");
await api("auth/code",null,{email,purpose:"reset"});
await api("auth/code",null,{email,purpose:"reset"},429);
const reset=mail.at(-1)[3].match(/[0-9]{6}/)[0];
const payload={email,code:reset,password:"Recovered123!"};
await api("auth/reset",null,{...payload,code:"000000"},400);
await api("auth/reset",null,payload);
await api("auth/reset",null,payload,400);
await api("me",changed.token,undefined,401);
await login(payload.password);
await api("auth/login",null,{email,password:"Change123!"},401);
assert.equal(mail.length,3);
console.log("Workflow tests passed");
process.exit(0);
