import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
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
  assert.equal(health.version, '0.9.0');
  if (health.servicePid) { try { process.kill(health.servicePid, 'SIGTERM'); } catch {} }
  await service;
});
