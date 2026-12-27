import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from './core.js';
const near=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol,`${msg||''} ${a} vs ${b}`);

test('fitness matches the published VDOT 50 table',()=>{
  near(C.vdotFromRace(5000,19*60+57),50,.3);
  near(C.predict(50,10000),41*60+21,15);near(C.predict(50,42195),3*3600+10*60+49,60);
  const mid=z=>{const p=C.zonePace(z,50);return (p[0]+p[1])/2};
  near(mid('tempo'),255,3);near(mid('interval'),235,3);
});
test('time parsing and formatting',()=>{
  assert.equal(C.parseTime('25:30'),1530);assert.equal(C.parseTime('1:52:00'),6720);assert.equal(C.parseTime('25'),1500);
  for(const x of ['','abc','25:75','-5'])assert.equal(C.parseTime(x),null);
  assert.equal(C.fmtTime(3725),'1:02:05');assert.equal(C.fmtPace(300,'mi'),'8:03');
});

test('plans are sane across goals, days, volumes and race weekdays',()=>{
  const daySets=[[1,6],[1,3,6],[0,2,4,6],[1,2,3,5,6],[0,1,2,3,4,5,6]],start='2026-12-30';
  for(const goal of ['5k','10k','half','marathon','fit'])for(const days of daySets)for(const km of [0,10,25,50,80])
  for(const vdot of [28,45,60])for(const len of [28,45,71,86,113,160])for(const units of ['km','mi']){
    const raceDate=C.addDays(start,len),p=C.makePlan({goal,start,raceDate,weeks:8,km,days,longDay:6,vdot,units}),tag=JSON.stringify({goal,days,km,vdot,len,units});
    const dates=p.workouts.map(w=>w.date);
    assert.equal(new Set(dates).size,dates.length,'one run a day '+tag);
    assert.ok(dates[0]>=start,tag);
    const vol=Array(p.weeks).fill(0),n=Array(p.weeks).fill(0);
    for(const w of p.workouts){
      const t=C.totals(w.steps,vdot,goal);assert.ok(t.m>0&&isFinite(t.m)&&w.week<p.weeks,tag);
      if(w.type!=='race'){assert.ok(days.includes(C.weekday(w.date)),tag);vol[w.week]+=t.m/1000;n[w.week]++}
      if(w.type==='long')assert.ok(t.m<=34000,tag+t.m);
    }
    if(goal!=='fit'){
      const r=p.workouts.at(-1);assert.equal(r.type,'race',tag);assert.equal(r.date,raceDate);
      assert.ok(!dates.includes(C.addDays(raceDate,-1)),'rest before race '+tag);
      if(p.weeks>5)assert.ok(vol[p.weeks-1]<Math.max(...vol)*.75,'taper '+tag);
    }
    // no hard sessions on neighbouring days
    const hard=p.workouts.filter(w=>w.type==='quality').map(w=>w.date);
    hard.forEach(d=>assert.ok(!hard.includes(C.addDays(d,1)),tag));
    // growth against the biggest earlier full week
    // (very high volume squeezed into few days hits the per-run caps instead)
    let max=0;vol.forEach((v,i)=>{if(n[i]<days.length)return;if(max&&km>=25&&km/days.length<=11)assert.ok(v<=max*1.2+1,`growth ${v} after ${max} ${tag}`);max=Math.max(max,v)});
    // the first full week is close to what the runner does now
    if(km>=25&&days.length>=3&&days.length<7&&p.weeks>5)assert.ok(vol[1]<km*1.35+2,`week 2 ${vol[1]} ${tag}`);
  }
});
test('first 5K plan: three spaced runs a week, starting on or after the start day',()=>{
  for(let s=0;s<7;s++){
    const start=C.addDays('2026-12-28',s),p=C.makePlan({goal:'first5k',start,days:[0,1,2,4],km:0,units:'km'});
    assert.ok(p.workouts[0].date>=start&&C.daysBetween(start,p.workouts[0].date)<7);
    assert.equal(p.workouts.at(-1).title,'Your first 5K');
    assert.deepEqual([...new Set(p.workouts.map(w=>C.weekday(w.date)))].sort(),[0,2,4]);
  }
});

const LAT=-33.87,LON=151.2,north=m=>LAT+m/111195;
// steady 3 m/s with noise
function jog(k,t,from,secs,{v=3,noise=2,acc=6}={}){
  let s=1;const rnd=()=>(s=(s*16807)%2147483647)/2147483647-.5;
  for(let i=0;i<=secs;i++)k.fix({t:t+i*1000,lat:north(from+v*i+rnd()*noise),lon:LON+rnd()*noise/92000,acc,alt:20});
}
test('tracks distance through jitter and pauses the clock when stopped',()=>{
  const k=new C.Tracker();k.begin(0);
  jog(k,0,0,600);near(k.dist,1800,40,'distance');near(k.time(600e3),600,3);
  jog(k,601e3,1800,120,{v:0});
  assert.ok(k.idle);near(k.dist,1800,45,'standing still adds nothing');near(k.time(721e3),600,8,'clock stopped');
  jog(k,722e3,1800,300);near(k.dist,2700,60);near(k.time(1022e3),900,15);
  near(k.pace(1022e3),333,25);
  const sp=C.splits(k.pts,1000);assert.equal(sp.length,3);near(sp[0].time,333,10);
  near(C.bestEffort(k.pts,1000),333,12);
});
test('ignores wild fixes, poor accuracy and movement while paused',()=>{
  const k=new C.Tracker();k.begin(0);jog(k,0,0,100);const d=k.dist;
  k.fix({t:101e3,lat:north(5000),lon:LON,acc:5});k.fix({t:102e3,lat:north(330),lon:LON,acc:80});assert.equal(k.dist,d);
  k.pause(103e3);k.fix({t:110e3,lat:north(600),lon:LON,acc:5});assert.equal(k.dist,d);const s=k.time(200e3);near(s,103,1);
  k.resume(200e3);jog(k,200e3,600,100);near(k.dist,d+300,15);near(k.time(300e3),s+100,1);
});
test('a gap in the signal is bridged and the run survives being saved',()=>{
  let k=new C.Tracker();k.begin(0);jog(k,0,0,60);
  k=new C.Tracker(JSON.parse(JSON.stringify(k)));
  jog(k,240e3,720,60);near(k.dist,900,20);near(k.time(300e3),300,2);assert.equal(k.gaps,1);
});
test('stepper moves by distance and time',()=>{
  const steps=C.flatten([{time:60,zone:'easy'},{repeat:2,steps:[{dist:400,zone:'interval'},{time:30,zone:'easy'}]}]),s=new C.Stepper(steps);
  assert.equal(steps.length,5);assert.equal(s.update(100,59),0);assert.equal(s.update(180,60),1);
  assert.equal(s.update(579,150),0);assert.equal(s.update(581,151),1);near(s.left(600,161).time,20,.01);
  s.skip(600,161);assert.equal(s.update(1000,260),1);assert.equal(s.update(1100,290),1);assert.equal(s.step,null);
});
test('GPX has every segment and escapes the title',()=>{
  const g=C.toGpx({title:'A & B <c>',start:0},[[0,1,2,3,0,0,0],[1000,1,2,null,5,1,1]]);
  assert.match(g,/A &amp; B &lt;c&gt;/);assert.equal(g.match(/<trkseg>/g).length,2);assert.match(g,/1970-01-01T00:00:01.000Z/);
});
