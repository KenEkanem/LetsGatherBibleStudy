interface ImportMetaEnv {
  /** The commit the site was built from (set in astro.config.mjs), or empty when unknown. */
  readonly BUILD_COMMIT?: string;
}

declare namespace App {
  interface Locals {
    user: import('./lib/auth.ts').User | null;
  }
}
