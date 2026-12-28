// The one drawing on the site: a profile showing the nose framework and the facial nerve.
const head = 'M366 44C262 40 190 104 181 196C179 216 171 228 173 243C175 257 187 262 185 276C178 303 146 338 123 363C114 374 121 388 136 391C148 393 161 393 166 401C169 411 157 421 147 432C141 440 149 446 161 449C150 454 146 463 152 472C158 481 167 484 166 493C164 505 153 515 155 533C158 556 180 570 208 573C246 577 284 577 304 603C318 628 312 668 296 720L574 720C540 668 524 610 532 548C540 486 582 420 580 292C578 140 490 48 366 44Z';
const hair = 'M366 44C284 40 222 80 196 138C250 128 300 150 330 196C352 232 366 262 368 300C384 280 420 280 432 306C446 338 430 380 414 398C424 450 470 496 534 520C546 460 598 408 604 292C608 130 496 46 366 44Z';
const nerve = [
  'M402 402C376 398 358 380 346 356C326 312 292 262 246 218M334 332C312 300 300 262 296 224',
  'M360 380C326 350 290 326 246 312M300 332C280 316 262 300 240 290',
  'M366 392C318 392 270 388 206 390M300 391C270 402 244 418 204 428M262 389C244 376 228 368 208 362',
  'M364 396C336 440 296 492 214 522M300 474C268 490 240 494 208 492',
  'M372 400C360 450 350 520 346 600M354 500C366 540 380 580 384 626'];
const lab = (x1,y1,x2,y2,t,a='start',c='') => `<g class="lab ${c}"><path d="M${x1} ${y1}L${x2} ${y2}"/><path class="in" clip-path="url(#KIND)" d="M${x1} ${y1}L${x2} ${y2}"/><circle cx="${x1}" cy="${y1}" r="4"/><text x="${x2+(a==='end'?-8:8)}" y="${y2+6}" text-anchor="${a}">${t}</text></g>`;
const nose = `<g class="nose"><path class="n1" d="M188 274C182 296 168 314 156 328L182 338C192 320 198 296 200 280Z"/><path class="n2" d="M153 332C146 341 139 349 133 355L168 368C175 360 179 350 181 342Z"/><path class="n3" d="M129 360C120 370 124 382 137 384C143 374 156 374 166 384C178 380 176 372 168 372Z"/></g>`;
const inside = `<g class="ent">
<path class="air" d="M140 386C150 372 166 352 182 326C194 306 214 296 244 292C286 288 326 296 346 322C364 346 372 386 376 440C380 494 374 530 368 566L368 724L334 724L334 580C334 560 330 548 318 534C312 526 314 516 324 510C334 498 336 482 334 462C333 446 342 436 338 422C333 406 318 400 300 398L190 398C172 398 168 390 160 384C152 380 146 382 140 386Z"/>
<path class="turb" d="M214 322C246 312 282 314 312 326M200 346C236 338 280 340 318 352M190 372C230 364 276 366 316 378"/>
<path class="air" d="M190 196C200 184 214 188 214 204C214 222 206 240 196 244C186 238 184 212 190 196Z"/>
<path class="tongue" d="M184 452C196 430 238 420 276 424C306 428 322 446 324 470C326 490 318 502 304 508C270 494 214 494 188 478C178 470 178 462 184 452Z"/>
<path class="line" d="M161 449C170 450 178 450 186 446"/>
<ellipse class="gland" cx="358" cy="352" rx="10" ry="22" transform="rotate(-14 358 352)"/><ellipse class="gland" cx="352" cy="456" rx="12" ry="21"/>
<path class="cord" d="M334 584L368 576M334 598L368 604"/>
<path class="tube" d="M396 352C388 362 380 366 370 368"/></g>`;
export function face(kind='home') {
  const v = {home:'0 20 640 700', nerve:'-60 20 700 700', nose:'-40 225 420 260', ent:'-60 20 700 700'}[kind];
  const title = {home:'Profile drawing showing the nasal framework and the branches of the facial nerve', nerve:'Profile drawing with the five main branches of the facial nerve labelled', ent:'Profile drawing of the inside of the head and neck showing the sinuses, nasal passage, adenoids, tonsils, voice box and ear', nose:'Close drawing of the nasal bone, upper lateral cartilage and lower lateral cartilage'}[kind];
  const labels = {
    home: lab(142,346,60,300,'Nose','middle').replace('x="68" y="306"','x="50" y="290"') + lab(230,522,90,610,'Facial nerve','middle').replace('x="98" y="616"','x="90" y="636"'),
    nerve: lab(246,218,110,130,'Temporal','end') + lab(240,290,70,240,'Zygomatic','end') + lab(204,428,60,428,'Buccal','end') + lab(214,522,100,600,'Mandibular','end') + lab(346,600,190,670,'Cervical','end'),
    ent: lab(200,214,90,140,'Sinus','end') + lab(186,350,60,280,'Nose','end') + lab(357,346,334,234,'Adenoids','end','on') + lab(354,462,404,530,'Tonsils','start','on') + lab(356,591,410,610,'Voice box','start','on') + lab(406,302,436,240,'Ear','start','dark-line'),
    nose: lab(178,304,230,262,'Nasal bone') + lab(164,350,236,330,'Upper lateral cartilage') + lab(150,372,236,398,'Lower lateral cartilage')}[kind];
  return `<svg class="face face-${kind}" viewBox="${v}" role="img" aria-label="${title}">
<clipPath id="in-${kind}"><path d="${head}"/></clipPath><path class="skin" d="${head}"/>${kind==='nose'?'':`<path class="hair" d="${hair}"/>
<path class="ear" d="M384 316C392 294 424 296 426 326C428 352 410 362 406 382C400 396 386 388 388 372C390 352 378 338 384 316Z"/><path class="line" d="M396 322C402 312 414 316 414 328C413 342 402 346 401 360"/>`}
${kind==='ent'?inside:`<path class="line" d="M200 296C210 306 226 307 240 300M196 250C212 238 234 238 252 248M161 449C172 450 182 448 190 444"/>`}
${kind==='nose'||kind==='ent'?'':`<g class="nerve">${nerve.map(d=>`<path d="${d}"/>`).join('')}<circle cx="402" cy="402" r="7"/></g>`}
${kind==='ent'?'':nose}${labels.replaceAll("#KIND","#in-"+kind)}</svg>`;
}
