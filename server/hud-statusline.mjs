#!/usr/bin/env node
// Claude Code supplies its session JSON on stdin. Run its previous status
// command and read Magpie's kept snapshot concurrently. Only the export
// writes state; rendering offline reads the selected export-time snapshots.
import { spawn } from 'node:child_process';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { homedir } from 'node:os';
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

const inputPromise = stdin();

async function previous() {
  const command = typeof state?.previous === 'string' ? state.previous.trim() : '';
  const input = await inputPromise;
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

// Magpie answers kept readings from its own cache, but that read is a real
// HTTP round trip: measured at ~0.5s here. A 300ms budget always timed out and
// dropped to the export-time snapshot, which then looked hours old. The read
// still runs in parallel with the previous command (bounded at 1.2s), so this
// budget does not add latency to the status line.
const gatewayMs = 1100;
const cachePath = join(dir, '.magpie-statusline-cache.json');

async function kept() {
  if (!accounts.length) return null;
  const override = /(?:^|:)(\d+)$/.exec(String(process.env.MAGPIE_ADDR || '').trim())?.[1];
  const port = Number(override || state.port || 3425);
  try {
    const res = await fetch(`http://127.0.0.1:${port}/v1/magpie/quotas?kept=1`, {
      signal: AbortSignal.timeout(gatewayMs), redirect: 'error', headers: { accept: 'application/json' },
    });
    if (!res.ok) return null;
    const body = await res.json();
    return Array.isArray(body?.data) ? body.data : null;
  } catch { return null; }
}

// The last successful read is the honest offline fallback: only the export-time
// snapshot is older than that. Cached rows are limited to the exported accounts
// and are discarded when the export's selection changes.
function cachedReadings() {
  try {
    const body = JSON.parse(readFileSync(cachePath, 'utf8'));
    if (!Array.isArray(body?.data) || !Array.isArray(body?.slugs)) return null;
    const expected = accounts.map(a => a.slug).sort().join(',');
    if (body.slugs.slice().sort().join(',') !== expected) return null;
    return body.data.length || !accounts.length ? body.data : null;
  } catch { return null; }
}

function remember(data) {
  try {
    const rows = data.filter(q => accounts.some(a => matchQuota(a, [q])));
    const slugs = accounts.map(a => a.slug).sort();
    const tmp = `${cachePath}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify({ at: new Date().toISOString(), slugs, data: rows }), { mode: 0o600 });
    renameSync(tmp, cachePath);
  } catch { /* a cache is an optimization, never a reason to fail the line */ }
}

const percent = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 });
const standalone = state.mode === 'replace' || (!state.previous && state.mode === 'statusline');
const shade = p => p >= 90 ? 31 : p >= 70 ? 33 : 32;
const dim = text => wrap(39, text);
function bar(p) {
  const filled = Math.round(Math.max(0, Math.min(100, p)) / 100 * 8);
  return `[${wrap(shade(p), '█'.repeat(filled))}${dim('░'.repeat(8 - filled))}]`;
}
function reset(seconds, now) {
  if (!Number.isFinite(seconds)) return '';
  const mins = Math.ceil((seconds * 1000 - now) / 60000);
  if (mins <= 0) return '待更新';
  if (mins >= 1440) return `${Math.floor(mins / 1440)}d${Math.floor(mins % 1440 / 60)}h`;
  return mins >= 60 ? `${Math.floor(mins / 60)}h${mins % 60}m` : `${mins}m`;
}
function formatWindow({ label, used_percentage: p, resets_at }, now) {
  const value = p > 0 && p < 0.01 ? '<0.01' : percent.format(p);
  if (!standalone) return `${label} ${wrap(shade(p), `${value}%`)}`;
  const period = label.replace(/^weekly$/i, '周').replace(/^(monthly|month)$/i, '月').replace(/^daily$/i,'日');
  const countdown = reset(resets_at, now);
  return `${dim(period)} ${bar(p)} ${wrap(shade(p), `${value}%`)}${countdown ? dim(` (${countdown})`) : ''}`;
}
function readingAge(value, now) {
  const at = Date.parse(value);
  const mins = Math.floor((now - at) / 60000);
  if (!Number.isFinite(mins) || mins < 0) return '读取时间未知';
  if (mins < 1) return '刚刚读取';
  if (mins < 60) return `${mins}分钟前读取`;
  if (mins < 1440) return `${Math.floor(mins / 60)}小时前读取`;
  return `${Math.floor(mins / 1440)}天前读取`;
}
function sessionHeader(raw) {
  let session;
  try { session = JSON.parse(raw); } catch { session = {}; }
  const model = clean(session.model?.display_name || session.model?.id || 'Magpie');
  const cwd = session.workspace?.current_dir || session.cwd;
  const parts = [model];
  if (typeof cwd === 'string' && cwd) {
    const home = process.env.HOME || homedir();
    const folder = cwd === home ? '~' : basename(cwd);
    if (folder) parts.push(clean(folder));
  }
  const context = session.context_window;
  let used = context?.used_percentage;
  if (!Number.isFinite(used) && Number.isFinite(context?.context_window_size) && context.context_window_size > 0 && context.current_usage) {
    const values = ['input_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens'].map(k => context.current_usage[k] ?? 0);
    if (values.every(v => Number.isFinite(v) && v >= 0)) used = values.reduce((a,b) => a+b,0) / context.context_window_size * 100;
  }
  parts.push(Number.isFinite(used) ? `ctx ${bar(used)} ${percent.format(Math.max(0,Math.min(100,used)))}%` : 'ctx —');
  return parts.join(dim(' | '));
}

function accountText(account, source, now) {
  const { rows: list, offline } = source;
  const label = clean(account.label || account.name || account.provider);
  const cache = account.snapshot;
  let windows, status, readAt;
  if (list === null) {
    readAt = cache?.readAt;
    windows = allowanceWindows(cache?.windows);
    if (!windows.length) return '';
    const age = now - Date.parse(cache.readAt);
    if (!(age >= 0 && age <= offlineMaxAge)) return `${label} 离线 · 额度未知`;
    status = cache.error ? '离线 · 旧读数 · 读取失败' : '离线 · 旧读数';
  } else {
    const q = matchQuota(account, list);
    if (!q) return allowanceWindows(cache?.windows).length ? `${label} 来源不可用` : '';
    const reading = describe(q, now);
    readAt = reading.readAt;
    windows = reading.windows;
    if (!windows.length) return '';
    if (offline && !(now - Date.parse(readAt) >= 0 && now - Date.parse(readAt) <= offlineMaxAge)) {
      return `${label} 离线 · 额度未知`;
    }
    status = [offline ? '离线' : '', { fresh: '', stale: '旧读数', unknown: '读数时间未知', error: '读取失败' }[reading.freshness]]
      .filter(Boolean).join(' · ');
  }
  if (!standalone) return [label, ...windows.map(w => formatWindow(w, now)), status && wrap(33, status)].filter(Boolean).join(' ');
  const note = status ? `  ${wrap(33, status)} · ${dim(readingAge(readAt, now))}` : '';
  return `${wrap(36, label)}  ${windows.map(w => formatWindow(w, now)).join(dim(' · '))}${note}`;
}

// Original commands do not expose structured slots. Only discard segments with
// an explicit quota period and a measured percentage/count, never whole lines
// based on a model name or an arbitrary percent (e.g. context usage).
function quotaSegment(text) {
  const plain = text.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '');
  const period = /(?:\b(?:\d+\s*[hd]|weekly|monthly|month|week|daily)\b|(?:小时|周|月|日)(?:额度)?)[ \t]*[:：]?[ \t]*(?:\[[^\]\n]*\][ \t]*)?(?:<?\d+(?:[.,]\d+)?[ \t]*%|\d+(?:[.,]\d+)?[ \t]*\/[ \t]*\d+(?:[.,]\d+)?)/i;
  return period.test(plain);
}
function replaceQuotaRegion(original, rows) {
  const kept = [];
  let position = null;
  for (const line of original.split('\n')) {
    const segments = line.split(/\s+\|\s+/);
    const remaining = segments.filter(segment => !quotaSegment(segment));
    if (remaining.length === segments.length) { kept.push(line); continue; }
    if (remaining.some(segment => segment.trim())) kept.push(remaining.join(' | '));
    if (position === null) position = kept.length;
  }
  // When no safe boundary is found, preserve all original output and append the
  // replacement block. Unknown third-party output is never silently removed.
  kept.splice(position ?? kept.length, 0, ...rows);
  return kept.join('\n');
}

const [line, fresh, input] = await Promise.all([previous(), kept(), inputPromise]);
if (fresh) remember(fresh);
const cached = fresh ? null : cachedReadings();
const source = { rows: fresh || cached, offline: !fresh && Boolean(cached) };
const now = Date.now();
const rows = accounts.filter(Boolean).map(account => accountText(account, source, now)).filter(Boolean);
if (state.mode === 'replace' && line) process.stdout.write(replaceQuotaRegion(line, rows) + '\n');
else if (standalone) process.stdout.write([sessionHeader(input), ...rows].join('\n') + '\n');
else {
  const parts = [line, ...rows].filter(Boolean);
  if (parts.length) process.stdout.write(parts.join(' | ') + '\n');
}
