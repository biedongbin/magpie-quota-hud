import { execFile } from 'node:child_process';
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
export function magpieUI(action, env = process.env) {
  if (!['panel', 'settings'].includes(action)) throw new Error('无效的 Magpie 窗口操作');
  return new Promise((resolve, reject) => {
    execFile(executable(env), action === 'panel' ? ['panel'] : ['gui', 'plugin-magpie-quota-hud'],
      { env, timeout: 5000, maxBuffer: 64 * 1024 }, error => error ? reject(new Error('Magpie 未能打开窗口，请直接点击菜单栏图标。')) : resolve());
  });
}
