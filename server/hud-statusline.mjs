#!/usr/bin/env node
// Claude Code supplies its session JSON on stdin. Run its previous status
// command and read Magpie's kept snapshot concurrently. Only the export
// writes state; rendering offline reads the selected export-time snapshots.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { allowanceWindows, clean, describe, enabledQuotaRows, matchQuota } from './.magpie-quotas.mjs';

const dir = dirname(fileURLToPath(import.meta.url));
let state;
try { state = JSON.parse(readFileSync(join(dir, '.magpie-statusline.json'), 'utf8')); } catch { state = {}; }
const accounts = enabledQuotaRows(Array.isArray(state?.accounts) ? state.accounts : []);
const offlineMaxAge = 24 * 60 * 60_000;
const wrap = (color, text) => `\x1b[${color}m${text}\x1b[0m`;

async function stdin() {
  if (process.stdin.isTTY) return '';
  const chunks = [];
  let length = 0;
  try {
    for await (const chunk of process.stdin) {
      length += chunk.length;
      if (length > 2_000_000) return '';
      chunks.push(chunk);
    }
  } catch { return ''; }
  return Buffer.concat(chunks).toString('utf8');
}

async function previous() {
  const command = typeof state?.previous === 'string' ? state.previous.trim() : '';
  const input = await stdin();
  if (!command) return '';
  return new Promise((resolve) => {
    const grouped = process.platform !== 'win32';
    const child = spawn(command, { shell: true, detached: grouped, stdio: ['pipe', 'pipe', 'ignore'] });
    const chunks = [];
    let size = 0;
    function finish() {
      clearTimeout(timer);
      resolve(Buffer.concat(chunks).toString('utf8').trimEnd());
    }
    function stop() {
      try {
        if (grouped && child.pid) process.kill(-child.pid, 'SIGKILL');
        else child.kill('SIGKILL');
      } catch { /* already exited */ }
      child.stdout.destroy();
      child.stdin.destroy();
      finish();
    }
    const timer = setTimeout(stop, 1200);
    child.stdout.on('data', (chunk) => {
      size += chunk.length;
      if (size > 256 * 1024) stop();
      else chunks.push(chunk);
    });
    child.on('error', finish);
    child.on('close', finish);
    child.stdin.on('error', () => {}); // a previous command may ignore stdin
    child.stdin.end(input);
  });
}

async function kept() {
  if (!accounts.length) return [];
  const override = /(?:^|:)(\d+)$/.exec(String(process.env.MAGPIE_ADDR || '').trim())?.[1];
  const port = Number(override || state.port || 3425);
  try {
    const res = await fetch(`http://127.0.0.1:${port}/v1/magpie/quotas?kept=1`, {
      signal: AbortSignal.timeout(300), redirect: 'error', headers: { accept: 'application/json' },
    });
    if (!res.ok) return null;
    const body = await res.json();
    return Array.isArray(body?.data) ? body.data : null;
  } catch { return null; }
}

const percent = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 });
function formatWindow({ label, used_percentage: p }) {
  const value = p > 0 && p < 0.01 ? '<0.01' : percent.format(p);
  return `${label} ${wrap(p >= 90 ? 31 : p >= 70 ? 33 : 32, `${value}%`)}`;
}

function accountText(account, list, now) {
  const label = clean(account.label || account.name || account.provider);
  const cache = account.snapshot;
  let windows, status;
  if (list === null) {
    windows = allowanceWindows(cache?.windows);
    if (!windows.length) return '';
    const age = now - Date.parse(cache.readAt);
    if (!(age >= 0 && age <= offlineMaxAge)) return `${label} 离线 · 额度未知`;
    status = cache.error ? '离线 · 旧读数 · 读取失败' : '离线 · 旧读数';
  } else {
    const q = matchQuota(account, list);
    if (!q) return allowanceWindows(cache?.windows).length ? `${label} 来源不可用` : '';
    const reading = describe(q, now);
    windows = reading.windows;
    if (!windows.length) return '';
    status = { fresh: '', stale: '旧读数', unknown: '读数时间未知', error: '读取失败' }[reading.freshness];
  }
  return [label, ...windows.map(formatWindow), status && wrap(33, status)].filter(Boolean).join(' ');
}

const [line, list] = await Promise.all([previous(), kept()]);
const now = Date.now();
const parts = [line, ...accounts.filter(Boolean).map((account) => accountText(account, list, now))].filter(Boolean);
if (parts.length) process.stdout.write(parts.join(' | ') + '\n');
