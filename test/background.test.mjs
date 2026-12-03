import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const exec = promisify(execFile);
test('a second host reuses the running service instead of starting another', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'quota-background-'));
  mkdirSync(join(dir, 'magpie'), { recursive: true });
  writeFileSync(join(dir, 'magpie', 'plugins.json'), JSON.stringify({ plugins: [{ spec: process.cwd() }] }));
  const allocator = createServer();
  await new Promise(r => allocator.listen(0, '127.0.0.1', r));
  const port = allocator.address().port;
  await new Promise(r => allocator.close(r));
  const env = { ...process.env, HOME: dir, MAGPIE_CONFIG_DIR: join(dir, 'magpie'), CLAUDE_CONFIG_DIR: join(dir, 'claude'), QHUD_STATE_DIR: join(dir, 'state'), QHUD_PORT: String(port), MAGPIE_ADDR: '127.0.0.1:1' };
  const entry = fileURLToPath(new URL('../index.js', import.meta.url));
  // A host that stays up, as magpie's does while the app runs.
  const holder = spawn(process.execPath, ['--input-type=module', '-e', `const p=await import(${JSON.stringify(entry)});p.default.server({},{});await new Promise(r=>setTimeout(r,60000));`], { env, stdio: 'ignore' });
  t.after(() => { try { holder.kill('SIGKILL'); } catch {} });
  const launch = (options = {}) => exec(process.execPath, ['--input-type=module', '-e', `const p=await import(${JSON.stringify(entry)});await p.default.server({},${JSON.stringify(options)});`], { env, timeout: 6000 });
  const read = async () => {
    const health = await (await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(1000) })).json();
    assert.equal(health.application, 'magpie-quota-hud');
    return health;
  };
  let pid;
  for (let attempt = 0; attempt < 50; attempt++) {
    try { pid = (await read()).servicePid; break; } catch {}
    await new Promise(r => setTimeout(r, 60));
  }
  assert.ok(pid, 'the first host starts the service');
  await launch();
  assert.equal((await read()).servicePid, pid, 'a second host must not steal or kill the listener');
  const at = Date.now();
  await launch({ command: 'close', at });
  const { load } = await import('../server/state.mjs');
  for (let attempt = 0; attempt < 50 && load(env).lastCommandAt !== at; attempt++) await new Promise(r => setTimeout(r, 50));
  assert.equal(load(env).lastCommandAt, at, 'a new host forwards an action while the service is already running');
  assert.equal((await read()).servicePid, pid);
  try { process.kill(pid, 'SIGTERM'); } catch {}
});

test('SIGTERM closes the floating window, not just the port', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'quota-signal-'));
  const state = join(dir, 'state');
  mkdirSync(state, { recursive: true });
  mkdirSync(join(dir, 'magpie'), { recursive: true });
  writeFileSync(join(dir, 'magpie', 'plugins.json'), JSON.stringify({ plugins: [{ spec: process.cwd() }] }));
  const allocator = createServer();
  await new Promise(r => allocator.listen(0, '127.0.0.1', r));
  const port = allocator.address().port;
  await new Promise(r => allocator.close(r));
  const env = { ...process.env, HOME: dir, MAGPIE_CONFIG_DIR: join(dir, 'magpie'), CLAUDE_CONFIG_DIR: join(dir, 'claude'), QHUD_STATE_DIR: state, QHUD_PORT: String(port), MAGPIE_ADDR: '127.0.0.1:1' };
  copyFileSync('/bin/sleep', join(state, 'float-helper'));
  const helper = spawn(join(state, 'float-helper'), ['120'], { stdio: 'ignore' });
  t.after(() => { try { helper.kill('SIGKILL'); } catch {} });
  writeFileSync(join(state, 'float.pid'), `${helper.pid}\nreopen-v1\n`);
  const service = exec(process.execPath, ['server/main.mjs', '--background'], { env, timeout: 15000 }).catch(() => {});
  let health = {};
  for (let attempt = 0; attempt < 80; attempt++) {
    try { health = await (await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(500) })).json(); if (health.version) break; } catch {}
    await new Promise(r => setTimeout(r, 100));
  }
  assert.ok(health.servicePid, 'the service starts');
  process.kill(health.servicePid, 'SIGTERM');
  await new Promise(r => setTimeout(r, 1500));
  let alive = true;
  try { process.kill(helper.pid, 0); } catch { alive = false; }
  assert.equal(alive, false, 'the panel must not outlive the service on SIGTERM');
  await service;
});


test('the service ends with the magpie host that started it', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'quota-host-'));
  mkdirSync(join(dir, 'magpie'), { recursive: true });
  mkdirSync(join(dir, 'state'), { recursive: true });
  writeFileSync(join(dir, 'magpie', 'plugins.json'), JSON.stringify({ plugins: [{ spec: process.cwd() }] }));
  const allocator = createServer();
  await new Promise(r => allocator.listen(0, '127.0.0.1', r));
  const port = allocator.address().port;
  await new Promise(r => allocator.close(r));
  const host = spawn('/bin/sleep', ['60'], { stdio: 'ignore' });
  t.after(() => { try { host.kill('SIGKILL'); } catch {} });
  const env = { ...process.env, HOME: dir, MAGPIE_CONFIG_DIR: join(dir, 'magpie'), CLAUDE_CONFIG_DIR: join(dir, 'claude'), QHUD_STATE_DIR: join(dir, 'state'), QHUD_PORT: String(port), MAGPIE_ADDR: '127.0.0.1:1' };
  const service = exec(process.execPath, ['server/main.mjs', '--background', '--host-pid', String(host.pid)], { env, timeout: 30000 }).catch(() => {});
  let up = false;
  for (let attempt = 0; attempt < 80; attempt++) {
    try { up = Boolean((await (await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(500) })).json()).version); } catch {}
    if (up) break;
    await new Promise(r => setTimeout(r, 100));
  }
  assert.equal(up, true, 'the service starts while magpie is alive');
  host.kill('SIGKILL');
  let down = false;
  for (let attempt = 0; attempt < 40; attempt++) {
    try { await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(300) }); } catch { down = true; break; }
    await new Promise(r => setTimeout(r, 500));
  }
  assert.equal(down, true, 'the service must not outlive magpie');
  await service;
});

test('the page service option moves the port', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'quota-port-'));
  mkdirSync(join(dir, 'magpie'), { recursive: true });
  mkdirSync(join(dir, 'state'), { recursive: true });
  writeFileSync(join(dir, 'magpie', 'plugins.json'), JSON.stringify({ plugins: [{ spec: process.cwd() }] }));
  const allocator = createServer();
  await new Promise(r => allocator.listen(0, '127.0.0.1', r));
  const port = allocator.address().port;
  await new Promise(r => allocator.close(r));
  const base = { ...process.env, HOME: dir, MAGPIE_CONFIG_DIR: join(dir, 'magpie'), CLAUDE_CONFIG_DIR: join(dir, 'claude'), QHUD_STATE_DIR: join(dir, 'state'), MAGPIE_ADDR: '127.0.0.1:1' };
  delete base.QHUD_PORT;
  const service = exec(process.execPath, ['server/main.mjs', '--background', '--host-options', JSON.stringify({ port })], { env: base, timeout: 30000 }).catch(() => {});
  let health = {};
  for (let attempt = 0; attempt < 80; attempt++) {
    try { health = await (await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(500) })).json(); if (health.version) break; } catch {}
    await new Promise(r => setTimeout(r, 100));
  }
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(health.version, version);
  if (health.servicePid) { try { process.kill(health.servicePid, 'SIGTERM'); } catch {} }
  await service;
});


test('a new host takes the service over before the old one goes', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'quota-handover-'));
  mkdirSync(join(dir, 'magpie'), { recursive: true });
  mkdirSync(join(dir, 'state'), { recursive: true });
  const allocator = createServer();
  await new Promise(r => allocator.listen(0, '127.0.0.1', r));
  const port = allocator.address().port;
  await new Promise(r => allocator.close(r));
  writeFileSync(join(dir, 'magpie', 'plugins.json'), JSON.stringify({ plugins: [{ spec: process.cwd(), options: { port } }] }));
  const env = { ...process.env, HOME: dir, MAGPIE_CONFIG_DIR: join(dir, 'magpie'), CLAUDE_CONFIG_DIR: join(dir, 'claude'), QHUD_STATE_DIR: join(dir, 'state'), MAGPIE_ADDR: '127.0.0.1:1' };
  delete env.QHUD_PORT;
  const entry = fileURLToPath(new URL('../index.js', import.meta.url));
  const holder = () => spawn(process.execPath, ['--input-type=module', '-e', `const p=await import(${JSON.stringify(entry)});p.default.server({},{port:${port}});await new Promise(r=>setTimeout(r,60000));`], { env, stdio: 'ignore' });
  const a = holder(); const b = holder();
  t.after(() => { for (const child of [a, b]) { try { child.kill('SIGKILL'); } catch {} } });
  const up = async () => { try { return Boolean((await (await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(600) })).json()).version); } catch { return false; } };
  for (let i = 0; i < 80 && !(await up()); i++) await new Promise(r => setTimeout(r, 100));
  assert.equal(await up(), true, 'the first host serves');
  a.kill('SIGKILL');
  await new Promise(r => setTimeout(r, 7000));
  assert.equal(await up(), true, 'the second host keeps the service alive');
  b.kill('SIGKILL');
  let down = false;
  for (let i = 0; i < 40; i++) { if (!(await up())) { down = true; break; } await new Promise(r => setTimeout(r, 500)); }
  assert.equal(down, true, 'with every host gone the service ends');
});

test("a command's host, handed a free port, starts no second service", async t => {
  const dir = mkdtempSync(join(tmpdir(), 'quota-command-'));
  mkdirSync(join(dir, 'magpie'), { recursive: true });
  mkdirSync(join(dir, 'state'), { recursive: true });
  const allocator = createServer();
  await new Promise(r => allocator.listen(0, '127.0.0.1', r));
  const free = allocator.address().port;
  await new Promise(r => allocator.close(r));
  writeFileSync(join(dir, 'magpie', 'plugins.json'), JSON.stringify({ plugins: [{ spec: process.cwd(), options: { port: 3483 } }] }));
  const env = { ...process.env, HOME: dir, MAGPIE_CONFIG_DIR: join(dir, 'magpie'), CLAUDE_CONFIG_DIR: join(dir, 'claude'), QHUD_STATE_DIR: join(dir, 'state'), MAGPIE_ADDR: '127.0.0.1:1' };
  delete env.QHUD_PORT;
  const entry = fileURLToPath(new URL('../index.js', import.meta.url));
  await exec(process.execPath, ['--input-type=module', '-e', `const p=await import(${JSON.stringify(entry)});await p.default.server({},{port:${free}});`], { env, timeout: 8000 }).catch(() => {});
  await new Promise(r => setTimeout(r, 1200));
  let listening = false;
  try { await fetch(`http://127.0.0.1:${free}/health`, { signal: AbortSignal.timeout(600) }); listening = true; } catch {}
  assert.equal(listening, false, 'nothing listens on the command host\'s port');
});


test('a port someone else holds moves the plugin option and serves elsewhere', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'quota-portmove-'));
  mkdirSync(join(dir, 'magpie'), { recursive: true });
  mkdirSync(join(dir, 'state'), { recursive: true });
  writeFileSync(join(dir, 'magpie', 'plugins.json'), JSON.stringify({ plugins: [{ spec: process.cwd(), options: { port: 3483 } }] }, null, 2) + '\n');
  const squatter = createServer();
  await new Promise(r => squatter.listen(0, '127.0.0.1', r));
  const taken = squatter.address().port;
  t.after(() => { squatter.unref(); squatter.close(); });
  const env = { ...process.env, HOME: dir, MAGPIE_CONFIG_DIR: join(dir, 'magpie'), CLAUDE_CONFIG_DIR: join(dir, 'claude'), QHUD_STATE_DIR: join(dir, 'state'), QHUD_PORT: String(taken), MAGPIE_ADDR: '127.0.0.1:1' };
  const service = spawn(process.execPath, ['server/main.mjs', '--background'], { env, stdio: 'ignore' });
  t.after(() => { try { service.kill('SIGKILL'); } catch {} });
  let health = {};
  let moved = 0;
  for (let attempt = 0; attempt < 80; attempt++) {
    const options = JSON.parse(readFileSync(join(dir, 'magpie', 'plugins.json'), 'utf8')).plugins[0].options;
    if (options.port !== 3483 && options.port !== taken) {
      moved = options.port;
      try { health = await (await fetch(`http://127.0.0.1:${moved}/health`, { signal: AbortSignal.timeout(500) })).json(); } catch {}
      if (health.version) break;
    }
    await new Promise(r => setTimeout(r, 100));
  }
  assert.ok(moved, 'the plugin option moved off the taken port');
  assert.notEqual(moved, taken);
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(health.version, version, 'the service serves on the new port');
  if (health.servicePid) { try { process.kill(health.servicePid, 'SIGTERM'); } catch {} }
  await new Promise(r => { service.once('exit', r); setTimeout(r, 3000); });
});

test('an unrecognised install spec never makes the app host look like a command', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'quota-spec-'));
  mkdirSync(join(dir, 'magpie'), { recursive: true });
  mkdirSync(join(dir, 'state'), { recursive: true });
  // A spec this copy cannot resolve to the running package.
  writeFileSync(join(dir, 'magpie', 'plugins.json'), JSON.stringify({ plugins: [{ spec: 'some-other-install-form', options: { port: 3999 } }] }));
  const allocator = createServer();
  await new Promise(r => allocator.listen(0, '127.0.0.1', r));
  const port = allocator.address().port;
  await new Promise(r => allocator.close(r));
  const holder = spawn(process.execPath, ['--input-type=module', '-e', `const p=await import(${JSON.stringify(fileURLToPath(new URL('../index.js', import.meta.url)))});p.default.server({},{port:${port}});await new Promise(r=>setTimeout(r,30000));`], {
    env: { ...process.env, HOME: dir, MAGPIE_CONFIG_DIR: join(dir, 'magpie'), CLAUDE_CONFIG_DIR: join(dir, 'claude'), QHUD_STATE_DIR: join(dir, 'state'), MAGPIE_ADDR: '127.0.0.1:1' },
    stdio: 'ignore',
  });
  t.after(() => { try { holder.kill('SIGKILL'); } catch {} });
  let up = false;
  for (let i = 0; i < 80 && !up; i++) {
    try { up = Boolean((await (await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(500) })).json()).version); } catch {}
    await new Promise(r => setTimeout(r, 100));
  }
  assert.equal(up, true, 'the app host still starts when its spec is unknown');
  if (up) { try { process.kill((await (await fetch(`http://127.0.0.1:${port}/health`)).json()).servicePid, 'SIGTERM'); } catch {} }
});
