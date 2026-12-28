import {Service,Cases,Earnings} from "./Services.jsx";
import {Wallet,History,MessageSquare,Heart} from "lucide-react";
import {rank,defaults,Filters,Photo,Portrait,Popup,Details} from "./discovery.jsx";
import {Bell,House,LayoutDashboard,ChartColumn,CalendarDays,UserRound,LogOut,RefreshCw,CalendarCheck,HousePlus,MapPin} from "lucide-react";
const icons={Earnings:Wallet,History,Complaints:MessageSquare,"Dashboard":LayoutDashboard,"Analytics":ChartColumn,"Bookings":CalendarDays,"My profile":UserRound};
import Analytics from "./Analytics.jsx";
import {MapPanel,Payment} from "./Extras.jsx";import {nearby,areas} from "./areas";
import React, { useEffect, useState } from "react";
const API = "http://127.0.0.1:5000/api";
async function request(path, token, options = {}) {
  const r = await fetch(API + path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  const data = await r
    .json()
    .catch(() => ({ message: "Unexpected server response" }));
  if (r.status === 401 && token) { localStorage.removeItem("ks_v3_session"); location.reload(); }
  if (!r.ok) throw new Error(data.message || "Request failed");
  return data;
}
const demo = [
  ["Customer", "customer@kaamsaathi.local", "Customer123!"],
  ["Worker", "worker@kaamsaathi.local", "Worker123!"],
  ["Admin", "admin@kaamsaathi.local", "Admin123!"],
];
export default function App() {
  const [session, setSession] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("ks_v3_session"));
    } catch {
      return null;
    }
  });
  const [mode, setMode] = useState("login"),
    [form, setForm] = useState({
      email: "",
      password: "",
      name: "",
      role: "customer",
      city: "Kolkata",
      skills: "",
      phone: "",
    });
  const [workers, setWorkers] = useState([]),
    [bookings, setBookings] = useState([]),
    [admin, setAdmin] = useState(null);
  const [skill, setSkill] = useState(""),
    [selected, setSelected] = useState(null),
    [service, setService] = useState(""),
    [date, setDate] = useState(""),
    [address, setAddress] = useState(""),
    [notes, setNotes] = useState("");
  const [message, setMessage] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [page, go] = useState("Dashboard"),
    [profile, edit] = useState(null),
    [slot, pick] = useState("09:00");
  const token = session?.token,
    user = session?.user;
  const flash = (s) => {
      setMessage(s);
      setError("");
    },
    fail = (e) => {
      setError(e.message);
      setMessage("");
    };
  async function load() {
    if (!token) return;
    try {
      const fresh=(await request("/me",token)).user;
      edit(fresh);
      if(fresh.name!==user.name){
        const updated={token,user:fresh};
        setSession(updated);
        localStorage.setItem("ks_v3_session",JSON.stringify(updated));
      }
      const b = await request("/bookings", token);
      setBookings(b.bookings);
      if (user.role === "customer") {
        const w = await request("/workers", token);
        setWorkers(w.workers);
      }
      if (user.role === "admin") {
        setAdmin(await request("/admin/overview", token));
        const w = await request("/admin/workers", token);
        setWorkers(w.workers);
      }
    } catch (e) {
      fail(e);
    }
  }
  useEffect(() => {
    load();
  }, [token]);
  function update(k, v) {
    setForm((f) => ({ ...f, [k]: v }));
  }
  const [notice,setNotice]=useState("");
  const [deadlines,setDeadlines]=useState({});
  const [now,tick]=useState(Date.now);
  const codeKey=mode+":"+form.email.trim().toLowerCase();
  const seconds=Math.max(0,Math.ceil(((deadlines[codeKey]||0)-now)/1000));
  useEffect(()=>{
    if(!seconds)return;
    const timer=setTimeout(()=>tick(Date.now()),1000);
    return ()=>clearTimeout(timer);
  },[seconds,codeKey]);
  function switchMode(next){
    setMode(next);setNotice("");setError("");setMessage("");
    setForm(f=>({...f,password:"",repeat:"",code:""}));
  }
  async function sendCode(){
    setBusy(true);
    setError("");
    setNotice("");
    try{
      const result=await request("/auth/code",null,{method:"POST",body:JSON.stringify({email:form.email,purpose:mode})});
      const sent=Date.now();
      tick(sent);
      setDeadlines(prev=>({...prev,[codeKey]:sent+60000}));
      update("code","");
      setNotice(result.message+" Valid for 10 minutes.");
    }catch(e){fail(e)}finally{setBusy(false)}
  }
  async function submitAuth(e) {
    e.preventDefault();
    setBusy(true);
    try {
      if(mode==="reset"){
        if(form.password!==form.repeat)throw Error("Passwords do not match.");
        const result=await request("/auth/reset",null,{method:"POST",body:JSON.stringify(form)});
        switchMode("login");flash(result.message);return;
      }
      const path = mode === "login" ? "/auth/login" : "/auth/register";
      const data = await request(path, null, {
        method: "POST",
        body: JSON.stringify(form),
      });
      const s = { token: data.token, user: data.user };
      localStorage.setItem("ks_v3_session", JSON.stringify(s));
      setSession(s);setForm(f=>({...f,password:"",code:""}));
      flash("Welcome to KaamSaathi.");
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }
  function logout() {
    localStorage.removeItem("ks_v3_session");
    location.reload();
    setSession(null);
    setBookings([]);
    setWorkers([]);
  }
  async function book(e) {
    e.preventDefault();
    try {
      await request("/bookings", token, {
        method: "POST",
        body: JSON.stringify({
          workerId: selected,
          slot,
          service,
          bookingDate: date,
          address,
          notes,
        }),
      });
      flash("Booking request submitted.");
      setSelected(null);
      setService("");
      setDate("");
      setAddress("");
      setNotes("");
      load();
    } catch (e) {
      fail(e);
    }
  }
  async function status(id, next,reason) {
    try {
      const result=await request(`/bookings/${id}/status`, token, {
        method: "PATCH",
        body: JSON.stringify({ status: next,reason }),
      });
      flash(result.message);
      load();
    } catch (e) {
      fail(e);
    }
  }
  async function verify(id, verified) {
    try {
      await request(`/admin/workers/${id}/verify`, token, {
        method: "PATCH",
        body: JSON.stringify({ verified }),
      });
      flash("Worker verification updated.");
      load();
    } catch (e) {
      fail(e);
    }
  }
  async function save(e, path, body, method = "POST") {
    e.preventDefault();
    try {
      await request(path, token, { method, body: JSON.stringify(body) });
      flash(path==="/payments"?"Demo payment recorded. No money transferred.":path === "/ratings" ? "Review posted." : "Profile saved.");
      await load();
    } catch (err) {
      fail(err);
    }
  }
  const [filter,setFilter]=useState("all"), [query,setQuery]=useState("");
  const filtered=bookings.filter(b=>(filter==="all"||filter===b.status)&&
   [b.service,b.customer_name,b.worker_name,b.booking_date,b.address].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const [current,inspect]=useState(null);
  const api=(path,data,method="POST")=>request(path,token,data?{method,body:JSON.stringify(data)}:{});
  async function download(id){
    const result=await fetch(API+"/service/"+id+"/invoice",{headers:{Authorization:"Bearer "+token}});
    if(!result.ok)throw Error("Invoice unavailable. Refresh bookings.");
    const link=document.createElement("a");
    link.href=URL.createObjectURL(await result.blob());
    link.download="KaamSaathi-"+id+".pdf";
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
  const home = page === "Dashboard";
  const [origin,setOrigin]=useState("Park Circus"),[limit,setLimit]=useState("Infinity");
 const [filters,setFilters]=useState(defaults), [detail,show]=useState(null),[cancel,ask]=useState(null),[slots,setSlots]=useState(null);
 const get=path=>request(path,token);
 const start=w=>{
   show(null); setError("");setSelected(w.id);setDate("");pick("");setSlots(null);
   const services=w.skills.split(",").map(x=>x.trim());
   setService(services.find(x=>x.toLowerCase()===skill.toLowerCase())||services[0]);
 };
 async function favourite(w){
   try{
    const result=await request("/favourites/"+w.id,token,{method:"PUT",body:JSON.stringify({saved:!w.saved})});
    setWorkers(rows=>rows.map(row=>row.id===w.id?{...row,saved:result.saved}:row));
   }catch(e){fail(e)}
 }
 useEffect(()=>{
   if(!selected||!date)return;
   let disposed=false;
   async function check(){
    try{
     const data=await get("/workers/"+selected+"/details?date="+encodeURIComponent(date));
     if(!disposed){setSlots(data.slots);pick(t=>data.slots.includes(t)?t:"")}
    }catch{if(!disposed){setSlots(false);pick("")}}
   }
   check();const timer=setInterval(check,5000);
   return ()=>{disposed=true;clearInterval(timer)};
 },[selected,date,token]);
 const visibleWorkers = rank(nearby(workers.filter((w) =>
    `${w.name} ${w.skills} ${w.city}`
      .toLowerCase()
      .includes(skill.toLowerCase()),
  ),origin,limit),filters);
  if (!session)
    return (
      <main className="auth-shell">
        <section className="hero">
          <div className="brand-mark"><House size={30}/></div>
          <div className="eyebrow">COOPERATIVE GIG SERVICES</div>
          <h1>
            Good work.
            <br />
            <em>Closer to home.</em>
          </h1>
          <p>Connecting households with trusted local service professionals.</p>
          <div className="hero-tags">
            <span>Verified workers</span>
            <span>Easy booking</span>
            <span>Community first</span>
          </div>
        </section>
        <section className="auth-card">
          <div className="mini-brand">
            KaamSaathi <span>●</span>
          </div>
          <h2>{mode === "login" ? "Welcome back" : mode==="reset"?"Reset password":"Create your account"}</h2>
          <p className="muted">
            {mode === "login"
              ? "Sign in to continue to your dashboard."
              : mode==="reset"?"Request a code using your verified email address.":"Join the local services community."}
          </p>
          <form onSubmit={submitAuth} className="form">
            {mode === "register" && (
              <>
                <label>
                  Full name
                  <input
                    required
                    value={form.name}
                    onChange={(e) => update("name", e.target.value)}
                    placeholder="Your name"
                  />
                </label>
                <label>
                  Account type
                  <select
                    value={form.role}
                    onChange={(e) => update("role", e.target.value)}
                  >
                    <option value="customer">Customer</option>
                    <option value="worker">Worker</option>
                  </select>
                </label>
                <label>
                  City
                  <input
                    value={form.city}
                    onChange={(e) => update("city", e.target.value)}
                  />
                </label>
                {form.role === "worker" && (
                  <label>
                    Skills
                    <input
                      value={form.skills}
                      onChange={(e) => update("skills", e.target.value)}
                      placeholder="Plumbing, Electrical"
                    />
                  </label>
                )}
                <label>
                  Phone
                  <input
                    value={form.phone}
                    onChange={(e) => update("phone", e.target.value)}
                  />
                </label>
              </>
            )}
            <label>
              Email
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => {update("email",e.target.value);update("code","");setNotice("")}}
                placeholder="you@example.com"
              />
            </label>
            <Secret key={mode} title={mode==="reset"?"New password":"Password"} value={form.password} change={v=>update("password",v)} current={mode==="login"}/>
            {mode==="reset" && <Secret title="Confirm new password" value={form.repeat||""} change={v=>update("repeat",v)}/>}
            {mode!=="login" && <>
              <button type="button" className="ksbell" disabled={busy||!form.email||seconds>0} onClick={sendCode}>{seconds?"Resend in "+seconds+"s":notice?"Resend code":"Send verification code"}</button>
              <small role="status">{notice||"Request a code before creating your account."}</small>
              <label>Verification code
                <input required autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} placeholder="6 digits" value={form.code||""} onChange={e=>update("code",e.target.value)}/>
              </label>
            </>}
            <button className="primary" disabled={busy}>
              {busy
                ? "Please wait..."
                : mode === "login"
                  ? "Sign in"
                  : mode==="reset"?"Reset password":"Create account"}
            </button>
          </form>
          {mode==="login" && <p className="switch"><button disabled={busy} onClick={()=>switchMode("reset")}>Forgot password?</button></p>}
          <p className="switch">
            {mode === "login" ? "New to KaamSaathi?" : "Already registered?"}{" "}
            <button
              onClick={() => {
                switchMode(mode === "login" ? "register" : "login");
                setError("");
                setMessage("");
              }}
            >
              {mode === "login" ? "Create account" : "Sign in"}
            </button>
          </p>
          <div className="demo">
            <b>Demo accounts</b>
            {demo.map((d) => (
              <button
                key={d[0]}
                onClick={() => {
                  switchMode("login");
                  setForm((f) => ({ ...f, email: d[1], password: d[2] }));
                }}
              >
                <span>{d[0]}</span>
                <small>{d[1]}</small>
              </button>
            ))}
          </div>
          {error && <p className="alert error">{error}</p>}
          {message && <p className="alert success">{message}</p>}
        </section>
      </main>
    );
  return (
    <div className="app">
      <aside className="sidebar">
        <div className="logo">
          <span><House size={20}/></span> KaamSaathi
        </div>
        <div className="side-label">WORKSPACE</div>
        <nav>
          {[
            "Dashboard",
            ...(user.role === "admin" ? ["Analytics"] : []),
            "Bookings",
            ...(user.role==="worker"?["Earnings"]:[]),
            ...(user.role!=="admin"?["History"]:[]),
            "Complaints",
            "My profile",
          ].map((x) => (
            <button
              key={x}
              className={"side-link " + (page === x ? "active" : "")}
              onClick={() => {
                go(x);setFilter(x==="History"?"completed":"all");setQuery("");window.scrollTo(0,0);
                setMessage("");
                setError("");
                load();
              }}
            >
              {React.createElement(icons[x],{size:18})}{x}
            </button>
          ))}
        </nav>
        <div className="side-note">
          Your community services, all in one place.
        </div>
        <div className="profile">
          <div className="avatar">{user.name[0]}</div>
          <div>
            <b>{user.name}</b>
            <small>{user.role}</small>
          </div>
        </div>
        <button className="logout" onClick={logout}>
          <LogOut size={16}/> Sign out
        </button>
      </aside>
      <main className="main">
        {cancel&&<Popup close={()=>ask(null)}><h2>Cancel booking #{cancel}</h2>
        <form className="form" onSubmit={e=>{
          e.preventDefault();const reason=e.target.elements.reason.value.trim();
          if(reason){status(cancel,"cancelled",reason);ask(null)}
        }}><label>Reason shared with both parties<textarea name="reason" required maxLength={180} placeholder="For example, my schedule changed"/></label>
        <button className="primary">Confirm cancellation</button></form></Popup>}
        <header>
          <div>
            <div className="eyebrow">{user.role.toUpperCase()} / WORKSPACE</div>
            <h1>
              {!home
                ? page
                : user.role === "customer"
                  ? "Find trusted local help"
                  : user.role === "worker"
                    ? "Worker dashboard"
                    : "Administration dashboard"}
            </h1>
          </div>
          <div className="tools">{user.role!=="admin" && <Inbox key={token} token={token} openJobs={()=>{go("Bookings");setFilter("all");setQuery("");load()}}/>}{page!=="My profile"&&<button className="sync" aria-label="Refresh data" title="Refresh data" onClick={load}><RefreshCw size={17}/></button>}<div className="user-pill">
            <div className="avatar small">{user.name[0]}</div>
            <span>{user.name}</span>
          </div>
        </div></header>
        {(message || error) && (
          <div className={`alert ${error ? "error" : "success"}`}>
            {error || message}
            <button
              onClick={() => {
                setError("");
                setMessage("");
              }}
            >
              ×
            </button>
          </div>
        )}
        {page==="My profile" && <PasswordPanel token={token} logout={logout}/>}
        {page === "My profile" && user.role!=="admin" && profile && (
          <form
            className="form worker-card"
            onSubmit={(e) => save(e, "/profile", profile, "PATCH")}
          >
            {user.role==="worker"&&<Photo profile={profile} fail={fail} upload={async photo=>{
              await request("/photo",token,{method:"PUT",body:JSON.stringify({photo})});
              edit(prev=>({...prev,photo}));flash("Profile photo updated.");
            }}/>}
            <strong>Profile details</strong>
            <small>{profile.email} · {user.role}</small>
            <label>Full name<input required maxLength={80} value={profile.name} onChange={e=>edit({...profile,name:e.target.value})}/></label>
            <label>Phone (optional)<input type="tel" maxLength={20} value={profile.phone||""} onChange={e=>edit({...profile,phone:e.target.value})}/></label>
            {user.role==="customer"?<label>City<input required maxLength={100} value={profile.city} onChange={e=>edit({...profile,city:e.target.value})}/></label>:<>
            <strong>
              {profile.verified ? "Verified worker" : "Awaiting admin approval"}
            </strong>
            <datalist id="areas">{Object.keys(areas).map(a=><option key={a}>{a}</option>)}</datalist>{Object.entries({
              city: "Service area (choose a suggestion for map matching)",
              skills: "Skills (comma separated)",
              experience: "Years of experience",
              fee: "Visit fee in ₹ (0 for quote on request)",
              bio: "Short introduction",
            }).map(([key, label]) => {
              const numeric = ["fee", "experience"].includes(key);
              return (
                <label key={key}>
                  {label}
                  <input
                    list={key==="city"?"areas":undefined} required={key !== "bio"}
                    type={numeric ? "number" : "text"}
                    min="0"
                    max={key === "fee" ? 100000 : 80}
                    maxLength={300}
                    value={profile[key]}
                    onChange={(e) =>
                      edit({
                        ...profile,
                        [key]:
                          numeric && e.target.value !== ""
                            ? Number(e.target.value)
                            : e.target.value,
                      })
                    }
                  />
                </label>
              );
            })}
            <label style={{ display: "flex" }}>
              <input
                style={{ width: 18 }}
                type="checkbox"
                checked={profile.available}
                onChange={(e) =>
                  edit({ ...profile, available: e.target.checked })
                }
              />
              Accepting new bookings
            </label>
            <small>{Object.hasOwn(areas,profile.city)?"Service area appears on the map.":"Select a suggested area to appear on the map."}</small>
            </>}
            <button className="primary">Save profile</button>
          </form>
        )}
        {home && user.role === "customer" && (
          <>
            <section className="welcome">
              <div>
                <span className="eyebrow">LOCAL HELP, MADE SIMPLE</span>
                <h2>
                  What can we help
                  <br />
                  you get done?
                </h2>
                <p>Find a verified professional and request a service.</p>
              </div>
              <div className="welcome-art"><HousePlus size={104} strokeWidth={1.25}/></div>
            </section>
            <div className="section-head">
              <div>
                <h2>Explore professionals</h2>
                <p>Verified workers available in your community</p>
              </div>
              <input
                className="search"
                placeholder="Search skill, name or city..."
                value={skill}
                onChange={(e) => setSkill(e.target.value)}
              />
            </div>
            <div className="chips"><button className={!skill?"chosen":""} onClick={()=>setSkill("")}>All services</button>{[...new Set(workers.flatMap(w=>w.skills.split(",").map(x=>x.trim()).filter(Boolean)))].map(x=><button key={x} className={skill===x?"chosen":""} onClick={()=>setSkill(x)}>{x}</button>)}</div><Filters f={filters} set={setFilters} clear={()=>{setFilters(defaults);setSkill("");setLimit("Infinity")}}/>
            {detail&&<Details w={detail} close={()=>show(null)} book={()=>start(detail)} get={get}/>}
            <MapPanel workers={visibleWorkers} {...{origin,setOrigin,limit,setLimit}}/><div className="worker-grid">
              {visibleWorkers.map((w) => (
                <article className="worker-card" key={w.id}>
                  <div className="worker-top">
                    <Portrait w={w}/>
                    <span className="verified">✓ Verified</span>
                    <button className="v9link" aria-label={"Favourite "+w.name} aria-pressed={!!w.saved} onClick={()=>favourite(w)}><Heart size={18} fill={w.saved?"currentColor":"none"}/></button>
                  </div>
                  <h3>{w.name}</h3>
                  <p className="muted"><MapPin size={13}/> {w.city} · {w.km===Infinity?"Unmapped":w.km.toFixed(1)+" km"}</p>
                  <p className="details">{w.bio?.length>85?w.bio.slice(0,82)+"…":w.bio||"Available for "+w.skills.toLowerCase()+" requests."}</p>
                  <strong>
                    {w.fee ? "₹" + w.fee + " / visit" : "Ask for quote"}
                  </strong>
                  <p className="details">
                    {w.experience ? w.experience + " years • " : ""}
                    {w.reviews
                      ? "★ " + w.average + " (" + w.reviews + ")"
                      : "No reviews yet"}
                  </p>
                  <div className="skills">
                    {(w.skills || "General services").split(",").map((s) => (
                      <span key={s}>{s.trim()}</span>
                    ))}
                  </div>
                  <button className="v9link" onClick={()=>show(w)}>View profile</button>
                  <button className="primary full" disabled={!w.available||!w.skills.trim()} onClick={()=>start(w)}>
                    {w.available ? "Book this worker" : "Unavailable"}
                  </button>
                </article>
              ))}
            </div>
            {visibleWorkers.length === 0 && (
              <div className="empty">
                No verified workers match your search.
              </div>
            )}
            {selected && (
              <div className="modal-backdrop">
                <form className="modal form" onSubmit={book}>
                  <button
                    type="button"
                    className="close"
                    onClick={() => setSelected(null)}
                  >
                    ×
                  </button>
                  <span className="eyebrow">NEW SERVICE REQUEST</span>
                  <h2>Book {workers.find(w=>w.id===selected)?.name}</h2>
                  <label>
                    Service required
                    <select
                      required
                      value={service}
                      onChange={(e) => setService(e.target.value)}
                    >
                      {workers
                        .find((w) => w.id === selected)
                        ?.skills.split(",")
                        .map((x) => (
                          <option key={x}>{x.trim()}</option>
                        ))}
                    </select>
                  </label>
                  <label>
                    Preferred date
                    <input
                      required
                      type="date"
                      min={new Date(Date.now()+19800000).toISOString().slice(0, 10)}
                      value={date}
                      onChange={e=>{pick("");setSlots(null);setDate(e.target.value)}}
                    />
                  </label>
                  {date&&<label>Start time (IST)
                    <select required value={slot} disabled={!slots?.length} onChange={e=>pick(e.target.value)}>
                    <option value="">{slots===null?"Checking…":slots===false?"Retrying…":slots.length?"Choose a time":"No open slots"}</option>
                    {["09:00","11:00","14:00","16:00"].map(t=><option key={t} value={t} disabled={!slots?.includes(t)}>{t}{Array.isArray(slots)&&!slots.includes(t)?" · Unavailable":""}</option>)}
                    </select></label>}
                  <label>
                    Service address
                    <textarea
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                    />
                  </label>
                  <label>
                    Additional notes
                    <textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                    />
                  </label>
                  {error && <div className="alert error">{error}</div>}
                  <button disabled={!date||!slot||!slots?.includes(slot)} className="primary">Send booking request</button>
                </form>
              </div>
            )}
          </>
        )}
        {home && user.role === "worker" && (
          <>
            <section className="welcome">
              <div>
                <span className="eyebrow">YOUR WORKSPACE</span>
                <h2>
                  Manage your
                  <br />
                  service requests.
                </h2>
                <p>Keep track of incoming jobs and update their progress.</p>
              </div>
              <div className="welcome-art"><CalendarCheck size={100} strokeWidth={1.25}/></div>
            </section>
            <div className="stat-grid">
              <div className="stat">
                <small>Total requests</small>
                <b>{bookings.length}</b>
              </div>
              <div className="stat">
                <small>Pending</small>
                <b>{bookings.filter((b) => b.status === "pending").length}</b>
              </div>
              <div className="stat">
                <small>Confirmed</small>
                <b>{bookings.filter((b) => b.status === "confirmed").length}</b>
              </div>
              <div className="stat">
                <small>Completed</small>
                <b>{bookings.filter((b) => b.status === "completed").length}</b>
              </div>
            </div>
          </>
        )}
        {home && user.role === "admin" && (
          <>
            <section className="stat-grid">
              {[
                ["Total users", admin?.users ?? 0],
                ["Workers", admin?.workers ?? 0],
                ["Pending verification", admin?.pendingWorkers ?? 0],
                ["Bookings", admin?.bookings ?? 0],
              ].map((x) => (
                <div className="stat" key={x[0]}>
                  <small>{x[0]}</small>
                  <b>{x[1]}</b>
                </div>
              ))}
            </section>
            <div className="section-head">
              <div>
                <h2>Worker verification</h2>
                <p>Review and manage worker accounts</p>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Worker</th>
                    <th>City</th>
                    <th>Skills</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {workers.map((w) => (
                    <tr key={w.id}>
                      <td>
                        {w.name}
                        <small>{w.email}</small>
                      </td>
                      <td>{w.city}</td>
                      <td>{w.skills}</td>
                      <td>
                        <span className={w.verified ? "verified" : "pending"}>
                          {w.verified ? "Verified" : "Pending"}
                        </span>
                      </td>
                      <td>
                        {w.verified ? (
                          <button
                            className="text-btn"
                            onClick={() => verify(w.id, false)}
                          >
                            Revoke
                          </button>
                        ) : (
                          <button
                            className="text-btn"
                            onClick={() => verify(w.id, true)}
                          >
                            Approve
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {page==="Analytics" && user.role==="admin" && <Analytics rows={bookings}/>}
        {page==="Complaints"&&<Cases api={api} admin={user.role==="admin"}/>}
        {page==="Earnings"&&<Earnings rows={bookings}/>}
        {current&&<Service b={bookings.find(row=>row.id===current.id)||current} {...{api,load,download,user}} close={()=>inspect(null)} rebook={()=>{
           inspect(null);
           const w=workers.find(row=>row.id===current.worker_id);
           if(!w?.available||!w.skills.trim())return fail(Error("This worker is unavailable."));
           go("Dashboard");start(w);
           if(w.skills.split(",").map(x=>x.trim()).includes(current.service))setService(current.service);
           setAddress(current.address);setNotes("");
        }}/>}
        {["Dashboard","Bookings","History"].includes(page) && (
          <>
            <div className="section-head booking-heading">
              <div>
                <h2>
                  {user.role === "customer"
                    ? page==="History"?"Completed services":"Your bookings"
                    : "Booking requests"}
                </h2>
                <p>{filtered.length} of {bookings.length} requests</p>
              </div>
              <div className="filters searchbar"><input className="search" aria-label="Search bookings" placeholder="Search bookings…" value={query} onChange={e=>setQuery(e.target.value)}/><select hidden={page==="History"} disabled={page==="History"} aria-label="Booking status" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All statuses</option>{["pending","confirmed","completed","cancelled"].map(x=><option key={x} value={x}>{x[0].toUpperCase()+x.slice(1)}</option>)}</select></div>
            </div>
            <div className="table-wrap jobs">
              <table>
                <thead>
                  <tr>
                    <th>Service</th>
                    <th>{user.role === "customer" ? "Worker" : "Customer"}</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((b) => (
                    <tr key={b.id}>
                      <td>
                        {b.service}
                        <small>{b.address}</small>
                        <small>{b.notes}</small>
                        {b.price > 0 && <small>₹{b.price} visit fee</small>}
                        {user.role === "admin" && (
                          <small>{b.worker_name}</small>
                        )}
                      </td>
                      <td>
                        {user.role === "customer"
                          ? b.worker_name
                          : b.customer_name}
                      </td>
                      <td>
                        {b.booking_date}
                        <small>
                          {b.slot ? b.slot + " IST" : "Time unspecified"}
                        </small>
                      </td>
                      <td>
                        <span className={`status ${b.status}`}>{b.status}</span>{b.cancellation&&<small>Reason · {b.cancellation}</small>}
                      </td>
                      <td>
                        {user.role!=="admin"&&<button className="text-btn" onClick={()=>inspect(b)}>Service details</button>}
                        {["pending", "confirmed"].includes(b.status) &&
                          user.role !== "admin" && (
                            <>
                              {user.role==="worker"&&b.status==="pending"&&<button className="text-btn" onClick={()=>status(b.id,"confirmed")}>Confirm</button>}
                              <button
                                className="text-btn"
                                onClick={() =>
                                  ask(b.id)
                                }
                              >
                                Cancel
                              </button>
                            </>
                          )}
                        <Payment b={b} role={user.role} save={save}/>{b.score ? (
                          <div className="details">
                            ★ {b.score}/5<small>{b.comment}</small>
                          </div>
                        ) : user.role === "customer" &&
                          b.status === "completed" ? (
                          <details className="rate"><summary>Rate service</summary><form
                            className="form review"
                            onSubmit={(e) =>
                              save(e, "/ratings", {
                                bookingId: b.id,
                                score: Number(e.target.elements.score.value),
                                comment: e.target.elements.comment.value,
                              })
                            }
                          >
                            <select
                              name="score"
                              aria-label="Stars"
                              required
                              defaultValue=""
                            >
                              <option value="">Rate service</option>
                              {[5, 4, 3, 2, 1].map((n) => (
                                <option key={n} value={n}>
                                  {"★".repeat(n)}
                                </option>
                              ))}
                            </select>
                            <textarea
                              name="comment"
                              maxLength={500}
                              aria-label="Review"
                              placeholder="Optional feedback"
                            />
                            <button className="primary">Post review</button>
                          </form></details>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filtered.length === 0 && (
                <div className="empty">{bookings.length?"No matching bookings.":"No bookings yet."}</div>
              )}
            </div>
          </>
        )}
        <footer>
          KaamSaathi · Cooperative services for stronger communities
        </footer>
      </main>
    </div>
  );
}

import "./inbox.css";
function Inbox({token,openJobs}){
  const [items,setItems]=useState([]), [error,setError]=useState(false);
  const dialog=React.useRef(null);
  const revision=React.useRef(0);
  async function refresh(){
    const current=++revision.current;
    try{
      const result=await request("/alerts",token);
      if(current===revision.current){setItems(result.items);setError(false)}
    }catch{if(current===revision.current)setError(true)}
  }
  useEffect(()=>{
    refresh();
    const timer=setInterval(refresh,15000);
    return ()=>clearInterval(timer);
  },[token]);
  async function read(){
    try{
      await request("/alerts/read",token,{method:"POST",body:JSON.stringify({through:items[0].id})});
      refresh();
    }catch{setError(true)}
  }
  const count=items.filter(x=>!x.seen).length;
  return <>
    <button className="ksbell" aria-label={count+" unread notifications"} onClick={()=>{refresh();dialog.current.showModal()}}>
      <Bell size={19}/>{count>0&&<b>{count}</b>}
    </button>
    <dialog className="ksinbox" ref={dialog} aria-label="Notifications">
      <div><strong>Notifications</strong><button onClick={()=>dialog.current.close()}>Close</button></div>
      {error?<p role="alert">Couldn’t update notifications. <button onClick={refresh}>Retry</button></p>:
        !items.length&&<p>No booking updates yet.</p>}
      {items.map(x=><article key={x.id} className={x.seen?"":"unread"}>
        {x.message}<small>{x.seen?"":"New · "}{new Date(x.created.replace(" ","T")+"Z").toLocaleString("en-IN")}</small>
      </article>)}
      <div><button disabled={!count} onClick={read}>Mark all read</button>
      <button onClick={()=>{dialog.current.close();openJobs()}}>View bookings</button></div>
    </dialog>
  </>
}

function Secret({title,value,change,current=false}){
  const [shown,toggle]=useState(false);
  const id=React.useId();
  return <div><label htmlFor={id}>{title}</label>
    <div className="secretrow">
      <input id={id} type={shown?"text":"password"} required minLength={8}
        autoComplete={current?"current-password":"new-password"} value={value}
        placeholder="At least 8 characters" onChange={e=>change(e.target.value)}/>
      <button type="button" aria-pressed={shown} aria-label={"Show "+title} onClick={()=>toggle(!shown)}>{shown?"Hide":"Show"}</button>
    </div>
  </div>
}
function PasswordPanel({token,logout}){
  const [current,setCurrent]=useState(""),[password,setNew]=useState(""),[repeat,setRepeat]=useState("");
  const [error,warn]=useState(""),[busy,setBusy]=useState(false);
  async function change(e){
    e.preventDefault();
    if(password!==repeat)return warn("Passwords do not match.");
    setBusy(true);
    try{
      await request("/password",token,{method:"POST",body:JSON.stringify({current,password})});
      logout();
    }catch(err){warn(err.message);setBusy(false)}
  }
  return <details className="worker-card securitybox">
    <summary>Change password</summary>
    <form className="form" onSubmit={change}>
      <Secret title="Current password" current value={current} change={setCurrent}/>
      <Secret title="New password" value={password} change={setNew}/>
      <Secret title="Confirm new password" value={repeat} change={setRepeat}/>
      {error&&<small role="alert">{error}</small>}
      <button className="primary" disabled={busy}>Save and sign out of all sessions</button>
    </form>
  </details>
}
