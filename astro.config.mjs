// @ts-check
import { defineConfig, fontProviders, passthroughImageService } from 'astro/config';
import node from '@astrojs/node';
import icon from 'astro-icon';
import { ICONS } from './src/components/icons.ts';
import { execSync } from 'node:child_process';

// The public address, e.g. https://letsgatherbiblestudy.com. Behind a reverse proxy this lets Astro trust
// X-Forwarded-Proto/Host/For from that domain, so form origin checks and per-visitor rate limits work.
const site = process.env.SITE_URL ? new URL(process.env.SITE_URL) : undefined;

// The commit being built, reported by /healthz so the deploy check can tell when a new version is live.
// Render gives it in RENDER_GIT_COMMIT; other hosts (HCode) build from a git checkout.
function buildCommit() {
  if (process.env.RENDER_GIT_COMMIT) return process.env.RENDER_GIT_COMMIT;
  try {
    return execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return '';
  }
}

export default defineConfig({
  site: site?.origin ?? 'http://localhost:4321',
  output: 'server',
  integrations: [
    // Bundle only the Fluent icons the site uses, not the whole set.
    icon({ include: { fluent: Object.values(ICONS).filter((name) => name.startsWith('fluent:')).map((name) => name.slice('fluent:'.length)) } }),
  ],
  adapter: node({ mode: 'standalone', bodySizeLimit: 20 * 1024 * 1024 }),
  trailingSlash: 'never',
  vite: { define: { 'import.meta.env.BUILD_COMMIT': JSON.stringify(buildCommit()) } },
  markdown: { syntaxHighlight: false },
  // Images are resized ahead of time (public/images), so visitors can never trigger image processing.
  image: { service: passthroughImageService() },
  security: {
    checkOrigin: true,
    ...(site && { allowedDomains: [{ hostname: site.hostname, protocol: site.protocol.slice(0, -1) }] }),
    csp: {
      directives: [
        "default-src 'self'",
        "img-src 'self' data:",
        "font-src 'self'",
        "form-action 'self'",
        "base-uri 'self'",
        "object-src 'none'",
      ],
    },
  },
  fonts: [
    {
      provider: fontProviders.google(),
      name: 'Plus Jakarta Sans',
      cssVariable: '--font-display',
      weights: ['500 800'],
      styles: ['normal'],
      subsets: ['latin'],
      fallbacks: ['system-ui', 'sans-serif'],
    },
  ],
});
