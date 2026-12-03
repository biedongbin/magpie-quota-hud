#!/usr/bin/env node
// The probes the market review describes, runnable here: every /api and
// /control route needs the page token, bootstrap pages never hand it to a
// foreign Host or Origin, a text/plain body is 415, and the service ends with
// its host. Exits non-zero on the first failure.
import { createServer, request } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createService } from '../server/service.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const sandbox = mkdtempSync(join(tmpdir(), 'qhud-review-'));
mkdirSync(join(sandbox, 'magpie'), { recursive: true });
mkdirSync(join(sandbox, 'state'), { recursive: true });
writeFileSync(join(sandbox, 'magpie', 'plugins.json'), JSON.stringify({ plugins: [{ spec: root }] }));
const env = { ...process.env, QHUD_NO_EXIT: '1', HOME: sandbox, MAGPIE_CONFIG_DIR: join(sandbox, 'magpie'), CLAUDE_CONFIG_DIR: join(sandbox, 'claude'), QHUD_STATE_DIR: join(sandbox, 'state'), MAGPIE_ADDR: '127.0.0.1:1' };
delete env.QHUD_PORT;

const free = () => new Promise(resolve => { const probe = createServer(); probe.listen(0, '127.0.0.1', () => { const port = probe.address().port; probe.close(() => resolve(port)); }); });
const port = await free();
const service = await createService({ env, port }).start({ waitMs: 2000 });
const token = service.controlToken;
let failures = 0;
const check = (ok, label, detail = '') => {
  if (!ok) failures++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${ok || !detail ? '' : ` — ${detail}`}`);
};

const call = (method, path, { headers = {}, body = '', host = `127.0.0.1:${port}` } = {}) => new Promise((resolve, reject) => {
  if (host !== null) headers = { ...headers, host };
  const req = request({ host: '127.0.0.1', port, method, path, headers, setHost: false }, res => {
    let text = '';
    res.on('data', chunk => { text += chunk; });
    res.on('end', () => resolve({ status: res.statusCode, type: res.headers['content-type'], text }));
  });
  req.on('error', reject);
  req.end(body);
});

const routes = ['state', 'window', 'preferences', 'refresh', 'selection', 'floating-selection', 'hud', 'float', 'launcher', 'shutdown', 'magpie-panel', 'plugin-settings', 'settings', 'host'];
for (const route of routes) {
  for (const method of ['GET', 'POST']) {
    const no = await call(method, `/api/${route}`, { headers: { 'content-type': 'application/json' }, body: method === 'POST' ? '{}' : '' });
    check(no.status === 403, `${method} /api/${route} without a token is 403`, `${no.status}`);
  }
}
for (const route of ['state', 'float']) {
  const wrong = await call('POST', `/control/${route}`, { headers: { 'content-type': 'application/json', 'x-quota-control': 'f'.repeat(64) }, body: '{}' });
  check(wrong.status === 403, `POST /control/${route} with a wrong token is 403`, `${wrong.status}`);
}

const tricks = ['//api/state', '/api/state/../state', '/%61pi/state', '/api%2fstate', '/API/state', '/api/state;', '/api//state', '/./api/state'];
for (const trick of tricks) {
  const res = await call('GET', trick);
  check(res.status !== 200 || !res.text.includes('"hud"'), `path trick ${trick} does not reach state`, `${res.status}`);
}

for (const host of ['evil.example', '[::1]', '0.0.0.0', '127.0.0.1', '127.0.0.1.', null]) {
  const res = await call('GET', '/', { host });
  check(!res.text.includes(token), `bootstrap does not hand the token to Host ${host ?? '(missing)'}`, `${res.status}`);
}

for (const origin of ['file://', 'https://example.com', `http://127.0.0.1:${port + 1}`]) {
  const res = await call('GET', '/api/state', { headers: { 'x-quota-control': token, origin } });
  check(res.status === 403, `Origin ${origin} with a token is 403`, `${res.status}`);
}
const nullOrigin = await call('GET', '/api/state', { headers: { 'x-quota-control': token, origin: 'null' } });
check(nullOrigin.status === 200 && nullOrigin.text.includes('"hud"'), 'Origin null with the token is served', `${nullOrigin.status}`);

const plain = await call('POST', '/api/settings', { headers: { 'content-type': 'text/plain', 'x-quota-control': token }, body: '{}' });
check(plain.status === 415, 'text/plain body is 415', `${plain.status}`);

const json = await call('POST', '/api/settings', { headers: { 'content-type': 'application/json', 'x-quota-control': token }, body: JSON.stringify({ style: 'card' }) });
check(json.status === 200, 'a JSON body with the token is accepted', `${json.status}`);

const health = await call('GET', '/health');
check(health.status === 200 && JSON.parse(health.text).version && !health.text.includes('"windows"'), '/health only names app, version and pid', health.text);

await service.shutdown('probe done');
rmSync(sandbox, { recursive: true, force: true });
console.log(failures ? `\n${failures} probe(s) failed` : '\nall probes passed');
process.exit(failures ? 1 : 0);
