import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const FIRST = '<!-- profile-orrery:start -->';
const LAST = '<!-- profile-orrery:end -->';
const DIR = 'docs/profile-planets';
const COLORS = ['#ffc857', '#46e0ff', '#4ff0b4', '#a287ff', '#ff5f9e', '#ff9f45', '#8fb8ff', '#a1e371'];
const cleanName = (s) => typeof s === 'string' && /^[A-Za-z0-9_.-]+$/.test(s) && s !== '.' && s !== '..';

export function featuredPlanets(data, owner) {
  if (!cleanName(owner) || !Array.isArray(data.repos)) throw new Error('Invalid profile snapshot');
  // Creation date, not push date: a busy old repo should not bury a new one.
  const choices = data.repos.filter((r) => cleanName(r?.name) && !r.private
    && r.name.toLowerCase() !== owner.toLowerCase()
    && r.url === `https://github.com/${owner}/${r.name}`);
  if (!choices.length) throw new Error('No public owner repositories to display');
  return choices.sort((a,b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '')
    || a.name.localeCompare(b.name)).slice(0, COLORS.length);
}

function planetSvg(name, index) {
  const color = COLORS[index];
  const long = name.length > 22;
  const label = long ? name.slice(0,21) + '…' : name;
  const tilt = [-24, -12, 16, -25, 8, 23, -16, 28][index];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 156 86" width="156" height="86" role="img">
  <title>${name}</title>
  <rect x=".5" y=".5" width="155" height="85" rx="11" fill="#0b1323" stroke="${color}" stroke-opacity=".55"/>
  <g transform="translate(78 34) rotate(${tilt})">
    <ellipse rx="35" ry="10" fill="none" stroke="${color}" stroke-opacity=".42"/>
    <circle r="16" fill="${color}" fill-opacity=".16"/>
    <circle r="12" fill="${color}"/>
    <circle cx="-3.5" cy="-3.5" r="5.5" fill="#fff" fill-opacity=".32"/>
    <path d="M-35 0 A35 10 0 0 0 35 0" stroke="${color}" stroke-opacity=".77" fill="none"/>
  </g>
  <circle cx="119" cy="22" r="1.4" fill="${color}"/><circle cx="33" cy="47" r="1.2" fill="#dbe7ff" fill-opacity=".7"/>
  <text x="78" y="70" text-anchor="middle" font-family="monospace" font-size="10.5" font-weight="bold" fill="#e8f0ff">${label}</text>
</svg>\n`;
}

export function renderProfileOrrery(readme, data, owner) {
  const start = readme.indexOf(FIRST);
  const end = readme.indexOf(LAST);
  if (start < 0 || end < start || readme.lastIndexOf(FIRST) !== start || readme.lastIndexOf(LAST) !== end) {
    throw new Error('Expected one ordered profile orrery marker pair');
  }
  const planets = featuredPlanets(data, owner);
  const files = new Map();
  const links = planets.map(({name, url}, i) => {
    const file = `${DIR}/planet-${i + 1}.svg`;
    files.set(file, planetSvg(name, i));
    return `[![${name}](${file})](${url})`;
  });
  const lines = [links.slice(0,4).join(' '), links.slice(4).join(' ')].filter(Boolean);
  const result = readme.slice(0, start + FIRST.length) + '\n\n' + lines.join('\n\n') + '\n\n' + readme.slice(end);
  return { readme: result, files };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  if (process.argv.length !== 3) throw new Error('Usage: node scripts/profile-orrery.mjs <public-snapshot.json>');
  const cfg = JSON.parse(await fs.readFile('profile.config.json', 'utf8'));
  const data = JSON.parse(await fs.readFile(process.argv[2], 'utf8'));
  const result = renderProfileOrrery(await fs.readFile('README.md', 'utf8'), data, cfg.login);
  await fs.mkdir(DIR, { recursive: true });
  for (const [file, svg] of result.files) await fs.writeFile(file, svg);
  await fs.writeFile('README.md', result.readme);
}

