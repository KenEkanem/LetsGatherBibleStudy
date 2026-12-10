import { query } from './db.ts';

export interface SiteSettings {
  readingAlignment: 'left' | 'justify';
  gatherEmail: string;
  prayerEmail: string;
  socials: string;
}

export const DEFAULT_SETTINGS: SiteSettings = {
  readingAlignment: 'justify',
  gatherEmail: '',
  prayerEmail: '',
  socials: '',
};

const KEYS = Object.keys(DEFAULT_SETTINGS) as (keyof SiteSettings)[];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function getSettings(): Promise<SiteSettings> {
  const rows = await query<{ key: string; value: string }>('SELECT key, value FROM settings');
  const stored = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return { ...DEFAULT_SETTINGS, ...Object.fromEntries(KEYS.filter((k) => stored[k]).map((k) => [k, stored[k]])) };
}

export function validateSettings(input: SiteSettings): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const key of ['gatherEmail', 'prayerEmail'] as const) {
    if (input[key] && !EMAIL.test(input[key])) errors[key] = 'Enter a valid email address.';
  }
  const invalid = socialLinks(input.socials).findIndex((link) => !link.valid);
  if (invalid >= 0) errors.socials = `Line ${invalid + 1} is not a full web address starting with https://.`;
  if (!['left', 'justify'].includes(input.readingAlignment)) errors.readingAlignment = 'Choose a valid reading alignment.';
  return errors;
}

export async function saveSettings(input: SiteSettings): Promise<void> {
  for (const key of KEYS) {
    await query('INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value', [key, input[key].trim()]);
  }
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
