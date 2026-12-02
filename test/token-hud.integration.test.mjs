// Run this compatibility test against a local token-hud checkout by setting
// TOKEN_HUD_SOURCE to the repository root. All writes go to a temporary home.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { doExport } from '../server/service.mjs';
import { describeAll } from '../server/quotas.mjs';

const source = process.env.TOKEN_HUD_SOURCE;
const exec = promisify(execFile);

test('upstream worker and renderer distinguish fresh, stale and replaced accounts', { skip: !source || process.platform !== 'darwin' }, async t => {
  const home = mkdtempSync(join(tmpdir(), 'quota-hud-contract-'));
  const claude = join(home, '.claude');
  const hud = join(claude, 'hud');
  mkdirSync(hud, { recursive: true });
  for (const name of ['statusline.mjs', 'hud-runtime.mjs', 'source-readers.mjs', 'ref-usage-provider.mjs']) {
    copyFileSync(join(source, 'Sources/TokenHUD/mjs', name), join(hud, name));
  }
  writeFileSync(join(hud, 'envs.json'), '{}');
  writeFileSync(join(claude, 'settings.json'), JSON.stringify({ env: { TEST_PRESERVE: 'yes' } }));
  let row = { provider: 'demo', kind: 'subscription', name: 'Demo', user: 'alice', readAt: new Date().toISOString(), windows: [{ name: '5 hours', used: 28 }] };
  const api = createServer((req, res) => {
    assert.equal(req.url, '/v1/magpie/quotas?kept=1');
    res.end(JSON.stringify({ data: [row] }));
  });
  await new Promise(resolve => api.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => api.close(resolve)));
  const env = { HOME: home, PATH: process.env.PATH, CLAUDE_CONFIG_DIR: claude, TOKENHUD_HUD_DIR: hud,
    XDG_CONFIG_HOME: join(home, '.config'), QHUD_STATE_DIR: join(home, 'state'), MAGPIE_ADDR: `127.0.0.1:${api.address().port}` };
  const [account] = describeAll([row]);
  const result = await doExport(env, 'hud', [account.slug]);
  const slug = result.written[0].slug;
  const cachePath = join(hud, `.${slug}-hud-cache.json`);
  const readCache = () => JSON.parse(readFileSync(cachePath, 'utf8'));
  async function run(script, ...args) {
    const child = exec(process.execPath, [join(hud, script), ...args], { env, cwd: home, timeout: 7000 });
    child.child.stdin.end('{}');
    return (await child).stdout.replace(/\x1b\[[\d;]*m/g, '');
  }
  function expire() {
    const cache = readCache();
    cache.lastAttemptAt = Date.now() - 120_000;
    writeFileSync(cachePath, JSON.stringify(cache));
  }
  await run('ref-usage-provider.mjs', slug);
  const fresh = readCache();
  assert.equal(fresh.windows[0].used_percentage, 28);
  assert.equal(fresh.stale, false);
  assert.match(await run('statusline.mjs'), /28%/);
  row = { ...row, readAt: new Date(Date.now() - 86_400_000).toISOString(), windows: [{ name: '5 hours', used: 63 }] };
  expire();
  await run('ref-usage-provider.mjs', slug);
  assert.equal(readCache().stale, true);
  assert.equal(readCache().generatedAt, fresh.generatedAt);
  row = { ...row, user: 'bob', readAt: new Date().toISOString(), windows: [{ name: '5 hours', used: 94 }] };
  expire();
  await run('ref-usage-provider.mjs', slug);
  assert.ok(readCache().error);
  assert.doesNotMatch(await run('statusline.mjs'), /94%/);
  await doExport(env, 'hud', []);
  assert.equal(JSON.parse(readFileSync(join(claude, 'settings.json'))).env.TEST_PRESERVE, 'yes');
  assert.equal(JSON.parse(readFileSync(join(hud, 'envs.json')))[slug], undefined);
});
