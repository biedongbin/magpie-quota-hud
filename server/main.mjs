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
import { createServer } from 'node:net';
import { magpieDir } from './paths.mjs';
import { matchesSpec } from './lifecycle.mjs';
import { close as closeWindow, open as openWindow, refreshLauncher, status as floatStatus } from './float.mjs';
import { runCommand } from './commands.mjs';
import { load, save } from './state.mjs';
import { pluginRoot } from './paths.mjs';
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const packageVersion = () => JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
import { isMac } from './paths.mjs';

const args = process.argv.slice(2);
const optionIndex = args.indexOf('--host-options');
const hostOptions = optionIndex >= 0 ? JSON.parse(args[optionIndex + 1] || '{}') : {};
const portFlag = args.indexOf('--port');
// The page's service option moves the port; the CLI and QHUD_PORT still win
// for development, and the package default is the last resort.
let port = portFlag >= 0 ? Number(args[portFlag + 1])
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

// A page service must name a port, so a collision is possible. When the port
// is someone else's, move this plugin's own `port` option to a free one and
// serve there: the page reads the option, and magpie's proxy follows it.
function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const chosen = probe.address().port;
      probe.close(() => resolve(chosen));
    });
  });
}

function persistPort(chosen, env = process.env) {
  const file = join(magpieDir(env), 'plugins.json');
  let list;
  try { list = JSON.parse(readFileSync(file, 'utf8')); } catch { return false; }
  const entry = (list.plugins || []).find(item => matchesSpec(item?.spec, env));
  if (!entry) return false;
  entry.options = { ...(entry.options || {}), port: chosen };
  const temporary = `${file}.${process.pid}.tmp`;
  try {
    writeFileSync(temporary, JSON.stringify(list, null, 2) + '\n', { mode: 0o600 });
    renameSync(temporary, file);
  } catch { return false; }
  return true;
}

const background = args.includes('--background');
let url = `http://127.0.0.1:${port}/`;
let svc;
try {
  svc = await createService({ env: process.env, port, hostPid }).start({ waitMs: 0 });
} catch (error) {
  // Binding the port is the singleton gate even when several plugin hosts start.
  if (background && error.code === 'EADDRINUSE') {
    const found = await probe(url);
    if (!found.ours) {
      // Someone else's port: move ours rather than fight for it.
      const chosen = await freePort();
      if (!persistPort(chosen)) throw new Error(`端口 ${port} 被其他应用占用，且无法写入插件选项；请在 Magpie 的插件选项里改 port。`);
      console.error(`[quota-hud] port ${port} is taken; moved to ${chosen}`);
      port = chosen;
      url = `http://127.0.0.1:${port}/`;
      svc = await createService({ env: process.env, port, hostPid }).start({ waitMs: 0 });
    } else if (found.version === packageVersion()) {
      // A newer magpie host takes over this service before the old one goes:
      // hand it this host's pid, so the service outlives the host it started
      // under instead of dying when magpie retires it.
      const token = await pageToken(url);
      if (token) {
        await fetch(new URL('api/host', url), {
          method: 'POST', signal: AbortSignal.timeout(2000),
          headers: { 'content-type': 'application/json', 'x-quota-control': token },
          body: JSON.stringify({ pid: hostPid }),
        }).catch(() => {});
      }
      await executeHostOptions(url);
      process.exit(0);
    } else {
      await takeOver(url, found);
      svc = await createService({ env: process.env, port, hostPid }).start({ waitMs: 0 });
    }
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

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => { svc.shutdown(signal).catch(() => {}); });
}
