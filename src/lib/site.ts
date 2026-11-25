import { db } from './db.ts';

export interface SiteSettings {
  homeIntro: string;
  about: string;
  gatherEmail: string;
  prayerEmail: string;
  socials: string;
}

const DEFAULTS: SiteSettings = {
  homeIntro: '',
  about: '',
  gatherEmail: '',
  prayerEmail: '',
  socials: '',
};

const KEYS = Object.keys(DEFAULTS) as (keyof SiteSettings)[];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function getSettings(): SiteSettings {
  const rows = db().prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
  const stored = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return { ...DEFAULTS, ...Object.fromEntries(KEYS.filter((k) => k in stored).map((k) => [k, stored[k]])) };
}

export function validateSettings(input: SiteSettings): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const key of ['gatherEmail', 'prayerEmail'] as const) {
    if (input[key] && !EMAIL.test(input[key])) errors[key] = 'Enter a valid email address.';
  }
  const invalid = socialLinks(input.socials).findIndex((link) => !link.valid);
  if (invalid >= 0) errors.socials = `Line ${invalid + 1} is not a full web address starting with https://.`;
  if (input.homeIntro.length > 2000) errors.homeIntro = 'Keep the introduction under 2,000 characters.';
  if (input.about.length > 50_000) errors.about = 'This text is too long.';
  return errors;
}

export function saveSettings(input: SiteSettings): void {
  const upsert = db().prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  for (const key of KEYS) upsert.run(key, input[key].trim());
}

const PLATFORMS: [RegExp, string][] = [
  [/instagram\.com$/, 'Instagram'],
  [/(facebook|fb)\.com$/, 'Facebook'],
  [/(youtube\.com|youtu\.be)$/, 'YouTube'],
  [/tiktok\.com$/, 'TikTok'],
  [/(twitter|x)\.com$/, 'X'],
  [/(whatsapp\.com|wa\.me)$/, 'WhatsApp'],
  [/linkedin\.com$/, 'LinkedIn'],
  [/spotify\.com$/, 'Spotify'],
];

/** Reads the socials setting, one web address per line, and names each platform from its address. */
export function socialLinks(text: string): { url: string; label: string; valid: boolean }[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((url) => {
      try {
        const parsed = new URL(url);
        if (parsed.protocol !== 'https:') return { url, label: url, valid: false };
        const host = parsed.hostname.replace(/^www\./, '');
        const label = PLATFORMS.find(([pattern]) => pattern.test(host))?.[1] ?? host;
        return { url: parsed.href, label, valid: true };
      } catch {
        return { url, label: url, valid: false };
      }
    });
}
