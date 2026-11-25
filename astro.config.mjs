// @ts-check
import { defineConfig, fontProviders, passthroughImageService } from 'astro/config';
import node from '@astrojs/node';

// The public address, e.g. https://letsgatherbiblestudy.com. Behind a reverse proxy this lets Astro trust
// X-Forwarded-Proto/Host/For from that domain, so form origin checks and per-visitor rate limits work.
const site = process.env.SITE_URL ? new URL(process.env.SITE_URL) : undefined;

export default defineConfig({
  site: site?.origin ?? 'http://localhost:4321',
  output: 'server',
  adapter: node({ mode: 'standalone', bodySizeLimit: 20 * 1024 * 1024 }),
  trailingSlash: 'never',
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
      name: 'Instrument Serif',
      cssVariable: '--font-display',
      weights: [400],
      styles: ['normal', 'italic'],
      subsets: ['latin'],
      fallbacks: ['Georgia', 'serif'],
    },
    {
      provider: fontProviders.google(),
      name: 'Inter',
      cssVariable: '--font-sans',
      weights: ['400 600'],
      styles: ['normal'],
      subsets: ['latin'],
      fallbacks: ['system-ui', 'sans-serif'],
    },
  ],
});
