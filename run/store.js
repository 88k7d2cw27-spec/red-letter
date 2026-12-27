/* Everything is kept on the device in IndexedDB: settings, plan, run summaries, and GPS tracks by run id. */
let dbp;
const open=()=>dbp??=new Promise((ok,no)=>{
  const r=indexedDB.open('second-wind',1);
  r.onupgradeneeded=()=>{for(const s of ['kv','runs','tracks'])r.result.createObjectStore(s)};
  r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);
});
async function tx(store,mode,fn){
  const db=await open();
  return new Promise((ok,no)=>{const t=db.transaction(store,mode),r=fn(t.objectStore(store));t.oncomplete=()=>ok(r?.result);t.onerror=t.onabort=()=>no(t.error)});
}
export const get=(s,k)=>tx(s,'readonly',o=>o.get(k));
export const put=(s,k,v)=>tx(s,'readwrite',o=>o.put(v,k));
export const del=(s,k)=>tx(s,'readwrite',o=>o.delete(k));
export const all=s=>tx(s,'readonly',o=>o.getAll());

const region=(navigator.language||'').split('-')[1];
export const S={settings:{units:['US','GB','LR'].includes(region)?'mi':'km',vdot:null,voice:true,autopause:true,map:false},plan:null,runs:[]};
export async function load(){
  Object.assign(S.settings,await get('kv','settings'));
  S.plan=await get('kv','plan')||null;
  S.runs=(await all('runs')).sort((a,b)=>b.start-a.start);
}
export const saveSettings=()=>put('kv','settings',S.settings);
export const savePlan=()=>S.plan?put('kv','plan',S.plan):del('kv','plan');
export async function saveRun(run,pts){
  if(pts?.length)await put('tracks',run.id,pts);
  await put('runs',run.id,run);
  S.runs=[run,...S.runs.filter(r=>r.id!==run.id)].sort((a,b)=>b.start-a.start);
}
export async function removeRun(id){
  await del('runs',id);await del('tracks',id);S.runs=S.runs.filter(r=>r.id!==id);
  const w=S.plan?.workouts.find(w=>w.done===id);if(w){w.done=null;await savePlan()}
}
export const track=id=>get('tracks',id);
export async function backup(){
  const runs=S.runs.filter(r=>r.source!=='strava'),tracks={}; // Strava's runs come back from Strava
  for(const r of runs){const t=await track(r.id);if(t)tracks[r.id]=t}
  return JSON.stringify({app:'second-wind',version:1,settings:S.settings,plan:S.plan,runs,tracks});
}
/** Adds runs from a backup; the plan and settings come with it only if there is no plan here yet. */
export async function restore(text){
  const b=JSON.parse(text);
  if(b?.app!=='second-wind'||!Array.isArray(b.runs))throw new Error('not a backup');
  const have=new Set(S.runs.map(r=>r.id));let n=0;
  for(const r of b.runs){
    if(!/^\d+$/.test(r?.id)||have.has(r.id)||r.source==='strava'||![r.start,r.m,r.s].every(Number.isFinite))continue;
    await saveRun(r,Array.isArray(b.tracks?.[r.id])?b.tracks[r.id]:null);n++;
  }
  if(!S.plan&&Array.isArray(b.plan?.workouts)){S.plan=b.plan;Object.assign(S.settings,b.settings);await savePlan();await saveSettings()}
  return n;
}
