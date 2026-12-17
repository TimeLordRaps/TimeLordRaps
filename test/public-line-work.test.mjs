import test from 'node:test';
import assert from 'node:assert/strict';
import { recordCommit, rankLineWork, summarizeLineWork } from '../scripts/public-line-work.mjs';
import { renderSun, renderProfileOrrery, describePlanet } from '../scripts/profile-orrery.mjs';

test('counts additions plus deletions once across branches, excluding merges and old commits', () => {
  const recent = '2026-12-01T00:00:00Z';
  const from = '2026-11-17T00:00:00Z';
  const until = '2026-12-17T00:00:00Z';
  const commits = new Map();
  const record = (oid, additions, deletions, parents=1, date=recent) => recordCommit(commits, {
    oid,additions,deletions,parents:{totalCount:parents},committedDate:date
  },from,until);
  record('x',4,5); record('x',4,5); record('y',2,1,0);
  record('merge',1000,2000,2); record('old',1000,2000,1,'2026-11-16T00:00:00Z');
  record('future',1000,2000,1,'2026-12-18T00:00:00Z');
  assert.deepEqual(rankLineWork(new Map([['other',new Map([['c',{additions:10,deletions:1}]])],['verifier',commits]])),{name:'verifier',lines:12});
});

test('a winning repository can appear both as the Sun and as a planet', () => {
  const template='<!-- profile-sun:start -->\n<!-- profile-sun:end -->\n<!-- profile-orrery:start -->\n<!-- profile-orrery:end -->';
  const repos=[{name:'verifier',url:'https://github.com/TimeLordRaps/verifier',createdAt:'2026-12-17'}];
  const planets=renderProfileOrrery(template,{repos},'TimeLordRaps');
  const sun=renderSun(planets.readme,{name:'verifier',lines:1200},'TimeLordRaps',{additions:9876,deletions:1234});
  assert.match(sun.readme,/Sun: verifier/);
  assert.match(sun.readme,/1,200 lines changed/);
  assert.match(sun.readme,/9,876 additions \/ −1,234 deletions in the past 30 days/);
  assert.match(sun.readme,/\[!\[verifier\]\(docs\/profile-planets\/planet-1.svg\?v=[a-f0-9]+\)/);
  assert.match(sun.svg,/<title>Sun: verifier<\/title>/);
  assert.equal(renderSun(sun.readme,null,'TimeLordRaps').readme,planets.readme.replace('profile-sun:start -->\n','profile-sun:start -->\n\n'));
});

test('profile planet hover describes rank, UTC update time, and real 30-day lines',()=>{
  const d=describePlanet({pushedAt:'2026-12-17T21:45:00Z'},3,1950);
  assert.match(d,/^3rd most recently updated public repo/);
  assert.match(d,/1,950 lines changed in the past 30 days/);
  assert.match(d,/Dec 17, 2026, 9:45 PM UTC/);
});

test('overall line count deduplicates commits shared across owned repositories', ()=>{
  const result=summarizeLineWork(new Map([['a',new Map([['shared',{additions:7,deletions:3}],['own',{additions:2,deletions:1}]])],['b',new Map([['shared',{additions:7,deletions:3}]])]]));
  assert.deepEqual(result.total,{additions:9,deletions:4});
  assert.deepEqual(result.linesByRepo,{a:13,b:10});
});

test('the animated Sun has its own link and does not replace any planet destination', () => {
  const template='<!-- profile-orrery:start -->\n<!-- profile-orrery:end -->\n<!-- profile-sun:start -->\n<!-- profile-sun:end -->';
  const repos=Array.from({length:8},(_,i)=>({name:`body-${i}`,url:`https://github.com/TimeLordRaps/body-${i}`,createdAt:'2026-12-17'}));
  const planets=renderProfileOrrery(template,{repos},'TimeLordRaps');
  const sun=renderSun(planets.readme,{name:'body-0',lines:1200},'TimeLordRaps');
  assert.match(sun.readme,/\[!\[Sun: body-0\]\(docs\/profile-planets\/sun.svg\?v=[a-f0-9]+\)\]\(https:\/\/github.com\/TimeLordRaps\/body-0 /);
  assert.equal((sun.readme.match(/\[!\[body-\d\]\(/g)??[]).length,8);
  assert.match(planets.files.get('docs/profile-planets/planet-1.svg'),/<animateMotion/);
  assert.match(sun.svg,/<animate /);
  assert.match(sun.svg,/prefers-reduced-motion/);
});
