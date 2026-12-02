import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createServer } from 'node:http';
import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { digestOf, exportHud, hudStatus, removeHud } from '../server/hud.mjs';
import { describeAll } from '../server/quotas.mjs';

const now = Date.now();
const codex = {
  provider: 'codex', name: 'Codex', kind: 'subscription', user: 'a@example.com', readAt: new Date(now - 5000).toISOString(),
  windows: [{ name: '7 days', used: 96.4, remaining: 4, resetsAt: new Date(now + 3600_000).toISOString() }],
};
const zcode = { provider: 'zcode', name: 'ZCode', kind: 'subscription', user: 'b', windows: [{ name: 'Weekly', used: 18 }] };
const accounts = describeAll([codex, zcode], now);
const [a, b] = accounts;
const runtimeFiles = ['statusline.mjs', 'hud-runtime.mjs', 'ref-usage-provider.mjs', 'source-readers.mjs'];
const foreign = { schemaVersion: 2, label: 'Other', managedBy: 'quotanest', unknown: { keep: [1, true] } };
const get = (path) => JSON.parse(fs.readFileSync(path, 'utf8'));
const put = (path, value) => fs.writeFileSync(path, JSON.stringify(value));
const run = promisify(execFile);

function fixture(t, { runtime = runtimeFiles, withEntries = true, settings } = {}) {
  const root = fs.mkdtempSync(join(tmpdir(), 'qhud-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const claude = join(root, '.claude');
  const hud = join(claude, 'hud');
  const state = join(root, 'magpie', 'quota-hud');
  const env = { HOME: root, CLAUDE_CONFIG_DIR: claude, MAGPIE_CONFIG_DIR: join(root, 'magpie'), QHUD_STATE_DIR: state };
  const envsPath = join(hud, 'envs.json');
  const settingsPath = join(claude, 'settings.json');
  const recordPath = join(state, 'export.json');
  const initial = settings ?? { env: { ACCOUNT_ENVS: 'other,mqp-foreign', KEEP: 'yes' }, permissions: { allow: ['Bash'] },
    statusLine: { type: 'command', command: `node "${join(hud, 'statusline.mjs')}"`, padding: 3 } };
  fs.mkdirSync(claude);
  if (runtime.length || withEntries) fs.mkdirSync(hud);
  for (const name of runtime) fs.writeFileSync(join(hud, name), '// token-hud runtime fixture\n');
  if (withEntries) put(envsPath, { _schemaVersion: 2, 'mqp-foreign': foreign });
  put(settingsPath, initial);
  return { root, hud, state, env, envsPath, settingsPath, recordPath, initial,
    write: (mode = 'hud', selected = accounts) => exportHud({ accounts: selected, env, mode, now }),
    off: () => removeHud({ env }), status: () => hudStatus({ env }) };
}

// Snapshot paths, contents and permissions so a failure also detects a stranded marker,
// temporary file, backup, adapter directory, or a changed ACL-relevant mode.
function tree(dir) {
  return Object.fromEntries(fs.readdirSync(dir, { withFileTypes: true }).map((e) => {
    const path = join(dir, e.name);
    return [e.name, e.isDirectory() ? tree(path) : e.isSymbolicLink() ? fs.readlinkSync(path) : [fs.statSync(path).mode & 0o777, fs.readFileSync(path).toString('base64')]];
  }));
}

function unchanged(f, act, error) {
  const before = tree(f.root);
  assert.throws(act, error);
  assert.deepEqual(tree(f.root), before);
}

test('entry export preserves third-party entries and the existing token-hud command', (t) => {
  const f = fixture(t);
  const report = f.write();
  assert.equal(report.written.length, 2);
  const envs = get(f.envsPath);
  assert.deepEqual(envs['mqp-foreign'], foreign);
  assert.equal(envs._schemaVersion, 2);
  const entry = envs[a.slug];
  assert.equal(entry.managedBy, 'quota-hud');
  assert.equal(entry.schemaVersion, 2);
  assert.equal(entry.source, 'cache');
  assert.equal(entry.cache, join(f.hud, `.${a.slug}-hud-cache.json`));
  assert.equal(entry.fetch, join(f.hud, 'providers', a.slug, 'fetch.sh'));
  assert.ok(fs.statSync(entry.fetch).mode & 0o111);
  assert.equal(get(entry.credential.keyFile).key, `magpie-${a.slug}`);
  assert.equal(fs.statSync(entry.credential.keyFile).mode & 0o777, 0o600);
  assert.deepEqual(entry.query.quotaAuthModes, ['apikey']);
  assert.equal(entry.query.queryAuth, undefined);
  assert.deepEqual(get(f.settingsPath), { ...f.initial, env: { ...f.initial.env, ACCOUNT_ENVS: `other,mqp-foreign,${a.slug},${b.slug}` } });
  assert.deepEqual(f.status().entries, [a.slug, b.slug].sort());
  assert.deepEqual(f.status().selected, [a.slug, b.slug]);
  assert.equal(f.status().entryCompatible, true);
});

test('a smaller selection removes only verified assets, preserving orphan paths and stable worker locks', (t) => {
  const f = fixture(t);
  const orphan = join(f.hud, 'providers', 'mqp-unclaimed');
  fs.mkdirSync(orphan, { recursive: true });
  fs.writeFileSync(join(orphan, 'fetch.sh'), 'third party');
  f.write();
  const cache = join(f.hud, `.${b.slug}-hud-cache.json`);
  put(cache, { configuration: digestOf(get(f.envsPath)[b.slug]), windows: [] });
  const lock = cache + '.lock';
  fs.mkdirSync(lock);
  fs.writeFileSync(join(lock, 'worker.claim'), '1');
  f.write('hud', [a]);
  assert.ok(!fs.existsSync(join(f.hud, 'providers', b.slug)));
  assert.ok(!fs.existsSync(cache));
  assert.ok(fs.existsSync(join(lock, 'worker.claim')));
  assert.equal(get(f.settingsPath).env.ACCOUNT_ENVS, `other,mqp-foreign,${a.slug}`);
  const extra = join(f.hud, 'providers', a.slug, 'user-note');
  fs.writeFileSync(extra, 'keep');
  f.off();
  assert.deepEqual(get(f.settingsPath), f.initial);
  assert.equal(fs.readFileSync(extra, 'utf8'), 'keep');
  assert.equal(fs.readFileSync(join(orphan, 'fetch.sh'), 'utf8'), 'third party');
  assert.deepEqual(f.status().entries, []);
  assert.deepEqual(get(f.envsPath), { _schemaVersion: 2, 'mqp-foreign': foreign });
});

test('colliding third-party slugs, paths, and account-list slots fail before any mutation', (t) => {
  const cases = [
    f => put(f.envsPath, { [a.slug]: { managedBy: 'another', label: 'Other' } }),
    f => put(f.settingsPath, { ...f.initial, env: { ACCOUNT_ENV: a.slug } }),
    f => fs.mkdirSync(join(f.hud, 'providers', a.slug), { recursive: true }),
    f => fs.writeFileSync(join(f.hud, `.${a.slug}-hud-cache.json`), '{}'),
    f => fs.writeFileSync(join(f.hud, `.${a.slug}-hud-auth.json`), '{}'),
    f => put(f.envsPath, { other: { fetch: join(f.hud, 'providers', a.slug, 'fetch.sh') } }),
  ];
  for (const collide of cases) {
    const f = fixture(t);
    collide(f);
    unchanged(f, () => f.write(), { code: 'hud-collision' });
    const before = tree(f.root);
    f.off();
    assert.deepEqual(tree(f.root), before);
  }
});

test('reassigned entries and list slots survive removal even with an earlier ownership record', (t) => {
  const f = fixture(t);
  f.write();
  put(f.envsPath, { ...get(f.envsPath), [a.slug]: foreign });
  f.off();
  assert.deepEqual(get(f.envsPath)[a.slug], foreign);
  assert.ok(get(f.settingsPath).env.ACCOUNT_ENVS.includes(a.slug));
  assert.ok(fs.existsSync(join(f.hud, 'providers', a.slug, 'fetch.sh')));
  assert.ok(!fs.existsSync(join(f.hud, 'providers', b.slug)));
});

test('a changed generated file and a symlinked provider directory fail closed', (t) => {
  const f = fixture(t);
  f.write();
  fs.writeFileSync(join(f.hud, 'providers', a.slug, 'fetch.mjs'), 'user replacement');
  unchanged(f, f.off, { code: 'hud-collision' });
  const g = fixture(t);
  fs.symlinkSync(g.root, join(g.hud, 'providers'), 'dir');
  unchanged(g, () => g.write(), { code: 'invalid-directory' });
  unchanged(f, () => f.write('hud', [{ ...a, slug: 'mqp-../../elsewhere' }]), { code: 'invalid-account' });
});

test('labels are unique across all entries without mutating caller-owned descriptors', (t) => {
  const f = fixture(t);
  const selected = [Object.freeze({ ...a, label: 'Other' }), Object.freeze({ ...b, label: 'Other' })];
  assert.deepEqual(f.write('hud', selected).written.map(x => x.label), ['Other ·magpie', 'Other ·magpie 2']);
  assert.equal(selected[0].label, 'Other');
  assert.equal(get(f.envsPath)['mqp-foreign'].label, 'Other');
});

test('entry preflight requires each actual runtime file and a compatible wired command', (t) => {
  for (const omitted of runtimeFiles) {
    const f = fixture(t, { runtime: runtimeFiles.filter(x => x !== omitted) });
    assert.equal(f.status().installed, false);
  assert.equal(f.status().hasExistingStatusline, true);
    assert.ok(f.status().entryIssue.includes(omitted));
    unchanged(f, () => f.write(), { code: 'no-hud' });
  }
  const f = fixture(t, { settings: { statusLine: { type: 'command', command: 'node /another/statusline.mjs' } } });
  assert.equal(f.status().installed, true);
  assert.equal(f.status().entryCompatible, false);
  unchanged(f, () => f.write(), /状态栏.*保留现有命令/);
  f.write('statusline');
  const base = tree(f.root);
  assert.throws(() => f.write(), { code: 'incompatible-statusline' });
  assert.deepEqual(tree(f.root), base, 'the working wrapper survives a refused switch');
});

test('recognized shell paths resolve to this exact runtime without evaluating shell code', (t) => {
  const f = fixture(t);
  const official = '${CLAUDE_CONFIG_DIR:-$HOME/.claude}';
  for (const argument of [official + '/hud/statusline.mjs', `"${official}/hud/statusline.mjs"`, `"${official}"/hud/statusline.mjs`, '$HOME/.claude/hud/statusline.mjs', '~/.claude/hud/statusline.mjs', '"$CLAUDE_CONFIG_DIR/hud/statusline.mjs"']) {
    const command = `node ${argument}`;
    put(f.settingsPath, { statusLine: { type: 'command', command } });
    assert.equal(f.status().entryCompatible, true, command);
    assert.equal(f.write().statusline, command);
  }
  for (const argument of ["'$HOME/.claude/hud/statusline.mjs'", '"~/.claude/hud/statusline.mjs"', official + '/hud/statusline.mjs; echo x', '$(pwd)/hud/statusline.mjs']) {
    put(f.settingsPath, { statusLine: { type: 'command', command: `node ${argument}` } });
    unchanged(f, () => f.write(), { code: 'incompatible-statusline' });
  }
  put(f.settingsPath, { env: { CLAUDE_CONFIG_DIR: '/somewhere-else' }, statusLine: { type: 'command', command: `node ${official}/hud/statusline.mjs` } });
  unchanged(f, () => f.write(), { code: 'incompatible-statusline' });
});

test('missing hookup is installed and reverted while preserving legacy env fallback and custom settings', (t) => {
  const f = fixture(t, { settings: { env: { ACCOUNT_ENV: 'legacy' }, statusLine: { padding: 4 } } });
  f.write();
  const connected = get(f.settingsPath);
  assert.equal(connected.statusLine.padding, 4);
  assert.equal(connected.statusLine.type, 'command');
  assert.ok(connected.statusLine.command.includes(join(f.hud, 'statusline.mjs')));
  assert.equal(connected.env.ACCOUNT_ENV, 'legacy');
  f.write('statusline');
  assert.equal(get(join(f.hud, '.magpie-statusline.json')).previous, connected.statusLine.command);
  f.write('replace');
  assert.equal(f.status().hasExistingStatusline, false);
  f.write('hud');
  f.off();
  assert.deepEqual(get(f.settingsPath), f.initial);
  const g = fixture(t, { settings: {} });
  g.write();
  put(g.settingsPath, { ...get(g.settingsPath), statusLine: { type: 'command', command: 'echo user-changed' } });
  g.off();
  assert.deepEqual(get(g.settingsPath), { statusLine: { type: 'command', command: 'echo user-changed' } });
});

test('standalone mode exports all selected values without a token-hud install and restores exact prior command settings', (t) => {
  const f = fixture(t, { runtime: [], withEntries: false, settings: { statusLine: { type: 'command', command: 'echo user', padding: 9 } } });
  const wallet = { ...b, windows: [], balance: 'USD 7.50', hudSupported: true };
  const error = { ...a, error: '读数暂不可用' };
  assert.equal(f.status().installed, false);
  assert.equal(f.status().hasExistingStatusline, true);
  f.write('statusline', [b, error]);
  f.write('statusline', [error, b]);
  assert.equal(f.status().mode, 'statusline');
  assert.equal(f.status().hasExistingStatusline, true);
  assert.deepEqual(f.status().selected, [a.slug, b.slug]);
  const wrapped = get(join(f.hud, '.magpie-statusline.json'));
  assert.equal(wrapped.previous, 'echo user');
  assert.equal(wrapped.accounts[0].snapshot.error, error.error);
  assert.equal(wrapped.accounts[1].snapshot.windows[0].used_percentage, 18);
  assert.ok(!fs.existsSync(f.envsPath));
  f.off();
  assert.deepEqual(get(f.settingsPath), f.initial);
  for (const file of ['.magpie-statusline.mjs', '.magpie-statusline.json', '.magpie-quotas.mjs']) assert.ok(!fs.existsSync(join(f.hud, file)));
  const g = fixture(t);
  unchanged(g, () => g.write('hud', [a, wallet]), { code: 'unsupported-account' });
  unchanged(g, () => g.write('statusline', [a, wallet]), { code: 'unsupported-account' });
});

test('append → replace → append → off restores the original command and all custom settings', t => {
  const statusLine = { type: 'command', command: 'printf "original line"', padding: 7, custom: { version: [1, 2] } };
  const f = fixture(t, { runtime: [], withEntries: false, settings: { statusLine, hooks: { custom: true } } });
  for (const mode of ['statusline', 'replace', 'statusline']) {
    assert.equal(f.write(mode, [b]).mode, mode);
    const status = f.status();
    assert.equal(status.mode, mode);
    assert.equal(status.hasExistingStatusline, true);
    assert.deepEqual(status.selected, [b.slug]);
    assert.deepEqual(get(f.recordPath).previousStatusline, statusLine);
    const wrapper = get(join(f.hud, '.magpie-statusline.json'));
    assert.equal(wrapper.previous, statusLine.command);
    assert.equal(wrapper.mode, mode);
    assert.deepEqual(get(f.settingsPath), { ...f.initial, statusLine: { ...statusLine, command: status.statusline } });
  }
  f.off();
  assert.equal(f.status().mode, 'off');
  assert.deepEqual(get(f.settingsPath), f.initial);
});

test('repeated replace runs the preserved original and keeps edits made while the wrapper is active', t => {
  const statusLine = { type: 'command', command: 'echo ran > "$CLAUDE_CONFIG_DIR/called"; printf ORIGINAL-MARKER', custom: 'before' };
  const f = fixture(t, { settings: { statusLine } });
  f.write('replace', [a]);
  const settings = get(f.settingsPath);
  settings.statusLine.custom = 'edited';
  settings.tools = { custom: ['kept'] };
  put(f.settingsPath, settings);
  f.write('replace', [b]);
  assert.equal(get(join(f.hud, '.magpie-statusline.json')).previous, statusLine.command);
  assert.equal(get(join(f.hud, '.magpie-statusline.json')).mode, 'replace');
  assert.equal(get(f.recordPath).previousStatusline.command, statusLine.command);
  const out = execFileSync(process.execPath, [join(f.hud, '.magpie-statusline.mjs')], {
    env: { ...process.env, ...f.env, MAGPIE_ADDR: '127.0.0.1:1' }, input: '{}', encoding: 'utf8', timeout: 5000,
  });
  assert.ok(out.includes(b.label));
  assert.ok(out.includes('ORIGINAL-MARKER'));
  assert.equal(fs.readFileSync(join(f.env.CLAUDE_CONFIG_DIR, 'called'), 'utf8'), 'ran\n');
  f.off();
  assert.deepEqual(get(f.settingsPath), { statusLine: { ...statusLine, custom: 'edited' }, tools: settings.tools });
  for (const name of ['.magpie-statusline.mjs', '.magpie-quotas.mjs', '.magpie-statusline.json']) {
    assert.equal(fs.existsSync(join(f.hud, name)), false);
  }
});

test('replace upgrades a verified older wrapper and protects edits in either wrapper mode', t => {
  const f = fixture(t);
  f.write('statusline');
  const name = '.magpie-statusline.mjs';
  const path = join(f.hud, name);
  const record = get(f.recordPath);
  const older = '// older installed wrapper\n';
  fs.writeFileSync(path, older);
  record.files[name] = createHash('sha256').update(older).digest('hex');
  put(f.recordPath, record);
  f.write('replace');
  assert.notEqual(get(f.recordPath).files[name], record.files[name]);
  assert.equal(get(f.recordPath).files[name], createHash('sha256').update(fs.readFileSync(path)).digest('hex'));
  for (const mode of ['replace', 'statusline']) {
    f.write(mode);
    const installed = fs.readFileSync(path);
    fs.writeFileSync(path, 'edited wrapper');
    for (const next of ['replace', 'statusline', 'off']) unchanged(f, () => f.write(next), { code: 'hud-collision' });
    fs.writeFileSync(path, installed);
  }
  f.off();
});

test('a lost export record is recovered from the wrapper and still restores the original', t => {
  const f = fixture(t, { runtime: [], withEntries: false, settings: { statusLine: { type: 'command', command: 'echo origin', padding: 7 } } });
  f.write('replace', [a, b]);
  assert.equal(f.status().mode, 'replace');
  // A plugin update erased the state directory.
  fs.rmSync(f.state, { recursive: true, force: true });
  const recovered = f.status();
  assert.equal(recovered.mode, 'replace', 'the wrapper still says what is applied');
  assert.deepEqual(recovered.selected, [a.slug, b.slug]);
  f.off();
  assert.deepEqual(get(f.settingsPath), f.initial, 'the original status line comes back exactly');
  for (const file of ['.magpie-statusline.mjs', '.magpie-statusline.json', '.magpie-quotas.mjs']) assert.ok(!fs.existsSync(join(f.hud, file)));
});

test('unowned wrapper files and commands containing the wrapper basename survive export/removal', (t) => {
  const f = fixture(t, { settings: { statusLine: { type: 'command', command: 'node /unrelated/.magpie-statusline.mjs' } } });
  fs.writeFileSync(join(f.hud, '.magpie-statusline.mjs'), 'owner is another plugin');
  unchanged(f, () => f.write('statusline'), { code: 'hud-collision' });
  const before = tree(f.root);
  f.off();
  assert.deepEqual(tree(f.root), before);
  const g = fixture(t);
  g.write('statusline');
  put(g.settingsPath, { ...get(g.settingsPath), statusLine: f.initial.statusLine });
  g.off();
  assert.deepEqual(get(g.settingsPath).statusLine, f.initial.statusLine);
});

test('malformed shared JSON, private records and nested settings fail closed for every mode', (t) => {
  for (const location of ['envsPath', 'settingsPath', 'recordPath']) for (const invalid of ['{"', 'null', '[]']) {
    const f = fixture(t);
    fs.mkdirSync(f.state, { recursive: true });
    fs.writeFileSync(f[location], invalid);
    for (const act of [() => f.write(), () => f.write('statusline'), () => f.write('replace'), f.off]) unchanged(f, act, { code: 'invalid-json' });
    assert.equal(f.status().entryCompatible, false);
  }
  for (const settings of [{ env: [] }, { env: { ACCOUNT_ENVS: 4 } }, { statusLine: 'unexpected' }]) {
    const f = fixture(t, { settings });
    unchanged(f, () => f.write(), { code: 'invalid-settings' });
  }
});

test('late filesystem failures roll back all files and permissions on fresh writes, switching, and removal', (t) => {
  for (const [prior, next] of [[null, 'hud'], [null, 'statusline'], [null, 'replace'], ['hud', 'statusline'], ['statusline', 'hud'],
    ['statusline', 'replace'], ['replace', 'statusline'], ['hud', 'off'], ['statusline', 'off'], ['replace', 'off']]) {
    const f = fixture(t);
    fs.chmodSync(f.settingsPath, 0o640);
    if (prior) f.write(prior);
    const original = fs.renameSync;
    let triggered = false;
    const mock = t.mock.method(fs, 'renameSync', (from, to) => {
      if (!triggered && to === f.recordPath) { triggered = true; throw Error('injected write failure'); }
      return original(from, to);
    });
    try { unchanged(f, () => f.write(next), /injected write failure/); }
    finally { mock.mock.restore(); }
    assert.ok(triggered, `${prior} → ${next}`);
    assert.ok(f.write(next).ok, 'retry succeeds against the original state');
  }
});

test('a failed unlink during removal rolls back already published settings, record, backups, and assets', (t) => {
  const f = fixture(t);
  f.write();
  const original = fs.unlinkSync;
  const auth = join(f.hud, `.${b.slug}-hud-auth.json`);
  const mock = t.mock.method(fs, 'unlinkSync', (path) => {
    if (path === auth) throw Error('injected unlink failure');
    return original(path);
  });
  try { unchanged(f, f.off, /injected unlink failure/); }
  finally { mock.mock.restore(); }
  assert.ok(f.off().ok);
});

test('an active exporter blocks writes and an abandoned unique claim can be reaped', async (t) => {
  const f = fixture(t);
  fs.mkdirSync(f.state, { recursive: true });
  const claim = (pid) => join(f.state, `.export-${pid}-11111111-1111-1111-1111-111111111111.claim`);
  const live = claim(process.pid);
  fs.writeFileSync(live, '');
  unchanged(f, () => f.write(), { code: 'export-busy' });
  fs.unlinkSync(live);
  const { stdout } = await run(process.execPath, ['-p', 'process.pid']);
  const dead = claim(stdout.trim());
  fs.writeFileSync(dead, '');
  assert.ok(f.write().ok);
  assert.ok(!fs.existsSync(dead));
});

test('removal preserves user changes to padding and restores initially absent shared files', (t) => {
  const f = fixture(t, { settings: {} });
  f.write();
  f.write('statusline');
  const settings = get(f.settingsPath);
  settings.statusLine.padding = 12;
  put(f.settingsPath, settings);
  f.off();
  assert.deepEqual(get(f.settingsPath), { statusLine: { padding: 12 } });
  const g = fixture(t, { withEntries: false, settings: {} });
  fs.unlinkSync(g.settingsPath);
  g.write();
  g.off();
  assert.ok(!fs.existsSync(g.settingsPath));
  assert.ok(!fs.existsSync(g.envsPath));
});

test('legacy managed exports without file hashes can be removed without deleting third-party files', (t) => {
  const f = fixture(t);
  f.write();
  const record = get(f.recordPath);
  delete record.files;
  delete record.accountList;
  put(f.recordPath, record);
  for (const account of accounts) {
    const dir = join(f.hud, 'providers', account.slug);
    fs.unlinkSync(join(dir, '.magpie-quotas.mjs'));
    fs.writeFileSync(join(dir, 'fetch.mjs'), '#!/usr/bin/env node\n// The adapter Claude Code\'s HUD runs for one magpie account: legacy\n');
  }
  f.off();
  assert.equal(get(f.settingsPath).env.ACCOUNT_ENVS, 'other,mqp-foreign');
  assert.deepEqual(get(f.envsPath)['mqp-foreign'], foreign);
  assert.ok(!fs.existsSync(join(f.hud, 'providers', a.slug)));
});

test('the exported adapter returns the named account in token-hud format', async (t) => {
  const f = fixture(t);
  f.write('hud', [a]);
  const api = createServer((req, res) => {
    assert.equal(req.url, '/v1/magpie/quotas?kept=1');
    res.end(JSON.stringify({ data: [zcode, codex] }));
  });
  await new Promise(r => api.listen(0, '127.0.0.1', r));
  t.after(() => new Promise(r => api.close(r)));
  const script = join(f.hud, 'providers', a.slug, 'fetch.sh');
  const { stdout } = await run(script, [], { env: { ...process.env, ...f.env, TOKENHUD_NODE: process.execPath, MAGPIE_ADDR: `127.0.0.1:${api.address().port}` } });
  const body = JSON.parse(stdout);
  assert.equal(body.windows.length, 1);
  assert.equal(body.windows[0].label, '7d');
  assert.equal(Math.round(body.windows[0].used_percentage), 96);
  assert.ok(body.windows[0].resets_at > 0);
});


test('statusline creation needs no other HUD and keeps original-empty semantics after export', t => {
  const f = fixture(t, { runtime: [], withEntries: false, settings: {} });
  assert.equal(f.status().hasExistingStatusline, false);
  for (const mode of ['replace', 'statusline', 'replace']) {
    f.write(mode, [a]);
    assert.equal(f.status().hasExistingStatusline, false);
    assert.equal(f.status().mode, mode);
  }
  f.off();
  assert.deepEqual(get(f.settingsPath), {});
});
