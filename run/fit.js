/* Garmin FIT files: read recorded activities, write workouts. Also just enough zip to bundle and open them. No DOM. */
import * as C from './core.js';
const EPOCH=631065600; // FIT time starts at 1989-12-31 UTC
const SEMI=180/2**31;

function crc16(b){
  const T=[0x0000,0xCC01,0xD801,0x1400,0xF001,0x3C00,0x2800,0xE401,0xA001,0x6C00,0x7800,0xB401,0x5000,0x9C01,0x8801,0x4400];let c=0;
  for(const x of b){let t=T[c&15];c=(c>>4)&0xFFF^t^T[x&15];t=T[c&15];c=(c>>4)&0xFFF^t^T[x>>4]}
  return c;
}

/* ---------- reading ---------- */
const SIZE={0:1,1:1,2:1,3:2,4:2,5:4,6:4,7:1,8:4,9:8,10:1,11:2,12:4,13:1,14:8,15:8,16:8};
const INVALID={0:255,1:127,2:255,3:32767,4:65535,5:2147483647,6:4294967295,10:0,11:0,12:0,13:255};
/** Every message as {num, f:{fieldNumber:value}}. Strings, arrays and 64-bit fields are skipped: nothing here needs them. */
export function readFit(buf){
  const u=new Uint8Array(buf),d=new DataView(u.buffer,u.byteOffset,u.byteLength),out=[],defs={};
  if(u.length<14||String.fromCharCode(...u.slice(8,12))!=='.FIT')throw new Error('not a FIT file');
  let p=u[0],stamp=0;const end=Math.min(u.length,p+d.getUint32(4,true));
  while(p<end){
    const h=u[p++];let local=h&15;
    if(!(h&0x80)&&h&0x40){ // definition
      const le=!u[p+1],num=d.getUint16(p+2,le),n=u[p+4],fields=[];p+=5;
      for(let i=0;i<n;i++,p+=3)fields.push([u[p],u[p+1],u[p+2]&31]);
      let skip=0;if(h&0x20){const k=u[p++];for(let i=0;i<k;i++,p+=3)skip+=u[p+1]}
      defs[local]={le,num,fields,skip};continue;
    }
    if(h&0x80){local=h>>5&3;const o=h&31;stamp+=(o-(stamp&31))&31}
    const def=defs[local];if(!def)throw new Error('damaged FIT file');
    const f={};
    for(const [id,size,type] of def.fields){
      if(p+size>u.length)return out; // cut short: keep what was read
      if(SIZE[type]===size&&type!==7&&size<8){
        const v=[0,2,10,13].includes(type)?u[p]:type===1?d.getInt8(p):type===3?d.getInt16(p,def.le):type===5?d.getInt32(p,def.le):type===8?d.getFloat32(p,def.le):size===2?d.getUint16(p,def.le):d.getUint32(p,def.le);
        if(v!==INVALID[type])f[id]=v;
      }
      p+=size;
    }
    p+=def.skip;
    if(f[253]!=null)stamp=f[253];else if(h&0x80)f[253]=stamp;
    out.push({num:def.num,f});
  }
  return out;
}
/** A recorded run as {start,m,s,elapsed,indoor,hr,maxHr,climb,pts}, or null when the file is some other sport or not an activity. */
export function runFromFit(buf){
  const msgs=readFit(buf),of=n=>msgs.filter(x=>x.num===n).map(x=>x.f);
  const runs=of(18).filter(s=>s[5]===1);if(!runs.length)return null;
  const a=runs[0],z=runs[runs.length-1],sum=(k,s)=>runs.reduce((t,r)=>t+(r[k]||0),0)/s;
  const from=a[2]??a[253],to=(z[2]??z[253])+(z[7]||0)/1000,start=(from+EPOCH)*1000;
  // pauses come from the timer's stop and start events
  const pauses=[];let off=null;
  for(const e of of(21)){if(e[0]!==0||e[253]==null)continue;if([1,4,8,9].includes(e[1]))off??=e[253];else if(e[1]===0&&off!=null){if(e[253]>off)pauses.push([off,e[253]]);off=null}}
  const pts=[];let dist=0,base=null;
  for(const r of of(20)){
    const t=r[253];if(t==null||t<from||t>to+5)continue;
    if(r[5]!=null){base??=Math.min(r[5]/100,runs.length>1||a!==of(18)[0]?r[5]/100:0);dist=Math.max(dist,r[5]/100-base)}
    let paused=0,seg=0;for(const [x,y] of pauses){if(t<=x)break;paused+=Math.min(t,y)-x;if(t>=y)seg++}
    const alt=r[78]??r[2],gps=r[0]!=null&&r[1]!=null;
    pts.push([(t-from)*1000,gps?+(r[0]*SEMI).toFixed(6):null,gps?+(r[1]*SEMI).toFixed(6):null,alt==null?null:+(alt/5-500).toFixed(1),+dist.toFixed(1),t-from-paused,seg,r[3]??null]);
  }
  const m=sum(9,100)||dist,s=sum(8,1000)||(pts.length?pts[pts.length-1][5]:0);
  if(!(m>0&&s>0))return null;
  const beats=pts.map(p=>p[7]).filter(Boolean);
  return {start,m,s,elapsed:sum(7,1000)||s,indoor:!pts.some(p=>p[1]!=null),
    hr:(runs.length===1&&a[16])||(beats.length?Math.round(beats.reduce((x,y)=>x+y,0)/beats.length):null),
    maxHr:Math.max(0,...runs.map(r=>r[17]||0))||(beats.length?beats.reduce((x,y)=>Math.max(x,y)):null),
    climb:runs.some(r=>r[22]!=null)?sum(22,1):C.climb(pts),pts:pts.length>1?pts:null};
}

/* ---------- writing a workout for the watch ---------- */
class Writer{
  constructor(){this.b=[]}
  num(v,size){for(let i=0;i<size;i++){this.b.push(v%256);v=Math.floor(v/256)}}
  text(s,size){const x=new TextEncoder().encode(s).slice(0,size-1);for(let i=0;i<size;i++)this.b.push(x[i]||0)}
  /** fields: [number, base type, size, value]. Each message gets its own definition, which keeps this simple. */
  message(num,fields){
    this.b.push(0x40,0,0);this.num(num,2);this.b.push(fields.length);
    for(const [id,type,size] of fields)this.b.push(id,size,type);
    this.b.push(0);
    for(const [,type,size,v] of fields)type===7?this.text(v,size):this.num(v,size);
  }
  file(){
    const n=this.b.length,h=[14,0x20,...[21158&255,21158>>8],n&255,n>>8&255,n>>16&255,n>>>24,46,70,73,84],c=crc16(h),all=[...h,c&255,c>>8,...this.b],z=crc16(all);
    return new Uint8Array([...all,z&255,z>>8]);
  }
}
const ENUM=0,U16=0x84,U32=0x86,U32Z=0x8C,STR=7;
const ascii=s=>s.replace(/×/g,'x').replace(/[^\x20-\x7e]/g,'');
/** Only the harder steps carry a pace range, so the watch doesn't nag through easy running. */
export function workoutFit(w,vdot,goal,now=Date.now()){
  const rows=[];
  const step=s=>{
    const p=C.ZONES[s.zone].level>=3&&C.zonePace(s.zone,vdot,goal),name=s.name||C.ZONES[s.zone].name;
    rows.push({name,type:s.time!=null?0:1,value:Math.round(s.time!=null?s.time*1000:s.dist*100),
      target:p?0:2,low:p?Math.round(1e6/p[1]):0,high:p?Math.round(1e6/p[0]):0,
      intensity:/^Warm/.test(name)?2:/^Cool/.test(name)?3:/^(Recover|Jog)/.test(name)||s.zone==='walk'?4:C.ZONES[s.zone].level>=3?5:0});
  };
  for(const s of w.steps){
    if(!s.repeat){step(s);continue}
    const first=rows.length;s.steps.forEach(step);
    rows.push({name:'',type:6,value:first,target:2,count:s.repeat,low:0,high:0,intensity:0});
  }
  let serial=7;for(const c of w.id+w.title)serial=(serial*31+c.charCodeAt(0))%4294967291;
  const f=new Writer(),title=ascii(`${w.date.slice(5)} ${w.title}`);
  f.message(0,[[0,ENUM,1,5],[1,U16,2,255],[2,U16,2,1],[3,U32Z,4,serial||1],[4,U32,4,Math.floor(now/1000)-EPOCH]]);
  f.message(26,[[8,STR,32,title],[4,ENUM,1,1],[5,U32Z,4,32],[6,U16,2,rows.length]]);
  rows.forEach((r,i)=>f.message(27,[[254,U16,2,i],...(r.name?[[0,STR,20,ascii(r.name)]]:[]),[1,ENUM,1,r.type],[2,U32,4,r.value],[3,ENUM,1,r.target],[4,U32,4,r.count||0],[5,U32,4,r.low],[6,U32,4,r.high],[7,ENUM,1,r.intensity]]));
  return f.file();
}
export const fitName=w=>`${w.date}-${ascii(w.title).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')}.fit`;

/* ---------- zip ---------- */
function crc32(b){let c=~0;for(const x of b){c^=x;for(let k=0;k<8;k++)c=c>>>1^(c&1?0xEDB88320:0)}return ~c>>>0}
/** files: [[name, bytes]], stored without compression. */
export function zip(files,now=new Date()){
  const w=new Writer(),dir=new Writer(),time=now.getHours()<<11|now.getMinutes()<<5|now.getSeconds()>>1,date=(now.getFullYear()-1980)<<9|now.getMonth()+1<<5|now.getDate();
  for(const [name,data] of files){
    const n=[...new TextEncoder().encode(name)],at=w.b.length,head=x=>{x.num(20,2);x.num(0,2);x.num(0,2);x.num(time,2);x.num(date,2);x.num(crc32(data),4);x.num(data.length,4);x.num(data.length,4);x.num(n.length,2);x.num(0,2)};
    w.num(0x04034b50,4);head(w);w.b.push(...n);for(const b of data)w.b.push(b);
    dir.num(0x02014b50,4);dir.num(20,2);head(dir);dir.num(0,2);dir.num(0,2);dir.num(0,2);dir.num(0,4);dir.num(at,4);dir.b.push(...n);
  }
  const at=w.b.length,size=dir.b.length;for(const b of dir.b)w.b.push(b);
  w.num(0x06054b50,4);w.num(0,4);w.num(files.length,2);w.num(files.length,2);w.num(size,4);w.num(at,4);w.num(0,2);
  return new Uint8Array(w.b);
}
/** [[name, bytes]] from a zip, as Garmin Connect's "Export File" gives. */
export async function unzip(buf){
  const u=new Uint8Array(buf),d=new DataView(u.buffer,u.byteOffset,u.byteLength),out=[];
  let e=u.length-22;while(e>=0&&d.getUint32(e,true)!==0x06054b50)e--;
  if(e<0)throw new Error('not a zip file');
  for(let i=0,p=d.getUint32(e+16,true);i<d.getUint16(e+10,true);i++){
    if(d.getUint32(p,true)!==0x02014b50)throw new Error('damaged zip file');
    const how=d.getUint16(p+10,true),size=d.getUint32(p+20,true),full=d.getUint32(p+24,true),nl=d.getUint16(p+28,true),at=d.getUint32(p+42,true),name=new TextDecoder().decode(u.subarray(p+46,p+46+nl));
    const s=at+30+d.getUint16(at+26,true)+d.getUint16(at+28,true),raw=u.slice(s,s+size);
    p+=46+nl+d.getUint16(p+30,true)+d.getUint16(p+32,true);
    if(!/\.(fit|gpx)$/i.test(name)||full>5e7)continue; // nothing else is wanted, and no run is over 50 MB
    out.push([name,how===0?raw:new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())]);
  }
  return out;
}
