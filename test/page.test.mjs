import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { magpieDir } from '../server/paths.mjs';

function runPage({ service = '', port = undefined } = {}) {
  const code = readFileSync(new URL('../page/app.js', import.meta.url), 'utf8');
  let replaced = '';
  const context = createContext({
    magpie: {
      ready: Promise.resolve({}),
      service,
      options: { get: async () => (port === undefined ? {} : { port }) },
    },
    location: { href: 'http://magpie.invalid/_magpie/plugin/t/page/index.html', replace: url => { replaced = url; } },
    document: { getElementById: () => ({ textContent: '' }) },
    URL,
    Promise,
    Number,
    setTimeout,
    clearTimeout,
  });
  runInContext(code, context);
  return new Promise(resolve => setTimeout(() => resolve(replaced), 500));
}

test('the page reaches the service on the port its own option names', async () => {
  assert.equal(await runPage({ port: 4123 }), 'http://127.0.0.1:4123/settings');
  assert.equal(await runPage(), 'http://127.0.0.1:3483/settings', 'the packaged default');
});

test('the page follows the address magpie web gives it', async () => {
  assert.equal(await runPage({ service: 'https://magpie.example/_magpie/service/' }), 'https://magpie.example/_magpie/service/settings');
});

test("magpie's config folder is ~/.config/magpie on every OS", () => {
  const env = { HOME: '/home/u', APPDATA: 'C:\\Users\\u\\AppData\\Roaming' };
  assert.equal(magpieDir(env), '/home/u/.config/magpie', 'APPDATA is not where magpie keeps plugins.json');
  assert.equal(magpieDir({ ...env, XDG_CONFIG_HOME: '/x' }), '/x/magpie');
  assert.equal(magpieDir({ ...env, MAGPIE_CONFIG_DIR: '/portable' }), '/portable');
});
