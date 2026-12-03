import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { todayTokens } from '../server/usage.mjs';

function day(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

test('sums today’s input and output tokens per provider, ignoring other days and errors', () => {
  const root = mkdtempSync(join(tmpdir(), 'quota-usage-'));
  const lines = [
    { t: `${day()}T09:00:00+08:00`, provider: 'ollama-cloud', in: 1000000, out: 500000, cache_read: 250000, cache_write: 1000, status: 200 },
    { t: `${day()}T10:00:00+08:00`, provider: 'ollama-cloud', in: 200, out: 100, status: 200 },
    { t: `${day()}T10:00:00+08:00`, provider: 'clinepass', in: 300, out: 42, cache_read: 8, status: 200 },
    { t: `${day()}T10:00:00+08:00`, provider: 'clinepass', in: 999, out: 999, status: 429 },
    { t: `${day(-1)}T23:00:00+08:00`, provider: 'ollama-cloud', in: 999999, out: 0, status: 200 },
  ];
  writeFileSync(join(root, 'usage.jsonl'), lines.map(l => JSON.stringify(l)).join('\n') + '\n');
  const tokens = todayTokens({ MAGPIE_CONFIG_DIR: root });
  assert.equal(tokens.get('ollama-cloud'), 1751300);
  assert.equal(tokens.get('clinepass'), 350);
});
