import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { startBackground } from './server/background.mjs';
import { defaultPort } from './server/service.mjs';
import { magpieDir } from './server/paths.mjs';
import { matchesSpec } from './server/lifecycle.mjs';

// The port this plugin's page is served on: the user's `port` option, else the
// package default. A host that serves no pages (a CLI command such as
// `magpie plugin update`) is handed a free port instead; starting a second
// service there would fight the app's window and rewrite its launcher.
function pagePort() {
  try {
    const list = JSON.parse(readFileSync(join(magpieDir(), 'plugins.json'), 'utf8'));
    const mine = (list.plugins || []).find(entry => matchesSpec(entry?.spec));
    const configured = Number(mine?.options?.port);
    if (Number.isInteger(configured) && configured > 0 && configured < 65536) return configured;
  } catch { /* first run, or no list yet */ }
  return defaultPort;
}

export default {
  id: 'quota-hud',
  server(_input, options = {}) {
    const port = Number(options?.port);
    if (Number.isInteger(port) && port > 0 && port !== pagePort()) {
      // A command's host: nothing to serve for the page, nothing to start.
      return {};
    }
    startBackground(options || {});
    return {};
  },
};
