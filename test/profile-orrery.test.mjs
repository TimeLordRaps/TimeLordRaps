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
  assert.equal(featuredPlanets(data,owner)[0].name, newRepo.name);
  const out=renderProfileOrrery(before,data,owner);
  assert.equal(out.files.size,8);
  assert.ok(out.readme.startsWith('before\n') && out.readme.endsWith('\nafter\n'));
  assert.match(out.readme,/\[!\[new-sim\]\(docs\/profile-planets\/planet-1.svg\)\]\(https:\/\/github.com\/TimeLordRaps\/new-sim\)/);
  assert.doesNotMatch(out.readme,/private-test|wrong-owner|older-0/);
  assert.equal(renderProfileOrrery(out.readme,data,owner).readme,out.readme);
  assert.match(out.files.get('docs/profile-planets/planet-1.svg'),/<title>new-sim<\/title>/);
});

test('does not overwrite a malformed managed block or publish an empty snapshot', () => {
  assert.throws(() => renderProfileOrrery(before,{repos:[]},owner), /No public/);
  assert.throws(() => renderProfileOrrery('no markers',{repos:[repo('new-sim',20)]},owner), /marker pair/);
});

