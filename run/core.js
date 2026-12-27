/* Training and tracking logic. No DOM in here, so it can be tested with: node --test run/core.test.mjs */
export const KM=1000, MI=1609.344;
export const RACES={'5k':5000,'10k':10000,half:21097.5,marathon:42195};
export const GOALS={first5k:'Run my first 5K','5k':'5K race','10k':'10K race',half:'Half marathon',marathon:'Marathon',fit:'General fitness'};
export const DEFAULT_WEEKS={first5k:10,'5k':8,'10k':10,half:12,marathon:16,fit:8};
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));

/* ---------- dates: local calendar days as YYYY-MM-DD, weeks start on Monday ---------- */
export const ymd=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const utc=s=>Date.parse(s+'T00:00:00Z');
export const addDays=(s,n)=>new Date(utc(s)+n*864e5).toISOString().slice(0,10);
export const daysBetween=(a,b)=>Math.round((utc(b)-utc(a))/864e5);
export const weekday=s=>(new Date(utc(s)).getUTCDay()+6)%7; // 0 = Monday
export const monday=s=>addDays(s,-weekday(s));

/* ---------- formatting ---------- */
export const unit=u=>u==='mi'?MI:KM;
export function fmtTime(s){
  s=Math.max(0,Math.round(s));const h=Math.floor(s/3600),m=Math.floor(s/60)%60,x=String(s%60).padStart(2,'0');
  return h?`${h}:${String(m).padStart(2,'0')}:${x}`:`${m}:${x}`;
}
export const fmtDist=(m,u,dp=2)=>(Math.floor(m/unit(u)*10**dp+1e-6)/10**dp).toFixed(dp);
/** Short form for plans: whole numbers lose the decimal. */
export const fmtPlan=(m,u)=>{const x=Math.round(m/unit(u)*2)/2;return `${x} ${u}`};
export const fmtPace=(secPerKm,u)=>secPerKm&&isFinite(secPerKm)&&secPerKm<3600?fmtTime(secPerKm*unit(u)/KM):'–:––';
export function parseTime(str){ // "25:30", "1:52:00" or "25"
  const p=String(str).trim().split(':');
  if(!p.length||p.length>3||p.some(x=>!/^\d+$/.test(x)))return null;
  const n=p.map(Number);
  if(n.slice(1).some(x=>x>59))return null;
  return n.length===1?n[0]*60:n.reduce((a,b)=>a*60+b,0);
}

/* ---------- fitness: Daniels & Gilbert's oxygen cost and time-to-exhaustion curves ---------- */
const cost=v=>-4.6+.182258*v+.000104*v*v;
const share=t=>.8+.1894393*Math.exp(-.012778*t)+.2989558*Math.exp(-.1932605*t);
const speedAt=vo2=>(-.182258+Math.sqrt(.182258**2+4*.000104*(vo2+4.6)))/(2*.000104);
export const vdotFromRace=(m,sec)=>cost(m/(sec/60))/share(sec/60);
export const vdotFromEasy=secPerKm=>cost(60000/secPerKm)/.67;
export function predict(vdot,m){
  let lo=m/600*60,hi=m/30*60; // 600 to 30 metres a minute
  for(let i=0;i<60;i++){const mid=(lo+hi)/2;vdotFromRace(m,mid)>vdot?lo=mid:hi=mid}
  return hi;
}
/** [fastest, slowest] in seconds per km, or null when the zone is run by feel. */
export function zonePace(zone,vdot,goal){
  if(!vdot)return null;
  const at=f=>60000/speedAt(vdot*f),near=p=>[p*.985,p*1.015];
  switch(zone){
    case 'easy':return [at(.72),at(.62)];
    case 'tempo':return [at(.9),at(.86)];
    case 'interval':return [at(1),at(.95)];
    case 'marathon':return near(predict(vdot,RACES.marathon)/42.195);
    case 'half':return near(predict(vdot,RACES.half)/21.0975);
    case 'race':return RACES[goal]?near(predict(vdot,RACES[goal])/(RACES[goal]/KM)):null;
  }
  return null;
}
export const ZONES={walk:{name:'Walk',feel:'Brisk walk',level:1},easy:{name:'Easy',feel:'You can talk in full sentences',level:2},
  marathon:{name:'Marathon pace',feel:'Steady and controlled',level:3},half:{name:'Half marathon pace',feel:'Comfortably hard',level:3.5},
  tempo:{name:'Tempo',feel:'A few words at a time',level:4},race:{name:'Race pace',feel:'Race effort',level:4.6},
  interval:{name:'Fast',feel:'Hard, but the last one matches the first',level:5},hard:{name:'Hard',feel:'Strong and quick, not a sprint',level:5}};
const FALLBACK={walk:660,easy:450,marathon:420,half:400,tempo:390,race:390,interval:360,hard:360};
const midPace=(zone,vdot,goal)=>{const p=zonePace(zone,vdot,goal);return p?(p[0]+p[1])/2:FALLBACK[zone]};

/* ---------- workouts. A step has a zone and either dist (metres) or time (seconds); {repeat,steps} groups them ---------- */
export const flatten=steps=>steps.flatMap(s=>s.repeat?Array.from({length:s.repeat},(_,i)=>s.steps.map(x=>({...x,rep:i+1,reps:s.repeat}))).flat():[s]);
export const stepTime=(s,vdot,goal)=>s.time??s.dist/1000*midPace(s.zone,vdot,goal);
export const stepDist=(s,vdot,goal)=>s.dist??s.time/midPace(s.zone,vdot,goal)*1000;
export const totals=(steps,vdot,goal)=>flatten(steps).reduce((a,s)=>({m:a.m+stepDist(s,vdot,goal),s:a.s+stepTime(s,vdot,goal)}),{m:0,s:0});

/* ---------- plan ---------- */
// Weekly growth stays near 8%, every fourth week is lighter, and volume drops before a race.
const PEAK={'5k':[1.35,20],'10k':[1.5,26],half:[1.7,38],marathon:[1.9,58],fit:[1.35,16]}; // [times current volume, at least this many km]
const LONG_CAP={'5k':14,'10k':18,half:21,marathon:33,fit:14};
const LONG_SHARE={2:.6,3:.45,4:.38,5:.33,6:.3,7:.27};
const TAPER={'5k':[.55],'10k':[.55],half:[.75,.5],marathon:[.8,.6,.4],fit:[]};
const MENU={'5k':['interval','tempo'],'10k':['tempo','interval'],half:['tempo','interval','tempo'],marathon:['tempo','tempo','interval'],fit:['fartlek','tempo','hills']};

function qualityDays(days,longDay,n){
  const gap=(a,b)=>{const d=Math.abs(a-b);return Math.min(d,7-d)},pool=days.filter(d=>d!==longDay),out=[];
  while(out.length<n&&pool.length){
    const score=d=>Math.min(gap(d,longDay),...out.map(o=>gap(d,o)));
    pool.sort((a,b)=>score(b)-score(a)||a-b);
    if(out.length&&score(pool[0])<2)break; // never hard days back to back
    out.push(pool.shift());
  }
  return out;
}

function quality(kind,weekKm,vdot,goal,n){
  const warm={time:600,zone:'easy',name:'Warm up'},cool={time:weekKm<25?300:600,zone:'easy',name:'Cool down'};
  if(kind==='fartlek'){
    const r=clamp(Math.round(weekKm/4),6,12);
    return {title:'Fartlek',why:'Short pickups to get used to changing gears.',steps:[warm,{repeat:r,steps:[{time:60,zone:'hard'},{time:60,zone:'easy',name:'Recover'}]},cool]};
  }
  if(kind==='hills'){
    const r=clamp(Math.round(weekKm/5),5,10);
    return {title:'Hill repeats',why:'Builds strength without fast running. Find a steady hill that takes about 45 seconds to climb.',steps:[warm,{repeat:r,steps:[{time:45,zone:'hard',name:'Uphill'},{time:90,zone:'easy',name:'Jog back down'}]},cool]};
  }
  if(kind==='interval'){
    const total=clamp(weekKm*90,2400,8000),opts={'5k':[400,800,1000],'10k':[800,1000,1200],half:[1000,1200],marathon:[1000,1200]}[goal]||[400,800];
    // keep each repeat to five minutes or less
    const ok=opts.filter(d=>d/1000*midPace('interval',vdot)<=300),d=ok.length?ok[n%ok.length]:400;
    const r=clamp(Math.round(total/d),3,12);
    return {title:`${r} × ${d} m`,why:'Raises your top end so race pace feels easier.',steps:[warm,{repeat:r,steps:[{dist:d,zone:'interval'},{time:{400:75,800:120,1000:150,1200:180}[d],zone:'easy',name:'Recover'}]},cool]};
  }
  const min=clamp(Math.round(weekKm*.12*midPace('tempo',vdot)/60),12,45);
  if(min<=20)return {title:`${min} min tempo`,why:'Teaches you to hold a strong pace for longer.',steps:[warm,{time:min*60,zone:'tempo'},cool]};
  const r=Math.ceil(min/12),each=Math.round(min/r);
  return {title:`${r} × ${each} min tempo`,why:'Teaches you to hold a strong pace for longer.',steps:[warm,{repeat:r,steps:[{time:each*60,zone:'tempo'},{time:90,zone:'easy',name:'Recover'}]},cool]};
}

// first 5K: run seconds, walk seconds, repeats
const RUNWALK=[[60,90,8],[90,120,7],[120,90,7],[180,90,5],[300,150,4],[480,150,3],[720,120,2],[1080,0,1],[1440,0,1],[1620,0,1]];

/**
 * p: {goal, start, raceDate (race goals), weeks (others), km (current weekly km), days [0-6], longDay, vdot, units}
 * Returns {goal,start,raceDate,weeks,workouts,notes}
 */
export function makePlan(p){
  const {goal,start,vdot}=p,days=[...new Set(p.days)].sort((a,b)=>a-b),first=monday(start),out=[],notes=[];
  const U=unit(p.units),round=(m,min=0)=>Math.max(min,Math.round(m/U*2)/2*U); // half km or half mile
  const add=(date,week,type,title,why,steps)=>{
    if(date<start)return;
    out.push({id:`${date}-${type}`,date,week,type,title,why,steps,done:null,skipped:false});
  };

  if(goal==='first5k'){
    // three runs a week, spread out as far as the chosen days allow
    let best=days,score=-1;
    for(let i=0;i<days.length;i++)for(let j=i+1;j<days.length;j++)for(let k=j+1;k<days.length;k++){
      const s=Math.min(days[j]-days[i],days[k]-days[j],7-days[k]+days[i]);
      if(s>score){score=s;best=[days[i],days[j],days[k]]}
    }
    const base=best.some(d=>addDays(first,d)>=start)?first:addDays(first,7); // nothing left this week: begin next week
    RUNWALK.forEach(([run,walk,reps],w)=>best.forEach((d,i)=>{
      const last=w===RUNWALK.length-1&&i===best.length-1,W={time:300,zone:'walk'};
      if(last)return add(addDays(base,w*7+d),w,'race','Your first 5K','Start slower than you think you need to.',[{...W,name:'Warm up'},{dist:5000,zone:'easy'}]);
      const body=walk?{repeat:reps,steps:[{time:run,zone:'easy',name:'Run'},{time:walk,zone:'walk'}]}:{time:run,zone:'easy',name:'Run'};
      add(addDays(base,w*7+d),w,'easy',walk?`Run ${fmtTime(run)}, walk ${fmtTime(walk)}`:`${run/60} min non-stop`,
        'Run slowly enough to talk. If a week feels too hard, repeat it.',[{...W,name:'Warm up'},body,{...W,name:'Cool down'}]);
    }));
    return {goal,start,raceDate:null,first:base,weeks:RUNWALK.length,workouts:out,notes};
  }

  const race=RACES[goal]?p.raceDate:null;
  const weeks=race?Math.floor(daysBetween(first,race)/7)+1:p.weeks||DEFAULT_WEEKS[goal];
  const taper=TAPER[goal].slice(-Math.max(1,Math.floor(weeks/3))),build=weeks-taper.length;
  const km0=Math.max(p.km,days.length*3),peak=Math.max(km0,Math.min(Math.max(p.km*PEAK[goal][0],PEAK[goal][1]),p.km*2.2+8));
  const nq=days.length<3?0:days.length<5||p.km<25?1:2,qd=qualityDays(days,p.longDay,nq);
  const capM=Math.min(LONG_CAP[goal]*1000,(goal==='marathon'?3.25:2.5)*3600/midPace('easy',vdot)*1000);
  let load=km0,top=km0,k=0,longest=0,prevLong=0;

  for(let w=0;w<weeks;w++){
    const t=w-build,easyWeek=t<0&&w%4===3&&w!==build-1;
    if(t<0&&!easyWeek){load=Math.min(peak,km0*1.08**k++);top=load}
    const wk=t>=0?top*taper[t]:easyWeek?load*.8:load,at=d=>addDays(first,w*7+d);
    const share=LONG_SHARE[clamp(days.length,2,7)]+(goal==='marathon'?.05:0);
    let longM=round(Math.min(wk*1000*share,capM),3*KM);
    // very long runs need recovery: follow one with a shorter one, and cut them harder in a marathon taper
    if(goal==='marathon'&&(t>=0||prevLong>=27000))longM=round(longM*.75);
    prevLong=longM;
    let used=longM;
    // long run, some with a faster finish in the second half of longer plans
    const finish=(goal==='half'||goal==='marathon')&&t<0&&!easyWeek&&w>=build*.4&&w%2===0&&longM>=12000;
    if(finish){
      const f=round(longM*.25);
      add(at(p.longDay),w,'long','Long run, strong finish','Practise race pace on tired legs. Ease off if form slips.',[{dist:longM-f,zone:'easy'},{dist:f,zone:goal}]);
    }else add(at(p.longDay),w,'long','Long run','Builds endurance. Slower is fine.',[{dist:longM,zone:'easy'}]);
    if(t<0)longest=Math.max(longest,longM);
    // harder sessions
    const base=w<Math.max(1,Math.round(build*.25));
    qd.forEach((d,i)=>{
      const n=w*qd.length+i,menu=base?['fartlek','hills']:MENU[goal];
      if(w===0&&p.km<15)return; // settle in first
      const q=quality(menu[n%menu.length],t>=0||easyWeek?wk*.8:wk,vdot,goal,w);
      add(at(d),w,'quality',q.title,q.why,q.steps);
      used+=totals(q.steps,vdot,goal).m;
    });
    // easy runs share what is left
    const rest=days.filter(d=>d!==p.longDay&&(!qd.includes(d)||(w===0&&p.km<15)));
    const each=round(clamp((wk*1000-used)/(rest.length||1),2500,Math.max(3000,Math.min(longM*.8,14000))));
    rest.forEach((d,i)=>{
      const strides=i===0&&days.length>=4&&t<0&&w>0;
      add(at(d),w,'easy',strides?'Easy run + strides':'Easy run',strides?'Finish with four quick, relaxed 20 second pickups.':'Recovery and base fitness. Keep it gentle.',
        strides?[{dist:each,zone:'easy'},{repeat:4,steps:[{time:20,zone:'hard',name:'Stride'},{time:60,zone:'easy',name:'Recover'}]}]:[{dist:each,zone:'easy'}]);
    });
  }

  let list=out;
  if(race){
    // clear the way for race day, whichever weekday it falls on
    list=out.flatMap(o=>{
      const d=daysBetween(o.date,race);
      if(d<=1)return [];
      if(d<=6&&o.type==='long'||d<=3&&o.type==='quality'){
        const m=round(Math.min(totals(o.steps,vdot,goal).m*.6,d<=3?5000:8000),2500);
        return [{...o,type:'easy',title:'Easy run',why:'Keep the legs moving and save the rest for race day.',steps:[{dist:m,zone:'easy'}]}];
      }
      return [o];
    });
    list.push({id:`${race}-race`,date:race,week:weeks-1,type:'race',title:GOALS[goal],why:'Start controlled and finish strong. Good luck!',steps:[{dist:RACES[goal],zone:'race'}],done:null,skipped:false});
    if(goal==='marathon'&&longest<27000)notes.push(`Your longest run only reaches ${fmtPlan(longest,p.units)}, which is short for a marathon. A later race or more running days would get you there more safely.`);
    if(goal==='half'&&longest<15000)notes.push(`Your longest run only reaches ${fmtPlan(longest,p.units)}, which is short for a half marathon. A later race or more running days would help.`);
  }
  list.sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0);
  return {goal,start,raceDate:race,first,weeks,workouts:list,notes};
}

/* ---------- GPS tracking ---------- */
export function metres(a,b,c,d){
  const r=Math.PI/180,x=Math.sin((c-a)*r/2),y=Math.sin((d-b)*r/2);
  return 12742000*Math.asin(Math.sqrt(x*x+Math.cos(a*r)*Math.cos(c*r)*y*y));
}
const MAX_SPEED=9,STOP=8000,GAP=20000; // m/s, ms, ms
/**
 * Turns raw fixes into distance and moving time. State is plain data so a run survives the app being closed.
 * pts rows: [ms since start, lat, lon, altitude or null, metres so far, seconds so far, segment, heart rate if known].
 * Imported treadmill runs have null for lat and lon.
 */
export class Tracker{
  constructor(s){Object.assign(this,{start:0,status:'ready',auto:true,pts:[],dist:0,moving:0,seg:0,anchor:null,mark:0,lastFix:0,idle:false,bad:0,gaps:0},s)}
  begin(t){this.start=t;this.mark=t;this.status='running'}
  /** Seconds on the clock. `mark` is the moment the clock was last settled. */
  time(t){return this.moving+(this.status==='running'&&!this.idle?Math.max(0,t-this.mark)/1000:0)}
  settle(t){this.moving=this.time(t);this.mark=t}
  pause(t){if(this.status!=='running')return;this.settle(t);this.status='paused';this.anchor=null}
  resume(t){if(this.status!=='paused')return;this.mark=t;this.status='running';this.idle=false;this.seg++;this.anchor=null;this.lastFix=0}
  fix({t,lat,lon,acc=5,alt=null,hr=null}){
    if(this.status!=='running'||acc>35||t<this.start||t<this.lastFix)return false;
    const prev=this.lastFix;this.lastFix=t;
    const a=this.anchor;
    if(!a)return this.accept(t,lat,lon,alt,0,hr);
    const d=metres(a.lat,a.lon,lat,lon),dt=(t-a.t)/1000,gap=prev&&t-prev>GAP;
    if(d/Math.max(dt,.5)>MAX_SPEED){
      // one wild fix is noise; several in a row mean the earlier position was wrong
      if(++this.bad<5)return false;
      this.seg++;this.anchor=null;return this.accept(t,lat,lon,alt,0,hr);
    }
    this.bad=0;
    if(d<Math.max(4,Math.min(acc*.4,10))){ // standing still, or GPS jitter
      if(this.auto&&!this.idle&&!gap&&t-a.t>STOP){this.idle=true;this.moving=Math.max(this.moving,a.sec);this.mark=t}
      return false;
    }
    if(gap)this.gaps++;
    return this.accept(t,lat,lon,alt,d,hr);
  }
  accept(t,lat,lon,alt,d,hr){
    if(this.idle){this.idle=false;this.mark=t}
    this.settle(t);this.dist+=d;
    this.anchor={t,lat,lon,sec:this.moving};
    this.pts.push([t-this.start,+lat.toFixed(6),+lon.toFixed(6),alt==null?null:+alt.toFixed(1),+this.dist.toFixed(1),+this.moving.toFixed(1),this.seg,...(hr?[hr]:[])]);
    return true;
  }
  /** Seconds per km over roughly the last 30 seconds, or null when stopped. */
  pace(t){
    const p=this.pts;if(this.status!=='running'||this.idle||p.length<2)return null;
    const z=p[p.length-1];if(t-this.start-z[0]>15000)return null;
    let i=p.length-1;while(i>0&&z[5]-p[i-1][5]<=30&&p[i-1][6]===z[6])i--;
    const d=z[4]-p[i][4],s=z[5]-p[i][5];
    return d>15&&s>4?s/d*1000:null;
  }
}

/** Walks through a workout's steps by distance or time. */
export class Stepper{
  constructor(steps,s){this.steps=steps;Object.assign(this,{i:0,d0:0,t0:0},s)}
  get step(){return this.steps[this.i]||null}
  state(){return {i:this.i,d0:this.d0,t0:this.t0}}
  left(dist,time){const s=this.step;return s?(s.dist!=null?{dist:Math.max(0,s.dist-(dist-this.d0))}:{time:Math.max(0,s.time-(time-this.t0))}):null}
  /** Returns how many steps were finished. */
  update(dist,time){
    let n=0;
    for(let s;s=this.step;){
      if(s.dist!=null){if(dist-this.d0<s.dist)break;this.d0+=s.dist;this.t0=time}
      else{if(time-this.t0<s.time)break;this.t0+=s.time;this.d0=dist}
      this.i++;n++;
    }
    return n;
  }
  skip(dist,time){this.i++;this.d0=dist;this.t0=time}
}

/* ---------- reading a finished run ---------- */
export function splits(pts,size){
  const out=[];let next=size,t0=0,beats=[];
  const hr=()=>{const h=beats.length?Math.round(beats.reduce((a,b)=>a+b,0)/beats.length):null;beats=[];return h};
  for(let i=1;i<pts.length;i++){
    const a=pts[i-1],b=pts[i];if(b[7])beats.push(b[7]);
    while(b[4]>=next){
      const f=(next-a[4])/(b[4]-a[4]||1),t=a[5]+f*(b[5]-a[5]);
      out.push({dist:size,time:t-t0,hr:hr()});t0=t;next+=size;
    }
  }
  const z=pts[pts.length-1];
  if(z){const d=z[4]-(next-size);if(d>=50)out.push({dist:d,time:z[5]-t0,part:true,hr:hr()})}
  return out;
}
export const EFFORTS=[['1K',1000],['1 mile',MI],['5K',5000],['10K',10000],['Half marathon',21097.5],['Marathon',42195]];
/** Fastest stretch of the given length by the clock on the wall, so pauses count. */
export function bestEffort(pts,m){
  let best=null,i=0;
  for(let j=1;j<pts.length;j++){
    if(pts[j][4]-pts[i][4]<m)continue;
    while(pts[j][4]-pts[i+1][4]>=m)i++;
    const a=pts[i],b=pts[i+1],f=(pts[j][4]-m-a[4])/(b[4]-a[4]||1),s=(pts[j][0]-(a[0]+f*(b[0]-a[0])))/1000;
    if(best===null||s<best)best=s;
  }
  return best;
}
export const efforts=pts=>Object.fromEntries(EFFORTS.map(([n,m])=>[n,bestEffort(pts,m)]).filter(x=>x[1]));
/** Metres climbed. Phone altitude is noisy: smooth it, then count only rises over 3 m. */
export function climb(pts){
  const alt=pts.map(p=>p[3]).filter(x=>x!=null);if(alt.length<10)return null;
  const s=alt.map((_,i)=>{const w=alt.slice(Math.max(0,i-5),i+6);return w.reduce((a,b)=>a+b,0)/w.length});
  let up=0,low=s[0];
  for(const x of s){if(x<low)low=x;else if(x-low>=3){up+=x-low;low=x}}
  return Math.round(up);
}

/* ---------- GPX ---------- */
export function toGpx(run,pts){
  const e=s=>String(s).replace(/[<>&"]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[c]));
  const segs={};for(const p of pts)if(p[1]!=null)(segs[p[6]]??=[]).push(p);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="second wind" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>${e(run.title)}</name><type>running</type>${Object.values(segs).map(s=>'<trkseg>'+s.map(p=>`<trkpt lat="${p[1]}" lon="${p[2]}">${p[3]==null?'':`<ele>${p[3]}</ele>`}<time>${new Date(run.start+p[0]).toISOString()}</time></trkpt>`).join('')+'</trkseg>').join('')}</trk></gpx>`;
}
/** fixes: [{t,lat,lon,alt}] from a file. Returns a finished tracker, or null if there is no usable run in it. */
export function fromFixes(fixes){
  fixes=fixes.filter(f=>isFinite(f.t)&&isFinite(f.lat)&&isFinite(f.lon)).sort((a,b)=>a.t-b.t);
  if(fixes.length<2)return null;
  const k=new Tracker();k.begin(fixes[0].t);fixes.forEach(f=>k.fix(f));
  if(k.anchor)k.moving=k.anchor.sec;k.status='done';
  return k.dist>100?k:null;
}
