import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { findToken } from './fetch-data.mjs';
import { measurePublicLineWork } from './public-line-work.mjs';
import { renderProfileSky } from './scenes/profile-sky.mjs';
import { PLANET_LIMIT, ORRERY_LAYOUT } from '../site/lib/orbital-map.mjs';

const FIRST = '<!-- profile-orrery:start -->';
const LAST = '<!-- profile-orrery:end -->';
const DIR = 'docs/profile-planets';
const cleanName = (s) => typeof s === 'string' && /^[A-Za-z0-9_.-]+$/.test(s) && s !== '.' && s !== '..';

const versionOf=(svg)=>createHash('sha256').update(svg).digest('hex').slice(0,12);
const lastUpdate = (r) => r.pushedAt ?? r.createdAt ?? '';

function rankedPublicRepos(data, owner) {
  if (!cleanName(owner) || !Array.isArray(data.repos)) throw new Error('Invalid profile snapshot');
  const choices = data.repos.filter((r) => cleanName(r?.name) && !r.private
    && r.name.toLowerCase() !== owner.toLowerCase()
    && r.url === `https://github.com/${owner}/${r.name}`);
  if (!choices.length) throw new Error('No public owner repositories to display');
  return choices.sort((a,b) => lastUpdate(b).localeCompare(lastUpdate(a)) || a.name.localeCompare(b.name));
}

export function featuredPlanets(data, owner, linesByRepo) {
  const ranked=rankedPublicRepos(data,owner);
  return (linesByRepo ? ranked.filter(r=>Object.hasOwn(linesByRepo,r.name) && Number.isSafeInteger(linesByRepo[r.name]) && linesByRepo[r.name]>0) : ranked).slice(0,PLANET_LIMIT);
}

const counted = new Intl.NumberFormat('en-US');
const utcDate = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric',
  hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
});
const ordinal = (n) => `${n}${[11,12,13].includes(n%100) ? 'th' : ({1:'st',2:'nd',3:'rd'}[n%10] ?? 'th')}`;
export function describePlanet(repo, rank, lines) {
  const stamp = Date.parse(repo.pushedAt ?? repo.createdAt ?? '');
  const lineText = Number.isSafeInteger(lines) ? `${counted.format(lines)} lines changed in the past 30 days` : '30-day line count unavailable';
  return `${ordinal(rank)} most recently updated public repo · ${lineText} · Last updated ${Number.isFinite(stamp) ? utcDate.format(stamp) : 'unknown'}`;
}

export function renderProfileOrrery(readme, data, owner, linesByRepo, winner) {
  const start = readme.indexOf(FIRST);
  const end = readme.indexOf(LAST);
  if (start < 0 || end < start || readme.lastIndexOf(FIRST) !== start || readme.lastIndexOf(LAST) !== end) {
    throw new Error('Expected one ordered profile orrery marker pair');
  }
  const planets = featuredPlanets(data, owner, linesByRepo);
  const file=`${DIR}/orrery.svg`;
  const sky=renderProfileSky({planets,winner,linesByRepo});
  const artworkVersion=versionOf(sky);
  const image=`<a href="https://${owner.toLowerCase()}.github.io/${owner}/orrery-hit.html#${artworkVersion}" title="Click the Sun or an orbit to open its repo"><img alt="Full-width animated Repo Orrery" src="https://raw.githubusercontent.com/${owner}/${owner}/refs/heads/main/${DIR}/art/${artworkVersion}.svg" width="830" ismap="ismap"></a>`;
  const notes = planets.map((repo,i) => `- [${repo.name}](${repo.url}): ${describePlanet(repo,i+1,linesByRepo && Object.hasOwn(linesByRepo,repo.name) ? linesByRepo[repo.name] : null)}`);
  const stats='<details>\n<summary>Planet links and updates</summary>\n\n'+notes.join('\n')+'\n\n</details>';
  return { readme: readme.slice(0,start+FIRST.length)+'\n\n'+image+'\n\n'+stats+'\n\n'+readme.slice(end),files:new Map([[file,sky]]),artworkVersion };
}

export function renderSun(readme, result, owner, total) {
  const first = '<!-- profile-sun:start -->';
  const last = '<!-- profile-sun:end -->';
  const start = readme.indexOf(first);
  const end = readme.indexOf(last);
  if (start < 0 || end < start || readme.lastIndexOf(first) !== start || readme.lastIndexOf(last) !== end) {
    throw new Error('Expected one ordered profile sun marker pair');
  }
  const totalText = Number.isSafeInteger(total?.additions) && Number.isSafeInteger(total?.deletions)
    ? `**Across public repos:** +${counted.format(total.additions)} additions / −${counted.format(total.deletions)} deletions in the past 30 days.\n\n` : '';
  if (!result) return { readme: readme.slice(0, start + first.length) + '\n\n' + totalText + readme.slice(end), svg: null };
  const {name,lines} = result;
  if (!cleanName(name) || !cleanName(owner) || !Number.isSafeInteger(lines) || lines < 1) throw new Error('Invalid public line-work result');
  const href = `https://github.com/${owner}/${name}`;
  const readmeText = `**Sun, most active over the past 30 days:** [${name}](${href}) · ${counted.format(lines)} lines changed`;
  const body = readme.slice(0, start+first.length) + '\n\n' + readmeText + '\n\n' + totalText + readme.slice(end);
  return {readme:body};
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  if (process.argv.length < 3 || process.argv.length > 4 || (process.argv[3] && process.argv[3] !== '--sun')) throw new Error('Usage: node scripts/profile-orrery.mjs <public-snapshot.json> [--sun]');
  const cfg = JSON.parse(await fs.readFile('profile.config.json', 'utf8'));
  const data = JSON.parse(await fs.readFile(process.argv[2], 'utf8'));
  const readme = await fs.readFile('README.md', 'utf8');
  let work;
  if (process.argv[3] === '--sun') {
    try {
      work = await measurePublicLineWork(cfg.login, data.repos, findToken());
    } catch (e) {
      console.warn(`Sun and planet stats refresh failed; kept the last verified Sun: ${e.message}`);
    }
  }
  if (process.argv[3] === '--sun' && !work) throw new Error('Keeping the last verified orrery because line-work data could not be refreshed');
  const result = renderProfileOrrery(readme, data, cfg.login, work?.linesByRepo, work?.winner);
  await fs.mkdir(DIR, { recursive: true });
  for (const [file, svg] of result.files) await fs.writeFile(file, svg);
  await fs.mkdir(`${DIR}/art`,{recursive:true});
  await fs.writeFile(`${DIR}/art/${result.artworkVersion}.svg`,result.files.get(`${DIR}/orrery.svg`));
  if (work) {
    const {winner}=work;
    const planets=featuredPlanets(data,cfg.login,work.linesByRepo);
    const stats=Object.fromEntries(planets.filter(r=>Object.hasOwn(work.linesByRepo,r.name)).map(r=>[r.name,work.linesByRepo[r.name]]));
    const manifest=JSON.stringify({artworkVersion:result.artworkVersion,geometryVersion:ORRERY_LAYOUT,sun:winner,planets:planets.map(r=>r.name),linesByRepo:stats})+'\n';
    await fs.mkdir(`${DIR}/click-maps`,{recursive:true});
    await fs.writeFile(`${DIR}/click-maps/${result.artworkVersion}.json`,manifest);
    await fs.writeFile(`${DIR}/orbit-data.json`,manifest);
    const sun = renderSun(result.readme, winner, cfg.login, work.total);
    result.readme = sun.readme;
    console.log(winner ? `Public 30-day line-work Sun: ${winner.name} (${winner.lines} lines)` : 'No qualifying public line-work in this window');
  }
  await fs.writeFile('README.md', result.readme);
}
