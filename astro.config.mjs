import { defineConfig, passthroughImageService } from 'astro/config';

export default defineConfig({
  // The address the site lives at. Canonical links, the sitemap and the share images all use it.
  site: 'https://nishitrk.tech',
  trailingSlash: 'never',
  build: { format: 'file', inlineStylesheets: 'never' },
  image: { service: passthroughImageService() },
  devToolbar: { enabled: false },
});
