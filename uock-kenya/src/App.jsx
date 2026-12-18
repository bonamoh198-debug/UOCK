import React, { useEffect, useState } from 'react';
import { Routes, Route, Link, Navigate, useNavigate } from 'react-router-dom';
import { Users, ShieldCheck, HeartHandshake, Megaphone, MapPin, LogIn, LogOut, Menu, X, LayoutDashboard, ClipboardList, Wallet, CheckCircle, Globe, UserPlus } from 'lucide-react';
import { supabase, supabaseReady } from './lib/supabase';
import { translations } from './i18n';

const counties = ['Nairobi','Mombasa','Garissa','Wajir','Mandera','Kiambu','Nakuru','Kajiado','Machakos','Isiolo','Other'];
const roles = ['super_admin','registration_officer','county_coordinator','finance_officer','communications_officer'];
const nice = s => s?.replaceAll('_',' ') || '';

function App(){
  const [session,setSession] = useState(null);
  const [language,setLanguage] = useState(localStorage.getItem('uock-language') || 'English');
  const [profile,setProfile] = useState(null);
  const [roleList,setRoleList] = useState([]);
  const [loading,setLoading] = useState(true);
  const t = translations[language] || translations.English;
  useEffect(()=>{
    if(!supabaseReady){setLoading(false);return;}
    supabase.auth.getSession().then(({data})=>{setSession(data.session);setLoading(false);});
    const {data:{subscription}} = supabase.auth.onAuthStateChange((_event,s)=>{setSession(s);});
    return ()=>subscription.unsubscribe();
  },[]);
  useEffect(()=>{
    if(!session || !supabaseReady){setProfile(null);setRoleList([]);return;}
    let active=true;
    (async()=>{
      const [{data:p},{data:r}] = await Promise.all([
        supabase.from('profiles').select('*').eq('user_id',session.user.id).maybeSingle(),
        supabase.from('user_roles').select('role').eq('user_id',session.user.id)
      ]);
      if(active){setProfile(p);setRoleList((r||[]).map(x=>x.role));}
    })();
    return ()=>{active=false;};
  },[session]);
  const setLang = v => {setLanguage(v);localStorage.setItem('uock-language',v);};
  const signOut = async()=>{await supabase?.auth.signOut();};
  const isAdmin = roleList.length>0;
  if(loading) return <div className="center-screen">Loading UOCK…</div>;
  return <div className="app-shell">
    {!supabaseReady && <div className="config-banner">Setup required: copy .env.example to .env and add your Supabase URL and publishable key. See README.md.</div>}
    <header className="topbar">
      <Link className="brand" to="/"><span className="brand-mark">U</span><span><b>UOCK</b><small>United Oromo Community in Kenya</small></span></Link>
      <nav><Link to="/">{t.home}</Link><a href="/#mission">{t.about}</a>{session ? <Link to="/portal">{t.dashboard}</Link>:<Link to="/auth">{t.login}</Link>}{isAdmin&&<Link to="/admin">{t.admin}</Link>}</nav>
      <div className="top-actions">
        <Globe size={16}/><select aria-label="Language" value={language} onChange={e=>setLang(e.target.value)}>{Object.keys(translations).map(x=><option key={x}>{x}</option>)}</select>
        {session?<button className="icon-button" onClick={signOut} title={t.logout}><LogOut size={18}/></button>:<Link className="button small" to="/auth">{t.login}</Link>}
      </div>
    </header>
    <main>
      <Routes>
        <Route path="/" element={<Home t={t}/>}/>
        <Route path="/auth" element={<Auth t={t} session={session}/>}/>
        <Route path="/apply" element={<RequireAuth session={session}><Apply t={t} session={session} profile={profile}/></RequireAuth>}/>
        <Route path="/portal" element={<RequireAuth session={session}><Portal t={t} session={session} profile={profile}/></RequireAuth>}/>
        <Route path="/admin" element={<RequireAdmin session={session} isAdmin={isAdmin}><Admin t={t} session={session} roles={roleList}/></RequireAdmin>}/>
        <Route path="*" element={<Navigate to="/" replace/>}/>
      </Routes>
    </main>
    <footer><b>UOCK – United Oromo Community in Kenya</b><p>{t.secure}</p><small>Community, dignity and solidarity · © {new Date().getFullYear()} UOCK</small></footer>
  </div>;
}
function RequireAuth({session,children}){return session?children:<Navigate to="/auth" replace/>;}
function RequireAdmin({session,isAdmin,children}){return !session?<Navigate to="/auth" replace/>:isAdmin?children:<div className="container"><div className="notice danger">You do not have administrator permission.</div></div>;}

function Home({t}){
 return <><section className="hero"><div className="hero-copy"><span className="eyebrow">KENYA · COMMUNITY · UNITY</span><h1>{t.welcome}</h1><h2>{t.hero}</h2><p>{t.intro}</p><p className="eligibility">{t.eligibility}</p><div className="hero-buttons"><Link className="button" to="/auth">{t.join}</Link><a className="button secondary" href="#mission">{t.about}</a></div></div><div className="hero-art"><div className="art-circle"><Users size={92}/><span>UOCK</span></div><div className="art-note"><ShieldCheck/> Private membership · Shared purpose</div></div></section>
 <section className="container section" id="mission"><div className="section-heading"><span className="eyebrow">WHO WE ARE</span><h2>{t.mission}</h2><p>{t.missionText}</p></div><div className="feature-grid"><Feature icon={<UserPlus/>} title="Membership" text="A clear application and approval process."/><Feature icon={<MapPin/>} title="Community connections" text="Connect through counties and local areas."/><Feature icon={<Megaphone/>} title="Announcements" text="Share verified community information."/><Feature icon={<HeartHandshake/>} title="Solidarity" text="Support community activities transparently."/></div></section>
 <section className="join-band"><div><h2>{t.join}</h2><p>{t.eligibility}</p></div><Link className="button light" to="/auth">{t.register} <UserPlus size={17}/></Link></section>
 <section className="container privacy-block"><ShieldCheck/><div><b>Privacy by design</b><p>Member details are not published publicly. Access is restricted by account role. Read the organization's privacy notice before applying.</p></div></section></>;
}
function Feature({icon,title,text}){return <article className="feature-card"><div className="feature-icon">{icon}</div><h3>{title}</h3><p>{text}</p></article>}

function Auth({t,session}){
 const [mode,setMode]=useState('signup'),[name,setName]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[msg,setMsg]=useState(''),[busy,setBusy]=useState(false);
 const nav=useNavigate();
 if(session)return <div className="container narrow"><div className="notice success">You are signed in. <Link to="/portal">Open member portal</Link></div></div>;
 const submit=async e=>{
  e.preventDefault();setBusy(true);setMsg('');
  try{
   if(!supabaseReady)throw new Error('Supabase is not configured.');
   if(mode==='signup'){
    const {data,error}=await supabase.auth.signUp({email,password,options:{data:{full_name:name},emailRedirectTo:window.location.origin+'/auth'}});
    if(error)throw error;
    setMsg(data.session?'Account created. You can now submit your application.':'Account created. Check your email to confirm, then sign in.');
    setMode('login');
   } else {
    const {error}=await supabase.auth.signInWithPassword({email,password});if(error)throw error;nav('/portal');
   }
  }catch(err){setMsg(err.message||t.error);}finally{setBusy(false);}
 };
 const reset=async()=>{if(!email){setMsg('Enter your email first.');return;}const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin+'/auth'});setMsg(error?.message||t.resetSent);};
 return <div className="container narrow"><div className="form-card"><span className="eyebrow">{t.loginTitle}</span><h1>{mode==='signup'?t.create:t.signIn}</h1><p>{t.eligibility}</p><form onSubmit={submit}>{mode==='signup'&&<Field label={t.fullName} value={name} onChange={setName} required/>}<Field label={t.email} type="email" value={email} onChange={setEmail} required/><Field label={t.password} type="password" value={password} onChange={setPassword} minLength="8" required/><button className="button full" disabled={busy}>{busy?'Please wait…':mode==='signup'?t.create:t.signIn}</button></form>{mode==='login'&&<button className="text-button" onClick={reset}>{t.forgot}</button>}<p className="switch-mode">{mode==='signup'?t.already:t.needAccount} <button className="text-button" onClick={()=>{setMode(mode==='signup'?'login':'signup');setMsg('')}}>{mode==='signup'?t.signIn:t.create}</button></p>{msg&&<div className="notice">{msg}</div>}</div></div>;
}
function Field({label,value,onChange,type='text',required=false,minLength,placeholder}){return <label className="field"><span>{label}{required?' *':''}</span><input type={type} value={value} onChange={e=>onChange(e.target.value)} required={required} minLength={minLength} placeholder={placeholder}/></label>}

function Apply({t,session,profile}){
 const [form,setForm]=useState({full_name:profile?.full_name||session.user.user_metadata?.full_name||'',phone:'',whatsapp:'',nationality:'Ethiopian',self_identifies_as_oromo:true,lives_in_kenya:true,county:'Nairobi',residential_area:'',consent_given:false});
 const [busy,setBusy]=useState(false),[msg,setMsg]=useState('');
 const change=(k,v)=>setForm(f=>({...f,[k]:v}));
 const submit=async e=>{
  e.preventDefault();setBusy(true);setMsg('');
  try{
   const {error:pe}=await supabase.from('profiles').update({full_name:form.full_name,phone:form.phone,whatsapp:form.whatsapp||null}).eq('user_id',session.user.id);
   if(pe)throw pe;
   const {error}=await supabase.from('applications').insert({
    user_id:session.user.id,nationality:'Ethiopian',self_identifies_as_oromo:true,lives_in_kenya:true,
    county:form.county,residential_area:form.residential_area,consent_given:true,consent_version:'uock-privacy-v1'
   });
   if(error)throw error;
   setMsg(t.applicationSent);
  }catch(err){setMsg(err.code==='23505'?'An application already exists for this account.':err.message||t.error);}finally{setBusy(false);}
 };
 return <div className="container narrow"><div className="form-card"><span className="eyebrow">UOCK MEMBERSHIP</span><h1>{t.registration}</h1><p>{t.eligibility}</p><form onSubmit={submit}><Field label={t.fullName} value={form.full_name} onChange={v=>change('full_name',v)} required/><Field label={t.phone} value={form.phone} onChange={v=>change('phone',v)} required/><Field label={t.whatsapp} value={form.whatsapp} onChange={v=>change('whatsapp',v)}/><Field label={t.email} value={session.user.email||''} onChange={()=>{}} type="email"/><label className="field"><span>{t.county} *</span><select value={form.county} onChange={e=>change('county',e.target.value)}>{counties.map(c=><option key={c}>{c}</option>)}</select></label><Field label={t.area} value={form.residential_area} onChange={v=>change('residential_area',v)} required/><div className="eligibility-box"><b>Eligibility declaration</b><p>By submitting, you confirm that you are an Ethiopian national, identify as Oromo and currently live in Kenya.</p></div><label className="check-row"><input type="checkbox" checked={form.consent_given} onChange={e=>change('consent_given',e.target.checked)} required/><span>{t.consent}</span></label><button className="button full" disabled={busy}>{busy?'Submitting…':t.submit}</button></form>{msg&&<div className="notice">{msg}</div>}</div></div>;
}

function Portal({t,session,profile}){
 const [application,setApplication]=useState(null),[membership,setMembership]=useState(null),[loading,setLoading]=useState(true);
 useEffect(()=>{(async()=>{const [{data:a},{data:m}]=await Promise.all([supabase.from('applications').select('status,submitted_at').eq('user_id',session.user.id).maybeSingle(),supabase.from('memberships').select('membership_number,approved_at,active').eq('user_id',session.user.id).maybeSingle()]);setApplication(a);setMembership(m);setLoading(false);})();},[session]);
 return <div className="container"><div className="page-title"><span className="eyebrow">MEMBER AREA</span><h1>{t.dashboard}</h1><p>{profile?.full_name||session.user.email}</p></div>{loading?<p>Loading…</p>:<div className="dashboard-grid"><div className="stat-card"><span>Application status</span><b>{application?.status||'Not submitted'}</b><small>{application?.submitted_at?new Date(application.submitted_at).toLocaleDateString():''}</small></div><div className="stat-card"><span>Membership number</span><b>{membership?.membership_number||'Not assigned'}</b><small>{membership?.active?'Active membership':'Membership pending approval'}</small></div><div className="panel"><h2>{t.profile}</h2><p>{profile?.full_name}</p><p>{session.user.email}</p>{!application&&<Link className="button" to="/apply">{t.join}</Link>}</div><div className="panel"><h2>Community announcements</h2><Announcements t={t}/></div></div>}</div>;
}

function Admin({t,session,roles}){
 const [tab,setTab]=useState('applications');
 return <div className="container"><div className="page-title"><span className="eyebrow">AUTHORIZED PERSONNEL</span><h1>{t.admin}</h1><p>Signed in as {session.user.email} · {roles.map(nice).join(', ')}</p></div><div className="tabs">{[['applications',t.applications],['members',t.members],['contributions',t.contributions],['announcements',t.announcements],['roles','Administrator access']].map(([v,l])=><button className={tab===v?'active':''} onClick={()=>setTab(v)} key={v}>{l}</button>)}</div>{tab==='applications'?<Applications t={t} roles={roles}/>:tab==='members'?<Members t={t}/>:tab==='contributions'?<Contributions t={t} session={session}/>:tab==='announcements'?<AnnouncementAdmin t={t} session={session}/>:<RoleAdmin t={t} roles={roles}/>}</div>;
}
function Applications({t,roles}){
 const [rows,setRows]=useState([]),[busy,setBusy]=useState(true),[note,setNote]=useState({});
 const canReview=roles.includes('super_admin')||roles.includes('registration_officer');
 const load=async()=>{setBusy(true);const {data,error}=await supabase.from('applications').select('id,user_id,nationality,county,residential_area,status,submitted_at,profiles(full_name,phone,email)').order('submitted_at',{ascending:false});setRows(error?[]:data||[]);setBusy(false);};
 useEffect(()=>{load();},[]);
 const decide=async(id,decision)=>{const {error}=await supabase.rpc('review_application',{p_application_id:id,p_decision:decision,p_note:note[id]||null});if(error)alert(error.message);else load();};
 return <div className="panel"><div className="panel-head"><h2>{t.applications}</h2><button className="button secondary small" onClick={load}>Refresh</button></div>{busy?'Loading…':rows.length===0?<p>{t.noData}</p>:<div className="table-wrap"><table><thead><tr><th>Name</th><th>Contact</th><th>County / area</th><th>Status</th><th>Review</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td>{r.profiles?.full_name||'—'}<small>{r.nationality}</small></td><td>{r.profiles?.phone||'—'}<small>{r.profiles?.email||''}</small></td><td>{r.county}<small>{r.residential_area}</small></td><td><span className={'status '+r.status}>{r.status}</span></td><td>{canReview&&r.status==='pending'?<div className="review-actions"><input placeholder="Internal note (optional)" value={note[r.id]||''} onChange={e=>setNote(n=>({...n,[r.id]:e.target.value}))}/><button className="mini approve" onClick={()=>decide(r.id,'approved')}>Approve</button><button className="mini reject" onClick={()=>decide(r.id,'rejected')}>Reject</button><button className="mini" onClick={()=>decide(r.id,'more_information')}>More info</button></div>:'—'}</td></tr>)}</tbody></table></div>}</div>;
}
function Members({t}){
 const [rows,setRows]=useState([]);useEffect(()=>{supabase.from('memberships').select('membership_number,approved_at,active,profiles(full_name,phone)').order('approved_at',{ascending:false}).then(({data})=>setRows(data||[]));},[]);
 return <div className="panel"><h2>{t.members}</h2>{rows.length===0?<p>{t.noData}</p>:<div className="table-wrap"><table><thead><tr><th>Membership number</th><th>Name</th><th>Phone</th><th>Active</th></tr></thead><tbody>{rows.map(r=><tr key={r.membership_number}><td>{r.membership_number}</td><td>{r.profiles?.full_name}</td><td>{r.profiles?.phone}</td><td>{r.active?'Yes':'No'}</td></tr>)}</tbody></table></div>}</div>;
}
function Contributions({t,session}){
 const [rows,setRows]=useState([]),[user,setUser]=useState(''),[amount,setAmount]=useState(''),[ref,setRef]=useState(''),[msg,setMsg]=useState('');
 const load=()=>supabase.from('contributions').select('id,user_id,amount,currency,transaction_reference,payment_status,created_at').order('created_at',{ascending:false}).then(({data})=>setRows(data||[]));
 useEffect(()=>{load();},[]);
 const add=async e=>{e.preventDefault();setMsg('');const {error}=await supabase.from('contributions').insert({user_id:user,amount:Number(amount),transaction_reference:ref||null,recorded_by:session.user.id});setMsg(error?.message||'Contribution record added as pending verification.');if(!error){setUser('');setAmount('');setRef('');load();}};
 const verify=async id=>{const {error}=await supabase.rpc('verify_contribution',{p_contribution_id:id,p_decision:'verified'});if(error)alert(error.message);else load();};
 return <div className="panel"><h2>{t.contributions}</h2><form className="inline-form" onSubmit={add}><Field label="Member user UUID" value={user} onChange={setUser} required/><Field label={t.amount} type="number" value={amount} onChange={setAmount} required/><Field label={t.paymentRef} value={ref} onChange={setRef}/><button className="button">{t.record}</button></form>{msg&&<div className="notice">{msg}</div>}<div className="table-wrap"><table><thead><tr><th>Member UUID</th><th>Amount</th><th>Reference</th><th>Status</th><th></th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td>{r.user_id.slice(0,8)}…</td><td>{r.currency} {r.amount}</td><td>{r.transaction_reference||'—'}</td><td>{r.payment_status}</td><td>{r.payment_status==='pending'&&<button className="mini approve" onClick={()=>verify(r.id)}>Verify</button>}</td></tr>)}</tbody></table></div></div>;
}
function AnnouncementAdmin({t,session}){
 const [title,setTitle]=useState(''),[content,setContent]=useState(''),[rows,setRows]=useState([]),[msg,setMsg]=useState('');
 const load=()=>supabase.from('announcements').select('*').order('created_at',{ascending:false}).then(({data})=>setRows(data||[]));
 useEffect(()=>{load();},[]);
 const publish=async e=>{e.preventDefault();const {error}=await supabase.from('announcements').insert({title,content,published:true,created_by:session.user.id});setMsg(error?.message||'Announcement published.');if(!error){setTitle('');setContent('');load();}};
 return <div className="panel"><h2>{t.announcements}</h2><form onSubmit={publish}><Field label={t.title} value={title} onChange={setTitle} required/><label className="field"><span>{t.content}</span><textarea value={content} onChange={e=>setContent(e.target.value)} required rows="4"/></label><button className="button">{t.publish}</button></form>{msg&&<div className="notice">{msg}</div>}<Announcements t={t} refresh={load} rows={rows}/></div>;
}
function Announcements({t,rows:provided,refresh}){
 const [rows,setRows]=useState(provided||[]);
 useEffect(()=>{if(provided)return;supabase.from('announcements').select('id,title,content,created_at').eq('published',true).order('created_at',{ascending:false}).then(({data})=>setRows(data||[]));},[provided]);
 return rows.length===0?<p>{t.noData}</p>:<div className="announcement-list">{rows.map(a=><article key={a.id}><h3>{a.title}</h3><p>{a.content}</p><small>{new Date(a.created_at).toLocaleDateString()}</small></article>)}</div>;
}
function RoleAdmin({t,roles}){
 const [userId,setUserId]=useState(''),[role,setRole]=useState('registration_officer'),[msg,setMsg]=useState('');
 const assign=async e=>{e.preventDefault();const {error}=await supabase.rpc('assign_admin_role',{p_user_id:userId,p_role:role});setMsg(error?.message||'Role assigned.');if(!error)setUserId('');};
 return <div className="panel"><h2>{t.assignRole}</h2>{roles.includes('super_admin')?<form onSubmit={assign}><Field label={t.userId} value={userId} onChange={setUserId} required/><label className="field"><span>{t.selectRole}</span><select value={role} onChange={e=>setRole(e.target.value)}>{rolesListExceptSuper().map(r=><option key={r} value={r}>{nice(r)}</option>)}</select></label><button className="button">Assign role</button>{msg&&<div className="notice">{msg}</div>}</form>:<p>{t.noPermission}</p>}<p className="muted">Only the super administrator can assign roles. Remove administrator access through trusted Supabase SQL administration after verifying the request.</p></div>;
}
function rolesListExceptSuper(){return roles.filter(r=>r!=='super_admin');}

export default App;