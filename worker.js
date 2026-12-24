import { handle } from '@astrojs/cloudflare/handler';
import legacy from './scripts/wordpress-legacy-urls.json';

// Worker entry point (see `main` in wrangler.toml). Only runs for the paths in run_worker_first.
// Old WordPress short links (/?p=123, /?page_id=45) must be redirected here: the Astro adapter
// serves the prerendered home page before running src/middleware.ts.
export default {
  async fetch(request, env, context) {
    const url = new URL(request.url);
    if (url.pathname === '/') {
      const id = url.searchParams.get('p') || url.searchParams.get('page_id');
      if (id && Object.hasOwn(legacy.ids, id)) {
        return Response.redirect(new URL(legacy.ids[id], url.origin).toString(), 301);
      }
    }
    return handle(request, env, context);
  },
};
