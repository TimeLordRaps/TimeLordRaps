import test from 'node:test';
import assert from 'node:assert/strict';
import { restRepos } from '../scripts/fetch-data.mjs';

const row = (name, extra = {}) => ({
  name, private: false, visibility: 'public', owner: { login: 'TIMELORDRAPS' },
  pushed_at: '2026-12-17T00:00:00Z', created_at: '2026-12-16T00:00:00Z', ...extra,
});
const reply = (rows, more = false) => new Response(JSON.stringify(rows), {
  headers: more ? { Link: '<https://api.github.com/any>; rel="next"' } : {},
});

test('auto-discovers every public owned repo, including a new one beyond 100', async () => {
  const called = [];
  const got = await restRepos('TimeLordRaps', async (url, options) => {
    assert.equal(url.origin, 'https://api.github.com');
    assert.equal(url.pathname, '/users/TimeLordRaps/repos');
    assert.equal(url.searchParams.get('type'), 'owner');
    assert.ok(!new Headers(options.headers).has('authorization'));
    called.push(url.searchParams.get('page'));
    return called.length === 1
      ? reply(Array.from({ length: 100 }, (_, i) => row('repo-' + i)), true)
      : reply([
          row('open-embryology-sim'), row('fork', { fork: true }), row('old', { archived: true }),
          row('private', { private: true }), row('internal', { visibility: 'internal' }),
          row('other-owner', { owner: { login: 'elsewhere' } }), row('REPO-99'),
        ]);
  });
  assert.deepEqual(called, ['1', '2']);
  assert.equal(got.length, 103);
  assert.equal(got.find(r => r.name === 'open-embryology-sim').url, 'https://github.com/TimeLordRaps/open-embryology-sim');
  assert.equal(got.find(r => r.name === 'fork').fork, true);
  assert.equal(got.find(r => r.name === 'old').archived, true);
  assert.ok(!got.some(r => ['private', 'internal', 'other-owner'].includes(r.name)));
});

test('does not publish an incomplete inventory after a later-page failure', async () => {
  await assert.rejects(
    restRepos('TimeLordRaps', async url => url.searchParams.get('page') === '1'
      ? reply([row('first')], true) : new Response(null, { status: 503 }), { sleep: async () => {} }),
    /HTTP 503 on page 2/,
  );
});

test('rejects invalid responses and stops stalled pagination', async () => {
  await assert.rejects(restRepos('TimeLordRaps', async () => reply([{ name: 'invalid' }])), /Invalid repository list/);
  await assert.rejects(restRepos('TimeLordRaps', async () => reply([row('repeated')], true)), /pagination stalled/);
});


test('workflow token uses the public user endpoint and still filters private or foreign rows', async () => {
  const got = await restRepos('TimeLordRaps', async (url, options) => {
    assert.equal(url.pathname, '/users/TimeLordRaps/repos');
    assert.equal(new Headers(options.headers).get('authorization'), 'Bearer fixture-token');
    assert.equal(options.redirect, 'error');
    return reply([row('public-repo'), row('secret-fixture', { private: true, visibility: 'private' }),
      row('internal-fixture', { visibility: 'internal' }), row('foreign-fixture', { owner: { login: 'other' } })]);
  }, { publicToken: 'fixture-token' });
  assert.deepEqual(got.map(r => r.name), ['public-repo']);
});

test('bounded rate-limit retry; permanent and long retry failures preserve old snapshot', async () => {
  let attempts = 0;
  const sleeps = [];
  const got = await restRepos('TimeLordRaps', async () => ++attempts === 1
    ? new Response(null, { status: 429, headers: { 'Retry-After': '1' } })
    : reply([row('public-repo')]), { sleep: async ms => sleeps.push(ms) });
  assert.equal(got.length, 1);
  assert.deepEqual(sleeps, [1000]);
  attempts = 0;
  await assert.rejects(restRepos('TimeLordRaps', async () => {
    attempts++;
    return new Response(null, { status: 403, headers: { 'Retry-After': '600' } });
  }, { sleep: async () => assert.fail('must not wait for hard limits') }), /HTTP 403/);
  assert.equal(attempts, 1);
});
