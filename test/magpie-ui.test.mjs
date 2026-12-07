import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { commandFor, starCommand, openStar, REPO_URL } from '../server/magpie-ui.mjs';

test('native entry forwards fixed commands without changing Magpie configuration', () => {
  const root = mkdtempSync(join(tmpdir(), 'quota-ui-'));
  mkdirSync(join(root, '.local/bin'), { recursive: true });
  writeFileSync(join(root, '.local/bin/magpie'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  const env = { ...process.env, HOME: root };
  const panel = commandFor('panel', env);
  assert.equal(panel.file, join(root, '.local/bin/magpie'));
  assert.deepEqual(panel.args, ['panel']);
  const running = commandFor('settings', env, 'http://127.0.0.1:3483/', true);
  assert.equal(running.file, '/usr/bin/open');
  assert.deepEqual(running.args, ['-b', 'com.yetone.magpie']);
  const cold = commandFor('settings', env, 'http://127.0.0.1:3483/', false);
  assert.equal(cold.file, join(root, '.local/bin/magpie'));
  assert.deepEqual(cold.args, ['gui', 'plugin-magpie-quota-hud']);
  assert.throws(() => commandFor('arbitrary', env));
});

test('the star button opens only the project repository', () => {
  assert.equal(starCommand('darwin').file, '/usr/bin/open');
  assert.deepEqual(starCommand('darwin').args, [REPO_URL]);
  assert.equal(starCommand('win32').file, 'cmd');
  assert.equal(starCommand('linux').file, 'xdg-open');
  assert.ok(REPO_URL.startsWith('https://github.com/biedongbin/magpie-quota-hud'));
});

test('the star button uses a local gh first', async () => {
  const root = mkdtempSync(join(tmpdir(), 'quota-star-'));
  const gh = join(root, 'gh');
  writeFileSync(gh, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  const result = await openStar({ ...process.env, GH_PATH: gh }, 'darwin');
  assert.deepEqual(result, { starred: true, via: 'gh' });
});
