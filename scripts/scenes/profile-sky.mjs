import { ORRERY, ORRERY_LAYOUT, SUN_AREA_MULTIPLIER, orbitalRadius } from '../../site/lib/orbital-map.mjs';
import { hash32, mulberry32 } from '../../site/lib/rng.mjs';
import { num, esc, svgDoc, PAL, cardDefs, card, label } from './common.mjs';

const COLORS = ['#ffc857','#46e0ff','#4ff0b4','#a287ff','#ff5f9e','#ff9f45','#8fb8ff','#a1e371'];
export const orbitDisk = (lines,max) => Number.isSafeInteger(lines) && lines>0 && max>0 ? ORRERY.sunRadius*Math.sqrt(lines/max) : 0;
export function renderProfileSky({planets,winner,linesByRepo}) {
  const {width:w,height:h,cx,cy,tilt}=ORRERY;
  const metric=(name)=>Object.hasOwn(linesByRepo ?? {},name) ? linesByRepo[name] : null;
  const max=Math.max(winner?.lines??0,...planets.map(p=>metric(p.name)??0));
  const bg=mulberry32(1977);
  const stars=Array.from({length:120},()=>`<circle cx="${num(20+bg()*790)}" cy="${num(18+bg()*314)}" r="${num(.45+bg()*1.1)}" fill="#bdceff" opacity="${num(.13+bg()*.45,2)}"/>`).join('');
  const css='.still{display:none}.repo{paint-order:stroke;stroke:#080d19;stroke-width:3px;stroke-linejoin:round}@media(prefers-reduced-motion:reduce){.moving{display:none}.still{display:inline}}';
  const defs=cardDefs('sky')+'<radialGradient id="sunGlow"><stop offset="0" stop-color="#ffeb9c" stop-opacity=".65"/><stop offset="1" stop-color="#ffc857" stop-opacity="0"/></radialGradient><radialGradient id="sunBody" cx="34%" cy="28%"><stop offset="0" stop-color="#fff6cb"/><stop offset="1" stop-color="#e99b35"/></radialGradient>';
  const rings=[]; const worlds=[];
  planets.forEach((repo,i)=>{
    const [rx,ry]=orbitalRadius(i,planets.length,ORRERY_LAYOUT);
    const color=COLORS[i % COLORS.length];
    const period=10+i*3.3, phase=(hash32(repo.name)%1000)/1000;
    const n=metric(repo.name), r=orbitDisk(n,max);
    const x=num(rx*Math.cos(phase*2*Math.PI)), y=num(ry*Math.sin(phase*2*Math.PI));
    const orbit=`M${rx} 0A${rx} ${num(ry)} 0 1 1 ${-rx} 0A${rx} ${num(ry)} 0 1 1 ${rx} 0Z`;
    rings.push(`<ellipse rx="${rx}" ry="${num(ry)}" fill="none" stroke="${color}" stroke-opacity=".26"/>`);
    const sphere=r ? `<circle r="${num(r,3)}" fill="${color}" class="line-disc"/><circle cx="${num(-r*.27)}" cy="${num(-r*.3)}" r="${num(r*.38)}" fill="#fff" opacity=".36"/>` : '<circle r="2" stroke="#b7c7de" fill="none"/>';
    const name=repo.name.length>23?repo.name.slice(0,22)+'…':repo.name;
    const text=label(0,-Math.max(7,r+6),name,{size:planets.length>10 ? 9.6 : 11,fill:PAL.ink,anchor:'middle',weight:700,cls:'repo',spacing:0});
    const body=`<title>${esc(repo.name)}</title><g transform="rotate(${-tilt})">${sphere}${text}</g>`;
    worlds.push(`<g class="moving"><animateMotion path="${orbit}" dur="${num(period)}s" begin="-${num(period*phase,2)}s" repeatCount="indefinite"/>${body}</g><g class="still" transform="translate(${x} ${y})">${body}</g>`);
  });
  const sunR=Math.sqrt(SUN_AREA_MULTIPLIER)*orbitDisk(winner?.lines,max);
  const sun=winner ? `<g><title>Sun: ${esc(winner.name)}</title><circle class="moving" r="${num(sunR*1.9)}" fill="url(#sunGlow)"><animate attributeName="r" values="${num(sunR*1.65)};${num(sunR*2.25)};${num(sunR*1.65)}" dur="5s" repeatCount="indefinite"/></circle><circle class="still" r="${num(sunR*1.9)}" fill="url(#sunGlow)"/><circle r="${num(sunR,3)}" fill="url(#sunBody)" class="line-disc"/>${label(0,sunR+20,winner.name,{size:13,fill:PAL.gold,anchor:'middle',weight:700,cls:'repo',spacing:0})}</g>` : '';
  const end=label(803,29,`${planets.length} PLANETS`,{size:11,fill:PAL.dim,anchor:'end'});
  return svgDoc({w,h,title:'Full-width animated Repo Orrery',desc:`${planets.length} active public repositories orbit the repository with the most lines changed. Sun area is four times the same repository as a planet.`,defs,css,body:card('sky',0,0,w,h,18)+stars+label(27,29,'REPO ORRERY',{size:13,fill:PAL.gold,weight:700})+end+`<g transform="translate(${cx} ${cy})"><g transform="rotate(${tilt})">${rings.join('')}${worlds.join('')}</g>${sun}</g>`});
}

