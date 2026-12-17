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
      ? reply([row('first')], true) : new Response(null, { status: 503 })),
    /HTTP 503 on page 2/,
  );
});

test('rejects invalid responses and stops stalled pagination', async () => {
  await assert.rejects(restRepos('TimeLordRaps', async () => reply([{ name: 'invalid' }])), /Invalid repository list/);
  await assert.rejects(restRepos('TimeLordRaps', async () => reply([row('repeated')], true)), /pagination stalled/);
});

