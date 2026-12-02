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
test('service survives two host exits and has a single listener', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'quota-background-'));
  const allocator = createServer();
  await new Promise(r => allocator.listen(0, '127.0.0.1', r));
  const port = allocator.address().port;
  await new Promise(r => allocator.close(r));
  const env = { ...process.env, HOME: dir, MAGPIE_CONFIG_DIR: join(dir, 'magpie'), CLAUDE_CONFIG_DIR: join(dir, 'claude'), QHUD_PORT: String(port), QHUD_STATE_DIR: join(dir, 'state'), MAGPIE_ADDR: '127.0.0.1:1' };
  const entry = fileURLToPath(new URL('../index.js', import.meta.url));
  const launch = (options = {}) => exec(process.execPath, ['--input-type=module', '-e', `const p=await import(${JSON.stringify(entry)});await p.default.server({},${JSON.stringify(options)});`], { env, timeout: 6000 });
  let pid;
  t.after(() => { if (pid) try { process.kill(pid, 'SIGTERM'); } catch {} });
  const read = async () => {
    const health = await (await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(1000) })).json();
    assert.equal(health.application, 'magpie-quota-hud');
    return health;
  };
  await launch(); // The host exits without keeping a service handle.
  for (let attempt = 0; attempt < 50; attempt++) {
    try { const state = await read(); pid = state.servicePid; break; } catch {}
    await new Promise(r => setTimeout(r, 60));
  }
  assert.ok(pid, 'detached listener started');
  assert.equal(existsSync(join(dir, 'Applications', 'Magpie 额度悬浮窗.app')), false, 'the launcher is opt-in, never created on start');
  assert.equal((await read()).application, 'magpie-quota-hud');
  await launch(); // Another short-lived host must not steal or kill the listener.
  assert.equal((await read()).servicePid, pid);
  await new Promise(r => setTimeout(r, 300));
  assert.equal((await read()).servicePid, pid);
  const at = Date.now();
  await launch({ command: 'close', at });
  const { load } = await import('../server/state.mjs');
  for (let attempt = 0; attempt < 50 && load(env).lastCommandAt !== at; attempt++) await new Promise(r => setTimeout(r, 50));
  assert.equal(load(env).lastCommandAt, at, 'a new host forwards an action while the detached service is already running');
  assert.equal((await read()).servicePid, pid);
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
