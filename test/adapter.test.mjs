import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { slugFor } from '../server/quotas.mjs';

const exec = promisify(execFile);

test('the exported adapter gives the worker success only for fresh, unique numeric readings', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'qhud-adapter-'));
  copyFileSync(new URL('../server/hud-fetch.mjs', import.meta.url), join(dir, 'fetch.mjs'));
  copyFileSync(new URL('../server/quotas.mjs', import.meta.url), join(dir, '.magpie-quotas.mjs'));
  const id = { provider: 'p', name: 'Plan', kind: 'plan', user: 'a' };
  writeFileSync(join(dir, 'account.json'), JSON.stringify({ ...id, slug: slugFor(id) }));
  let data;
  const requests = new Set();
  const api = createServer((req, res) => { requests.add(`${req.method} ${req.url}`); res.end(JSON.stringify({ data })); });
  await new Promise((resolve) => api.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    api.closeAllConnections();
    await new Promise((done) => api.close(done));
    if (dirname(dir) === tmpdir() && dir.startsWith(join(tmpdir(), 'qhud-adapter-'))) rmSync(dir, { recursive: true });
  });
  const env = { ...process.env, HOME: dir, MAGPIE_CONFIG_DIR: dir, XDG_CACHE_HOME: dir, MAGPIE_ADDR: String(api.address().port) };
  const q = { ...id, readAt: new Date().toISOString(), windows: [{ name: 'Month', used: 12 }] };
  async function run(rows) {
    data = rows;
    return JSON.parse((await exec(process.execPath, [join(dir, 'fetch.mjs')], { env })).stdout);
  }
  assert.deepEqual(await run([q]), { windows: [{ label: 'Month', used_percentage: 12 }] });
  assert.deepEqual(await run([{ ...q, balance: '¥12', windows: [] }]), { error: 'source-unsupported' });
  assert.deepEqual(await run([{ ...q, windows: [{ name: 'Month', amount: 19.79491, limit: 60, unit: 'USD' }] }]),
    { windows: [{ label: 'Month', used_percentage: 19.79491 / 60 * 100 }] });
  assert.deepEqual(await run([{ ...q, windows: [q.windows[0], { name: 'MCP', amount: 14, limit: 4000 },
    { name: 'Image generation', text: true, used: 0 }] }]),
    { windows: [{ label: 'Month', used_percentage: 12 }] });
  assert.deepEqual(await run([{ ...q, windows: [{ name: 'Calls', unlimited: true, used: 0 }] }]), { error: 'source-unsupported' });
  // ref-usage-provider ignores raw.stale/generatedAt and stamps every
  // accepted response with Date.now(). Only its error branch keeps stale data.
  for (const patch of [{ readAt: new Date(Date.now() - 16 * 60_000).toISOString() },
    { readAt: new Date(Date.now() - 14.5 * 60_000).toISOString() },
    { readAt: null }, { readAt: 'bad' }, { readAt: new Date(Date.now() + 90_000).toISOString() },
    { asOf: q.readAt }, { error: 'vendor API key diagnostics' }]) {
    assert.deepEqual(await run([{ ...q, ...patch }]), { error: 'fetch' });
  }
  for (const rows of [[q, { ...q }], [{ ...q, user: 'b' }], [{ ...q, from: 'remote' }], []]) {
    assert.deepEqual(await run(rows), { error: 'source-missing' });
  }
  // Both exports can run while the host is stopped. A known off source must
  // disappear even if the gateway and the offline export still have a reading.
  writeFileSync(join(dir, 'providers.json'), JSON.stringify({ providers: [{ id: id.provider, off: true }] }));
  assert.deepEqual(await run([q]), { error: 'source-missing' });
  copyFileSync(new URL('../server/hud-statusline.mjs', import.meta.url), join(dir, 'line.mjs'));
  writeFileSync(join(dir, '.magpie-statusline.json'), JSON.stringify({ port: api.address().port, accounts: [{
    ...id, snapshot: { readAt: q.readAt, windows: [{ label: 'Month', used_percentage: 12 }] },
  }] }));
  const line = async (overrides = {}) => {
    const child = exec(process.execPath, [join(dir, 'line.mjs')], { env: { ...env, ...overrides } });
    child.child.stdin.end('{}');
    return (await child).stdout;
  };
  assert.equal(await line(), '');
  assert.equal(await line({ MAGPIE_ADDR: '1' }), '');
  writeFileSync(join(dir, 'providers.json'), JSON.stringify({ providers: [{ id: id.provider }] }));
  assert.match(await line(), /12%/);
  assert.deepEqual([...requests], ['GET /v1/magpie/quotas?kept=1']);
});


test("the adapter finds magpie's folder on every OS, not %APPDATA%", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'qhud-adapter-win-'));
  copyFileSync(new URL('../server/hud-fetch.mjs', import.meta.url), join(dir, 'fetch.mjs'));
  copyFileSync(new URL('../server/quotas.mjs', import.meta.url), join(dir, '.magpie-quotas.mjs'));
  const id = { provider: 'p', name: 'Plan', kind: 'plan', user: 'a' };
  writeFileSync(join(dir, 'account.json'), JSON.stringify({ ...id, slug: slugFor(id) }));
  const api = createServer((req, res) => res.end(JSON.stringify({ data: [{ ...id, readAt: new Date().toISOString(), windows: [{ name: 'Month', used: 12 }] }] })));
  await new Promise((resolve) => api.listen(0, '127.0.0.1', resolve));
  t.after(async () => { api.closeAllConnections(); await new Promise((done) => api.close(done)); rmSync(dir, { recursive: true, force: true }); });
  const config = join(dir, '.config', 'magpie');
  mkdirSync(config, { recursive: true });
  writeFileSync(join(config, 'settings.json'), JSON.stringify({ port: api.address().port }));
  const env = { ...process.env, HOME: dir, XDG_CONFIG_HOME: join(dir, '.config'), XDG_CACHE_HOME: dir,
    APPDATA: join(dir, 'appdata-should-not-be-used'), MAGPIE_CONFIG_DIR: undefined, MAGPIE_ADDR: undefined };
  const out = JSON.parse((await exec(process.execPath, [join(dir, 'fetch.mjs')], { env })).stdout);
  assert.deepEqual(out, { windows: [{ label: 'Month', used_percentage: 12 }] });
});
