import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { mirrorProfileAssets, SCENES } from './profile-assets.mjs';

export const PAGES_BASE='https://timelordraps.github.io/TimeLordRaps/profile-assets/';
const PENDING='docs/profile-planets/pending-readme.json';
const KEYS=['profile-orrery','profile-sun'];
const versionOf = md => /orrery-hit\.html#([a-f0-9]{12})/.exec(md)?.[1];
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
function split(md,key) {
  const first=`<!-- ${key}:start -->`, last=`<!-- ${key}:end -->`;
  const start=md.indexOf(first), end=md.indexOf(last);
  if(start<0 || end<start || md.lastIndexOf(first)!==start || md.lastIndexOf(last)!==end) throw Error('invalid managed block '+key);
  return {start:start+first.length,end,body:md.slice(start+first.length,end)};
}
export function captureCandidate(md,manifest) {
  const version=versionOf(md);
  if(version!==manifest.artworkVersion || !md.includes(`${PAGES_BASE}orrery-${version}.svg`)) throw Error('candidate artwork mismatch');
  return {schema:1,version,manifest,blocks:Object.fromEntries(KEYS.map(key=>[key,split(md,key).body]))};
}
export function applyCandidate(md,candidate) {
  if(candidate.schema!==1 || candidate.version!==candidate.manifest.artworkVersion) throw Error('invalid candidate');
  for(const key of KEYS) {
    const section=split(md,key), body=candidate.blocks[key];
    if(typeof body!=='string' || /<!-- profile-(?:orrery|sun):(?:start|end) -->/.test(body)) throw Error('invalid candidate block');
    md=md.slice(0,section.start)+body+md.slice(section.end);
  }
  if(versionOf(md)!==candidate.version || !md.includes(`${PAGES_BASE}orrery-${candidate.version}.svg`)) throw Error('candidate version mismatch');
  return md;
}
export async function verifyPublishedMirror(manifest,{request=fetch,rounds=2}={}) {
  const version=manifest?.artworkVersion;
  if(!/^[a-f0-9]{12}$/.test(version??'') || manifest.schema!==1 || !Array.isArray(manifest.assets)) return false;
  const names=[...SCENES,`orrery-${version}.svg`];
  if(manifest.assets.length!==names.length || names.some(name=>manifest.assets.filter(a=>a.name===name).length!==1)) return false;
  if(manifest.clickMap?.name!==`click-maps/${version}.json` || !/^[a-f0-9]{64}$/.test(manifest.clickMap.sha256??'')) return false;
  for(let round=0;round<rounds;round++) {
    for(const name of names) {
      const asset=manifest.assets.find(a=>a.name===name);
      try {
        const res=await request(PAGES_BASE+name,{cache:'no-cache',redirect:'error',signal:AbortSignal.timeout(15000)});
        const bytes=Buffer.from(await res.arrayBuffer());
        if(!res.ok || !/^image\/svg\+xml(?:;|$)/i.test(res.headers.get('content-type')??'') || bytes.length!==asset.bytes || digest(bytes)!==asset.sha256) return false;
      } catch { return false; }
    }
    try {
      const res=await request(PAGES_BASE+manifest.clickMap.name,{cache:'no-cache',redirect:'error',signal:AbortSignal.timeout(15000)});
      const bytes=Buffer.from(await res.arrayBuffer());
      if(!res.ok || !/^application\/json(?:;|$)/i.test(res.headers.get('content-type')??'') || bytes.length!==manifest.clickMap.bytes || digest(bytes)!==manifest.clickMap.sha256) return false;
      const map=JSON.parse(bytes.toString('utf8'));
      if(map.artworkVersion!==version || !Array.isArray(map.planets)) return false;
    } catch { return false; }
  }
  return true;
}
export async function promotePending({root='.',request=fetch}={}) {
  let candidate;
  try {candidate=JSON.parse(await fs.readFile(path.join(root,PENDING),'utf8'));} catch(e) {if(e.code==='ENOENT')return false; throw e;}
  if(!await verifyPublishedMirror(candidate.manifest,{request})) return false;
  const readme=path.join(root,'README.md');
  await fs.writeFile(readme,applyCandidate(await fs.readFile(readme,'utf8'),candidate));
  return true;
}
if(process.argv[1] && import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href) {
  if(process.argv[2]==='promote') {
    console.log(await promotePending()?'Promoted the verified deployed README candidate':'Retained last verified README; no verified candidate ready');
  } else if(process.argv[2]==='stage') {
    const current=await fs.readFile('README.md','utf8');
    try {
      const child=spawnSync(process.execPath,['scripts/profile-orrery.mjs','dist/data/profile.json','--sun'],{stdio:'inherit'});
      if(child.status!==0) throw Error('orrery candidate generation failed');
      const generated=await fs.readFile('README.md','utf8');
      const manifest=await mirrorProfileAssets({version:versionOf(generated)});
      const candidate=captureCandidate(generated,manifest);
      await fs.writeFile(PENDING,JSON.stringify(candidate,null,2)+'\n');
      console.log('Staged '+candidate.version+' for Pages deployment; no speculative README link published');
    } finally { await fs.writeFile('README.md',current); }
  } else throw Error('Usage: node scripts/publish-profile-assets.mjs promote|stage');
}
