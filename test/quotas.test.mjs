import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { accountStatusRevision, enabledQuotaRows } from '../server/quotas.mjs';
import { allowanceWindows, describe, describeAll, freshMs, freshness, matchQuota, resetSeconds, shortWindow, slugFor, toHudWindows, toWindows } from '../server/quotas.mjs';
import { keptQuotas, refreshQuotas } from '../server/magpie.mjs';

const now = Date.now();
const stamp = (offset) => new Date(now + offset).toISOString();
const codex = {
  provider: 'codex', name: 'Codex', kind: 'subscription', plan: 'prolite', user: 'a@example.com',
  windows: [
    { name: '7 days', used: 15, remaining: 85, resetsAt: stamp(123_000) },
    { name: 'Image generation', used: 0, remaining: 100, display: 'Unknown', text: true },
  ], readAt: stamp(-5_000),
};
const clinepass = {
  provider: 'clinepass', name: 'ClinePass', kind: 'balance', balance: '¥7.50',
  windows: [{ name: '5 hours', used: 4, remaining: 96 }, { name: 'Weekly', used: 1, remaining: 99 }, { name: 'Month', used: 52, remaining: 48 }],
};
const ollama = {
  provider: 'ollama-cloud', name: 'Cloud plan', kind: 'plan',
  windows: [{ name: 'Month', amount: 19.79491, limit: 60, unit: 'USD', used: 32.99151666666667, remaining: 67.00848333333333 }],
};

test('installed account slugs survive aliases and plans but distinguish identity fields', () => {
  assert.equal(slugFor(codex), slugFor({ ...codex, alias: 'Main', plan: 'another plan', from: '' }));
  assert.match(slugFor(codex), /^mqp-codex-[0-9a-f]{8}$/);
  assert.match(slugFor({ ...codex, provider: 'group/smart' }), /^mqp-group-smart-[0-9a-f]{8}$/);
  for (const key of ['provider', 'from', 'kind', 'name', 'user']) {
    assert.notEqual(slugFor(codex), slugFor({ ...codex, [key]: 'other' }));
  }
  assert.notEqual(slugFor({ provider: 'A\0B', kind: 'C' }), slugFor({ provider: 'A', kind: 'B\0C' }));
});

test('only the exact unique account can answer an export', () => {
  const d = describe(codex);
  const b = { ...codex, user: 'b@example.com' };
  assert.equal(matchQuota(d, [b, codex]), codex);
  assert.equal(matchQuota(d, [b]), null);
  assert.equal(matchQuota(d, [codex, { ...codex }]), null);
  assert.equal(matchQuota({ ...d, slug: slugFor(b) }, [codex]), null);
  assert.deepEqual(describeAll([codex, b]).map(a => a.slug), [slugFor(codex), slugFor(b)]);
  const shown = describeAll([codex, b, { ...codex, alias: 'another copy' }]);
  assert.deepEqual(shown.map((a) => a.user), [b.user]);
});

test('labels stay unique across repeated local names and remote machines', () => {
  const all = describeAll([codex, ...['x', 'y', 'z'].map((from) => ({ ...codex, from }))]);
  assert.equal(all.length, 4);
  assert.equal(new Set(all.map((a) => a.label)).size, all.length);
});

test('retained Codex, ClinePass and Ollama shapes yield only measured allowance windows', () => {
  const wallet = { ...ollama, kind: 'balance', windows: [], balance: '$7.50' };
  const accounts = describeAll([wallet, codex, clinepass, ollama], now);
  assert.deepEqual(accounts.map(a => a.label), ['Codex', 'ClinePass', 'Cloud plan']);
  assert.deepEqual(accounts[0].windows, [{ label: '7d', used_percentage: 15, resets_at: Math.round(Date.parse(stamp(123_000)) / 1000) }]);
  assert.deepEqual(accounts[1].windows, [
    { label: '5h', used_percentage: 4 }, { label: 'Weekly', used_percentage: 1 }, { label: 'Month', used_percentage: 52 },
  ]);
  assert.ok(!Object.hasOwn(accounts[1], 'balance'));
  const month = accounts[2].windows[0];
  assert.ok(Math.abs(month.used_percentage - 32.99151666666667) < 1e-12);
  assert.deepEqual([month.amount, month.limit, month.unit], [19.79491, 60, 'USD']);
  assert.deepEqual(toHudWindows(accounts[2]), [{ label: 'Month', used_percentage: month.used_percentage }]);
  assert.equal(describe(wallet).hudSupported, false);
  const separateCap = { ...wallet, windows: [{ name: 'Weekly', used: 9 }] };
  const separate = describeAll([ollama, separateCap]);
  assert.equal(separate.length, 2);
  assert.notEqual(separate[0].slug, separate[1].slug);
  assert.deepEqual(separate.map(a => a.kind), ['plan', 'balance']);
});

test('counted windows use a measured ratio, including genuine zero and sub-percent usage', () => {
  const rows = toWindows({ windows: [
    { name: 'Monthly requests', amount: 14, limit: 4000, unit: 'calls' },
    { name: 'Calls', amount: 0, limit: 4000 }, { name: 'No count', used: 0, limit: 4000 },
    { name: '5 hours', used: 0, resetsAt: stamp(-1) }, { name: 'Over cap', amount: 12, limit: 10 },
  ] }, now);
  assert.deepEqual(rows, [
    { label: 'Monthly requests', amount: 14, limit: 4000, unit: 'calls', used_percentage: 14 / 4000 * 100 },
    { label: 'Calls', amount: 0, limit: 4000, used_percentage: 0 }, { label: 'No count', used_percentage: 0 },
    { label: '5h', used_percentage: 0 }, { label: 'Over cap', amount: 12, limit: 10, used_percentage: 100 },
  ]);
  assert.equal(resetSeconds('later', now), null);
  assert.equal(shortWindow('30 days'), '30d');
  assert.equal(shortWindow(''), '额度');
});

test('text, unlimited, wallet, one-sided counts and invalid readings cannot fabricate a share', () => {
  const a = describe({ ...codex, windows: [codex.windows[1],
    { name: 'Usage', used: 0, unlimited: true }, { name: 'Wallet', used: 0, remaining: 100, balance: 0, unit: 'credits' },
    { name: 'Balance', used: 0, balance: null }, { display: 'Unknown', used: 0 },
    { amount: 2 }, { limit: 40 }, { amount: 2, limit: 0 }, { amount: -1, limit: 100 },
    { used: 0, amount: null, limit: 100 }, { used: 0, limit: 0 }, { used: 0, amount: -1, limit: 100 },
    ...[null, false, '', ' ', [], {}, -1, 120, Infinity, NaN].map(used => ({ name: 'Invalid', used })),
  ] });
  assert.deepEqual(a.windows, []);
  assert.deepEqual(toHudWindows(a), []);
  assert.deepEqual(describeAll([{ ...codex, error: 'vendor disconnected', windows: [] }]), []);
});

test('v0.2.0 normalized rows discard wallets and placeholders and recover counted caps offline', () => {
  const rows = allowanceWindows([
    { label: '7d', used_percentage: 96.4, resets_at: 1900000000 }, { label: 'Monthly', amount: 19.79, limit: 60, unit: 'USD' },
    { label: 'Image generation', text: 'Unknown' }, { label: 'Usage', text: 'Unlimited' }, { label: 'Wallet', balance: 0 },
    { label: 'Partial', amount: 3 }, { label: 'Partial', limit: 5 }, { label: 'Invalid', used_percentage: null },
  ]);
  assert.deepEqual(rows, [
    { label: '7d', used_percentage: 96.4, resets_at: 1900000000 },
    { label: 'Monthly', amount: 19.79, limit: 60, unit: 'USD', used_percentage: 19.79 / 60 * 100 },
  ]);
  assert.deepEqual(allowanceWindows(rows), rows);
});

test('freshness uses the reading time and Magpie failure/deferred flags', () => {
  assert.equal(freshness({ readAt: stamp(-freshMs + 1) }, now), 'fresh');
  assert.equal(freshness({ readAt: stamp(-freshMs) }, now), 'stale');
  for (const readAt of [null, 'bad', stamp(1000)]) assert.equal(freshness({ readAt }, now), 'unknown');
  for (const flag of [{ readDeferred: true }, { asOf: stamp(-1) }, { stale: true }]) {
    assert.equal(freshness({ readAt: stamp(-1), ...flag }, now), 'stale');
  }
  assert.equal(freshness({ error: 'limit', readAt: stamp(-1000) }, now), 'error');
});

test('kept reports follow Magpie provider, key, login and plugin switches independently of cached quota windows', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'qhud-switches-'));
  const cache = join(dir, 'cache');
  mkdirSync(cache);
  t.after(() => rmSync(dir, { recursive: true }));
  const put = (file, data) => writeFileSync(join(dir, file), JSON.stringify(data));
  const row = (provider, user, kind = 'subscription') => ({ ...codex, provider, user, kind });
  const rows = [row('hidden', ''), row('zcode', 'one'), row('codex', 'own'), row('codex', 'off'),
    row('codex', 'spare'), row('keyplan', 'Team', 'plan'), row('keyplan', 'spare', 'balance'),
    row('codex', 'paused'), row('unknown', 'off'), { ...row('hidden', ''), from: 'elsewhere' }];
  const api = createServer((req, res) => res.end(JSON.stringify({ data: rows })));
  await new Promise(done => api.listen(0, '127.0.0.1', done));
  t.after(() => { api.closeAllConnections(); return new Promise(done => api.close(done)); });
  const env = { HOME: dir, MAGPIE_CONFIG_DIR: dir, MAGPIE_ADDR: String(api.address().port) };
  const revision = accountStatusRevision(env);
  put('providers.json', { providers: [null, { id: 'hidden', off: true }, { id: 'keyplan', keyName: 'Team',
    keys: [{ name: 'spare', off: true }, { name: 'Team', off: true }] }, { id: 'codex' }] });
  put('logins.json', [{ agent: 'codex', user: 'own' }]);
  put('cache/providers-state.json', { version: 'test', providers: { providers: [
    { id: 'codex', off: true, account: { logins: [{ user: 'OWN', active: true, on: true },
      { user: 'off', on: false }, { user: 'spare', active: false, on: true }, { user: 'paused', on: true, paused: true }] } },
    { id: 'keyplan', keyList: [{ name: 'Team', on: false }, { name: 'spare', on: true }] },
  ], plugins: [{ id: 'zcode', spec: 'auth-plugin' }] } });
  put('plugins.json', { plugins: [{ spec: 'auth-plugin', off: true }] });
  assert.notEqual(accountStatusRevision(env), revision);
  const expected = [rows[2], rows[4], rows[5], rows[8], rows[9]];
  assert.deepEqual(await keptQuotas(env), expected);
  writeFileSync(join(dir, 'providers.json'), '{broken');
  assert.deepEqual(await keptQuotas(env), expected);
  put('plugins.json', { plugins: [{ spec: 'auth-plugin' }] });
  assert.ok((await keptQuotas(env)).some(q => q.provider === 'zcode'));
  put('cache/providers-state.json', { providers: { providers: [] } });
  put('migrations.json', { zcode: { state: 'plugin', package: 'auth-plugin' } });
  put('plugin-providers.json', [{ id: 'zcode', spec: 'auth-plugin' }, { id: 'zcode', spec: 'other-plugin' }]);
  put('plugins.json', { plugins: [{ spec: 'auth-plugin', off: true }, { spec: 'other-plugin' }] });
  assert.deepEqual(enabledQuotaRows([rows[1]], env), [rows[1]]);
  put('plugins.json', { plugins: [{ spec: 'auth-plugin', off: true }, { spec: 'other-plugin', off: true }] });
  assert.deepEqual(enabledQuotaRows([rows[1]], env), []);
  put('cache/providers-state.json', { providers: { providers: [{ id: 'codex', account: { logins: [{ user: 'spare', on: false }] } }] } });
  put('logins.json', [{ agent: 'codex', user: 'spare' }, { agent: 'codex', user: 'own', on: true }]);
  utimesSync(join(dir, 'logins.json'), new Date(), new Date(Date.now() + 1000));
  assert.deepEqual(enabledQuotaRows([rows[4]], env), []);
  put('logins.json', [{ agent: 'codex', user: 'spare', on: true }]);
  utimesSync(join(dir, 'logins.json'), new Date(), new Date(Date.now() + 2000));
  assert.deepEqual(enabledQuotaRows([rows[4]], env), [rows[4]]);
});

test('manual refresh reads the canonical kept report after refreshing internal cards', async (t) => {
  const calls = [];
  const api = createServer((req, res) => {
    calls.push(`${req.method} ${req.url}`);
    res.end(JSON.stringify({ data: req.method === 'POST' ? [{ Name: 'internal card' }] : [codex] }));
  });
  await new Promise((done) => api.listen(0, '127.0.0.1', done));
  t.after(() => { api.closeAllConnections(); return new Promise((done) => api.close(done)); });
  // The status filters read Magpie's local account switches, so the HTTP-shape
  // test runs against an empty sandbox rather than the developer's own accounts.
  const home = mkdtempSync(join(tmpdir(), 'qhud-refresh-'));
  const isolated = { MAGPIE_ADDR: String(api.address().port), HOME: home, XDG_CONFIG_HOME: join(home, '.config'), XDG_CACHE_HOME: join(home, '.cache') };
  assert.deepEqual(await refreshQuotas(isolated), [codex]);
  assert.deepEqual(calls, ['POST /v1/magpie/quotas/refresh', 'GET /v1/magpie/quotas?kept=1']);
});


test('tool quotas stay out of model allowances for live and cached readings', () => {
  const model = { name: 'Weekly', used: 9 };
  const tool = { name: 'MCP · Month', amount: 14, limit: 4000, used: 0.35 };
  assert.deepEqual(toWindows({ windows: [model, tool] }), [{ label: 'Weekly', used_percentage: 9 }]);
  assert.deepEqual(allowanceWindows([{ label: 'MCP月', used_percentage: .35 }, { label: 'MCP · Month', used_percentage: .35 }]), []);
});
