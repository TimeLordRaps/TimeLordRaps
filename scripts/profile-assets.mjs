import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export const SCENES = ['banner.svg','chronogrid.svg','pill-enter.svg','pill-repos.svg','pill-sponsor.svg','pill-music.svg'];
const artworkPattern = /^[a-f0-9]{12}$/;
const safeSVG = (buffer, name) => {
  const text = buffer.toString('utf8').trim();
  if (buffer.length < 100 || buffer.length > 1024*1024 || !/^<svg\b/.test(text) || !/<\/svg>$/.test(text) ||
      /<script\b|<!DOCTYPE|<!ENTITY|\son\w+\s*=/i.test(text)) throw Error('invalid SVG '+name);
};

export async function mirrorProfileAssets({root='.',source='dist',version}) {
  if (!artworkPattern.test(version)) throw Error('invalid artwork version');
  const target = path.join(root,'site','profile-assets');
  const orrery = path.join(root,'docs','profile-planets','art',version+'.svg');
  const map = path.join(root,'docs','profile-planets','click-maps',version+'.json');
  const expected = [...SCENES.map(name => ({name,file:path.join(root,source,name)})), {name:'orrery-'+version+'.svg',file:orrery}];
  const staged = [];
  // No writes before the complete input set is validated; a missing or bad asset fails closed.
  for (const {name,file} of expected) {
    const bytes = await fs.readFile(file);
    safeSVG(bytes,name);
    staged.push({name,bytes,sha256:createHash('sha256').update(bytes).digest('hex')});
  }
  const mapBytes = await fs.readFile(map);
  const clickMap = JSON.parse(mapBytes.toString('utf8'));
  if (clickMap.artworkVersion !== version || !Array.isArray(clickMap.planets)) throw Error('artwork/click-map mismatch');
  await fs.mkdir(target,{recursive:true});
  for (const {name,bytes} of staged) {
    const tmp = path.join(target,name+'.tmp');
    await fs.writeFile(tmp,bytes);
    await fs.rename(tmp,path.join(target,name));
  }
  await fs.mkdir(path.join(target,'click-maps'),{recursive:true});
  const mapName='click-maps/'+version+'.json';
  await fs.writeFile(path.join(target,mapName+'.tmp'),mapBytes);
  await fs.rename(path.join(target,mapName+'.tmp'),path.join(target,mapName));
  const manifest = {schema:1,artworkVersion:version,clickMap:{name:mapName,bytes:mapBytes.length,sha256:createHash('sha256').update(mapBytes).digest('hex')},assets:staged.map(({name,bytes,sha256})=>({name,bytes:bytes.length,sha256}))};
  await fs.writeFile(path.join(target,'manifest.json.tmp'),JSON.stringify(manifest,null,2)+'\n');
  await fs.rename(path.join(target,'manifest.json.tmp'),path.join(target,'manifest.json'));
  return manifest;
}

if (process.argv[1] && import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href) {
  const md = await fs.readFile('README.md','utf8');
  const v = /orrery-hit\.html#([a-f0-9]{12})/.exec(md)?.[1];
  await mirrorProfileAssets({source:process.argv[2]??'dist',version:v});
  console.log('Mirrored all seven public profile assets and matching artwork version.');
}
