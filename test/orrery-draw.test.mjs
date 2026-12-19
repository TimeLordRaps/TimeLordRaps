import test from 'node:test';
import assert from 'node:assert/strict';
import { REGISTRY } from '../site/js/instruments.js';

test('Orrery first frame draws the linked Sun when live work data is present', () => {
  const sun = { isSun: true, r: { name: 'verifier' }, link: {style:{}} };
  const state = { planets: [], belt: [], sun, spin: 0, tilt: 0 };
  const ctx = new Proxy({}, {get(obj, key) {
    if (key in obj) return obj[key];
    if (key === 'createRadialGradient') return () => ({ addColorStop() {} });
    return () => {};
  }});
  const orrery = REGISTRY.find(x => x.id === 'orrery');
  orrery.draw(ctx, 640, 320, state, {clock:{ms:()=>0}}, 0);
  assert.equal(sun.link.style.visibility, 'visible');
  assert.match(sun.link.style.width, /^[0-9.]+px$/);
  assert.ok(state.geometry && sun.sx === 320);
});
