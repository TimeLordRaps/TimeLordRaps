// Loads the profile snapshot written by the scheduled workflow, falling back to the
// copy that ships with the site so the page always has something real to show.

import { CONFIG } from './config.js';
import { PLANET_LIMIT } from '../lib/orbital-map.mjs';

const SOURCES = () => [`${CONFIG.assetBase}/data/profile.json`, new URL('../data/profile.sample.json', import.meta.url).href];

function valid(d) {
  return d && d.contrib && Array.isArray(d.contrib.weeks) && d.contrib.weeks.length > 20 && Array.isArray(d.repos);
}

/** Resolves to the parsed document, or null on any failure; never rejects. */
async function getJson(url, ms, validate = valid) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetch(url, { cache: 'no-cache', signal: ctl.signal });
    if (!res.ok) return null;
    const data = await res.json();
    return validate(data) ? data : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function loadProfile() {
  const [liveUrl, bundledUrl] = SOURCES();
  // the bundled copy is requested at the same time, so a slow or blocked network only ever costs
  // the short wait for the live snapshot
  const bundled = getJson(bundledUrl, 6000);
  const [live, orbitalWork] = await Promise.all([getJson(liveUrl, 2500),loadOrbitalWork()]);

  if (live) return { data: { ...live, orbitalWork }, source: 'live' };
  const data = await bundled;
  if (data) return { data: { ...data, orbitalWork }, source: 'bundled' };
  throw new Error('no profile data available');
}

export async function loadOrbitalWork(timeout = 2500, artworkVersion) {
  if(artworkVersion && !/^[0-9a-f]{12}$/.test(artworkVersion)) return Promise.resolve(null);
  const file=artworkVersion ? `click-maps/${artworkVersion}.json` : 'orbit-data.json';
  const workUrl = `https://raw.githubusercontent.com/${CONFIG.login}/${CONFIG.login}/main/docs/profile-planets/${file}`;
  const validate = (d) =>
    !!d && (!artworkVersion || d.artworkVersion===artworkVersion) && Array.isArray(d.planets) && d.planets.length <= PLANET_LIMIT && d.planets.every(n=>typeof n==='string')
    && d.linesByRepo && typeof d.linesByRepo==='object'
    && (!d.sun || (typeof d.sun.name==='string' && Number.isSafeInteger(d.sun.lines) && d.sun.lines>0));
  if(artworkVersion) {
    const local = new URL('../profile-assets/'+file, import.meta.url).href;
    const data = await getJson(local, timeout, validate);
    if(data) return data;
  }
  return getJson(workUrl, timeout, validate);
}
