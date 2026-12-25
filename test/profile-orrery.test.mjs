import test from 'node:test';
import assert from 'node:assert/strict';
import { orbitDisk } from '../scripts/scenes/profile-sky.mjs';
import { featuredPlanets, renderProfileOrrery } from '../scripts/profile-orrery.mjs';

const owner = 'TimeLordRaps';
const repo = (name, day) => ({name, createdAt: `2026-12-${day}T00:00:00Z`, pushedAt: `2026-12-${day}T00:00:00Z`, url: `https://github.com/${owner}/${name}`});
const before = 'before\n<!-- profile-orrery:start -->\nold\n<!-- profile-orrery:end -->\nafter\n';

test('automatically rotates in newly discovered public projects without linking off-owner or private data', () => {
  const previous = Array.from({length: 8}, (_, i) => repo(`older-${i}`, 10+i));
  const newRepo = repo('new-sim', 20);
  previous[0].pushedAt = '2026-12-31T00:00:00Z';
  newRepo.pushedAt = null; // Newly created, with no pushes.
  const data = {repos:[...previous, newRepo, {...repo('private-test',21),private:true},repo(owner,22),
    {...repo('wrong-owner',23),url:'https://github.com/other/wrong-owner'}]};
  assert.deepEqual(featuredPlanets(data,owner).slice(0,2).map(r=>r.name),['older-0',newRepo.name]);
  const out=renderProfileOrrery(before,data,owner);
  assert.equal(out.files.size,1);
  assert.ok(out.readme.startsWith('before\n') && out.readme.endsWith('\nafter\n'));
  assert.match(out.readme,/\[new-sim\]\(https:\/\/github.com\/TimeLordRaps\/new-sim\)/);
  assert.match(out.readme,/2nd most recently updated public repo/);
  assert.doesNotMatch(out.readme,/private-test|wrong-owner/);
  assert.equal(renderProfileOrrery(out.readme,data,owner).readme,out.readme);
  assert.match(out.files.get('docs/profile-planets/orrery.svg'),/<title>new-sim<\/title>/);
});

test('does not overwrite a malformed managed block or publish an empty snapshot', () => {
  assert.throws(() => renderProfileOrrery(before,{repos:[]},owner), /No public/);
  assert.throws(() => renderProfileOrrery('no markers',{repos:[repo('new-sim',20)]},owner), /marker pair/);
});


test('the artwork limits active orbits to sixteen and scales the Sun by area', () => {
  const repos=Array.from({length:20},(_,i)=>repo(`repo-${i}`,10+i));
  const winner={name:'repo-19',lines:100};
  const lines=Object.fromEntries(repos.map((r,i)=>[r.name,i===18?0:i===19?100:25]));
  const {files,readme}=renderProfileOrrery(before,{repos},owner,lines,winner);
  const svg=files.get('docs/profile-planets/orrery.svg');
  assert.match(svg,/viewBox="0 0 830 350"/);
  assert.equal((svg.match(/<animateMotion/g)??[]).length,16);
  assert.match(svg,/<title>Sun: repo-19<\/title>/);
  assert.match(svg,/prefers-reduced-motion/);
  assert.match(svg,/<circle r="46" fill="url\(#sunBody\)" class="line-disc"/);
  assert.doesNotMatch(readme,/repo-18|repo-0\]/);
  assert.equal(orbitDisk(25,100),orbitDisk(100,100)/2);
  assert.equal(orbitDisk(0,100),0);
  assert.equal((readme.match(/<img /g)??[]).length,1);
  assert.match(readme,/ismap="ismap"/);
  assert.match(readme,/src="https:\/\/raw\.githubusercontent\.com\/TimeLordRaps\/TimeLordRaps\/refs\/heads\/main\/docs\/profile-planets\/art\/[a-f0-9]{12}\.svg"/);
  assert.match(readme,/<summary>Planet links and updates<\/summary>/);
});
