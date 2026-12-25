import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { SCENES } from './profile-assets.mjs';
import { createHash } from 'node:crypto';

const LOGIN='TimeLordRaps';
const PAGE='https://github.com/'+LOGIN+'?tab=overview';
const RAW='https://raw.githubusercontent.com/'+LOGIN+'/'+LOGIN+'/refs/heads/';
const PAGES='https://timelordraps.github.io/TimeLordRaps/profile-assets/';
export function embeddedAssets(html) {
  const result=[];
  for (const tag of html.matchAll(/<img\b[^>]*>/gi)) {
    const src=/\bsrc="([^"]+)"/i.exec(tag[0])?.[1]?.replaceAll('&amp;','&');
    const alt=/\balt="([^"]+)"/i.exec(tag[0])?.[1];
    if (!src) continue;
    if (src.startsWith(RAW+'chronos/') || src.startsWith(PAGES) ||
        src.startsWith(RAW+'main/docs/profile-planets/art/') || src.startsWith('/'+LOGIN+'/'+LOGIN+'/raw/main/docs/profile-planets/art/')) {
      const url=new URL(src,PAGE);
      const name=path.posix.basename(url.pathname);
      result.push({name,url:url.href,alt});
    }
  }
  return result;
}

export async function checkDelivery({request=fetch,url=PAGE,expectedOrigin=null,rounds=2}={}) {
  const reports=[];
  for(let round=0;round<rounds;round++) {
    const page=await request(url,{headers:{'cache-control':'no-cache'},signal:AbortSignal.timeout(15000)});
    if(!page.ok) throw Error('profile HTTP '+page.status);
    const assets=embeddedAssets(await page.text());
    const counts=SCENES.map(name=>assets.filter(a=>a.name===name).length);
    const artwork=assets.filter(a=>/^(?:orrery-)?[a-f0-9]{12}\.svg$/.test(a.name));
    if(assets.length!==7 || counts.some(n=>n!==1) || artwork.length!==1 || assets.some(a=>!a.alt)) throw Error('incomplete or duplicate profile image inventory');
    const checked=[];
    for(const asset of assets) {
      if(expectedOrigin && new URL(asset.url).origin!==expectedOrigin) throw Error('unexpected image origin');
      try {
        const res=await request(asset.url,{headers:{'cache-control':'no-cache'},signal:AbortSignal.timeout(15000)});
        const type=res.headers.get('content-type')??'';
        const bytes=Buffer.from(await res.arrayBuffer());
        const body=bytes.toString('utf8').trim();
        const ok=res.ok && /^image\/svg\+xml(?:;|$)/i.test(type) && /^<svg\b/.test(body) && /<\/svg>$/.test(body);
        checked.push({name:asset.name,status:res.status,ok,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
      } catch { checked.push({name:asset.name,status:0,ok:false}); }
    }
    reports.push({round:round+1,checked});
  }
  return {ok:reports.every(r=>r.checked.every(a=>a.ok)),reports};
}

if(process.argv[1] && import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
  const result=await checkDelivery();
  console.log(JSON.stringify(result,null,2));
  if(!result.ok) process.exitCode=1;
}
