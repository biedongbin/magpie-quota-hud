import { startBackground } from './server/background.mjs';

export default {
  id: 'quota-hud',
  server(_input, options) {
    startBackground(options || {});
    return {};
  },
};
