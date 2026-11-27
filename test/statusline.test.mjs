import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const sandbox = mkdtempSync(join(tmpdir(), 'qhud-line-'));
const env = {
  HOME: sandbox,
  XDG_CONFIG_HOME: join(sandbox, '.config'),
  CLAUDE_CONFIG_DIR: join(sandbox, '.claude'),
};
const claude = join(sandbox, '.claude');
const hud = join(claude, 'hud');
const magpie = join(sandbox, '.config', 'magpie');

const quota = {
  provider: 'zcode', name: 'ZCode', kind: 'subscription', user: 'ZCode',
  windows: [
    { name: '5 hours', used: 62, remaining: 38 },
    { name: 'Weekly', used: 91, remaining: 9, resetsAt: '2026-11-18T02:46:39Z' },
  ],
  readAt: new Date().toISOString(),
};

let data = [quota];
let hang = false;
let lastRequestAt = 0;
const requests = new Set();
const api = createServer((req, res) => {
  lastRequestAt = Date.now();
  requests.add(`${req.method} ${req.url}`);
  if (hang) return;
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify({ data }));
});
await new Promise((r) => api.listen(0, '127.0.0.1', r));
const port = api.address().port;

mkdirSync(join(hud, 'providers', 'glm-4'), { recursive: true });
mkdirSync(magpie, { recursive: true });
writeFileSync(join(hud, 'statusline.mjs'), '// the HUD\n');
writeFileSync(join(hud, 'envs.json'), JSON.stringify({ _schemaVersion: 2, 'glm-4': { schemaVersion: 2, managedBy: 'quotanest', label: 'GLM' } }));
writeFileSync(join(magpie, 'settings.json'), JSON.stringify({ port }));
writeFileSync(join(claude, 'settings.json'), JSON.stringify({
  env: { ACCOUNT_ENVS: 'glm-4' },
  statusLine: { type: 'command', command: 'echo old-line' },
}, null, 2));

const { exportHud, removeHud } = await import('../server/hud.mjs');
// runNode runs the status line the way Claude Code does: the session's
// JSON on stdin, its text on stdout.
function runNode(file, childEnv, input = '{}') {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [file], { env: childEnv });
    let out = '', err = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(`exit ${code}: ${err}`))));
    child.stdin.end(input);
  });
}
const { describeAll } = await import('../server/quotas.mjs');

test('the status line runs what it replaced and adds the accounts', async () => {
  const accounts = describeAll([quota], Date.now());
  exportHud({ accounts, mode: 'statusline', env, now: Date.now() });
  const out = await runNode(join(hud, '.magpie-statusline.mjs'), { ...process.env, ...env });
  const plain = out.replace(/\x1b\[[0-9;]*m/g, '');
  assert.match(plain, /^old-line/);
  assert.match(plain, /ZCode 5h 62% Weekly 91%/);
  removeHud({ env });
});

test('an offline gateway preserves the previous line and marks the export snapshot stale', async () => {
  const accounts = describeAll([quota], Date.now());
  exportHud({ accounts, mode: 'statusline', env, now: Date.now() });
  const out = await runNode(join(hud, '.magpie-statusline.mjs'), { ...process.env, ...env, MAGPIE_ADDR: '127.0.0.1:1' });
  assert.match(out, /^old-line/);
  const plain = out.replace(/\x1b\[[0-9;]*m/g, '');
  assert.match(plain, /ZCode 5h 62% Weekly 91% 离线 · 旧读数/);
  removeHud({ env });
});

test('a previous command that fails contributes nothing', async () => {
  writeFileSync(join(claude, 'settings.json'), JSON.stringify({
    env: { ACCOUNT_ENVS: 'glm-4' },
    statusLine: { type: 'command', command: 'exit 3' },
  }, null, 2));
  const accounts = describeAll([quota], Date.now());
  exportHud({ accounts, mode: 'statusline', env, now: Date.now() });
  const out = await runNode(join(hud, '.magpie-statusline.mjs'), { ...process.env, ...env });
  assert.match(out, /ZCode/);
  removeHud({ env });
});

test('offline snapshots expire 24 hours after the reading', async () => {
  writeFileSync(join(claude, 'settings.json'), JSON.stringify({ env: {} }, null, 2));
  const accounts = describeAll([{ ...quota, readAt: new Date(Date.now() - 25 * 3600_000).toISOString() }]);
  exportHud({ accounts, mode: 'statusline', env, now: Date.now() });
  const out = await runNode(join(hud, '.magpie-statusline.mjs'), { ...process.env, ...env, MAGPIE_ADDR: '127.0.0.1:1' });
  assert.match(out, /ZCode 离线 · 额度未知/);
  assert.doesNotMatch(out, /%/);
  removeHud({ env });
});

test('the wrapper never substitutes another account or a cached reading for a missing source', async () => {
  const accounts = describeAll([quota]);
  exportHud({ accounts, mode: 'statusline', env });
  try {
    for (const rows of [[{ ...quota, user: 'other' }], [quota, { ...quota }], []]) {
      data = rows;
      const out = await runNode(join(hud, '.magpie-statusline.mjs'), { ...process.env, ...env });
      assert.match(out, /来源不可用/);
      assert.doesNotMatch(out, /%/);
    }
  } finally { data = [quota]; removeHud({ env }); }
});

test('the wrapper preserves stdin, filters placeholders, and renders every measured share with error state', async () => {
  writeFileSync(join(claude, 'settings.json'), JSON.stringify({ statusLine: { type: 'command', command: 'cat' } }));
  const reading = { ...quota, balance: '¥3.26', error: 'auth failed', windows: [
    { name: 'Daily', used: 0, text: true, display: 'Pending' },
    { name: 'Calls', used: 0, unlimited: true }, { name: 'Keys', amount: null, limit: 10 },
    { name: 'Wallet', used: 0, balance: 0, unit: 'credits' },
    { name: 'MCP · Month', amount: 14, limit: 4000 },
    { name: 'Month', amount: 19.79491, limit: 60, unit: 'USD' },
  ] };
  data = [reading];
  exportHud({ accounts: describeAll(data), mode: 'statusline', env });
  try {
    const out = await runNode(join(hud, '.magpie-statusline.mjs'), { ...process.env, ...env }, 'session data');
    const plain = out.replace(/\x1b\[[0-9;]*m/g, '');
    assert.match(plain, /^session data \| ZCode Month 32.99% 读取失败/);
    assert.doesNotMatch(plain, /余额|Pending|Unlimited|Wallet|Keys|USD|19.79/);
    assert.deepEqual([...requests], ['GET /v1/magpie/quotas?kept=1']);
  } finally { data = [quota]; removeHud({ env }); }
});

test('offline v0.2.0 snapshots recover counted percentages and ignore legacy wallets', async () => {
  writeFileSync(join(claude, 'settings.json'), JSON.stringify({ statusLine: { type: 'command', command: 'echo preserved' } }));
  exportHud({ accounts: describeAll([quota]), mode: 'statusline', env });
  const path = join(hud, '.magpie-statusline.json');
  const original = readFileSync(path, 'utf8');
  const state = JSON.parse(original);
  state.accounts[0].snapshot = { readAt: new Date().toISOString(), balance: '$7.50', windows: [
    { label: 'Month', amount: 19.79, limit: 60, unit: 'USD' },
    { label: 'Image generation', text: 'Unknown' }, { label: 'Unlimited', text: 'Unlimited' },
    { label: 'Wallet', balance: 0 }, { label: 'Partial', amount: 5 },
  ] };
  state.accounts.push({ provider: 'ollama-cloud', kind: 'balance', name: 'Wallet only',
    snapshot: { readAt: new Date().toISOString(), balance: '$7.50', windows: [] } });
  writeFileSync(path, JSON.stringify(state));
  try {
    const out = await runNode(join(hud, '.magpie-statusline.mjs'), { ...process.env, ...env, MAGPIE_ADDR: '127.0.0.1:1' });
    const plain = out.replace(/\x1b\[[0-9;]*m/g, '');
    assert.match(plain, /^preserved \| ZCode Month 32.98% 离线 · 旧读数/);
    assert.doesNotMatch(plain, /余额|Wallet|Unlimited|Unknown|Partial|USD|19.79|7.50/);
  } finally { writeFileSync(path, original); removeHud({ env }); }
});

test('a hung previous command and gateway are bounded and run concurrently', async () => {
  // The old command outputs first, then remains alive. The wrapper must
  // terminate it (including shell children) while aborting the gateway read.
  const command = `${JSON.stringify(process.execPath)} -e "console.log('start:'+Date.now());setTimeout(()=>{},10000)"`;
  writeFileSync(join(claude, 'settings.json'), JSON.stringify({ statusLine: { type: 'command', command } }));
  exportHud({ accounts: describeAll([quota]), mode: 'statusline', env });
  hang = true;
  const before = Date.now();
  try {
    const out = await runNode(join(hud, '.magpie-statusline.mjs'), { ...process.env, ...env });
    assert.match(out, /^start:\d+/);
    assert.ok(lastRequestAt - Number(/^start:(\d+)/.exec(out)[1]) < 500, 'the gateway read starts before the previous command times out');
    assert.match(out, /离线/);
    assert.ok(Date.now() - before < 2500, 'the wrapper must not wait for a 10s command');
  } finally { hang = false; api.closeAllConnections(); removeHud({ env }); }
});

test.after(() => new Promise((r) => api.close(r)));
