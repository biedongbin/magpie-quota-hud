import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const sandbox = mkdtempSync(join(tmpdir(), 'qhud-svc-'));
const state = join(sandbox, 'plugin-state');
const env = {
  HOME: sandbox,
  XDG_CONFIG_HOME: join(sandbox, '.config'),
  XDG_CACHE_HOME: join(sandbox, '.cache'),
  CLAUDE_CONFIG_DIR: join(sandbox, '.claude'),
  QHUD_STATE_DIR: state,
};
const claude = join(sandbox, '.claude');
const hud = join(claude, 'hud');

const quota = {
  provider: 'codex', name: 'Codex', kind: 'subscription', plan: 'prolite', user: 'a@example.com',
  windows: [{ name: '7 days', used: 42, remaining: 58, resetsAt: new Date(Date.now() + 79 * 3600_000).toISOString() }],
  readAt: new Date().toISOString(),
};
const other = {
  provider: 'zcode', name: 'ZCode', kind: 'subscription', user: 'ZCode',
  windows: [{ name: 'Weekly', used: 18, remaining: 82 }],
};

let gatewayUnavailable = false;
let quotaAgeMs = 0;
let refreshPosts = 0;
const api = createServer((req, res) => {
  if (gatewayUnavailable) {
    res.writeHead(503).end();
    return;
  }
  res.setHeader('content-type', 'application/json');
  if (req.url.startsWith('/v1/magpie/quotas/refresh')) refreshPosts += 1;
  if (req.url.startsWith('/v1/magpie/quotas')) {
    const stale = quotaAgeMs ? { readAt: new Date(Date.now() - quotaAgeMs).toISOString() } : {};
    res.end(JSON.stringify({ data: [{ ...quota, ...stale }, { ...other, ...stale }], object: 'list' }));
    return;
  }
  res.end(JSON.stringify({ name: 'magpie', version: '0.0.0-test' }));
});
await new Promise((r) => api.listen(0, '127.0.0.1', r));
env.MAGPIE_ADDR = `127.0.0.1:${api.address().port}`;

mkdirSync(join(hud, 'providers', 'glm-4'), { recursive: true });
for (const filename of ['statusline.mjs', 'ref-usage-provider.mjs', 'source-readers.mjs', 'hud-runtime.mjs']) {
  writeFileSync(join(hud, filename), '// integration fixture\n');
}
writeFileSync(join(hud, 'envs.json'), JSON.stringify({ _schemaVersion: 2, 'glm-4': { schemaVersion: 2, managedBy: 'quotanest' } }));
writeFileSync(join(claude, 'settings.json'), JSON.stringify({ env: { ACCOUNT_ENVS: 'glm-4' } }, null, 2));

const { createService } = await import('../server/service.mjs');
const svc = await createService({ env, port: 0 }).start();
const base = svc.url.replace(/\/$/, '');
const token = svc.controlToken;
const auth = { 'x-quota-control': token };

const get = async (path, headers = auth) => {
  const res = await fetch(base + path, { headers });
  return { status: res.status, body: await res.json() };
};
const post = async (path, body, headers = {}) => {
  const res = await fetch(base + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...auth, ...headers },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};

test('the state carries the accounts and the HUD it found', async () => {
  const { status, body } = await get('/api/state');
  assert.equal(status, 200);
  assert.equal(body.accounts.length, 2);
  assert.equal(body.hud.installed, true);
  assert.equal(body.magpie.error, '');
  assert.equal(body.accounts[0].label, 'Codex');
  assert.equal(body.accounts[0].windows[0].used_percentage, 42);
  assert.equal(body.float.running, false);
});

test('the page itself is served', async () => {
  const res = await fetch(base + '/');
  assert.equal(res.status, 200);
  assert.match(await res.text(), /额度/);
  const css = await fetch(base + '/static/style.css');
  assert.equal(css.status, 200);
});

test('a selection is kept and only live accounts are taken', async () => {
  const { body } = await get('/api/state');
  const slug = body.accounts[0].slug;
  const r = await post('/api/selection', { slugs: [slug, 'mqp-nope-00000000'] });
  assert.deepEqual(r.body.selection, [slug]);
  const saved = JSON.parse(readFileSync(join(state, 'state.json'), 'utf8'));
  assert.deepEqual(saved.selection, [slug]);
});

test('the export writes the selected account and nothing else', async () => {
  const { body } = await get('/api/state');
  const slug = body.accounts[0].slug;
  const r = await post('/api/hud', { mode: 'hud' });
  assert.equal(r.status, 200);
  assert.equal(r.body.written.length, 1);
  assert.equal(r.body.written[0].slug, slug);
  const envs = JSON.parse(readFileSync(join(hud, 'envs.json'), 'utf8'));
  assert.deepEqual(Object.keys(envs).filter((k) => !k.startsWith('_')).sort(), ['glm-4', slug].sort());
  const settings = JSON.parse(readFileSync(join(claude, 'settings.json'), 'utf8'));
  assert.equal(settings.env.ACCOUNT_ENVS, 'glm-4,' + slug);
  assert.ok(existsSync(join(hud, 'providers', slug, 'fetch.sh')));
});

test('an explicit empty draft removes formerly selected HUD entries', async () => {
  await post('/api/selection', { slugs: [] });
  const r = await post('/api/hud', { mode: 'hud' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.written, []);
  assert.equal(r.body.state.hud.mode, 'off');
  assert.deepEqual(JSON.parse(readFileSync(join(claude, 'settings.json'))).env.ACCOUNT_ENVS, 'glm-4');
});

test('removing takes back the entries', async () => {
  const { body: { accounts } } = await get('/api/state');
  await post('/api/hud', { mode: 'hud', slugs: [accounts[0].slug] });
  const r = await post('/api/hud', { mode: 'off' });
  assert.equal(r.status, 200);
  const envs = JSON.parse(readFileSync(join(hud, 'envs.json'), 'utf8'));
  assert.deepEqual(Object.keys(envs).filter((k) => !k.startsWith('_')), ['glm-4']);
  const settings = JSON.parse(readFileSync(join(claude, 'settings.json'), 'utf8'));
  assert.equal(settings.env.ACCOUNT_ENVS, 'glm-4');
});

test('floating visibility persists independently of HUD choices', async () => {
  const { body } = await get('/api/state');
  const before = readFileSync(join(claude, 'settings.json'), 'utf8');
  assert.equal(body.floatingSelection, null);
  for (const choice of [[body.accounts[1].slug], [], null]) {
    const reply = await post('/api/floating-selection', { slugs: choice });
    assert.deepEqual(reply.body.floatingSelection, choice);
    assert.deepEqual((await get('/api/state')).body.selection, body.selection);
  }
  assert.equal(readFileSync(join(claude, 'settings.json'), 'utf8'), before);
});

test('floating and HUD ordering persist independently and explicit export preserves the chosen order', async () => {
  const { body } = await get('/api/state');
  const ids = body.accounts.map(a => a.slug);
  const reversed = [...ids].reverse();
  const before = readFileSync(join(claude, 'settings.json'), 'utf8');
  assert.equal((await post('/api/floating-selection', { slugs: null, order: reversed })).status, 200);
  assert.equal((await post('/api/selection', { slugs: ids })).status, 200);
  let state = (await get('/api/state')).body;
  assert.deepEqual(state.floatingOrder, reversed);
  assert.deepEqual(state.selection, ids);
  assert.equal(readFileSync(join(claude, 'settings.json'), 'utf8'), before);
  const report = await post('/api/hud', { mode: 'hud', slugs: reversed });
  assert.equal(report.status, 200);
  assert.deepEqual(report.body.written.map(a => a.slug), reversed);
  assert.deepEqual(report.body.state.hud.selected, reversed);
  assert.equal(JSON.parse(readFileSync(join(claude, 'settings.json'))).env.ACCOUNT_ENVS, ['glm-4', ...reversed].join(','));
  await post('/api/hud', { mode: 'off' });
});

test('disabling a login invalidates a warm list and saved drafts without changing Claude', async () => {
  const { body: initial } = await get('/api/state');
  const selected = initial.accounts.map(a => a.slug);
  await post('/api/selection', { slugs: selected });
  await post('/api/floating-selection', { slugs: selected, order: selected });
  const before = readFileSync(join(claude, 'settings.json'), 'utf8');
  const dir = join(env.XDG_CACHE_HOME, 'magpie');
  mkdirSync(dir, { recursive: true });
  const setLogin = on => writeFileSync(join(dir, 'providers-state.json'), JSON.stringify({
    version: 'test', providers: { providers: [{ id: 'codex', account: { logins: [{user: quota.user, on}] } }] },
  }));
  setLogin(false);
  const disabled = (await get('/api/state')).body;
  assert.notEqual(disabled.accountsRevision, initial.accountsRevision);
  assert.deepEqual(disabled.accounts.map(a => a.provider), ['zcode']);
  for (const field of ['selection', 'floatingSelection', 'floatingOrder']) assert.deepEqual(disabled[field], [selected[1]]);
  assert.equal((await post('/api/hud', {mode:'replace', slugs:selected})).status, 400);
  assert.equal(readFileSync(join(claude, 'settings.json'), 'utf8'), before);
  setLogin(true);
  assert.deepEqual((await get('/api/state')).body.accounts.map(a => a.slug), selected);
});

test('successful polls publish the last-good readings the status line falls back to', async () => {
  const { body } = await get('/api/state');
  const ids = body.accounts.map(a => a.slug);
  const written = await post('/api/hud', { mode: 'statusline', slugs: ids });
  assert.equal(written.status, 200);
  await get('/api/state');
  const cache = JSON.parse(readFileSync(join(hud, '.magpie-statusline-cache.json'), 'utf8'));
  assert.deepEqual(cache.slugs.slice().sort(), ids.slice().sort());
  assert.deepEqual(cache.data.map(q => q.provider).sort(), body.accounts.map(a => a.provider).sort());
  const age = Date.now() - Date.parse(cache.at);
  assert.ok(age >= 0 && age < 10_000, 'the published read is current');
  await post('/api/hud', { mode: 'off' });
});

test('malformed export and missing accounts leave all prior settings in place', async () => {
  const before = readFileSync(join(claude, 'settings.json'), 'utf8');
  for (const args of [{ mode: 'typo' }, { mode: 'hud', slugs: null }, { mode: 'hud', slugs: ['mqp-deleted-account'] }]) {
    assert.equal((await post('/api/hud', args)).status, 400);
    assert.equal(readFileSync(join(claude, 'settings.json'), 'utf8'), before);
  }
});

test('every data route needs the token; only the bootstrap pages are open', async () => {
  // The page magpie frames carries the token; nothing else exposes data.
  const config = await fetch(base + '/settings');
  assert.equal(config.status, 200);
  assert.equal(config.headers.get('x-frame-options'), null);
  const page = await config.text();
  assert.match(page, /name="quota-control" content="[a-f0-9]{64}"/);
  const pageToken = /name="quota-control" content="([a-f0-9]{64})"/.exec(page)[1];
  // The launcher is a normal page, not something to frame.
  const launcher = await fetch(base + '/launcher');
  assert.equal(launcher.status, 200);
  assert.equal(launcher.headers.get('x-frame-options'), 'DENY');
  assert.match(await launcher.text(), /关闭悬浮窗/);

  for (const path of ['/api/state', '/api/preferences', '/api/window', '/control/state']) {
    assert.equal((await fetch(base + path)).status, 403, path + ' without a token');
    assert.equal((await fetch(base + path, { headers: { 'x-quota-control': 'wrong' } })).status, 403, path + ' with a wrong token');
    assert.equal((await fetch(base + path, { headers: { 'x-quota-control': pageToken } })).status, 200, path + ' with the page token');
  }
  for (const body of [{ style: 'card' }, { mode: 'off' }, { autoRefreshSeconds: 300 }]) {
    const path = Object.hasOwn(body, 'style') ? '/api/settings' : Object.hasOwn(body, 'mode') ? '/api/hud' : '/api/settings';
    assert.equal((await post(path, body, { 'x-quota-control': 'wrong' })).status, 403, path + ' must refuse a wrong token');
  }
  assert.equal((await fetch(base + '/health')).status, 200);
  const health = await (await fetch(base + '/health')).json();
  assert.equal(health.application, 'magpie-quota-hud');
  assert.equal(typeof health.servicePid, 'number');
  assert.ok(!('accounts' in health) && !('hud' in health), 'health carries no readings');
});

test('a request from another site is refused', async () => {
  const r = await post('/api/hud', { mode: 'off' }, { origin: 'https://evil.example' });
  assert.equal(r.status, 403);
});

test('four floating layouts round trip while other preferences are retained', async () => {
  assert.equal((await get('/api/state')).body.settings.style, 'card');
  for (const style of ['glass', 'compact', 'list', 'numbers', 'card']) {
    const r = await post('/api/settings', { style });
    assert.equal(r.status, 200);
    assert.equal(r.body.settings.style, style);
    assert.equal((await get('/api/preferences')).body.revision, r.body.preferencesRevision);
    const saved = JSON.parse(readFileSync(join(state, 'state.json')));
    assert.equal(saved.style, style);
    assert.equal(r.body.settings.refreshSeconds, 60);
  }
  assert.equal((await post('/api/settings', { style: 'bogus' })).status, 400);
  assert.equal((await get('/api/state')).body.settings.style, 'card');
  assert.equal((await post('/api/settings', { opacity: 0.6 })).body.settings.opacity, 0.6);
  assert.equal((await post('/api/settings', { opacity: 2 })).status, 400);
  assert.equal((await post('/api/settings', { contentOpacity: 0.4 })).body.settings.contentOpacity, 0.4);
  assert.equal((await post('/api/settings', { contentOpacity: 0 })).status, 400);
  const savedOpacity = JSON.parse(readFileSync(join(state, 'state.json')));
  assert.equal(savedOpacity.opacity, 0.6);
  assert.equal(savedOpacity.contentOpacity, 0.4);
});

test('the appearance long poll answers as soon as a slider is saved', async () => {
  const pending = fetch(base + '/api/events', { headers: auth });
  await new Promise(resolve => setTimeout(resolve, 50));
  const saved = await post('/api/settings', { contentOpacity: 0.5 });
  assert.equal(saved.status, 200);
  const answer = await pending;
  assert.equal(answer.status, 200);
  assert.equal((await answer.json()).contentOpacity, 0.5);
});

test('the refresh interval is kept within bounds', async () => {
  const ok = await post('/api/settings', { refreshSeconds: 120 });
  assert.equal(ok.body.settings.refreshSeconds, 120);
  const bad = await post('/api/settings', { refreshSeconds: 1 });
  assert.equal(bad.body.settings.refreshSeconds, 120);
});

test('the floating window says whether this computer can draw it', async () => {
  // the panel itself is started by a press, not by a test: opening it
  // here would put a window on the reader's screen
  const { body } = await get('/api/state');
  assert.equal(body.float.supported, process.platform === 'darwin');
  const closed = await post('/api/float/closed', {});
  assert.equal(closed.status, 200);
  if (process.platform !== 'darwin') {
    const r = await post('/api/float', { open: true });
    assert.equal(r.status, 400);
    assert.match(r.body.error, /macOS/);
  }
});

test('a read of magpie that fails is said, not thrown', async () => {
  const down = createService({ env: { ...env, MAGPIE_ADDR: '127.0.0.1:1' }, port: 0 });
  await down.start();
  const res = await fetch(down.url.replace(/\/$/, '') + '/api/state', { headers: { 'x-quota-control': down.controlToken } });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.deepEqual(body.accounts, []);
  assert.ok(body.magpie.error);
  await down.stop();
});

test('offline after host restart retains last known readings with their original time', async () => {
  // 0.2.0 cached counted windows and wallet rows in display form. An offline
  // upgrade must show the same allowances as a new read from Magpie.
  const cache = join(state, 'readings.json');
  const old = JSON.parse(readFileSync(cache, 'utf8'));
  old.accounts[0].windows.push({ label: 'Image generation', text: 'Unknown' });
  old.accounts[1].windows = [{ label: 'Month', amount: 19.8, limit: 60, unit: 'USD' }];
  old.accounts.push({ ...old.accounts[1], kind: 'balance', balance: '$0.00', windows: [] });
  writeFileSync(cache, JSON.stringify(old));
  gatewayUnavailable = true;
  const restarted = await createService({ env, port: 0 }).start();
  try {
    const state = await (await fetch(new URL('api/state', restarted.url), { headers: { 'x-quota-control': restarted.controlToken } })).json();
    assert.ok(state.magpie.error);
    assert.equal(state.accounts.length, 2);
    assert.ok(state.accounts.every(a => a.stale));
    assert.equal(state.accounts[0].windows.length, 1);
    assert.equal(Math.round(state.accounts[1].windows[0].used_percentage), 33);
    assert.equal(state.accounts[0].readAt, quota.readAt);
  } finally {
    gatewayUnavailable = false;
    await restarted.stop();
  }
});

test('fresh readings are left alone, stale ones ask magpie to poll, throttled and switchable', async () => {
  // Refresh only runs while magpie still lists the plugin.
  mkdirSync(join(sandbox, '.config', 'magpie'), { recursive: true });
  writeFileSync(join(sandbox, '.config', 'magpie', 'plugins.json'), JSON.stringify({ plugins: [{ spec: process.cwd() }] }));
  const { body } = await get('/api/state');
  const ids = body.accounts.map(a => a.slug);
  assert.equal((await post('/api/hud', { mode: 'statusline', slugs: ids })).status, 200);
  try {
    // Fresh readings need no vendor call at all.
    const before = refreshPosts;
    assert.deepEqual(await svc.maintain(), { refreshed: false, reason: 'fresh' });
    assert.equal(refreshPosts, before);

    quotaAgeMs = 3600_000;
    await get('/api/state');
    // The service keeps a two-second warm snapshot between polls.
    await new Promise(r => setTimeout(r, 2100));
    await get('/api/state');
    const first = await svc.maintain(Date.now() + 120_000);
    assert.equal(first.refreshed, true);
    assert.equal(refreshPosts, before + 1);
    assert.deepEqual(await svc.maintain(Date.now() + 150_000), { refreshed: false, reason: 'cooldown' });

    assert.equal((await post('/api/settings', { autoRefreshSeconds: 0 })).status, 200);
    assert.equal((await get('/api/state')).body.settings.autoRefreshSeconds, 0);
    assert.equal((await svc.maintain(Date.now() + 300_000)).reason, 'off');

    assert.equal((await post('/api/settings', { autoRefreshSeconds: 300 })).status, 200);
    assert.equal((await post('/api/settings', { autoRefreshSeconds: 30 })).status, 200);
    assert.equal((await get('/api/state')).body.settings.autoRefreshSeconds, 300, 'an out-of-range interval is ignored');
  } finally {
    quotaAgeMs = 0;
    await post('/api/hud', { mode: 'off' });
  }
});

test('pet settings default to the video pet and older state is normalized', async () => {
  const { body } = await get('/api/state');
  assert.deepEqual(body.settings.pet, { enabled: true, character: 'dafeiyu', size: 'medium', activity: 'normal', allowLeave: false });
  const { load } = await import('../server/state.mjs');
  const scratch = mkdtempSync(join(tmpdir(), 'qhud-pet-'));
  writeFileSync(join(scratch, 'state.json'), JSON.stringify({
    pet: { enabled: false, character: 'fish', size: 'huge', activity: 'wild', allowLeave: 'yes' },
  }));
  assert.deepEqual(load({ QHUD_STATE_DIR: scratch }).pet, { enabled: false, character: 'dafeiyu', size: 'medium', activity: 'normal', allowLeave: false });
  writeFileSync(join(scratch, 'state.json'), JSON.stringify({
    pet: { enabled: true, character: 'reginald', size: 'large', activity: 'playful', allowLeave: true },
  }));
  assert.deepEqual(load({ QHUD_STATE_DIR: scratch }).pet, { enabled: true, character: 'reginald', size: 'large', activity: 'playful', allowLeave: true });
});

test('pet settings validate each field and write pet.json', async () => {
  const original = (await get('/api/state')).body.settings.pet;
  for (const pet of [null, [], { character: 'fish' }, { size: 'huge' }, { activity: 'wild' }, { enabled: 'yes' }, { allowLeave: 1 }]) {
    const bad = await post('/api/settings', { pet });
    assert.equal(bad.status, 400, JSON.stringify(pet));
    assert.deepEqual((await get('/api/state')).body.settings.pet, original, 'a refused change leaves the pet settings alone');
  }
  const updated = await post('/api/settings', { pet: { enabled: false, character: 'tom', size: 'large', activity: 'playful', allowLeave: true } });
  assert.equal(updated.status, 200);
  assert.deepEqual(updated.body.settings.pet, { enabled: false, character: 'tom', size: 'large', activity: 'playful', allowLeave: true });
  assert.deepEqual(JSON.parse(readFileSync(join(state, 'state.json'), 'utf8')).pet, updated.body.settings.pet);
  assert.deepEqual(JSON.parse(readFileSync(join(state, 'pet.json'), 'utf8')), updated.body.settings.pet);
  const partial = await post('/api/settings', { pet: { size: 'small' } });
  assert.deepEqual(partial.body.settings.pet, { enabled: false, character: 'tom', size: 'small', activity: 'playful', allowLeave: true });
  assert.deepEqual((await get('/api/appearance')).body.pet, partial.body.settings.pet);
  const reset = await post('/api/settings', { pet: { enabled: true, character: 'dafeiyu', size: 'medium', activity: 'normal', allowLeave: false } });
  assert.deepEqual(reset.body.settings.pet, original);
});

test('pet media is served openly with content types, HEAD and byte ranges', async () => {
  const manifest = await fetch(base + '/pets/manifest.json');
  assert.equal(manifest.status, 200);
  assert.equal(manifest.headers.get('content-type'), 'application/json; charset=utf-8');
  assert.equal(manifest.headers.get('cache-control'), 'no-store');
  const catalog = await manifest.json();
  assert.ok(catalog.characters.dafeiyu, 'the manifest lists the new characters');
  const media = await fetch(base + '/pets/dafeiyu/idle.webm');
  assert.equal(media.status, 200);
  assert.equal(media.headers.get('content-type'), 'video/webm');
  assert.equal(media.headers.get('accept-ranges'), 'bytes');
  assert.equal(media.headers.get('cache-control'), 'public, max-age=3600');
  const bytes = Buffer.from(await media.arrayBuffer());
  assert.ok(bytes.length > 1024);
  assert.equal(media.headers.get('content-length'), String(bytes.length));
  const range = await fetch(base + '/pets/dafeiyu/idle.webm', { headers: { range: 'bytes=0-99' } });
  assert.equal(range.status, 206);
  assert.equal(range.headers.get('content-range'), `bytes 0-99/${bytes.length}`);
  assert.equal(range.headers.get('content-length'), '100');
  assert.deepEqual(Buffer.from(await range.arrayBuffer()), bytes.subarray(0, 100));
  const suffix = await fetch(base + '/pets/dafeiyu/idle.webm', { headers: { range: 'bytes=-10' } });
  assert.equal(suffix.status, 206);
  assert.equal(suffix.headers.get('content-range'), `bytes ${bytes.length - 10}-${bytes.length - 1}/${bytes.length}`);
  assert.deepEqual(Buffer.from(await suffix.arrayBuffer()), bytes.subarray(bytes.length - 10));
  const open = await fetch(base + '/pets/dafeiyu/idle.webm', { headers: { range: 'bytes=100-' } });
  assert.equal(open.status, 206);
  assert.equal(open.headers.get('content-range'), `bytes 100-${bytes.length - 1}/${bytes.length}`);
  const unsatisfied = await fetch(base + '/pets/dafeiyu/idle.webm', { headers: { range: `bytes=${bytes.length}-` } });
  assert.equal(unsatisfied.status, 416);
  assert.equal(unsatisfied.headers.get('content-range'), `bytes */${bytes.length}`);
  const head = await fetch(base + '/pets/dafeiyu/idle.webm', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-length'), String(bytes.length));
  assert.equal(await head.text(), '');
  for (const attempt of ['/pets/..%2f..%2fpackage.json', '/pets/%2e%2e/package.json', '/pets/dafeiyu', '/pets/missing.json']) {
    const r = await fetch(base + attempt);
    assert.ok([403, 404].includes(r.status), `${attempt} got ${r.status}`);
  }
  assert.equal((await fetch(base + '/pets/manifest.json', { method: 'POST', headers: auth })).status, 405);
});

test.after(async () => {
  await svc.stop();
  await new Promise((r) => api.close(r));
});
