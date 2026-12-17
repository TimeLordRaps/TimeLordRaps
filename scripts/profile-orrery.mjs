import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { findToken } from './fetch-data.mjs';
import { measurePublicLineWork } from './public-line-work.mjs';

const FIRST = '<!-- profile-orrery:start -->';
const LAST = '<!-- profile-orrery:end -->';
const DIR = 'docs/profile-planets';
const SUN_SLOT = '<!-- profile-sun:tile -->';
const SUN_LINK = /\[!\[Sun: [^\]]+\]\(docs\/profile-planets\/sun\.svg(?:\?v=[a-f0-9]+)?\)\]\([^\n)]+\)/;
const MOTION = '<style>.still{display:none}@media(prefers-reduced-motion:reduce){.moving{display:none}.still{display:inline}}</style>';
const COLORS = ['#ffc857', '#46e0ff', '#4ff0b4', '#a287ff', '#ff5f9e', '#ff9f45', '#8fb8ff', '#a1e371'];
const cleanName = (s) => typeof s === 'string' && /^[A-Za-z0-9_.-]+$/.test(s) && s !== '.' && s !== '..';

const asset = (file, svg) => `${file}?v=${createHash('sha256').update(svg).digest('hex').slice(0,12)}`;
const diskRadius = (lines, max) => max > 0 && Number.isSafeInteger(lines) && lines > 0
  ? +(18 * Math.sqrt(lines / max)).toFixed(4) : 0;

const lastUpdate = (r) => r.pushedAt ?? r.createdAt ?? '';

function rankedPublicRepos(data, owner) {
  if (!cleanName(owner) || !Array.isArray(data.repos)) throw new Error('Invalid profile snapshot');
  const choices = data.repos.filter((r) => cleanName(r?.name) && !r.private
    && r.name.toLowerCase() !== owner.toLowerCase()
    && r.url === `https://github.com/${owner}/${r.name}`);
  if (!choices.length) throw new Error('No public owner repositories to display');
  return choices.sort((a,b) => lastUpdate(b).localeCompare(lastUpdate(a)) || a.name.localeCompare(b.name));
}

export function featuredPlanets(data, owner) {
  return rankedPublicRepos(data, owner).slice(0, COLORS.length);
}

function planetSvg(name, index, lines, maxLines) {
  const color = COLORS[index];
  const long = name.length > 22;
  const label = long ? name.slice(0,21) + '…' : name;
  const tilt = [-24, -12, 16, -25, 8, 23, -16, 28][index];
  // Comparing areas rather than diameters keeps the visual ratio faithful.
  const radius = diskRadius(lines, maxLines);
  const disk = radius > 0 ? `<circle r="${radius}" fill="${color}" class="line-disc"/>
    <circle cx="${-0.27*radius}" cy="${-0.29*radius}" r="${0.42*radius}" fill="#fff" fill-opacity=".32"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 156 86" width="116" height="64" role="img">
  <title>${name}</title>
  ${MOTION}
  <rect x=".5" y=".5" width="155" height="85" rx="11" fill="#0b1323" stroke="${color}" stroke-opacity=".55"/>
  <g transform="translate(78 34) rotate(${tilt})">
    <ellipse rx="30" ry="8" fill="none" stroke="${color}" stroke-opacity=".55"/>
    <circle r="2" fill="${color}" opacity=".55"/>
    <g class="moving">
      <circle r="2.5" fill="none" stroke="${color}" stroke-opacity=".65"/>
      ${disk}
      <animateMotion path="M30 0A30 8 0 1 1-30 0A30 8 0 1 1 30 0Z" dur="${7+index*1.3}s" begin="-${index*0.43}s" repeatCount="indefinite" additive="replace"/>
    </g>
    <g class="still" transform="translate(30 0)"><circle r="2.5" fill="none" stroke="${color}"/>${disk}</g>
  </g>
  <circle cx="119" cy="22" r="1.4" fill="${color}"/><circle cx="33" cy="47" r="1.2" fill="#dbe7ff" fill-opacity=".7"/>
  <text x="78" y="70" text-anchor="middle" font-family="monospace" font-size="11.6" font-weight="bold" fill="#e8f0ff">${label}</text>
</svg>\n`;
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

export function renderProfileOrrery(readme, data, owner, linesByRepo, sunLines=0) {
  const start = readme.indexOf(FIRST);
  const end = readme.indexOf(LAST);
  if (start < 0 || end < start || readme.lastIndexOf(FIRST) !== start || readme.lastIndexOf(LAST) !== end) {
    throw new Error('Expected one ordered profile orrery marker pair');
  }
  const planets = featuredPlanets(data, owner);
  const files = new Map();
  const metric = (name) => linesByRepo && Object.hasOwn(linesByRepo,name) ? linesByRepo[name] : null;
  const maxLines = Math.max(0,sunLines,...planets.map(({name})=>metric(name) ?? 0));
  const notes = [];
  const links = planets.map((repo, i) => {
    const {name,url} = repo;
    const note = describePlanet(repo, i+1, metric(name));
    notes.push(`- [${name}](${url}): ${note}`);
    const file = `${DIR}/planet-${i + 1}.svg`;
    const svg=planetSvg(name, i, metric(name), maxLines);
    files.set(file, svg);
    return `[![${name}](${asset(file,svg)})](${url} "${note}")`;
  });
  const sunTile = readme.match(SUN_LINK)?.[0] ?? SUN_SLOT;
  const lines = [links.slice(0,3), [links[3], sunTile, links[4]], links.slice(5,8)]
    .map(row => row.filter(Boolean).join(' ')).filter(Boolean);
  lines.push('<details>\n<summary>Planet stats</summary>\n\n' + notes.join('\n') + '\n\n</details>');
  const result = readme.slice(0, start + FIRST.length) + '\n\n' + lines.join('\n\n') + '\n\n' + readme.slice(end);
  return { readme: result, files };
}

// A separate slot: a repo may be both the Sun and one of the newest planets.
export function renderSun(readme, result, owner, total) {
  if (result && (!cleanName(result.name) || !cleanName(owner))) throw new Error('Invalid Sun repository');
  const slot = readme.match(SUN_LINK)?.[0] ?? SUN_SLOT;
  if (!result) readme=readme.replace(slot,SUN_SLOT);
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
  const radius = diskRadius(lines, lines);
  const label = name.length > 21 ? name.slice(0,20)+'…' : name;
  const readmeText = `**Sun, most active over the past 30 days:** [${name}](${href}) · ${counted.format(lines)} lines changed`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 156 86" width="116" height="64" role="img">
  <title>Sun: ${name}</title>
  ${MOTION}
  <rect x=".5" y=".5" width="155" height="85" rx="11" fill="#211827" stroke="#ffc857" stroke-opacity=".88"/>
  <circle class="moving" cx="78" cy="34" r="22" fill="#ffb84c" fill-opacity=".24"><animate attributeName="r" values="20;27;20" dur="4s" repeatCount="indefinite"/></circle>
  <circle class="still" cx="78" cy="34" r="24" fill="#ffb84c" fill-opacity=".24"/>
  <circle cx="78" cy="34" r="${radius}" fill="#ffc857" class="line-disc"/>
  <circle cx="75" cy="30" r="8" fill="#fff5d3" opacity=".72"/>
  <path d="M78 15V9m0 50v-6M59 34h-6m50 0h-6M65 21l-5-5m36 36-5-5M91 21l5-5M60 52l5-5" stroke="#ffc857" stroke-linecap="round" stroke-width="1.5"/>
  <text x="78" y="70" text-anchor="middle" font-family="monospace" font-size="11.6" font-weight="bold" fill="#fff1ce">${label}</text>
</svg>\n`;
  const body = readme.slice(0, start+first.length) + '\n\n' + readmeText + '\n\n' + totalText + readme.slice(end);
  const tile = `[![Sun: ${name}](${asset(DIR+'/sun.svg',svg)})](${href} "Most active public repo over the past 30 days")`;
  return { readme: body.replace(slot,tile), svg };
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
  const result = renderProfileOrrery(readme, data, cfg.login, work?.linesByRepo, work?.winner?.lines);
  await fs.mkdir(DIR, { recursive: true });
  for (const [file, svg] of result.files) await fs.writeFile(file, svg);
  if (work) {
    const {winner}=work;
    const sun = renderSun(result.readme, winner, cfg.login, work.total);
    if (sun.svg) await fs.writeFile(`${DIR}/sun.svg`, sun.svg);
    result.readme = sun.readme;
    console.log(winner ? `Public 30-day line-work Sun: ${winner.name} (${winner.lines} lines)` : 'No qualifying public line-work in this window');
  }
  await fs.writeFile('README.md', result.readme);
}
