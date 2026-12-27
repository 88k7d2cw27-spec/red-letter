import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from './core.js';
import * as F from './fit.js';
const plan=C.makePlan({goal:'half',start:'2026-12-28',raceDate:'2027-03-21',km:30,days:[1,3,5,6],longDay:6,vdot:42,units:'km'});
test('workout files hold the steps, repeats and pace targets',()=>{
  const w=plan.workouts.find(w=>/× 1000/.test(w.title)),m=F.readFit(F.workoutFit(w,42,'half')),steps=m.filter(x=>x.num===27).map(x=>x.f);
  assert.equal(m[0].f[0],5);assert.equal(m[1].f[6],steps.length);assert.equal(steps.length,5);
  assert.equal(steps[0][2],600000);assert.equal(steps[1][1],1);assert.equal(steps[1][2],100000);
  const p=C.zonePace('interval',42);assert.ok(Math.abs(1e6/steps[1][5]-p[1])<.5&&Math.abs(1e6/steps[1][6]-p[0])<.5);
  assert.deepEqual([steps[3][1],steps[3][2],steps[3][4]],[6,1,w.steps[1].repeat]);
  assert.equal(steps[0][3],2,'easy steps are untargeted');
});
test('zip round trip, and only run files come back',async()=>{
  const a=F.workoutFit(plan.workouts[0],42,'half'),z=F.zip([['a.fit',a],['readme.txt',new Uint8Array(3)]]),out=await F.unzip(z.buffer);
  assert.deepEqual(out.map(x=>x[0]),['a.fit']);assert.deepEqual([...out[0][1]],[...a]);
});
test('other files are refused',async()=>{
  assert.throws(()=>F.readFit(new Uint8Array(40).buffer));await assert.rejects(F.unzip(new Uint8Array(40).buffer));
  assert.equal(F.runFromFit(F.workoutFit(plan.workouts[0],42,'half').buffer),null);
});
