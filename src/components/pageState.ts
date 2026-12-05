import { createHash } from 'node:crypto';

// Runs before the page paints, so the theme and sidebar never flash or jump.
// Theme: the visitor's saved choice, otherwise dark when the device prefers it, otherwise Baby Blue.
// A saved choice of the old White theme, or anything unknown, becomes Baby Blue.
// Sidebar: the saved choice, otherwise an icon rail on tablets and the full sidebar on larger screens.
// View: topics in a grid or a list, as last chosen. The admin studies list keeps its own choice.
export const PAGE_STATE_SCRIPT = `(() => {
  const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
  const root = document.documentElement;
  const saved = read('lg-theme');
  root.dataset.theme = ['blue', 'warm', 'dark'].includes(saved) ? saved : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'blue';
  const tablet = matchMedia('(min-width: 48.01rem) and (max-width: 75rem)').matches;
  root.dataset.sidebar = read('lg-sidebar') || (tablet ? 'collapsed' : 'expanded');
  root.dataset.view = read('lg-view') === 'list' ? 'list' : 'grid';
  root.dataset.adminView = read('lg-admin-view') === 'grid' ? 'grid' : 'list';
})();`;

/**
 * The script's hash for the content security policy. Layouts list it at the very start, before
 * waiting on the database: the policy header is sent once the page starts streaming, so a hash
 * added after that point would be missing and the browser would block the script.
 */
export const PAGE_STATE_HASH = `sha256-${createHash('sha256').update(PAGE_STATE_SCRIPT).digest('base64')}` as const;
