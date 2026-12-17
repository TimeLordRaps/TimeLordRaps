export const ORRERY = { width:830, height:350, cx:415, cy:174, tilt:-11, sunRadius:23 };
export const PLANET_LIMIT = 16;
export const ORRERY_LAYOUT = 2;
export const SUN_AREA_MULTIPLIER = 4;
export const sunDiskRadius = (layout=1) => ORRERY.sunRadius * (layout===ORRERY_LAYOUT ? Math.sqrt(SUN_AREA_MULTIPLIER) : 1);
export function orbitalRadius(i,count=8,layout=1) {
  if (layout!==ORRERY_LAYOUT) return [63+39*i,24+10.6*i];
  const span=Math.max(1,count-1);
  const f=i/span;
  return [86+250*f, 58+45*f];
}

// The current public GitHub profile layout. ismap reports CSS pixels, not the asset's viewBox.
export function profileImageWidth(viewport, contentViewport=viewport) {
  if (viewport<320 || contentViewport<300 || Math.abs(viewport-contentViewport)>30) return null;
  const chrome = viewport<768 ? 82 : viewport<1012 ? 370 : 434;
  return Math.min(ORRERY.width, contentViewport-chrome);
}

export function hitBody(x,y,count,layout=1) {
  const {cx,cy,tilt}=ORRERY;
  const dx=x-cx,dy=y-cy,t=-tilt*Math.PI/180;
  const radius=Math.hypot(dx,dy);
  if(radius<=sunDiskRadius(layout)+4) return 'sun';
  if(!count) return null;
  const px=dx*Math.cos(t)-dy*Math.sin(t),py=dx*Math.sin(t)+dy*Math.cos(t);
  const intersections=Array.from({length:count},(_,i)=>{
    const [a,b]=orbitalRadius(i,count,layout);
    return radius/Math.hypot(px/a,py/b);
  });
  if(Math.abs(radius-intersections[0])>10 && radius<intersections[0]) return null;
  if(radius>intersections.at(-1)+12) return null;
  let best=0;
  for(let i=1;i<count;i++) if(Math.abs(radius-intersections[i])<Math.abs(radius-intersections[best])) best=i;
  return best;
}

export function mapProfileClick(x,y,viewport,contentViewport,count,layout=1) {
  if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0) return null;
  const guessed=profileImageWidth(viewport,contentViewport);
  if(!guessed || x>=guessed+2 || y>=guessed*ORRERY.height/ORRERY.width+2) return null;
  // Do not guess a repo if rounding or a small layout difference straddles two layers.
  const candidates=new Set();
  for(const width of [guessed-2,guessed,Math.min(ORRERY.width,guessed+2)]) {
    const scale=ORRERY.width/width;
    for(const sx of [x,x+1]) for(const sy of [y,y+1]) candidates.add(hitBody(sx*scale,sy*scale,count,layout));
  }
  return candidates.size===1 ? candidates.values().next().value : null;
}

