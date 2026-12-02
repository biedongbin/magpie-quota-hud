#!/usr/bin/env node
// Runs the plugin's service by hand, without magpie: for development, and
// for a window while magpie's own host is being restarted.
//
//   node server/main.mjs [--open] [--port 3477]
//
// It reads magpie's gateway address from the settings, asks it for the
// kept quota readings, and serves the same page the floating window
// shows at http://127.0.0.1:<port>/.

import { createService, defaultPort } from './service.mjs';
import { close as closeWindow, open as openWindow, refreshLauncher, status as floatStatus } from './float.mjs';
import { runCommand } from './commands.mjs';
import { load, save } from './state.mjs';
import { pluginRoot } from './paths.mjs';
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const packageVersion = () => JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
import { isMac } from './paths.mjs';

const args = process.argv.slice(2);
const optionIndex = args.indexOf('--host-options');
const hostOptions = optionIndex >= 0 ? JSON.parse(args[optionIndex + 1] || '{}') : {};
const portFlag = args.indexOf('--port');
// The page's service option moves the port; the CLI and QHUD_PORT still win
// for development, and the package default is the last resort.
const port = portFlag >= 0 ? Number(args[portFlag + 1])
  : Number(process.env.QHUD_PORT) || Number(hostOptions.port) || defaultPort;
const hostPidFlag = args.indexOf('--host-pid');
const hostPid = hostPidFlag >= 0 ? Number(args[hostPidFlag + 1]) : 0;
const wantOpen = args.includes('--open');

async function executeHostOptions(url) {
if (optionIndex >= 0) {
  const options = hostOptions;
  await runCommand({ env: process.env, options, state: load(), url, save,
    floats: { open: openWindow, close: closeWindow },
    browser(url) { const child = spawn(isMac ? 'open' : 'xdg-open', [url], { detached: true, stdio: 'ignore' }); child.on('error', e => console.error(e.message)); child.unref(); },
  }).catch(error => console.error('[quota-hud]', error.message));
}
 }

// probe answers who holds the port: our own version, an older release of this
// plugin, or something else. Old releases (0.6.x) have no /health and answer
// /api/state without a token.
async function probe(url) {
  try {
    const res = await fetch(new URL('health', url), { signal: AbortSignal.timeout(1500) });
    if (res.ok) {
      const body = await res.json();
      if (body?.application === 'magpie-quota-hud') return { ours: true, version: body.version, pid: body.servicePid };
      return { ours: false };
    }
  } catch { /* not a /health build, or gone */ }
  try {
    const res = await fetch(new URL('api/state', url), { signal: AbortSignal.timeout(1500) });
    if (!res.ok) return { ours: false };
    const body = await res.json();
    if (body?.application === 'magpie-quota-hud') return { ours: true, version: body.version, pid: body.servicePid, legacy: true };
  } catch { /* gone */ }
  return { ours: false };
}

// Only stop a process that is this plugin's own service, started from this
// checkout or an installed copy with the same package name.
function owns(pid, env = process.env) {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false;
  try {
    const command = execFileSync('/bin/ps', ['-p', String(pid), '-o', 'command='], { encoding: 'utf8', timeout: 3000 });
    if (!command.includes('server/main.mjs')) return false;
    if (command.includes(pluginRoot())) return true;
    // The previous release may live in another directory (an installed copy,
    // or a version unpacked by the package manager): its own package.json
    // still names this plugin.
    const found = /(\S*)\/server\/main\.mjs/.exec(command);
    if (!found) return false;
    try {
      const dir = found[1];
      const name = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).name;
      return name === JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).name;
    } catch { return false; }
  } catch { return false; }
}

async function pageToken(url) {
  try {
    const html = await (await fetch(url, { signal: AbortSignal.timeout(2000) })).text();
    return /name="quota-control" content="([a-f0-9]{64})"/.exec(html)?.[1] || '';
  } catch { return ''; }
}

// Hand the port over from an older release. 0.7.0+ has /api/shutdown; older
// ones are stopped by signal, after checking the process is really ours.
async function takeOver(url, found) {
  console.error(`[quota-hud] replacing ${found.version || 'older'} service on this port`);
  if (!found.legacy) {
    const token = await pageToken(url);
    const res = await fetch(new URL('api/shutdown', url), {
      method: 'POST', headers: { 'x-quota-control': token }, signal: AbortSignal.timeout(2000),
    }).catch(() => null);
    if (res?.ok) return waitForPort(url);
  }
  if (!owns(found.pid)) throw new Error('端口被另一个程序占用，且无法确认它是本插件的旧版本');
  try { process.kill(found.pid, 'SIGTERM'); } catch { /* already gone */ }
  return waitForPort(url);
}

async function waitForPort(url) {
  for (let attempt = 0; attempt < 60; attempt++) {
    if ((await probe(url)).ours === false) return;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error('旧版本没有在 15 秒内退出，请关闭 Magpie 后重试');
}

const background = args.includes('--background');
const url = `http://127.0.0.1:${port}/`;
let svc;
try {
  svc = await createService({ env: process.env, port }).start({ waitMs: 0 });
} catch (error) {
  // Binding the port is the singleton gate even when several plugin hosts start.
  if (background && error.code === 'EADDRINUSE') {
    const found = await probe(url);
    if (!found.ours) throw new Error('端口被其他应用占用');
    if (found.version === packageVersion()) {
      await executeHostOptions(url);
      process.exit(0);
    }
    await takeOver(url, found);
    svc = await createService({ env: process.env, port }).start({ waitMs: 0 });
  } else {
    throw error;
  }
}
if (isMac) {
  try { refreshLauncher(svc.url); } catch (error) { console.error('[quota-hud]', error.message); }
}
await executeHostOptions(svc.url);
console.log(`额度悬浮窗 · ${svc.url}`);
console.log(`magpie · http://127.0.0.1:${(await import('./magpie.mjs')).magpiePort(process.env)}`);

if (wantOpen) {
  if (!isMac) {
    console.log('悬浮窗只在 macOS 上可用；用浏览器打开上面的地址。');
  } else {
    try {
      const r = openWindow(svc.url, process.env);
      console.log(`悬浮窗已启动 · 进程 ${r.pid}`);
    } catch (e) {
      console.error(e.message);
    }
  }
} else if (floatStatus(process.env).running) {
  // The window outlives this service; make it reload so its old page token
  // does not leave it stuck on "控制凭证已失效".
  console.log('悬浮窗已在运行');
}

// The service belongs to the magpie that started it: when that process goes,
// the window and the vendor polling go with it.
function processMark(pid) {
  try { return execFileSync('/bin/ps', ['-p', String(pid), '-o', 'lstart='], { encoding: 'utf8', timeout: 2000 }).trim(); }
  catch { return ''; }
}
if (hostPid) {
  const mark = processMark(hostPid);
  const timer = setInterval(() => {
    let alive = true;
    try { process.kill(hostPid, 0); } catch { alive = false; }
    const now = alive ? processMark(hostPid) : '';
    if (!alive || (mark && now && now !== mark)) svc.shutdown('magpie exited').catch(() => {});
  }, 5000);
  timer.unref?.();
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => { svc.shutdown(signal).catch(() => {}); });
}
