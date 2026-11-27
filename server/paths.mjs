// Where things are on this computer: magpie's config, Claude Code's
// config and its HUD, and this plugin's own state.
//
// The layout is magpie's and QuotaNest's own, read the way both read it:
// $XDG_CONFIG_HOME/magpie on Linux (else ~/.config/magpie, %APPDATA% on
// Windows), and $CLAUDE_CONFIG_DIR or ~/.claude for Claude Code.

import { homedir } from 'node:os';
import { join } from 'node:path';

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

// stateDir is this plugin's own: its settings, its HUD export record and
// backups of what it changed.
export function stateDir(env = process.env) {
  return join(magpieDir(env), 'quota-hud');
}

export function stateFile(env = process.env) {
  return join(stateDir(env), 'state.json');
}

// isMac is where the always-on-top window can be drawn: the helper is an
// AppKit panel, built once with the Command Line Tools' clang.
export const isMac = process.platform === 'darwin';
