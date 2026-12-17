import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { findToken } from './fetch-data.mjs';
import { measurePublicLineWork } from './public-line-work.mjs';

const FIRST = '<!-- profile-orrery:start -->';
const LAST = '<!-- profile-orrery:end -->';
const DIR = 'docs/profile-planets';
const COLORS = ['#ffc857', '#46e0ff', '#4ff0b4', '#a287ff', '#ff5f9e', '#ff9f45', '#8fb8ff', '#a1e371'];
const cleanName = (s) => typeof s === 'string' && /^[A-Za-z0-9_.-]+$/.test(s) && s !== '.' && s !== '..';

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
  const radius = maxLines > 0 && Number.isSafeInteger(lines) && lines > 0
    ? +(18 * Math.sqrt(lines / maxLines)).toFixed(4) : 0;
  const disk = radius > 0 ? `<circle r="${radius}" fill="${color}"/>
    <circle cx="${-0.27*radius}" cy="${-0.29*radius}" r="${0.42*radius}" fill="#fff" fill-opacity=".32"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 156 86" width="156" height="86" role="img">
  <title>${name}</title>
  <rect x=".5" y=".5" width="155" height="85" rx="11" fill="#0b1323" stroke="${color}" stroke-opacity=".55"/>
  <g transform="translate(78 34) rotate(${tilt})">
    <ellipse rx="35" ry="10" fill="none" stroke="${color}" stroke-opacity=".42"/>
    <circle r="2.5" fill="none" stroke="${color}" stroke-opacity=".65"/>
    ${disk}
    <path d="M-35 0 A35 10 0 0 0 35 0" stroke="${color}" stroke-opacity=".77" fill="none"/>
  </g>
  <circle cx="119" cy="22" r="1.4" fill="${color}"/><circle cx="33" cy="47" r="1.2" fill="#dbe7ff" fill-opacity=".7"/>
  <text x="78" y="70" text-anchor="middle" font-family="monospace" font-size="10.5" font-weight="bold" fill="#e8f0ff">${label}</text>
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

export function renderProfileOrrery(readme, data, owner, linesByRepo) {
  const start = readme.indexOf(FIRST);
  const end = readme.indexOf(LAST);
  if (start < 0 || end < start || readme.lastIndexOf(FIRST) !== start || readme.lastIndexOf(LAST) !== end) {
    throw new Error('Expected one ordered profile orrery marker pair');
  }
  const planets = featuredPlanets(data, owner);
  const files = new Map();
  const metric = (name) => linesByRepo && Object.hasOwn(linesByRepo,name) ? linesByRepo[name] : null;
  const maxLines = Math.max(0,...planets.map(({name})=>metric(name) ?? 0));
  const notes = [];
  const links = planets.map((repo, i) => {
    const {name,url} = repo;
    const note = describePlanet(repo, i+1, metric(name));
    notes.push(`- [${name}](${url}): ${note}`);
    const file = `${DIR}/planet-${i + 1}.svg`;
    files.set(file, planetSvg(name, i, metric(name), maxLines));
    return `[![${name}](${file})](${url} "${note}")`;
  });
  const lines = [links.slice(0,4).join(' '), links.slice(4).join(' ')].filter(Boolean);
  lines.push('<details>\n<summary>Planet stats</summary>\n\n' + notes.join('\n') + '\n\n</details>');
  const result = readme.slice(0, start + FIRST.length) + '\n\n' + lines.join('\n\n') + '\n\n' + readme.slice(end);
  return { readme: result, files };
}

// A separate slot: a repo may be both the Sun and one of the newest planets.
export function renderSun(readme, result, owner, total) {
  if (result && (!cleanName(result.name) || !cleanName(owner))) throw new Error('Invalid Sun repository');
  const animationHref = result ? `https://github.com/${owner}/${result.name}`
    : `https://${owner.toLowerCase()}.github.io/${owner}/#inst-orrery`;
  // GitHub renders the artwork as one image, so its single native link targets the Sun.
  readme = readme.replace(/(<!-- profile-animation:link -->\n<a title="Open the Sun repo" href=")[^"]*("><img )/,
    (_, start, end) => start + animationHref + end);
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
  const label = name.length > 33 ? name.slice(0,32)+'…' : name;
  const readmeText = `[![Sun: ${name}](${DIR}/sun.svg)](${href} "Most active public repo over the past 30 days")\n\n**Sun, most active over the past 30 days:** [${name}](${href}) · ${counted.format(lines)} lines changed`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 310 74" width="310" height="74" role="img">
  <title>Sun: ${name}</title>
  <rect x=".5" y=".5" width="309" height="73" rx="12" fill="#0b1323" stroke="#ffc857" stroke-opacity=".72"/>
  <circle cx="40" cy="37" r="25" fill="#ffb84c" fill-opacity=".12"/>
  <circle cx="40" cy="37" r="14" fill="#ffc857"/>
  <circle cx="37" cy="33" r="8" fill="#fff5d3" opacity=".72"/>
  <path d="M40 17v-6m0 52v-6M20 37h-6m52 0h-6M26 23l-4-4m36 36-4-4M54 23l4-4M22 55l4-4" stroke="#ffc857" stroke-linecap="round" stroke-width="1.8"/>
  <text x="79" y="30" font-family="monospace" font-size="10" fill="#ffc857">SUN · MOST LINES CHANGED</text>
  <text x="79" y="51" font-family="monospace" font-size="11" font-weight="bold" fill="#e8f0ff">${label}</text>
</svg>\n`;
  return { readme: readme.slice(0, start+first.length) + '\n\n' + readmeText + '\n\n' + totalText + readme.slice(end), svg };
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
  const result = renderProfileOrrery(readme, data, cfg.login, work?.linesByRepo);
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
