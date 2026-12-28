/* Small pieces of markup shared by the screens. */
import * as C from './core.js';
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
export const stepName=s=>s.name||C.ZONES[s.zone].name;
export function stepLen(s,u){
  if(s.time!=null)return s.time<=90&&s.time!==60?`${s.time} sec`:s.time%60?C.fmtTime(s.time):`${s.time/60} min`;
  return s.zone==='interval'||s.dist<1000&&u==='km'?`${Math.round(s.dist)} m`:`${+(s.dist/C.unit(u)).toFixed(1)} ${u}`;
}
export const paceRange=(zone,vdot,goal,u)=>{const p=C.zonePace(zone,vdot,goal);return p?`${C.fmtPace(p[0],u)}–${C.fmtPace(p[1],u)} /${u}`:C.ZONES[zone].feel};
/** A workout drawn as blocks: width is time, height is effort. */
export function profile(steps,vdot,goal,{small,at}={}){
  const f=C.flatten(steps),T=f.map(s=>C.stepTime(s,vdot,goal)),sum=T.reduce((a,b)=>a+b,0),gap=Math.min(small?14:4,250/f.length);let x=0;
  return `<svg class="profile ${small?'sm':f.length<2?'flat':''}" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">${f.map((s,i)=>{
    const w=T[i]/sum*1000,h=C.ZONES[s.zone].level*20,r=`<rect class="${C.ZONES[s.zone].level>=3?'hot':''} ${i<at?'past':i===at?'now':''}" x="${x.toFixed(1)}" y="${100-h}" width="${Math.max(2,w-gap).toFixed(1)}" height="${h}"/>`;x+=w;return r}).join('')}</svg>`;
}
/** The route as a line, over OpenStreetMap tiles when the person has turned them on. */
export function routeMap(pts,tiles){
  pts=pts?.filter(p=>p[1]!=null);if(!pts||pts.length<2)return '';
  const W=Math.min(innerWidth,620)-36,H=260,rad=Math.PI/180;
  const P=pts.map(p=>[(p[2]+180)/360,(1-Math.asinh(Math.tan(p[1]*rad))/Math.PI)/2,p[6]]);
  const xs=P.map(p=>p[0]),ys=P.map(p=>p[1]),lo=a=>a.reduce((m,x)=>Math.min(m,x)),hi=a=>a.reduce((m,x)=>Math.max(m,x));
  const x0=lo(xs),x1=hi(xs),y0=lo(ys),y1=hi(ys);
  let z=Math.log2(Math.min((W-48)/(256*Math.max(x1-x0,1e-7)),(H-48)/(256*Math.max(y1-y0,1e-7))));z=Math.min(17,tiles?Math.floor(z):z);
  const k=256*2**z,ox=(x0+x1)/2*k-W/2,oy=(y0+y1)/2*k-H/2,at=p=>`${(p[0]*k-ox).toFixed(1)},${(p[1]*k-oy).toFixed(1)}`;
  const segs={};for(const p of P)(segs[p[2]]??=[]).push(at(p));
  const lines=Object.values(segs).map(s=>s.join(' ')),draw=(c,w)=>lines.map(l=>`<polyline points="${l}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
  let img='';
  if(tiles)for(let x=Math.floor(ox/256);x*256<ox+W;x++)for(let y=Math.floor(oy/256);y*256<oy+H;y++)
    if(x>=0&&y>=0&&x<2**z&&y<2**z)img+=`<img alt="" src="https://tile.openstreetmap.org/${z}/${x}/${y}.png" style="left:${(x*256-ox).toFixed(1)}px;top:${(y*256-oy).toFixed(1)}px">`;
  const dot=(p,f)=>{const [x,y]=at(p).split(',');return `<circle cx="${x}" cy="${y}" r="6" fill="${f}" stroke="${tiles?'#ff6574':'var(--accent)'}" stroke-width="3"/>`};
  return `<div class="map" role="img" aria-label="Route of this run">${img}<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">${tiles?draw('#222526',8):''}${draw(tiles?'#ff6574':'var(--accent)',4)}${dot(P[0],'#fff')}${dot(P[P.length-1],tiles?'#ff6574':'var(--accent)')}</svg>${tiles?'<small>© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors</small>':''}</div>`;
}
