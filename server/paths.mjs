// Where things are on this computer: magpie's config, Claude Code's
// config and its HUD, and this plugin's own state.
//
// The layout is magpie's and QuotaNest's own, read the way both read it:
// $XDG_CONFIG_HOME/magpie on Linux (else ~/.config/magpie, %APPDATA% on
// Windows), and $CLAUDE_CONFIG_DIR or ~/.claude for Claude Code.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export function home(env = process.env) {
  return env.HOME || env.USERPROFILE || homedir();
}

export function magpieDir(env = process.env) {
  if (env.MAGPIE_CONFIG_DIR) return env.MAGPIE_CONFIG_DIR;
  if (process.platform === 'win32' && env.APPDATA) return join(env.APPDATA, 'magpie');
  const base = env.XDG_CONFIG_HOME || join(home(env), '.config');
  return join(base, 'magpie');
}

export function claudeDir(env = process.env) {
  return env.CLAUDE_CONFIG_DIR || join(home(env), '.claude');
}

// hudDir is where Claude Code's HUD keeps its runtime: the status line
// script, envs.json, its providers and its caches. TOKENHUD_HUD_DIR
// overrides it, as QuotaNest's runtime does.
export function hudDir(env = process.env) {
  return env.TOKENHUD_HUD_DIR || join(claudeDir(env), 'hud');
}

// pluginRoot is the directory this package was loaded from, wherever magpie
// put it (a checkout, or magpie's own install). State belongs here, not in
// magpie's config folder, which is magpie's.
export function pluginRoot() {
  return dirname(dirname(fileURLToPath(import.meta.url)));
}

export function packageName() {
  try { return JSON.parse(readFileSync(join(pluginRoot(), 'package.json'), 'utf8')).name || 'magpie-quota-hud'; }
  catch { return 'magpie-quota-hud'; }
}

// stateDir is this plugin's own: its settings, its HUD export record and
// backups of what it changed. QHUD_STATE_DIR moves it (tests, and a user who
// wants it elsewhere).
export function stateDir(env = process.env) {
  if (env.QHUD_STATE_DIR) return env.QHUD_STATE_DIR;
  // A test with its own HOME that forgets QHUD_STATE_DIR would write into the
  // checkout's state. Fail loudly instead.
  const real = process.env.HOME || process.env.USERPROFILE;
  if (env.HOME && real && env.HOME !== real && !env.QHUD_ALLOW_REAL_STATE) {
    throw new Error('tests must set QHUD_STATE_DIR when they use a sandbox HOME');
  }
  return join(pluginRoot(), '.state');
}

// Releases before 0.7.0 kept state in magpie's config folder.
export function legacyStateDir(env = process.env) {
  return join(magpieDir(env), 'quota-hud');
}

// adoptLegacyState moves that folder here once, so an upgrade keeps the
// window's settings and the HUD export record. The legacy copy wins when it
// is newer (it is the one the running release has been writing), and it is
// only removed after every file arrived.
export function adoptLegacyState(env = process.env) {
  const target = stateDir(env), legacy = legacyStateDir(env);
  if (target === legacy || !existsSync(legacy)) return false;
  const legacyState = join(legacy, 'state.json');
  const targetState = join(target, 'state.json');
  const newer = (a, b) => {
    try { return statSync(a).mtimeMs >= statSync(b).mtimeMs; } catch { return existsSync(a); }
  };
  if (existsSync(targetState) && newer(targetState, legacyState)) return false;
  mkdirSync(dirname(target), { recursive: true, mode: 0o700 });
  mkdirSync(target, { recursive: true, mode: 0o700 });
  try {
    // Copy entry by entry: the target already holds this run's log file, and
    // cpSync would otherwise nest the whole folder inside it.
    for (const name of readdirSync(legacy)) {
      cpSync(join(legacy, name), join(target, name), { recursive: true, force: true });
    }
  } catch { return false; }
  if (!existsSync(targetState)) return false;
  try { rmSync(legacy, { recursive: true, force: true }); } catch { /* left behind; harmless */ }
  return true;
}

export function stateFile(env = process.env) {
  return join(stateDir(env), 'state.json');
}

// isMac is where the always-on-top window can be drawn: the helper is an
// AppKit panel, built once with the Command Line Tools' clang.
export const isMac = process.platform === 'darwin';
