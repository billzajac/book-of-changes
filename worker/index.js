// Static site. Every request is a file from ./app (assets binding). Sync and analytics come later (see docs/TODO.md).
export default {
  async fetch(request, env) {
    return env.ASSETS.fetch(request);
  },
};
