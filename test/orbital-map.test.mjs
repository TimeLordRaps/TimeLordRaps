import test from 'node:test';
import assert from 'node:assert/strict';
import { ORRERY, orbitalRadius, profileImageWidth, mapProfileClick } from '../site/lib/orbital-map.mjs';

test('click-router matches all eight rings and the sun across calibrated widths',()=>{
 const {cx,cy,tilt,width}=ORRERY;const rad=tilt*Math.PI/180;
 for(const viewport of [320,390,768,900,1012,1280,1440]){
  const s=profileImageWidth(viewport)/width;
  assert.equal(mapProfileClick(Math.floor(cx*s),Math.floor(cy*s),viewport,viewport,8),'sun');
  for(let i=0;i<8;i++){
   const r=orbitalRadius(i)[0];
   assert.equal(mapProfileClick(Math.floor((cx+r*Math.cos(rad))*s),Math.floor((cy+r*Math.sin(rad))*s),viewport,viewport,8),i);
  }
 }
});
test('non-artwork, ambiguous, and impossible coordinates do not redirect to a repo',()=>{
 assert.equal(mapProfileClick(0,0,1350,1350,8),null);
 assert.equal(mapProfileClick(-1,174,1350,1350,8),null);
 assert.equal(mapProfileClick(400,174,300,300,8),null);
 assert.equal(mapProfileClick(496,158,1350,1350,8),null);
});



test('layout v2 leaves old click maps intact and resolves sixteen wider concentric rings',()=>{
  const {cx,cy,tilt}=ORRERY;
  const t=tilt*Math.PI/180;
  assert.equal(mapProfileClick(cx+38,cy,1350,1350,16,2),'sun');
  for(let i=0;i<16;i++){
    const r=orbitalRadius(i,16,2)[0];
    assert.equal(mapProfileClick(Math.floor(cx+r*Math.cos(t)),Math.floor(cy+r*Math.sin(t)),1350,1350,16,2),i);
  }
  assert.equal(mapProfileClick(Math.floor(cx+63*Math.cos(t)),Math.floor(cy+63*Math.sin(t)),1350,1350,8,1),0);
});
