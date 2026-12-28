// node build.mjs  ->  dist/ (the website) and dist-preview/preview.html (all pages in one file)
import {existsSync, readFileSync as r, writeFileSync as w, mkdirSync, copyFileSync} from 'node:fs';
import {face} from './face.mjs';
process.chdir(import.meta.dirname);
const d = JSON.parse(r('details.json','utf8'));
const esc = s => s.replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const ask = {ahpra:'Ahpra number to add', registration:'Registration type and specialty to add', qualifications:'Qualifications to add', hospitals:'Hospitals to add', training:'Training to add', phone:'Phone to add', address:'Address to add', hours:'Hours to add'};
const val = k => {
  if (!d[k]) return `<span class="todo">${ask[k]}</span>`;
  const v = esc(d[k]);
  return k==='phone' ? `<a href="tel:${v.replace(/[^+\d]/g,'')}">${v}</a>` : v;
};
const fill = (s,id) => s.replace(/{{face:(\w+)}}/g,(_,k)=>face(k).replaceAll(`in-${k}`,`in-${k}-${id}`)) // unique per page, as the preview holds every page
  .replace(/{{(\w+)}}/g,(m,k)=>['photo','theatre'].includes(k)?m:val(k));
const menu = [['index','Home'],['about','About'],['rhinoplasty','Rhinoplasty'],['facial-nerve','Facial nerve'],['ent','General ENT'],['patients','For patients'],['contact','Contact']];
const pages = menu.map(m=>m[0]).map(id => {
  const s = r(`pages/${id}.html`,'utf8');
  return {id, title:s.match(/title: (.*?)-->/)[1], desc:s.match(/desc: (.*?)-->/)[1], body:fill(s.replace(/<!--.*?-->\n/g,''),id)};
});
const fonts = '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700&family=Marcellus&display=swap" rel="stylesheet">';
const header = cur => `<a class="skip" href="#main">Skip to content</a><header class="site"><div class="wrap"><a class="logo" href="index.html">${val('name')}</a><button class="menu" id="menu" aria-expanded="false" aria-controls="nav">Menu</button><nav id="nav" aria-label="Main">${menu.map(([i,t])=>`<a href="${i}.html"${i===cur?' aria-current="page"':''}>${t}</a>`).join('')}</nav></div></header>`;
const footer = `<footer><div class="wrap"><p><strong>${val('name')}</strong> &nbsp; Ahpra registration: ${val('ahpra')} &nbsp; ${val('registration')}</p><p>All surgery carries risks, and results vary from person to person. <a href="rhinoplasty.html#risks">Read about the risks of rhinoplasty</a>. Before going ahead, consider seeking a second opinion from an appropriately qualified health practitioner. This website gives general information and does not replace a consultation.</p></div></footer>`;
const js = `document.documentElement.classList.add('js');const m=document.getElementById('menu'),n=document.getElementById('nav');m.onclick=()=>m.setAttribute('aria-expanded',n.classList.toggle('open'));`;
const missing = Object.keys(ask).filter(k=>!d[k]); if (d.name.includes('Surname')) missing.unshift('name');
mkdirSync('dist',{recursive:true});
// photo/ is not in git. The preview always shows it; the website only once details.json has "photoApproved": true.
const shots = {
  photo: {file:'lia.jpg', w:960, h:1200, alt:`Portrait of ${val('name')}`, cap:`${val('name')}, ear, nose and throat surgeon`},
  theatre: {file:'theatre.jpg', w:1215, h:960, alt:'Lia and Dr Tuan Pham in scrubs in an operating theatre', cap:'Lia with Dr Tuan Pham'}};
const place = (html, src) => html.replace(/{{(photo|theatre)}}/g, (_,k) => {
  const x = shots[k]; if (!existsSync('photo/'+x.file)) return '';
  const u = src(x.file); if (!u) return '';
  const i = `<img class="${k}" src="${u}" width="${x.w}" height="${x.h}" alt="${x.alt}">`;
  return x.cap ? `<figure>${i}<figcaption>${x.cap}</figcaption></figure>` : i;
});
const live = f => d.photoApproved === true && (copyFileSync('photo/'+f,'dist/'+f), f);
const inline = f => 'data:image/jpeg;base64,'+r('photo/'+f,'base64');
copyFileSync('style.css','dist/style.css');
for (const p of pages) w(`dist/${p.id}.html`, `<!DOCTYPE html>
<html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(p.title)} | ${esc(d.name)}</title><meta name="description" content="${esc(p.desc)}">
${missing.length||!d.url?'<meta name="robots" content="noindex">':''}${d.url?`<link rel="canonical" href="${esc(d.url)}/${p.id==='index'?'':p.id+'.html'}">`:''}
${fonts}<link rel="stylesheet" href="style.css"></head><body>
${header(p.id)}<main id="main">${place(p.body,live)}</main>${footer}<script>${js}</script></body></html>`);
// Preview: every page in one document, switched by the address hash.
const link = s => s.replace(/href="([\w-]+)\.html(?:#([\w-]+))?"/g,(_,i,h)=>`href="#${h||i}"`);
w('dist-preview/preview.html', `<!DOCTYPE html>
<html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Lia ENT website draft</title><meta name="claude:search" content="Draft website for an ear, nose and throat surgeon, with pages on rhinoplasty, facial nerve reanimation, general ENT, patient information and contact. Butter cream, deep purple and soft lilac, with an anatomical profile drawing. Details still to add are shown as dark tags.">
${fonts}<style>${r('style.css','utf8')}[hidden]{display:none}</style></head><body>
${link(header(''))}<main id="main">${pages.map(p=>`<div data-page="${p.id}"${p.id==='index'?'':' hidden'}>${place(link(p.body),inline)}</div>`).join('')}</main>${link(footer)}
<script>{${js}
const P=[...document.querySelectorAll('[data-page]')];
const show=()=>{const h=location.hash.slice(1),t=h&&document.getElementById(h);if(h==='main')return;const pg=t&&t.closest('[data-page]')||P.find(p=>p.dataset.page===h)||P[0];P.forEach(p=>p.hidden=p!==pg);n.querySelectorAll('a').forEach(a=>a.hash==='#'+pg.dataset.page?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));n.classList.remove('open');m.setAttribute('aria-expanded',false);t?t.scrollIntoView():scrollTo(0,0)};
addEventListener('hashchange',show);if(location.hash)show();}</script></body></html>`);
console.log('Built', pages.length, 'pages.', missing.length?'Still to add in details.json: '+missing.join(', '):'All details filled in.');
