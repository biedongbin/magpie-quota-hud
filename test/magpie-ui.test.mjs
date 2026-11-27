import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { magpieUI } from '../server/magpie-ui.mjs';

test('native entry forwards fixed commands without changing Magpie configuration', async () => {
  const root = mkdtempSync(join(tmpdir(), 'quota-ui-'));
  mkdirSync(join(root, '.local/bin'), { recursive:true });
  writeFileSync(join(root, '.local/bin/magpie'), '#!/bin/sh\nprintf "%s\\n" "$@" > "$HOME/args"\n', {mode:0o755});
  await magpieUI('panel', {...process.env,HOME:root});
  assert.equal(readFileSync(join(root,'args'),'utf8'), 'panel\n');
  await magpieUI('settings', {...process.env,HOME:root});
  assert.equal(readFileSync(join(root,'args'),'utf8'), 'gui\nplugin-magpie-quota-hud\n');
  assert.throws(() => magpieUI('arbitrary', {...process.env,HOME:root}));
});
