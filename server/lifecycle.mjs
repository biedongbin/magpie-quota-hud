// Whether magpie still has this plugin switched on. The host may start the
// service in the background, so without this a plugin turned off or removed
// would keep a window on screen and keep asking magpie to poll vendors.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { magpieDir, packageName, pluginRoot } from './paths.mjs';

function packageNameAt(dir) {
  try { return JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).name; } catch { return ''; }
}

// matches says whether a plugins.json entry is this plugin: its npm name
// (with or without a version or npm: prefix), or a path that is this
// package directory.
export function matchesSpec(spec, env = process.env) {
  if (typeof spec !== 'string' || !spec.trim()) return false;
  const name = packageName();
  let value = spec.trim();
  if (value === name || value === `npm:${name}`) return true;
  if (value.startsWith(`${name}@`)) return true;
  if (value.startsWith('npm:')) value = value.slice(4).replace(/@[^@/]+$/, '');
  if (value === name) return true;
  if (value.startsWith('github:') || value.startsWith('http')) return false;
  const path = resolve(pluginRoot(), value);
  return path === pluginRoot() || packageNameAt(path) === name;
}

// pluginState is "on", "off" (switched off), "absent" (removed) or "unknown"
// when magpie's list can't be read — an unreadable list must never stop a
// service that may still be wanted.
export function pluginState(env = process.env) {
  let list;
  try {
    list = JSON.parse(readFileSync(join(magpieDir(env), 'plugins.json'), 'utf8'));
  } catch { return 'unknown'; }
  const entries = Array.isArray(list?.plugins) ? list.plugins : null;
  if (!entries) return 'unknown';
  const mine = entries.filter(entry => matchesSpec(entry?.spec, env));
  if (!mine.length) return 'absent';
  return mine.some(entry => entry?.off !== true) ? 'on' : 'off';
}
