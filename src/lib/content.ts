import { query } from './db.ts';

/**
 * The editable wording of the public pages, edited in the admin Content Manager.
 *
 * Each entry holds the standard wording, which shows until the admin changes it and comes back when
 * they restore it. Changes are stored in the settings table under the entry's key, and a chosen text
 * size under `<key>:size`. Words wrapped in *asterisks* are emphasised: italic in page headings,
 * glowing in the home page banner.
 */

type Kind = 'line' | 'text' | 'formatted';

interface Field {
  group: GroupId;
  label: string;
  /** Where the wording appears, in the owner's terms. */
  where: string;
  value: string;
  kind: Kind;
  /** Big headings and intros can be made smaller or larger. */
  sized?: boolean;
}

export const GROUPS = {
  'home-banner': { page: 'Home page', title: 'Banner', description: 'The heading, message and keywords over the picture at the top of the home page.', href: '/' },
  'home-sections': { page: 'Home page', title: 'Home Page Sections', description: 'The Let’s Gather, Devotionals and About sections further down the home page.', href: '/#lets-gather' },
  'home-contact': { page: 'Home page', title: 'Contact section', description: 'The Write to us section at the bottom of the home page and its tiles.', href: '/#contact' },
  about: { page: 'Pages', title: 'About', description: 'The banner and main text of the About page.', href: '/about' },
  'lets-gather': { page: 'Pages', title: 'Let’s Gather', description: 'The top of the Let’s Gather commentaries page.', href: '/lets-gather' },
  devotionals: { page: 'Pages', title: 'Devotionals', description: 'The top of the Devotionals page.', href: '/devotionals' },
  contact: { page: 'Pages', title: 'Contact', description: 'The top of the Contact page and the thank-you messages after sending.', href: '/contact' },
  'not-found': { page: 'Pages', title: 'Page not found', description: 'What visitors see when they open a link to a page that does not exist.', href: '/this-page-does-not-exist' },
  footer: { page: 'Every page', title: 'Footer', description: 'The bottom of every page.', href: '/#main' },
} as const;

export type GroupId = keyof typeof GROUPS;

const EMPHASIS = 'Wrap words in *asterisks* to put them in italics.';

const DEFINITIONS = {
  homeTitle: {
    group: 'home-banner',
    label: 'Heading',
    where: 'The large heading over the picture. Wrap words in *asterisks* to make them glow.',
    value: 'Where the *living Word* of God reveals truth, transforms hearts and leads us into wisdom, knowledge and understanding.',
    kind: 'line',
    sized: true,
  },
  homeIntro: {
    group: 'home-banner',
    label: 'Message',
    where: 'The sentence under the heading.',
    value: 'In-depth Bible commentaries organised by topic, and devotionals that walk through the Bible book by book, explaining the key verses of each chapter.',
    kind: 'text',
    sized: true,
  },
  homeTagline: { group: 'home-banner', label: 'Keywords', where: 'The short line in capitals above the search box.', value: 'WISDOM, KNOWLEDGE & UNDERSTANDING', kind: 'line' },

  'home.gather.label': { group: 'home-sections', label: 'Let’s Gather label', where: 'The small boxed label above the Let’s Gather heading.', value: 'Bible commentaries by topic', kind: 'line' },
  'home.gather.title': { group: 'home-sections', label: 'Let’s Gather heading', where: 'The heading of the Let’s Gather section.', value: 'Let’s Gather', kind: 'line', sized: true },
  'home.gather.text': {
    group: 'home-sections',
    label: 'Let’s Gather description',
    where: 'The sentence under the Let’s Gather heading.',
    value: 'In-depth commentaries, one topic at a time. Each study opens with its leading questions, and every question leads to a full answer.',
    kind: 'text',
  },
  'home.gather.empty': { group: 'home-sections', label: 'No commentaries yet', where: 'Shown in the Let’s Gather section while no commentary is published.', value: 'The first commentaries are being prepared.', kind: 'line' },
  'home.devotionals.label': { group: 'home-sections', label: 'Devotionals label', where: 'The small boxed label above the Devotionals heading.', value: 'Book by book', kind: 'line' },
  'home.devotionals.title': { group: 'home-sections', label: 'Devotionals heading', where: 'The heading of the Devotionals section.', value: 'Devotionals', kind: 'line', sized: true },
  'home.devotionals.text': {
    group: 'home-sections',
    label: 'Devotionals description',
    where: 'The sentence under the Devotionals heading.',
    value: 'Studies that work through the Bible chapter by chapter, explaining the key verses of each chapter. These are the books with devotionals so far.',
    kind: 'text',
  },
  'home.devotionals.empty': { group: 'home-sections', label: 'No devotionals yet', where: 'Shown in the Devotionals section while no devotional is published.', value: 'The first devotionals are being prepared.', kind: 'line' },
  'home.about.label': { group: 'home-sections', label: 'About label', where: 'The small boxed label above the About heading.', value: 'About', kind: 'line' },
  'home.about.title': {
    group: 'home-sections',
    label: 'About heading',
    where: 'The heading of the About section. The text beside it is the About page main text, edited under Pages, About.',
    value: 'About Let’s Gather',
    kind: 'line',
    sized: true,
  },

  'home.contact.label': { group: 'home-contact', label: 'Label', where: 'The small boxed label above the heading.', value: 'Reach out', kind: 'line' },
  'home.contact.title': { group: 'home-contact', label: 'Heading', where: 'The heading of the section.', value: 'Write to us', kind: 'line', sized: true },
  'home.contact.text': { group: 'home-contact', label: 'Description', where: 'The sentence under the heading.', value: 'Send a message about the studies, or share a prayer request. Everything you send is private.', kind: 'text' },
  'home.contact.messageTitle': { group: 'home-contact', label: 'Message tile heading', where: 'The first tile, which opens the message form.', value: 'Send a message', kind: 'line' },
  'home.contact.messageText': { group: 'home-contact', label: 'Message tile text', where: 'The sentence in the first tile.', value: 'Questions or thoughts about a study.', kind: 'line' },
  'home.contact.prayerTitle': { group: 'home-contact', label: 'Prayer tile heading', where: 'The second tile, which opens the prayer request form.', value: 'Prayer requests', kind: 'line' },
  'home.contact.prayerText': { group: 'home-contact', label: 'Prayer tile text', where: 'The sentence in the second tile.', value: 'Share what you would like prayer for.', kind: 'line' },
  'home.contact.emailTitle': { group: 'home-contact', label: 'Email tile heading', where: 'The email tile, shown when a Let’s Gather email is set in Site details.', value: 'Email', kind: 'line' },
  'home.contact.emailText': { group: 'home-contact', label: 'Email tile text', where: 'The sentence in the email tile.', value: 'Write to Let’s Gather directly.', kind: 'line' },
  'home.contact.followTitle': { group: 'home-contact', label: 'Follow tile heading', where: 'The social media tile, shown when social links are set in Site details.', value: 'Follow', kind: 'line' },
  'home.contact.followText': { group: 'home-contact', label: 'Follow tile text', where: 'The sentence in the social media tile.', value: 'New studies and updates.', kind: 'line' },

  'about.label': { group: 'about', label: 'Label', where: 'The small line above the heading in the dark banner.', value: 'About Let’s Gather', kind: 'line' },
  aboutTitle: { group: 'about', label: 'Heading', where: 'The large heading in the dark banner.', value: 'Read, discuss and pray through the Bible together.', kind: 'line', sized: true },
  aboutIntro: {
    group: 'about',
    label: 'Message',
    where: 'The sentence under the heading in the banner.',
    value: 'Let’s Gather Bible Study shares in-depth Bible commentaries organised by topic, and devotionals that work through the Bible book by book, explaining the key verses of each chapter.',
    kind: 'text',
    sized: true,
  },
  about: {
    group: 'about',
    label: 'Main text',
    where: 'Below the banner on the About page, and beside the About heading on the home page.',
    value:
      'Let’s Gather Bible Study shares in-depth Bible commentaries organised by topic, and devotionals that work through the Bible book by book. Every study opens with its leading questions or key verses, each linked to a full explanation, and the full study can be downloaded at the end.\n\nRead the [Let’s Gather commentaries](/lets-gather) by topic, or the [Devotionals](/devotionals) by book of the Bible.',
    kind: 'formatted',
  },

  'lets-gather.title': { group: 'lets-gather', label: 'Heading', where: `The large heading at the top. ${EMPHASIS}`, value: 'Let’s *Gather*', kind: 'line', sized: true },
  'lets-gather.intro': {
    group: 'lets-gather',
    label: 'Introduction',
    where: 'The sentence under the heading.',
    value: 'In-depth Bible commentaries, one topic at a time, listed A to Z. Each study opens with its leading questions, and every question leads to a full answer.',
    kind: 'text',
    sized: true,
  },
  'lets-gather.empty': { group: 'lets-gather', label: 'No commentaries yet', where: 'Shown while no commentary is published.', value: 'The first commentaries are being prepared. Please check back soon.', kind: 'line' },

  'devotionals.title': { group: 'devotionals', label: 'Heading', where: `The large heading at the top. ${EMPHASIS}`, value: 'Let’s Gather *Devotionals*', kind: 'line', sized: true },
  'devotionals.intro': {
    group: 'devotionals',
    label: 'Introduction',
    where: 'The sentence under the heading.',
    value: 'Genesis to Revelation: studies that work through the Bible chapter by chapter, explaining the key verses of every chapter.',
    kind: 'text',
    sized: true,
  },
  'devotionals.empty': { group: 'devotionals', label: 'No devotionals yet', where: 'Shown while no devotional is published.', value: 'The first devotionals are being prepared. Please check back soon.', kind: 'line' },

  'contact.label': { group: 'contact', label: 'Label', where: 'The small line above the heading.', value: 'Contact', kind: 'line' },
  'contact.title': { group: 'contact', label: 'Heading', where: `The large heading at the top. ${EMPHASIS}`, value: 'Write to *us*', kind: 'line', sized: true },
  'contact.intro': { group: 'contact', label: 'Introduction', where: 'The sentence under the heading.', value: 'Send a message about the studies, or share a prayer request. Everything you send here is private.', kind: 'text', sized: true },
  'contact.sentMessage': { group: 'contact', label: 'Thank you for a message', where: 'Shown after someone sends a message.', value: 'Thank you. Your message has been received.', kind: 'line' },
  'contact.sentPrayer': { group: 'contact', label: 'Thank you for a prayer request', where: 'Shown after someone sends a prayer request.', value: 'Thank you. Your prayer request has been received.', kind: 'line' },

  'notFound.label': { group: 'not-found', label: 'Label', where: 'The small line above the heading.', value: 'Page not found', kind: 'line' },
  'notFound.title': { group: 'not-found', label: 'Heading', where: `The large heading. ${EMPHASIS}`, value: 'This page could not be *found.*', kind: 'line', sized: true },
  'notFound.intro': {
    group: 'not-found',
    label: 'Explanation',
    where: 'The sentence under the heading, above the links to the main sections.',
    value: 'It may have moved, or the study may no longer be published. Try the search bar above, or start from one of these.',
    kind: 'text',
    sized: true,
  },

  footerAbout: { group: 'footer', label: 'Description', where: 'The short line under the site name.', value: 'Bible commentaries by topic and devotionals by book, to read, discuss and pray through together.', kind: 'text' },
} satisfies Record<string, Field>;

export type ContentKey = keyof typeof DEFINITIONS;
export const FIELDS: Record<ContentKey, Field> = DEFINITIONS;

export const SIZES = { small: 'Small', standard: 'Standard', large: 'Large', 'extra-large': 'Extra large' } as const;
export type Size = keyof typeof SIZES;

const LIMITS: Record<Kind, number> = { line: 300, text: 2000, formatted: 50_000 };

export const isContentKey = (key: string): key is ContentKey => Object.hasOwn(FIELDS, key);
export const isSize = (size: string): size is Size => Object.hasOwn(SIZES, size);

export interface Content {
  text(key: ContentKey): string;
  /** The chosen size, for a `data-size` attribute; undefined when it is the standard size. */
  size(key: ContentKey): Size | undefined;
  /** Whether the admin has changed this wording or its size. */
  changed(key: ContentKey): boolean;
}

function contentFrom(stored: Map<string, string>): Content {
  return {
    text: (key) => stored.get(key) || FIELDS[key].value,
    size: (key) => {
      const size = stored.get(`${key}:size`);
      return size && isSize(size) && size !== 'standard' ? size : undefined;
    },
    changed: (key) => stored.has(key) || stored.has(`${key}:size`),
  };
}

/** The standard wording, for when the database cannot be reached. */
export const STANDARD_CONTENT = contentFrom(new Map());

export async function getContent(): Promise<Content> {
  const rows = await query<{ key: string; value: string }>('SELECT key, value FROM settings');
  return contentFrom(new Map(rows.filter((row) => row.value).map((row) => [row.key, row.value])));
}

export function validateField(key: ContentKey, value: string): string | undefined {
  const limit = LIMITS[FIELDS[key].kind];
  if (value.length > limit) return `Keep this under ${limit.toLocaleString('en-GB')} characters.`;
}

/** Saves the wording and size. Wording left empty, or the same as the standard, goes back to the standard. */
export async function saveField(key: ContentKey, value: string, size: Size = 'standard'): Promise<void> {
  const text = value.replace(/\r\n/g, '\n').trim();
  const save = (k: string, v: string) => query('INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value', [k, v]);
  const remove = (k: string) => query('DELETE FROM settings WHERE key = $1', [k]);
  await (text && text !== FIELDS[key].value ? save(key, text) : remove(key));
  await (size !== 'standard' && FIELDS[key].sized ? save(`${key}:size`, size) : remove(`${key}:size`));
}

export async function restoreField(key: ContentKey): Promise<void> {
  await query('DELETE FROM settings WHERE key = $1 OR key = $2', [key, `${key}:size`]);
}
