import test from 'node:test';
import assert from 'node:assert/strict';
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
  assert.equal(out.files.size,8);
  assert.ok(out.readme.startsWith('before\n') && out.readme.endsWith('\nafter\n'));
  assert.match(out.readme,/\[!\[new-sim\]\(docs\/profile-planets\/planet-2.svg\?v=[a-f0-9]+\)\]\(https:\/\/github.com\/TimeLordRaps\/new-sim "/);
  assert.match(out.readme,/2nd most recently updated public repo/);
  assert.doesNotMatch(out.readme,/private-test|wrong-owner|older-1/);
  assert.equal(renderProfileOrrery(out.readme,data,owner).readme,out.readme);
  assert.match(out.files.get('docs/profile-planets/planet-2.svg'),/<title>new-sim<\/title>/);
});

test('does not overwrite a malformed managed block or publish an empty snapshot', () => {
  assert.throws(() => renderProfileOrrery(before,{repos:[]},owner), /No public/);
  assert.throws(() => renderProfileOrrery('no markers',{repos:[repo('new-sim',20)]},owner), /marker pair/);
});


test('planet disk area tracks the ratio of 30-day lines changed without resizing the tile', () => {
  const a=repo('large',18),b=repo('small',17),c=repo('zero',16);
  const { files }=renderProfileOrrery(before,{repos:[a,b,c]},owner,{large:100,small:25,zero:0});
  const large=files.get('docs/profile-planets/planet-1.svg');
  const small=files.get('docs/profile-planets/planet-2.svg');
  const none=files.get('docs/profile-planets/planet-3.svg');
  assert.match(large,/circle r="18" fill="#ffc857"/);
  assert.match(small,/circle r="9" fill="#46e0ff"/);
  assert.doesNotMatch(none,/class="line-disc"/);
  for (const tile of [large,small,none]) assert.match(tile,/viewBox="0 0 156 86"/);
});

test('Sun and planets share the same area scale even when the Sun is not a planet', () => {
  const {files}=renderProfileOrrery(before,{repos:[repo('small',17)]},owner,{small:25},100);
  assert.match(files.get('docs/profile-planets/planet-1.svg'),/<circle r="9" fill="#ffc857" class="line-disc"/);
});
