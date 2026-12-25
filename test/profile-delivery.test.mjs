import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { checkDelivery } from '../scripts/check-profile-delivery.mjs';
import { mirrorProfileAssets, SCENES } from '../scripts/profile-assets.mjs';
const version='85aceee64a40';
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="830" height="350"><title>Fixture</title><rect width="830" height="350"/></svg>';
const base='https://raw.githubusercontent.com/TimeLordRaps/TimeLordRaps/refs/heads/chronos/';
const orrery='https://raw.githubusercontent.com/TimeLordRaps/TimeLordRaps/refs/heads/main/docs/profile-planets/art/'+version+'.svg';
const img=(url)=>'<img alt="scene" src="'+url+'">';
const html=[...SCENES.map(n=>img(base+n)),img(orrery)].join('');
const response=(body,status=200,contentType='image/svg+xml')=>new Response(body,{status,headers:{'content-type':contentType}});
test('whole profile delivery counts seven exact assets twice and fails a single transient 503', async()=>{
  let calls=0;
  const result=await checkDelivery({request:async url=>{
    if(url.startsWith('https://github.com/'))return response(html,200,'text/html');
    calls++;
    return calls===3 ? response('Backend.max_conn reached',503,'text/html') : response(svg);
  }});
  assert.equal(calls,14);
  assert.equal(result.ok,false);
  assert.equal(result.reports[0].checked[2].status,503);
  assert.ok(result.reports[1].checked.every(a=>a.ok));
});
test('rejects missing, duplicate, and wrong-MIME image despite HTTP 200',async()=>{
  for(const broken of [html.replace(img(orrery),''),html+img(orrery)]) {
    await assert.rejects(checkDelivery({request:async()=>response(broken,200,'text/html')}),/inventory/);
  }
  const result=await checkDelivery({rounds:1,request:async url=>url.startsWith('https://github.com/')? response(html,200,'text/html'):response('<html>not an image</html>',200,'text/html')});
  assert.equal(result.ok,false);
});
test('mirror validates complete snapshot before publishing and preserves prior assets on missing input',async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'profile-assets-'));
  try {
    await fs.mkdir(path.join(root,'dist'),{recursive:true});
    await fs.mkdir(path.join(root,'docs','profile-planets','art'),{recursive:true});
    await fs.mkdir(path.join(root,'docs','profile-planets','click-maps'),{recursive:true});
    for(const n of SCENES) await fs.writeFile(path.join(root,'dist',n),svg);
    await fs.writeFile(path.join(root,'docs','profile-planets','art',version+'.svg'),svg);
    await fs.writeFile(path.join(root,'docs','profile-planets','click-maps',version+'.json'),JSON.stringify({artworkVersion:version,planets:[]}));
    const result=await mirrorProfileAssets({root,version});
    assert.equal(result.assets.length,7);
    const target=path.join(root,'site','profile-assets','manifest.json');
    const old=await fs.readFile(target,'utf8');
    await fs.unlink(path.join(root,'dist','pill-music.svg'));
    await assert.rejects(mirrorProfileAssets({root,version}),/ENOENT/);
    assert.equal(await fs.readFile(target,'utf8'),old);
  } finally {await fs.rm(root,{recursive:true,force:true});}
});

test('delivery follows actual Camo image URL, binds canonical Pages origin and checks bytes',async()=>{
  const pages='https://timelordraps.github.io/TimeLordRaps/profile-assets/';
  const names=[...SCENES,'orrery-'+version+'.svg'];
  const camo=names.map((n,i)=>`<img alt="fixture" src="https://camo.githubusercontent.com/${i}" data-canonical-src="${pages+n}">`).join('');
  const requested=[];
  const good=await checkDelivery({rounds:1,expectedOrigin:new URL(pages).origin,request:async url=>{
    if(url.startsWith('https://github.com/'))return response(camo,200,'text/html');
    requested.push(url); return response(svg);
  }});
  assert.equal(good.ok,true);
  assert.equal(requested.length,7);
  assert.ok(requested.every(u=>u.startsWith('https://camo.githubusercontent.com/')));
  const wrong=await checkDelivery({rounds:1,expectedManifest:{assets:names.map(name=>({name,bytes:Buffer.byteLength(svg),sha256:'0'.repeat(64)}))},request:async url=>url.startsWith('https://github.com/')?response(camo,200,'text/html'):response(svg)});
  assert.equal(wrong.ok,false);
});
