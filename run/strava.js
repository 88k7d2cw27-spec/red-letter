/* Strava sync, straight from this device to Strava with the person's own API app. The keys never leave the device
   except to Strava, and aren't in backups.
   Strava's API policy (6.2, 6.3) allows keeping its data for at most seven days and wants deletions followed. So these runs
   are a view of Strava that every sync replaces, not a copy: anything not refreshed for a week is removed. */
import * as C from './core.js';
import {S,get,put,del,saveRun,removeRun,savePlan} from './store.js';
const WEEK=7*864e5,WINDOW=26*WEEK,API='https://www.strava.com/api/v3/';
export let T={}; // {id,secret,state,refresh,access,expires,synced,hidden:[],own:{runId:{feel,notes,title,nolink}}}
const save=()=>put('kv','strava',T);
export const connected=()=>!!T.refresh;
const mine=()=>S.runs.filter(r=>r.source==='strava');
export const redirect=()=>location.origin+location.pathname.replace(/index\.html$/,'');

export async function init(){
  T=await get('kv','strava')||{};
  for(const r of mine()){
    if(Date.now()-r.fetched>WEEK)await forget(r.id);
    else if(r.trackAt&&Date.now()-r.trackAt>WEEK)await dropTrack(r);
  }
}
/** Takes a run out without touching the workout it ticked off. */
async function forget(id){await del('runs',id);await del('tracks',id);S.runs=S.runs.filter(r=>r.id!==id)}
async function dropTrack(r){await del('tracks',r.id);delete r.trackAt;await put('runs',r.id,r)}

export class StravaError extends Error{}
async function call(url,opt){
  let r;try{r=await fetch(url,{...opt,signal:AbortSignal.timeout(20000)})}catch{throw new StravaError("Couldn't reach Strava. Check your connection.")}
  if(r.status===429)throw new StravaError('Strava is limiting requests. Try again in 15 minutes.');
  if(!r.ok){const e=new StravaError(r.status===401||r.status===400?'Strava rejected the sign-in. Check your Client ID and Client Secret, then connect again.':r.status===403?'Strava refused access. Its API needs an active Strava subscription.':`Strava had a problem (${r.status}). Try again later.`);e.status=r.status;throw e}
  return r.json();
}
async function token(extra){
  const j=await call('https://www.strava.com/oauth/token',{method:'POST',body:new URLSearchParams({client_id:T.id,client_secret:T.secret,...extra})});
  Object.assign(T,{access:j.access_token,refresh:j.refresh_token,expires:j.expires_at*1000});await save();
}
async function api(path){
  if(T.expires-Date.now()<3e5)await token({grant_type:'refresh_token',refresh_token:T.refresh});
  return call(API+path,{headers:{Authorization:`Bearer ${T.access}`}});
}

export async function authorise(id,secret){
  const state=[...crypto.getRandomValues(new Uint8Array(12))].map(x=>x.toString(16).padStart(2,'0')).join('');
  Object.assign(T,{id,secret,state});await save();
  return 'https://www.strava.com/oauth/authorize?'+new URLSearchParams({client_id:id,redirect_uri:redirect(),response_type:'code',approval_prompt:'auto',scope:'read,activity:read_all',state});
}
/** True when this browser started the sign-in. On iPhone, Strava can hand back to Safari instead of the installed app. */
export const ours=state=>!!T.state&&T.state===state;
export async function finish(code,state){
  if(!ours(state))throw new StravaError("That code doesn't match this sign-in. Press Connect and try again.");
  await token({grant_type:'authorization_code',code});
  delete T.state;await save();
}
export async function disconnect(){
  if(T.access)await fetch('https://www.strava.com/oauth/deauthorize',{method:'POST',body:new URLSearchParams({access_token:T.access})}).catch(()=>{});
  for(const r of mine())await forget(r.id);
  T={};await del('kv','strava');
}

/** Notes, feel and names typed here belong to the person, so they are kept apart from Strava's data. */
export async function setOwn(id,x){T.own={...T.own,[id]:{...T.own?.[id],...x}};await save()}
export async function hide(id){T.hidden=[...T.hidden||[],id];await save();await removeRun(id)}

const toRun=(a,now)=>({id:String(a.id),source:'strava',start:Date.parse(a.start_date),title:String(a.name||'Run').slice(0,80),m:a.distance,s:a.moving_time,elapsed:a.elapsed_time,
  climb:a.total_elevation_gain==null?null:Math.round(a.total_elevation_gain),hr:a.average_heartrate?Math.round(a.average_heartrate):null,maxHr:a.max_heartrate?Math.round(a.max_heartrate):null,
  indoor:!a.start_latlng?.length,device:a.device_name||null,feel:null,notes:'',fetched:now});
let busy=null;
/** Replaces the Strava runs with what Strava has now. Returns the runs that are new. link(run) ticks off a workout. */
export const sync=link=>busy??=run(link).finally(()=>busy=null);
async function run(link){
  const now=Date.now(),from=now-WINDOW,list=[];
  for(let p=1;p<=5;p++){const page=await api(`athlete/activities?after=${Math.floor(from/1000)}&per_page=200&page=${p}`);list.push(...page);if(page.length<200)break}
  if(!connected())return []; // disconnected while this was loading
  const old=new Map(mine().map(r=>[r.id,r])),kept=S.runs.filter(r=>r.source!=='strava'),fresh=[];
  for(const a of list){
    if(!/^(Run|TrailRun|VirtualRun)$/.test(a.sport_type||a.type)||!(a.distance>0&&a.moving_time>0))continue;
    const r=toRun(a,now),was=old.get(r.id);
    if(T.hidden?.includes(r.id)||kept.some(k=>Math.abs(k.start-r.start)<18e4))continue;
    old.delete(r.id);
    const {nolink,...own}=T.own?.[r.id]||{};Object.assign(r,own);
    if(was?.trackAt)now-was.trackAt<WEEK?r.trackAt=was.trackAt:await del('tracks',r.id);
    await saveRun(r);
    if(!was){fresh.push(r);if(!nolink)await link(r)}
  }
  for(const r of old.values())r.start>=from?await removeRun(r.id):await forget(r.id); // deleted on Strava, or just too old to list
  T.synced=now;await save();
  return fresh;
}
/** Route, splits and heart rate for one run, fetched when it is opened. */
export async function loadTrack(r){
  const s=await api(`activities/${r.id}/streams?keys=time,latlng,distance,altitude,heartrate,moving&key_by_type=true`),t=s.time?.data;
  if(!t||!s.distance)return null;
  let sec=0;
  const pts=t.map((x,i)=>{if(i&&(s.moving?.data[i]??true))sec+=x-t[i-1];const g=s.latlng?.data[i];return [x*1000,g?.[0]??null,g?.[1]??null,s.altitude?.data[i]??null,s.distance.data[i],sec,0,s.heartrate?.data[i]||null]});
  if(!S.runs.includes(r))return null;
  r.trackAt=Date.now();await saveRun(r,pts);return pts;
}
