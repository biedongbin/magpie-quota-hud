import test from 'node:test';
import assert from 'node:assert/strict';
import { runCommand } from '../server/commands.mjs';

function harness(overrides = {}) {
  const calls = { open: [], close: [], browser: [], save: [], export: [] };
  const floats = {
    open: (url, env) => { calls.open.push({ url, env }); return { pid: 4242 }; },
    close: (env) => { calls.close.push({ env }); },
  };
  const state = { lastCommandAt: 0, ...overrides.state };
  const opts = { env: { HOME: '/tmp/x' }, state, floats, url: 'http://127.0.0.1:3477/',
    browser: (url) => calls.browser.push(url),
    save: (patch) => { calls.save.push(patch); Object.assign(state, patch); },
    doExport: async (env, mode) => { calls.export.push(mode); },
  };
  return { opts, calls, state };
}

test('a newer open opens the window once and records it', async () => {
  const { opts, calls } = harness();
  const r = await runCommand({ ...opts, options: { command: 'open', at: 100 } });
  assert.equal(r.ran, true);
  assert.equal(r.pid, 4242);
  assert.equal(calls.open.length, 1);
  assert.equal(calls.open[0].url, 'http://127.0.0.1:3477/');
  assert.deepEqual(calls.save.at(-1).float, { open: true, pid: 4242 });
  assert.equal(calls.save.at(-1).lastCommandAt, 100);
});

test('the same press is not run twice', async () => {
  const { opts, calls } = harness();
  await runCommand({ ...opts, options: { command: 'open', at: 100 } });
  const again = await runCommand({ ...opts, options: { command: 'open', at: 100 } });
  assert.equal(again.ran, false);
  assert.equal(calls.open.length, 1);
});

test('close closes and forgets the window', async () => {
  const { opts, calls } = harness({ state: { lastCommandAt: 50, float: { open: true, pid: 1 } } });
  const r = await runCommand({ ...opts, options: { command: 'close', at: 60 } });
  assert.equal(r.ran, true);
  assert.equal(calls.close.length, 1);
  assert.deepEqual(calls.save.at(-1).float, { open: false, pid: 0 });
});

test('settings opens the browser', async () => {
  const { opts, calls } = harness();
  await runCommand({ ...opts, options: { command: 'settings', at: 5 } });
  assert.deepEqual(calls.browser, ['http://127.0.0.1:3477/']);
});

test('a saved export option cannot rewrite Claude settings when the host starts', async () => {
  const { opts, calls } = harness();
  const r = await runCommand({ ...opts, options: { command: 'export', at: 7, mode: 'statusline' } });
  assert.equal(r.ran, false);
  assert.deepEqual(calls.export, []);
});

test('nothing is done without a command or without a newer time', async () => {
  const { opts, calls } = harness({ state: { lastCommandAt: 100 } });
  assert.equal((await runCommand({ ...opts, options: {} })).ran, false);
  assert.equal((await runCommand({ ...opts, options: { command: 'open', at: 99 } })).ran, false);
  assert.equal((await runCommand({ ...opts, options: { command: 'nope', at: 200 } })).ran, false);
  assert.equal(calls.open.length + calls.close.length + calls.browser.length + calls.export.length, 0);
});
