import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// magpie runs a page in a frame sandboxed to allow-scripts: an opaque origin
// where storage APIs throw SecurityError, which used to show up as
// "The operation is insecure." and leave every control disabled.
for (const file of ['app.js', 'control.js']) {
  test(`web/${file} keeps no state in storage APIs`, () => {
    const source = readFileSync(new URL(`../web/${file}`, import.meta.url), 'utf8')
      .split('\n').filter(line => !line.trim().startsWith('//')).join('\n');
    assert.doesNotMatch(source, /\b(localStorage|sessionStorage|indexedDB)\s*[.[(]/,
      'a sandboxed frame has no usable storage');
    assert.match(source, /function reloadForToken\(/, 'a 403 must reload once for a fresh token');
    assert.match(source, /searchParams\.has\('retry'\)/, 'the once-only marker rides on the URL');
  });
}
