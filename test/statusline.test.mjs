import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const sandbox = mkdtempSync(join(tmpdir(), 'qhud-line-'));
const env = {
  HOME: sandbox,
  XDG_CONFIG_HOME: join(sandbox, '.config'),
  CLAUDE_CONFIG_DIR: join(sandbox, '.claude'),
  QHUD_STATE_DIR: join(sandbox, 'state'),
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
let delayMs = 0;
let lastRequestAt = 0;
const requests = new Set();
const api = createServer((req, res) => {
  lastRequestAt = Date.now();
  requests.add(`${req.method} ${req.url}`);
  if (hang) return;
  const reply = () => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ data })); };
  if (delayMs) setTimeout(reply, delayMs); else reply();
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
const { describeAll, writeReadingsCache } = await import('../server/quotas.mjs');
const cacheFile = join(hud, '.magpie-statusline-cache.json');
const clearCache = () => rmSync(cacheFile, { force: true });

test('the status line runs what it replaced and adds the accounts', async () => {
  const accounts = describeAll([quota], Date.now());
  exportHud({ accounts, mode: 'statusline', env, now: Date.now() });
  const out = await runNode(join(hud, '.magpie-statusline.mjs'), { ...process.env, ...env });
  const plain = out.replace(/\x1b\[[0-9;]*m/g, '');
  assert.match(plain, /^old-line/);
  assert.match(plain, /ZCode 5h 62% Weekly 91%/);
  removeHud({ env });
});

test('an offline gateway without a successful read preserves the previous line and marks the export snapshot stale', async () => {
  clearCache();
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
  clearCache();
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

test('replace preserves the original HUD session/tools/costs and substitutes only quota segments', async () => {
  const original = 'Sonnet | my-project | ctx 45%\nOld account 5h:[██░░░░░░] 10% (1h) | Tools read 2\nAgents idle\nCost Month $3.00';
  const producer = join(sandbox, 'original.mjs');
  writeFileSync(producer, `process.stdout.write(${JSON.stringify(original)});`);
  writeFileSync(join(claude, 'settings.json'), JSON.stringify({ statusLine: { type: 'command', command: `${JSON.stringify(process.execPath)} ${JSON.stringify(producer)}` } }));
  data = [{ ...quota, windows: [{name:'5 hours',used:62,resetsAt:new Date(Date.now()+3*3600_000).toISOString()}, {name:'Weekly',used:91}] }];
  exportHud({ accounts: describeAll(data), mode:'replace', env });
  try {
    const out = await runNode(join(hud, '.magpie-statusline.mjs'), { ...process.env, ...env }, JSON.stringify({model:{display_name:'Must not replace original header'},context_window:{used_percentage:75}}));
    const plain = out.replace(/\x1b\[[0-9;]*m/g,'');
    assert.match(plain, /^Sonnet \| my-project \| ctx 45%/);
    assert.match(plain, /Tools read 2/); assert.match(plain,/Agents idle/); assert.match(plain,/Cost Month \$3.00/);
    assert.match(plain, /ZCode.*5h \[█+░+\] 62% \(3h/);
    assert.match(plain, /周 \[█+░*\] 91%/);
    assert.doesNotMatch(plain, /Old account/, 'the replaced quota field takes its account label with it');
    assert.doesNotMatch(plain, /10%|Must not replace original header/);
    assert.ok(plain.split('\n').length>=4);
  } finally { data=[quota]; removeHud({env}); }
});

test('replacement does not guess at unknown third-party lines and preserves each account on its own line', async () => {
  writeFileSync(join(claude,'settings.json'), JSON.stringify({statusLine:{type:'command',command:'echo custom-content'}}));
  const peer = {...quota,user:'second',name:'Second',provider:'second'};
  data=[quota,peer]; exportHud({accounts:describeAll(data),mode:'replace',env});
  try {
    const plain=(await runNode(join(hud,'.magpie-statusline.mjs'),{...process.env,...env})).replace(/\x1b\[[0-9;]*m/g,'');
    assert.match(plain,/^custom-content\nZCode/);assert.match(plain,/\nSecond/);
  } finally {data=[quota];removeHud({env});}
});

test('without an original status line the plugin renders session information and a valid zero context', async () => {
  writeFileSync(join(claude,'settings.json'),'{}');
  exportHud({accounts:describeAll([quota]),mode:'replace',env});
  try {
    const input={model:{display_name:'Claude Sonnet'},workspace:{current_dir:'/safe/project'},context_window:{used_percentage:0}};
    const plain=(await runNode(join(hud,'.magpie-statusline.mjs'),{...process.env,...env},JSON.stringify(input))).replace(/\x1b\[[0-9;]*m/g,'');
    assert.match(plain,/^Claude Sonnet \| project \| ctx \[░{8}\] 0%\nZCode/);
  } finally {removeHud({env});}
});

test('a gateway slower than 300ms still counts as online', async () => {
  delayMs = 520;
  data = [{ ...quota, readAt: new Date().toISOString() }];
  exportHud({ accounts: describeAll(data), mode: 'statusline', env });
  try {
    const plain = (await runNode(join(hud, '.magpie-statusline.mjs'), { ...process.env, ...env })).replace(/\x1b\[[0-9;]*m/g, '');
    assert.match(plain, /ZCode/);
    assert.match(plain, /62%/);
    assert.doesNotMatch(plain, /离线|旧读数/);
  } finally { delayMs = 0; removeHud({ env }); }
});

test('offline falls back to the last successful read, not the export-time snapshot', async () => {
  const sevenHoursAgo = new Date(Date.now() - 7 * 3600_000).toISOString();
  const stale = [{ ...quota, readAt: sevenHoursAgo }];
  exportHud({ accounts: describeAll(stale), mode: 'replace', env });
  try {
    // One online render records the current readings.
    data = [{ ...quota, windows: [{ name: 'Weekly', used: 33 }], readAt: new Date().toISOString() }];
    const online = (await runNode(join(hud, '.magpie-statusline.mjs'), { ...process.env, ...env })).replace(/\x1b\[[0-9;]*m/g, '');
    assert.match(online, /ZCode.*33%/);
    assert.doesNotMatch(online, /7小时前/);
    // Then the gateway is unreachable: the cached read must win over the snapshot.
    const offline = (await runNode(join(hud, '.magpie-statusline.mjs'), { ...process.env, ...env, MAGPIE_ADDR: '127.0.0.1:1' })).replace(/\x1b\[[0-9;]*m/g, '');
    assert.match(offline, /ZCode/);
    assert.match(offline, /33%/);
    assert.doesNotMatch(offline, /7小时前/);
    assert.match(offline, /离线/);
  } finally { data = [quota]; removeHud({ env }); }
});

test('the cache holds only the exported accounts', async () => {
  const outsider = { ...quota, provider: 'outsider', name: 'Outsider', user: 'other', windows: [{ name: 'Weekly', used: 5 }] };
  data = [quota, outsider];
  exportHud({ accounts: describeAll([quota]), mode: 'statusline', env });
  try {
    await runNode(join(hud, '.magpie-statusline.mjs'), { ...process.env, ...env });
    const cached = JSON.parse(readFileSync(join(hud, '.magpie-statusline-cache.json'), 'utf8'));
    assert.deepEqual(cached.data.map(q => q.provider), ['zcode']);
    assert.equal((readFileSync(join(hud, '.magpie-statusline-cache.json'), 'utf8').match(/outsider/g) || []).length, 0);
  } finally { data = [quota]; removeHud({ env }); }
});

test('a cache published by the service keeps the raw gateway shape the renderer matches', async () => {
  const peer = { ...quota, provider: 'clinepass', name: 'ClinePass', user: 'cp', windows: [{ name: 'Monthly', used: 54 }] };
  const stale = [
    { ...quota, readAt: new Date(Date.now() - 7 * 3600_000).toISOString() },
    { ...peer, readAt: new Date(Date.now() - 7 * 3600_000).toISOString() },
  ];
  exportHud({ accounts: describeAll(stale), mode: 'replace', env });
  try {
    const fresh = [
      { ...quota, windows: [{ name: 'Weekly', used: 27 }], readAt: new Date().toISOString() },
      { ...peer, readAt: new Date().toISOString() },
    ];
    const slugs = describeAll([quota, peer]).map(a => a.slug);
    assert.equal(writeReadingsCache(hud, fresh, slugs), true);
    const plain = (await runNode(join(hud, '.magpie-statusline.mjs'), { ...process.env, ...env, MAGPIE_ADDR: '127.0.0.1:1' })).replace(/\x1b\[[0-9;]*m/g, '');
    assert.match(plain, /ZCode/);
    assert.match(plain, /27%/);
    assert.match(plain, /ClinePass/);
    assert.match(plain, /54%/);
    assert.match(plain, /离线/);
    assert.doesNotMatch(plain, /7小时前/);
  } finally { removeHud({ env }); }
});

test('replacing quota keeps model, directory, context and cost whatever the separator', async () => {
  const separator = join(sandbox, 'separator.mjs');
  const cases = {
    pipes: 'Sonnet | my-project | 5h 82% | Cost $3.00',
    dots: 'Sonnet · my-project · ctx 45% · 5h 82% · Cost $3.00',
    ansi: 'Sonnet\x1b[2m|\x1b[0mmy-project\x1b[2m|\x1b[0m5h 82%',
    counts: 'Sonnet | my-project | retries 3/10',
    chinese: 'Sonnet | my-project | 本周:[██]4%(16h) | 本月:[██]92% | Cost $3.00',
    counted: 'Sonnet | my-project | codex 720小时:[██]0%(29d20h)* | Cost $3.00',
  };
  for (const [name, text] of Object.entries(cases)) {
    writeFileSync(separator, `process.stdout.write(${JSON.stringify(text)});`);
    writeFileSync(join(claude, 'settings.json'), JSON.stringify({ statusLine: { type: 'command', command: `${JSON.stringify(process.execPath)} ${JSON.stringify(separator)}` } }));
    data = [{ ...quota, windows: [{ name: '5 hours', used: 62 }] }];
    exportHud({ accounts: describeAll(data), mode: 'replace', env });
    try {
      const plain = (await runNode(join(hud, '.magpie-statusline.mjs'), { ...process.env, ...env })).replace(/\x1b\[[0-9;]*m/g, '');
      assert.match(plain, /Sonnet/, `${name}: model kept`);
      assert.match(plain, /my-project/, `${name}: directory kept`);
      if (name !== 'counts') assert.match(plain, /Cost|my-project/, `${name}: rest kept`);
      if (name === 'dots') assert.match(plain, /ctx 45%/, 'context is not a quota window');
      if (name === 'counts') assert.match(plain, /retries 3\/10/, 'an unrelated count is not a quota window');
      if (name === 'chinese') { assert.doesNotMatch(plain, /4%|92%/); assert.match(plain, /Cost \$3\.00/); }
      if (name === 'counted') { assert.doesNotMatch(plain, /720小时|0%\(29d/); assert.match(plain, /Cost \$3\.00/); }
      assert.match(plain, /ZCode/, `${name}: quota replaced`);
      if (name !== 'counts') assert.doesNotMatch(plain, /82%/, `${name}: old quota segment gone`);
    } finally { removeHud({ env }); }
  }
  data = [quota];
});

test('a reading older than a day is unknown even while the gateway answers', async () => {
  data = [{ ...quota, readAt: new Date(Date.now() - 25 * 3600_000).toISOString() }];
  exportHud({ accounts: describeAll(data), mode: 'replace', env });
  try {
    const plain = (await runNode(join(hud, '.magpie-statusline.mjs'), { ...process.env, ...env })).replace(/\x1b\[[0-9;]*m/g, '');
    assert.match(plain, /额度未知/);
    assert.doesNotMatch(plain, /62%|91%/);
  } finally { data = [quota]; removeHud({ env }); }
});

test("the status line finds magpie's folder from USERPROFILE when HOME is unset", async () => {
  const win = mkdtempSync(join(tmpdir(), 'qhud-line-win-'));
  const box = mkdtempSync(join(tmpdir(), 'qhud-line-box-'));
  const config = join(win, '.config', 'magpie');
  mkdirSync(config, { recursive: true });
  writeFileSync(join(config, 'settings.json'), JSON.stringify({ port: api.address().port }));
  const own = { HOME: box, CLAUDE_CONFIG_DIR: join(box, 'claude'), QHUD_STATE_DIR: join(box, 'state'), MAGPIE_CONFIG_DIR: config };
  exportHud({ accounts: describeAll([quota]), mode: 'replace', env: own });
  const wrapper = join(box, 'claude', 'hud', '.magpie-statusline.mjs');
  const statePath = join(box, 'claude', 'hud', '.magpie-statusline.json');
  const state = JSON.parse(readFileSync(statePath, 'utf8'));
  state.port = 1;
  writeFileSync(statePath, JSON.stringify(state));
  try {
    const childEnv = { ...process.env, USERPROFILE: win, APPDATA: join(win, 'appdata-bogus') };
    for (const key of ['HOME', 'XDG_CONFIG_HOME', 'MAGPIE_CONFIG_DIR', 'MAGPIE_ADDR']) delete childEnv[key];
    const plain = (await runNode(wrapper, childEnv)).replace(/\x1b\[[0-9;]*m/g, '');
    assert.match(plain, /ZCode/);
    assert.match(plain, /62%/);
  } finally {
    rmSync(win, { recursive: true, force: true });
    rmSync(box, { recursive: true, force: true });
  }
});

test.after(() => new Promise((r) => api.close(r)));
