import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { captureCandidate, applyCandidate, verifyPublishedMirror, promotePending, PAGES_BASE } from '../scripts/publish-profile-assets.mjs';
import { SCENES } from '../scripts/profile-assets.mjs';
const digest=s=>createHash('sha256').update(s).digest('hex');
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="830" height="350"><title>Fixture</title><rect width="830" height="350"/></svg>';
const v=digest(svg).slice(0,12);
const map=JSON.stringify({artworkVersion:v,planets:['fixture'],linesByRepo:{fixture:1}});
const entry=(name,body)=>({name,sha256:digest(body),bytes:Buffer.byteLength(body)});
const manifest={schema:1,artworkVersion:v,assets:[...SCENES,`orrery-${v}.svg`].map(n=>entry(n,svg)),clickMap:entry(`click-maps/${v}.json`,map)};
const old='HEAD user edits\n<!-- profile-orrery:start -->\nOLD ORRERY\n<!-- profile-orrery:end -->\nmiddle user edits\n<!-- profile-sun:start -->\nOLD SUN\n<!-- profile-sun:end -->\nfooter';
const generated=old.replace('OLD ORRERY',`<a href="https://timelordraps.github.io/TimeLordRaps/orrery-hit.html#${v}"><img src="${PAGES_BASE}orrery-${v}.svg" ismap="ismap"></a>`).replace('OLD SUN','NEW SUN');
const responder=(url)=>new Response(url.endsWith('.json')?map:svg,{headers:{'content-type':url.endsWith('.json')?'application/json':'image/svg+xml'}});
test('promotion binds seven exact Pages files and the versioned click map twice',async()=>{
  const requests=[];
  assert.equal(await verifyPublishedMirror(manifest,{request:async url=>{requests.push(url);return responder(url);}}),true);
  assert.equal(requests.length,16);
  assert.equal(requests.filter(url=>url.endsWith('.json')).length,2);
  assert.ok(requests.every(url=>url.startsWith(PAGES_BASE)));
});
test('promotion rejects an absent map, second-round 503, wrong MIME, wrong bytes, duplicated image or stale map version',async()=>{
  assert.equal(await verifyPublishedMirror({...manifest,clickMap:undefined},{request:async url=>responder(url)}),false);
  assert.equal(await verifyPublishedMirror({...manifest,assets:[...manifest.assets.slice(0,-1),manifest.assets[0]]},{request:async url=>responder(url)}),false);
  for(const failure of [
    (url)=>new Response('503',{status:503}),
    (url)=>new Response(svg,{headers:{'content-type':'text/plain'}}),
    (url)=>new Response(svg.replace('Fixture','Changed'),{headers:{'content-type':'image/svg+xml'}}),
  ]){
    let seen=0;
    assert.equal(await verifyPublishedMirror(manifest,{request:async url=>++seen===10?failure(url):responder(url)}),false);
  }
  const stale=JSON.stringify({artworkVersion:'000000000000',planets:['fixture']});
  assert.equal(await verifyPublishedMirror({...manifest,clickMap:entry(manifest.clickMap.name,stale)},{request:async url=>url.endsWith('.json')?new Response(stale,{headers:{'content-type':'application/json'}}):responder(url)}),false);
  assert.equal(await verifyPublishedMirror(manifest,{request:async url=>url.endsWith('.json')?new Response('',{status:404}):responder(url)}),false);
});
test('failed live verification leaves README untouched; good candidate only changes managed blocks',async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'profile-promotion-'));
  try {
    const file=path.join(root,'README.md');
    await fs.mkdir(path.join(root,'docs','profile-planets'),{recursive:true});
    await fs.writeFile(file,old);
    const pending=path.join(root,'docs','profile-planets','pending-readme.json');
    const candidate=captureCandidate(generated,manifest);
    await fs.writeFile(pending,JSON.stringify(candidate));
    assert.equal(await promotePending({root,request:async()=>new Response('bad',{status:503})}),false);
    assert.equal(await fs.readFile(file,'utf8'),old);
    const edited=old.replace('HEAD user edits','NEW USER EDIT');
    await fs.writeFile(file,edited);
    assert.equal(await promotePending({root,request:async url=>responder(url)}),true);
    const published=await fs.readFile(file,'utf8');
    assert.equal(published,generated.replace('HEAD user edits','NEW USER EDIT'));
    assert.throws(()=>applyCandidate(old,{...candidate,version:'000000000000'}),/invalid candidate/);
    assert.throws(()=>applyCandidate('no managed sections',candidate),/invalid managed block/);
  } finally {await fs.rm(root,{recursive:true,force:true});}
});
