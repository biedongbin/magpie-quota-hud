import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { matchesSpec, pluginState } from '../server/lifecycle.mjs';
import { adoptLegacyState, stateDir } from '../server/paths.mjs';

function sandbox() {
  const root = mkdtempSync(join(tmpdir(), 'qhud-life-'));
  const env = { HOME: root, MAGPIE_CONFIG_DIR: join(root, 'magpie'), QHUD_STATE_DIR: join(root, 'state') };
  mkdirSync(env.MAGPIE_CONFIG_DIR, { recursive: true });
  return { root, env };
}
const writePlugins = (env, entries) => writeFileSync(join(env.MAGPIE_CONFIG_DIR, 'plugins.json'), JSON.stringify({ plugins: entries }));

test('the plugin is found by its npm name, its versioned spec, or its directory', () => {
  assert.equal(matchesSpec('magpie-quota-hud'), true);
  assert.equal(matchesSpec('magpie-quota-hud@0.7.0'), true);
  assert.equal(matchesSpec('magpie-quota-hud@latest'), true);
  assert.equal(matchesSpec(process.cwd()), true);
  assert.equal(matchesSpec('@magpie-community/page-usage@latest'), false);
  assert.equal(matchesSpec(''), false);
});

test('on, off, absent and an unreadable list are told apart', () => {
  const { env } = sandbox();
  assert.equal(pluginState(env), 'unknown', 'no list where we looked is not proof of removal');
  writePlugins(env, [{ spec: 'magpie-quota-hud@0.7.0' }]);
  assert.equal(pluginState(env), 'on');
  writePlugins(env, [{ spec: 'magpie-quota-hud@0.7.0', off: true }]);
  assert.equal(pluginState(env), 'off');
  writePlugins(env, [{ spec: '@magpie-community/page-usage@latest' }]);
  assert.equal(pluginState(env), 'absent');
  writeFileSync(join(env.MAGPIE_CONFIG_DIR, 'plugins.json'), '{ not json');
  assert.equal(pluginState(env), 'unknown', 'a broken list must not stop a service that may be wanted');
});

test('every supported install form keeps the plugin on, and a foreign spec is not "removed"', () => {
  const { env } = sandbox();
  const dir = process.cwd();
  for (const spec of ['magpie-quota-hud', 'magpie-quota-hud@latest', 'npm:magpie-quota-hud@1.2.3', dir,
    `file:${dir}`, 'github:biedongbin/magpie-quota-hud']) {
    writePlugins(env, [{ spec }]);
    assert.equal(pluginState(env), 'on', spec);
  }
  writePlugins(env, [{ spec: 'github:someone/else' }]);
  assert.equal(pluginState(env), 'absent', 'a list that was read and lacks the plugin is removal');
});

test('the exact path entry decides when the same plugin is listed twice', () => {
  const { env } = sandbox();
  writePlugins(env, [{ spec: 'magpie-quota-hud' }, { spec: process.cwd(), off: true }]);
  assert.equal(pluginState(env), 'off', 'switching off the running install stops it');
  writePlugins(env, [{ spec: 'magpie-quota-hud', off: true }, { spec: process.cwd() }]);
  assert.equal(pluginState(env), 'on');
});

test('state moves out of magpie\'s config folder once, and the old copy is left behind', () => {
  const { env } = sandbox();
  const legacy = join(env.MAGPIE_CONFIG_DIR, 'quota-hud');
  mkdirSync(join(legacy, 'backups'), { recursive: true });
  mkdirSync(env.QHUD_STATE_DIR, { recursive: true });
  writeFileSync(join(env.QHUD_STATE_DIR, 'service.log'), 'this run\'s log');
  writeFileSync(join(legacy, 'state.json'), JSON.stringify({ style: 'list', selection: ['mqp-a'] }));
  writeFileSync(join(legacy, 'export.json'), JSON.stringify({ mode: 'replace' }));
  writeFileSync(join(legacy, 'backups', 'b.json'), '{}');
  assert.equal(adoptLegacyState(env), true);
  assert.deepEqual(JSON.parse(readFileSync(join(stateDir(env), 'state.json'), 'utf8')), { style: 'list', selection: ['mqp-a'] });
  assert.equal(readFileSync(join(stateDir(env), 'service.log'), 'utf8'), "this run's log", 'the running log is not replaced');
  assert.equal(existsSync(legacy), false, 'the old folder is gone once copied');
  assert.equal(JSON.parse(readFileSync(join(stateDir(env), 'export.json'), 'utf8')).mode, 'replace');
  assert.equal(adoptLegacyState(env), false, 'a second start keeps the moved state');
});

test('the service stops itself when the plugin is switched off or removed', async () => {
  const { env } = sandbox();
  writePlugins(env, [{ spec: 'magpie-quota-hud@0.7.0' }]);
  const { createService } = await import('../server/service.mjs');
  const svc = await createService({ env: { ...env, QHUD_NO_EXIT: '1', MAGPIE_ADDR: '127.0.0.1:1' }, port: 0 }).start();
  assert.equal(svc.checkLifecycle(), 'on');
  assert.equal(svc.server.listening, true);
  writePlugins(env, [{ spec: 'magpie-quota-hud@0.7.0', off: true }]);
  assert.equal(svc.checkLifecycle(), 'off');
  for (let attempt = 0; attempt < 100 && svc.server.listening; attempt++) await new Promise(r => setTimeout(r, 20));
  assert.equal(svc.server.listening, false, 'off must close the listener');

  const second = sandbox();
  writePlugins(second.env, [{ spec: 'magpie-quota-hud@0.7.0' }]);
  const again = await createService({ env: { ...second.env, QHUD_NO_EXIT: '1', MAGPIE_ADDR: '127.0.0.1:1' }, port: 0 }).start();
  writePlugins(second.env, []);
  assert.equal(again.checkLifecycle(), 'absent');
  for (let attempt = 0; attempt < 100 && again.server.listening; attempt++) await new Promise(r => setTimeout(r, 20));
  assert.equal(again.server.listening, false, 'removal must close the listener');
});
