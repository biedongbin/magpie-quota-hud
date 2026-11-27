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
import { open as openWindow, close as closeWindow, status as floatStatus, ensureLauncher } from './float.mjs';
import { runCommand } from './commands.mjs';
import { load, save } from './state.mjs';
import { spawn } from 'node:child_process';
import { isMac } from './paths.mjs';

const args = process.argv.slice(2);
const portFlag = args.indexOf('--port');
const port = portFlag >= 0 ? Number(args[portFlag + 1]) : Number(process.env.QHUD_PORT) || defaultPort;
const wantOpen = args.includes('--open');

async function executeHostOptions(url) {
  const optionIndex = args.indexOf('--host-options');
if (optionIndex >= 0) {
  const options = JSON.parse(args[optionIndex + 1] || '{}');
  await runCommand({ env: process.env, options, state: load(), url, save,
    floats: { open: openWindow, close: closeWindow },
    browser(url) { const child = spawn(isMac ? 'open' : 'xdg-open', [url], { detached: true, stdio: 'ignore' }); child.on('error', e => console.error(e.message)); child.unref(); },
  }).catch(error => console.error('[quota-hud]', error.message));
}
 }

const background = args.includes('--background');
let svc;
try {
  svc = await createService({ env: process.env, port }).start({ waitMs: 0 });
} catch (error) {
  // Binding the port is the singleton gate even when several plugin hosts start.
  if (background && error.code === 'EADDRINUSE') {
    const url = `http://127.0.0.1:${port}/`;
    const response = await fetch(new URL('api/state', url), { signal: AbortSignal.timeout(3000) });
    const state = await response.json();
    if (state.application !== 'magpie-quota-hud') throw new Error('端口被其他应用占用');
    await executeHostOptions(url);
    process.exit(0);
  }
  throw error;
}
if (isMac && !process.env.QHUD_NO_LAUNCHER) {
  try { ensureLauncher(svc.url); }
  catch (error) { console.error('[quota-hud]', error.message); }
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
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    if (floatStatus(process.env).running && wantOpen) (await import('./float.mjs')).close(process.env);
    await svc.stop();
    process.exit(0);
  });
}
