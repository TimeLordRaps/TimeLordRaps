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
    const src=/\ssrc="([^"]+)"/i.exec(tag[0])?.[1]?.replaceAll('&amp;','&');
    const canonical=/\sdata-canonical-src="([^"]+)"/i.exec(tag[0])?.[1]?.replaceAll('&amp;','&') ?? src;
    const alt=/\salt="([^"]+)"/i.exec(tag[0])?.[1];
    if (!src || !canonical) continue;
    if (canonical.startsWith(RAW+'chronos/') || canonical.startsWith(PAGES) ||
        canonical.startsWith(RAW+'main/docs/profile-planets/art/') || canonical.startsWith('/'+LOGIN+'/'+LOGIN+'/raw/main/docs/profile-planets/art/')) {
      const url=new URL(src,PAGE), origin=new URL(canonical,PAGE);
      // GitHub may rewrite remote image URLs through its same-origin Camo service.
      if(url.href!==origin.href && url.origin!=='https://camo.githubusercontent.com') throw Error('unexpected rendered image URL');
      const name=path.posix.basename(origin.pathname);
      result.push({name,url:url.href,canonical:origin.href,alt});
    }
  }
  return result;
}

export async function checkDelivery({request=fetch,url=PAGE,expectedOrigin=null,expectedManifest=null,rounds=2}={}) {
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
      if(expectedOrigin && new URL(asset.canonical).origin!==expectedOrigin) throw Error('unexpected image origin');
      try {
        const res=await request(asset.url,{headers:{'cache-control':'no-cache'},signal:AbortSignal.timeout(15000)});
        const type=res.headers.get('content-type')??'';
        const bytes=Buffer.from(await res.arrayBuffer());
        const body=bytes.toString('utf8').trim();
        const hash=createHash('sha256').update(bytes).digest('hex');
        const expected=expectedManifest?.assets.find(a=>a.name===asset.name);
        const ok=(!expectedManifest || !!expected && expected.sha256===hash && expected.bytes===bytes.length) && res.ok && /^image\/svg\+xml(?:;|$)/i.test(type) && /^<svg\b/.test(body) && /<\/svg>$/.test(body);
        checked.push({name:asset.name,status:res.status,ok,bytes:bytes.length,sha256:hash});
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
