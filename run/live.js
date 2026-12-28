/* The run in progress: GPS, clock, workout steps, voice and the locked screen. */
import * as C from './core.js';
import {S,put,del} from './store.js';
import {esc,profile,stepLen,stepName} from './ui.js';
const $=s=>document.querySelector(s),box=$('#live'),pocket=$('#pocket');

/* ---------- GPS ---------- */
export const gps={id:null,last:null,error:null,on:null};
export function startGps(){
  if(!navigator.geolocation){gps.error='missing';return gps.on?.()}
  stopGps();
  gps.id=navigator.geolocation.watchPosition(p=>{
    const now=Date.now(),t=Math.abs(p.timestamp-now)<60000?p.timestamp:now; // some phones report odd clocks
    gps.error=null;gps.last={t,lat:p.coords.latitude,lon:p.coords.longitude,acc:p.coords.accuracy,alt:p.coords.altitude};
    if(L&&!L.indoor)L.k.fix(gps.last);
    gps.on?.();
  },e=>{gps.error=e.code===1?'denied':'searching';gps.on?.()},{enableHighAccuracy:true,maximumAge:0,timeout:30000});
}
export function stopGps(){if(gps.id!=null)navigator.geolocation.clearWatch(gps.id);gps.id=null}

/* ---------- sound ---------- */
let audio;
function unlockSound(){try{audio??=new (window.AudioContext||window.webkitAudioContext)();audio.resume()}catch{}}
function beep(freq=880,len=.12){
  if(!audio||!S.settings.voice)return;
  try{const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;o.frequency.value=freq;g.gain.setValueAtTime(.3,t);g.gain.exponentialRampToValueAtTime(.001,t+len);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+len)}catch{}
}
/** Voices on this device that speak the person's language, their own region first. */
export function voices(){
  const me=(navigator.language||'en').replace('_','-'),lang=v=>v.lang.replace('_','-'),near=v=>lang(v)===me?0:1;
  return (window.speechSynthesis?.getVoices?.()||[]).filter(v=>lang(v).split('-')[0]===me.split('-')[0]).sort((a,b)=>near(a)-near(b)||a.name.localeCompare(b.name));
}
export function say(text,force){
  if(!(S.settings.voice||force)||!window.speechSynthesis)return;
  const u=new SpeechSynthesisUtterance(text);u.lang=navigator.language||'en';u.rate=S.settings.rate||1;
  const v=S.settings.voiceId&&voices().find(v=>v.voiceURI===S.settings.voiceId);if(v){u.voice=v;u.lang=v.lang}
  speechSynthesis.speak(u);
}
const plural=(n,w)=>`${n} ${w}${n===1?'':'s'}`;
const sayTime=s=>{s=Math.round(s);const h=Math.floor(s/3600),m=Math.floor(s/60)%60,x=s%60;return [h&&plural(h,'hour'),m&&plural(m,'minute'),x&&plural(x,'second')].filter(Boolean).join(' ')||'0 seconds'};
const unitWord=()=>S.settings.units==='mi'?'mile':'kilometre';
const sayPace=p=>`${sayTime(p*C.unit(S.settings.units)/1000)} per ${unitWord()}`;
const sayLen=s=>s.time!=null?sayTime(s.time):s.dist<=1200&&S.settings.units==='km'||s.zone==='interval'?`${Math.round(s.dist)} metres`:plural(+(s.dist/C.unit(S.settings.units)).toFixed(1),unitWord());
const target=s=>C.zonePace(s.zone,S.settings.vdot,L?.goal);
function sayStep(s,intro=''){
  if(!s)return;
  const p=C.ZONES[s.zone].level>=3&&target(s);
  say(`${intro}${stepName(s)}${s.reps?`, ${s.rep} of ${s.reps}`:''}. ${sayLen(s)}.${p?` Aim for ${sayPace((p[0]+p[1])/2)}.`:''}`);
}

/* ---------- run ---------- */
let L=null,timer,wake,done;
export const isLive=()=>!!L;
const store=()=>L&&put('kv','live',{k:{...L.k},steps:L.st.steps,st:L.st.state(),indoor:L.indoor,workoutId:L.workoutId,title:L.title,goal:L.goal,unitAt:L.unitAt,unitN:L.unitN,saved:Date.now()});
async function keepAwake(){try{if(document.visibilityState==='visible')wake=await navigator.wakeLock?.request('screen')}catch{}}

export function begin({workout,goal,indoor},onDone){
  unlockSound();
  const steps=workout?C.flatten(workout.steps):[],now=Date.now(),k=new C.Tracker({auto:S.settings.autopause&&steps.length<2&&!indoor});
  k.begin(now);
  if(!indoor&&gps.last&&now-gps.last.t<5000)k.fix({...gps.last,t:now});
  L={k,st:new C.Stepper(steps),indoor,goal,workoutId:workout?.id||null,title:workout?.title||'',unitAt:0,unitN:1,coach:0};
  open(onDone);
  if(steps.length)sayStep(L.st.step,"Let's go. ");else say("Let's go.");
}
/** Brings back a run that was cut off. A short break carries on; a long one comes back paused where it stopped. */
export function recover(x,onDone){
  const k=new C.Tracker(x.k);
  if(k.status==='running'&&Date.now()-x.saved>6e5)k.pause(x.saved);
  L={...x,k,st:new C.Stepper(x.steps,x.st),coach:0};
  if(!x.indoor)startGps();
  open(onDone);
}
function open(cb){
  done=cb;document.body.classList.add('modal');box.hidden=false;box.innerHTML='';
  gps.on=null;keepAwake();store();tick();timer=setInterval(tick,500);
}
export function close(){clearInterval(timer);stopGps();wake?.release?.().catch(()=>{});wake=null;L=null;box.hidden=true;unlockPocket();document.body.classList.remove('modal');return del('kv','live')}
document.addEventListener('visibilitychange',()=>{
  if(!L)return;
  if(document.visibilityState==='visible'){keepAwake();if(!L.indoor)startGps();tick()}else store();
});
addEventListener('pagehide',store);

let lastStore=0,lastBeep=null;
function tick(){
  if(!L)return;
  const now=Date.now(),{k,st}=L,U=C.unit(S.settings.units);let t=k.time(now);
  if(k.status==='running'){
    // workout steps
    const n=st.update(k.dist,t);
    if(n){
      beep(1175,.35);navigator.vibrate?.([200,80,200]);L.coach=now;lastBeep=null;
      st.step?sayStep(st.step):say('That is the whole workout. Well done. Keep going, or pause and finish.');
    }else{
      const left=st.left(k.dist,t);
      if(left?.time!=null&&left.time<=3.2&&st.step.time>=20){const c=Math.ceil(left.time);if(c!==lastBeep&&c>0){lastBeep=c;beep()}}
      coach(now,t);
    }
    // each km or mile
    if(!L.indoor&&k.dist>=L.unitN*U){
      const n=Math.floor(k.dist/U),split=(t-L.unitAt)/(n-L.unitN+1);
      say(`${plural(n,unitWord())}. ${sayTime(t)}. Last ${unitWord()}, ${sayTime(split)}.`);
      L.unitN=n+1;L.unitAt=t;
    }
  }
  if(now-lastStore>5000){lastStore=now;store()}
  draw(now,t);
}
/** Spoken nudges when the pace drifts away from the target. */
function coach(now){
  const s=L.st.step,p=s&&!L.indoor&&target(s),v=p&&L.k.pace(now);if(!v)return;
  const hard=C.ZONES[s.zone].level>=3;
  if(L.k.time(now)-L.st.t0<45||now-L.coach<(hard?45e3:18e4))return;
  if(v<p[0]*.96){L.coach=now;say(hard?'A little fast. Ease back.':'Ease off. This part is meant to be easy.')}
  else if(hard&&v>p[1]*1.04){L.coach=now;say('A little slow. Pick it up if you can.')}
}

function draw(now,t){
  const {k,st,indoor}=L,u=S.settings.units,s=st.step,left=st.left(k.dist,t),paused=k.status==='paused',p=k.pace(now);
  const lost=!indoor&&!paused&&now-Math.max(k.lastFix,k.pts.length?0:k.start)>15000;
  const status=paused?'Paused':lost?(gps.error==='denied'?'Location is blocked for this app':'Looking for GPS…'):k.idle?'Auto-paused':indoor?'Indoor run':'';
  const range=s&&target(s),stats={dist:C.fmtDist(k.dist,u),time:C.fmtTime(Math.floor(t)),pace:C.fmtPace(p,u)};
  const key=[paused,st.i,indoor].join(); // rebuild only when the layout changes, so taps never land on a replaced button
  if(box.dataset.key!==key||!box.firstChild){
    box.dataset.key=key;
    const next=st.steps[st.i+1];
    box.innerHTML=`<div class="lv"><div class="state"><span id="l-state"></span><span>${esc(L.title)}</span></div>
    ${s?`<div class="step ${C.ZONES[s.zone].level>=3?'hot':''}"><div class="row"><b class="grow">${esc(stepName(s))}${s.reps?` ${s.rep}/${s.reps}`:''}</b><span>${range?`${C.fmtPace(range[0],u)}–${C.fmtPace(range[1],u)} /${u}`:esc(C.ZONES[s.zone].feel)}</span></div>
      <span class="big" id="l-left"></span><span>${next?`Then ${esc(stepName(next).toLowerCase())}, ${stepLen(next,u)}`:'Last part'}</span>${st.steps.length>1?profile(st.steps,S.settings.vdot,L.goal,{at:st.i}):''}</div>`
     :st.steps.length?'<div class="step hot"><span class="big">Workout done</span>Keep going, or pause and finish.</div>':''}
    <div class="main"><b class="huge" id="l-main"></b><span>${indoor?'time':u==='mi'?'miles':'kilometres'}</span>
      ${indoor?'':`<div class="two"><div><b id="l-time"></b><span>time</span></div><div><b id="l-pace"></b><span>pace /${u}</span></div></div>`}</div>
    <div class="ctl">${paused?'<button data-l="resume" class="primary">Resume</button><button data-l="finish">Finish</button>'
      :`<button data-l="pause" class="primary ${s&&st.steps.length>1?'':'wide'}">Pause</button>${s&&st.steps.length>1?'<button data-l="skip">Next step</button>':''}<button data-l="lock" class="wide">Lock screen for pocket</button>`}</div></div>`;
  }
  const set=(id,v)=>{const e=$('#'+id);if(e&&e.textContent!==v)e.textContent=v};
  set('l-state',status);$('#l-state').parentNode.classList.toggle('bad',lost);
  set('l-main',indoor?stats.time:stats.dist);$('#l-main').classList.toggle('long',$('#l-main').textContent.length>6);set('l-time',stats.time);set('l-pace',stats.pace);
  if(left)set('l-left',left.time!=null?C.fmtTime(Math.ceil(left.time)):indoor?stepLen(s,u):s.dist<=1200||left.dist<1000&&u==='km'?`${Math.ceil(left.dist/10)*10} m`:`${C.fmtDist(left.dist,u)} ${u}`);
  if(!pocket.hidden){set('p-main',indoor?stats.time:`${stats.dist} ${u}`);set('p-sub',status||(indoor?'':stats.time))}
}

box.addEventListener('click',e=>{
  const a=e.target.closest('[data-l]')?.dataset.l;if(!a||!L)return;
  const now=Date.now(),{k,st}=L;unlockSound();
  if(a==='pause'){k.pause(now);say('Paused.')}
  if(a==='resume'){k.resume(now);say('Resuming.')}
  if(a==='skip'){st.skip(k.dist,k.time(now));L.coach=now;st.step?sayStep(st.step):say('That is the whole workout.')}
  if(a==='lock')lockPocket();
  if(a==='finish'){
    const r={start:k.start,end:now,m:k.dist,s:k.moving,pts:k.pts,indoor:L.indoor,workoutId:L.workoutId,title:L.title,gaps:k.gaps};
    window.speechSynthesis?.cancel();store();clearInterval(timer);stopGps();done(r);return;
  }
  store();tick();
});

/* ---------- pocket lock: the page must stay open for GPS, so black it out and ignore stray touches ---------- */
function lockPocket(){
  pocket.innerHTML='<b class="num" id="p-main"></b><span id="p-sub"></span><button id="p-un">Hold to unlock</button><span>Leave the phone unlocked like this. Tracking stops if you press the side button.</span>';
  pocket.hidden=false;
  const b=$('#p-un');let h;
  const off=()=>{clearTimeout(h);b.classList.remove('held')};
  b.onpointerdown=()=>{b.classList.add('held');h=setTimeout(unlockPocket,800)};
  b.onpointerup=b.onpointerleave=b.onpointercancel=off;
  b.onkeydown=e=>{if(e.key==='Enter')unlockPocket()};
  pocket.oncontextmenu=e=>e.preventDefault();
}
function unlockPocket(){pocket.hidden=true;pocket.innerHTML=''}
