import { loadOrbitalWork } from './data.js';
import { CONFIG } from './config.js';
import { mapProfileClick, ORRERY_LAYOUT, PLANET_LIMIT } from '../lib/orbital-map.mjs';
const fallback = new URL('./#inst-orrery', location.href);
const map = /^#([0-9a-f]{12})\?(\d{1,4}),(\d{1,4})$/.exec(location.hash);
const repoName=(s)=>typeof s==='string' && /^[\w.-]+$/.test(s) && s!=='.' && s!=='..';
async function go() {
  if(!map) return location.replace(fallback);
  try {
    const d=await loadOrbitalWork(3000,map[1]);
    if(d?.artworkVersion!==map[1] || ![undefined,1,ORRERY_LAYOUT].includes(d.geometryVersion)
       || d.planets.length>(d.geometryVersion===ORRERY_LAYOUT?PLANET_LIMIT:8)) return location.replace(fallback);
    const hit=mapProfileClick(+map[2],+map[3],innerWidth,document.documentElement.clientWidth,d.planets.length,d.geometryVersion);
    const name=hit==='sun'?d.sun?.name:hit===null?null:d.planets[hit];
    if(!repoName(name)) return location.replace(fallback);
    location.replace(`https://github.com/${CONFIG.login}/${name}`);
  } catch { location.replace(fallback); }
}
go();

