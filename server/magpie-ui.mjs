import { execFile, execFileSync } from 'node:child_process';
import { accessSync, constants } from 'node:fs';
import { join } from 'node:path';
import { home } from './paths.mjs';

function executable(env) {
  const candidates = [join(home(env), '.local/bin/magpie'), '/Applications/magpie.app/Contents/MacOS/magpie'];
  for (const path of candidates) {
    try { accessSync(path, constants.X_OK); return path; } catch { /* next known install */ }
  }
  throw new Error('找不到 Magpie 应用，请直接点击 Magpie 菜单栏图标。');
}
// The app's own window cannot be asked to change page while it is running:
// on macOS a second launch only shows the window (internal/gui/instance_darwin.go),
// so `magpie gui <page>` opens the page only on a cold start. Our settings
// page is self-contained, so settings opens in the default browser instead.
function magpieRunning() {
  try { execFileSync('/usr/bin/pgrep', ['-x', 'magpie'], { stdio: 'ignore' }); return true; }
  catch { return false; }
}

// What "打开 Magpie" runs: a running magpie cannot be asked to change page
// (on macOS a second launch only shows its window), so it is brought forward;
// a cold magpie starts on our plugin page.
export function commandFor(action, env = process.env, url = '', running = false) {
  if (!['panel', 'settings'].includes(action)) throw new Error('无效的 Magpie 窗口操作');
  if (action === 'settings') {
    return running
      ? { file: '/usr/bin/open', args: ['-b', 'com.yetone.magpie'] }
      : { file: executable(env), args: ['gui', 'plugin-magpie-quota-hud'] };
  }
  return { file: executable(env), args: ['panel'] };
}
export function magpieUI(action, env = process.env, url = '') {
  const running = action === 'settings' ? magpieRunning() : false;
  const { file, args } = commandFor(action, env, url, running);
  return new Promise((resolve, reject) => {
    execFile(file, args, { env, timeout: 5000, maxBuffer: 64 * 1024 }, error => {
      if (!error) return resolve();
      reject(new Error(action === 'settings' ? '未能打开 Magpie。' : 'Magpie 未能打开面板，请直接点击菜单栏图标。'));
    });
  });
}

// The settings page's Star button: open the project in the default browser.
// A fixed URL, so the endpoint cannot be used to launch anything else.
export const REPO_URL = 'https://github.com/biedongbin/magpie-quota-hud';
export function starCommand(platform = process.platform) {
  if (platform === 'darwin') return { file: '/usr/bin/open', args: [REPO_URL] };
  if (platform === 'win32') return { file: 'cmd', args: ['/c', 'start', '', REPO_URL] };
  return { file: 'xdg-open', args: [REPO_URL] };
}
export function openStar(env = process.env, platform = process.platform) {
  const { file, args } = starCommand(platform);
  return new Promise((resolve, reject) => {
    execFile(file, args, { env, timeout: 5000 }, error => error ? reject(new Error('未能打开 GitHub。')) : resolve());
  });
}
