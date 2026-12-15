import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { E2E_ADMIN } from '../../playwright.config.ts';

test.describe.configure({ mode: 'serial' });

const consoleErrors: string[] = [];

test.beforeEach(({ page }) => {
  page.on('console', (message) => {
    // Chrome logs the status of pages that are meant to be missing; those visits are deliberate.
    const expected404 = page.url().endsWith('/no-such-page') && message.text().includes('status of 404');
    if (message.type() === 'error' && !expected404) consoleErrors.push(`${page.url()}: ${message.text()}`);
  });
  page.on('pageerror', (error) => consoleErrors.push(`${page.url()}: ${error.message}`));
});

async function signIn(page: Page) {
  await page.goto('/admin/login');
  await page.getByLabel('Email').fill(E2E_ADMIN.email);
  await page.getByLabel('Password').fill(E2E_ADMIN.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: /Welcome back/, level: 1 })).toBeVisible();
}

async function createBlankStudy(page: Page, section: 'Let’s Gather' | 'Devotionals') {
  await page.goto('/admin/studies/new');
  const blank = page.locator('form', { has: page.getByRole('button', { name: 'Start a blank study' }) });
  await blank.getByLabel(section).check();
  await blank.getByRole('button', { name: 'Start a blank study' }).click();
  await expect(page.getByText('The study has been created as a draft.')).toBeVisible();
}

test('admin pages and drafts are closed to visitors', async ({ page, request }) => {
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/admin\/login\?next=%2Fadmin$/);
  for (const path of ['/admin/messages', '/admin/studies/new', '/admin/studies/1/preview']) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(302);
  }
  const post = await request.post('/admin/studies/1/delete', { maxRedirects: 0, headers: { origin: 'http://127.0.0.1:4399' } });
  expect([302, 403]).toContain(post.status());
});

test('a wrong password is refused', async ({ page }) => {
  await page.goto('/admin/login');
  await page.getByLabel('Email').fill(E2E_ADMIN.email);
  await page.getByLabel('Password').fill('not the password at all');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toHaveText('The email or password is not correct.');
});

test('form posts from another site are rejected', async ({ request }) => {
  const response = await request.post('/contact', {
    headers: { origin: 'https://evil.example', 'content-type': 'application/x-www-form-urlencoded' },
    data: 'kind=general&name=X&email=x%40example.com&body=Hello+there',
  });
  expect(response.status()).toBe(403);
});

test('the owner writes, previews and publishes a Let’s Gather study', async ({ page }) => {
  await signIn(page);
  await createBlankStudy(page, 'Let’s Gather');

  await expect(page.getByLabel('Topic')).toBeVisible();
  await page.getByLabel('Topic').fill('Authority');
  await page.getByLabel('Add categories').fill('Faith, prayer , Faith');
  await page.getByLabel('Title', { exact: true }).fill('The Name of Jesus Held High');
  await page.getByLabel('Date of the study').fill('2026-02-11');
  await page.getByLabel('Summary').fill('What the name of Jesus represents.');
  await page.getByLabel('Scripture references').fill('Acts 19:13-20');
  await page.getByLabel('Introduction', { exact: true }).fill('Welcome to another session of Let’s Gather Bible Study!');
  await page.getByLabel('Main Scripture').fill('Acts 19:13-20');

  await page.getByLabel('Question', { exact: true }).fill('Why were the people seized with fear?');
  const firstAnswer = page.getByLabel('Answer', { exact: true });
  await firstAnswer.fill('Because the spirit named Jesus and Paul.');
  await firstAnswer.selectText();
  await page.locator('.text-field', { has: firstAnswer }).getByRole('button', { name: 'Bold' }).click();
  await expect(firstAnswer).toHaveValue('**Because the spirit named Jesus and Paul.**');

  await page.getByRole('button', { name: 'Add a question' }).click();
  await page.locator('[data-question]').nth(1).getByLabel('Question', { exact: true }).fill('How was the name of Jesus held high?');
  await page.locator('[data-question]').nth(1).getByLabel('Answer', { exact: true }).fill('They openly confessed and burned their scrolls.');
  await page.getByRole('button', { name: 'Add a question' }).click();
  await page.locator('[data-question]').nth(2).getByLabel('Question', { exact: true }).fill('How does this apply to you?');
  await page.locator('[data-question]').nth(2).getByRole('button', { name: 'Move up' }).click();
  await expect(page.locator('[data-question]').nth(1).getByLabel('Question', { exact: true })).toHaveValue('How does this apply to you?');
  await page.locator('[data-question]').nth(1).getByRole('button', { name: 'Move down' }).click();

  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByText('Your changes have been saved.')).toBeVisible();
  expect((await page.request.get('/lets-gather/the-name-of-jesus-held-high')).status()).toBe(404);
  // Saved categories come back as tick boxes, without the repeat.
  await expect(page.getByRole('checkbox', { name: 'Faith' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'prayer' })).toBeChecked();
  await expect(page.getByRole('checkbox')).toHaveCount(2);
  expect((await page.request.get('/categories/faith')).status()).toBe(404);

  await page.getByRole('button', { name: 'Save and preview' }).click();
  await expect(page.getByText('This draft is not visible to visitors.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'The Name of Jesus Held High', level: 1 })).toBeVisible();
  await page.getByRole('link', { name: 'Back to editing' }).click();

  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('The study is now published')).toBeVisible();

  await page.setInputFiles('#upload', { name: 'Copia de THE NAME OF JESUS.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7\n%e2e\n') });
  await page.getByRole('button', { name: 'Upload' }).click();
  await expect(page.getByText('The document has been added.')).toBeVisible();
  await page.setInputFiles('#upload', { name: 'fake.pdf', mimeType: 'application/pdf', buffer: Buffer.from('<html>not a pdf</html>') });
  await page.getByRole('button', { name: 'Upload' }).click();
  await expect(page.getByRole('alert')).toContainText('not a valid');
});

test('visitors read the study: questions first, each linking to its answer, then the download', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'The Name of Jesus Held High' })).toContainText('Latest study');
  await expect(page.getByRole('navigation', { name: 'Categories' }).getByRole('link')).toHaveText(['Faith 1', 'prayer 1']);
  // The home page previews the topics and links to the full Let’s Gather page, as the header does.
  await expect(page.locator('#lets-gather').getByRole('link', { name: 'See all Let’s Gather commentaries' })).toHaveAttribute('href', '/lets-gather');
  await expect(page.locator('#devotionals').getByRole('link', { name: 'See all 66 books of the Bible' })).toHaveAttribute('href', '/devotionals');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Let’s Gather' }).click();
  await expect(page).toHaveURL('/lets-gather');
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Let’s Gather' })).toHaveAttribute('aria-current', 'page');
  await page.getByRole('main').getByRole('link', { name: /^Authority The Name of Jesus Held High/ }).click();
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Let’s Gather' })).toBeVisible();
  await expect(page.locator('.read-time')).toHaveText(/^\d+ min read$/);
  await page.locator('.study-head').getByRole('link', { name: 'Faith' }).click();
  await expect(page).toHaveURL('/categories/faith');
  await expect(page.getByRole('heading', { name: 'Faith', level: 1 })).toBeVisible();
  await page.getByRole('link', { name: /^The Name of Jesus Held High/ }).click();

  await expect(page.getByText('11 February 2026')).toBeVisible();
  const questions = page.locator('.questions li');
  await expect(questions).toHaveCount(3);
  await expect(questions.nth(2).getByRole('link')).toHaveCount(0);

  await questions.nth(1).getByRole('link').click();
  await expect(page).toHaveURL(/#p1-q2$/);
  await expect(page.locator('#p1-q2')).toBeInViewport();
  await expect(page.locator('#p1-q1 strong')).toHaveText('Because the spirit named Jesus and Paul.');

  const download = page.getByRole('link', { name: 'THE NAME OF JESUS.pdf' });
  await expect(download).toBeVisible();
  const file = await page.request.get((await download.getAttribute('href'))!);
  expect(file.status()).toBe(200);
  expect(file.headers()['content-disposition']).toContain('attachment');
  expect(file.headers()['content-type']).toBe('application/pdf');
});

test('topics can be searched and shown as a grid or a list', async ({ page }) => {
  await page.goto('/lets-gather');
  const cards = page.locator('.mini-cards li');
  const total = await cards.count();
  expect(total).toBeGreaterThan(0);
  const first = (await cards.first().locator('.topic').textContent())!.trim();

  const search = page.getByLabel('Search topics');
  await search.fill(first.split(' ')[0]);
  await expect(page.locator('.mini-cards li:visible').first()).toContainText(first.split(' ')[0]);
  await search.fill('no topic has this word');
  await expect(page.locator('.mini-cards li:visible')).toHaveCount(0);
  await expect(page.getByText('No topics match')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Search every study instead' })).toHaveAttribute('href', '/search?q=no%20topic%20has%20this%20word');
  await search.fill('');
  await expect(page.locator('.mini-cards li:visible')).toHaveCount(total);

  // Paging under the list: a count, a choice of page size, and Previous and Next.
  const pages = page.getByRole('navigation', { name: 'Pages of topics' });
  await expect(pages).toContainText(`Showing 1–${Math.min(total, 10)} of ${total}`);
  await expect(pages.getByRole('button', { name: '10 per page' })).toHaveAttribute('aria-pressed', 'true');
  await expect(pages.getByRole('button', { name: 'Previous' })).toBeDisabled();
  if (total <= 10) await expect(pages.getByRole('button', { name: 'Next' })).toBeDisabled();
  await pages.getByRole('button', { name: '50 per page' }).click();
  await expect(pages.getByRole('button', { name: '50 per page' })).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.getByRole('navigation', { name: 'Pages of topics' }).getByRole('button', { name: '50 per page' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('navigation', { name: 'Pages of topics' }).getByRole('button', { name: '10 per page' }).click();

  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-view', 'grid');
  await page.getByRole('button', { name: 'List view' }).click();
  await expect(root).toHaveAttribute('data-view', 'list');
  await expect(page.getByRole('button', { name: 'List view' })).toHaveAttribute('aria-pressed', 'true');
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(results.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
  await page.reload();
  await expect(root).toHaveAttribute('data-view', 'list');
  await page.getByRole('button', { name: 'Grid view' }).click();
  await expect(root).toHaveAttribute('data-view', 'grid');
});

test('Devotionals are filed by book and chapter and led by their key verses', async ({ page }) => {
  await signIn(page);
  await createBlankStudy(page, 'Devotionals');
  await page.getByLabel('Title', { exact: true }).fill('Genesis Chapter 1');
  await page.getByLabel('Key verses').fill('Verses 26–28');
  await page.getByLabel('Question', { exact: true }).fill('What is the first identity given to mankind in verse 26?');
  await page.getByLabel('Answer', { exact: true }).fill('Rulers made in His image.');
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByRole('alert')).toContainText('Add the Bible passage');

  await page.getByLabel('Scripture references').fill('Genesis 99');
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByRole('alert')).toContainText('Genesis has 50 chapters');

  await page.getByLabel('Scripture references').fill('Gen 1');
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('The study is now published')).toBeVisible();

  await page.goto('/devotionals');
  // Book, chapter and verses dropdowns, each filled once the one before is chosen.
  const book = page.getByLabel('Book', { exact: true });
  const chapter = page.getByLabel('Chapter', { exact: true });
  const verses = page.getByLabel('Verses', { exact: true });
  const open = page.getByRole('button', { name: 'Open devotional' });
  // Every book is listed; books with devotionals carry a count badge, and the first line says how many there are.
  await expect(book.locator('option')).toHaveCount(67);
  await expect(book.locator('option').first()).toHaveAttribute('aria-label', 'Choose a book, 1 book with devotionals');
  await expect(book.locator('option').first().locator('.badge')).toHaveText('1 available');
  await expect(book.locator('option').nth(1)).toHaveAttribute('aria-label', 'Genesis, 1 devotional');
  await expect(book.locator('option').nth(1).locator('.badge')).toHaveText('1');
  await expect(chapter).toBeDisabled();
  await expect(open).toBeDisabled();

  await expect(book.locator('option', { hasText: 'Exodus' }).locator('.badge')).toHaveCount(0);
  await book.selectOption('exodus');
  await expect(page.getByRole('status').filter({ hasText: 'Exodus' })).toHaveText('There are no devotionals in Exodus yet.');
  await book.selectOption('genesis');
  await expect(chapter.locator('option')).toHaveCount(51);
  await expect(chapter.locator('option').nth(1)).toHaveText('Chapter 1 ✓');
  await expect(chapter.locator('option').nth(1)).toHaveAttribute('aria-label', 'Chapter 1, available');
  await chapter.selectOption('2');
  await expect(page.getByRole('status').filter({ hasText: 'Genesis 2' })).toHaveText('There is no devotional for Genesis 2 yet.');
  await expect(open).toBeDisabled();
  await chapter.selectOption('1');
  await expect(verses.locator('option')).toHaveText(['The whole chapter', 'Verse 26', 'Verse 27', 'Verse 28']);
  await verses.selectOption({ label: 'Verse 27' });
  await open.click();
  await expect(page).toHaveURL('/devotionals/genesis/genesis-chapter-1#p1-q1');

  // A link with a book, such as the breadcrumb, opens the dropdowns with that book chosen.
  await page.goto('/devotionals?book=genesis');
  await expect(book).toHaveValue('genesis');
  await expect(chapter).toBeEnabled();
  await chapter.selectOption('1');
  await open.click();
  await expect(page).toHaveURL('/devotionals/genesis/genesis-chapter-1');
  // The book in the breadcrumb leads back to the dropdowns, and old book addresses still work.
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Genesis' })).toHaveAttribute('href', '/devotionals?book=genesis');
  const oldBookPage = await page.request.get('/devotionals/genesis', { maxRedirects: 0 });
  expect(oldBookPage.status()).toBe(301);
  expect(oldBookPage.headers()['location']).toBe('/devotionals?book=genesis');
  await expect(page.locator('.questions h2')).toHaveText('Key verses');
  await page.locator('.outline').getByRole('link', { name: /Verses 26–28/ }).click();
  await expect(page.locator('.answer-verses')).toHaveText('Verses 26–28');
  // The verse label links to its own section, so it can be shared.
  await expect(page.locator('.answer-verses a')).toHaveAttribute('href', '#p1-q1');
  await expect(page.getByRole('navigation', { name: 'Devotionals in Bible order' })).toHaveCount(0);
  const moved = await page.request.get('/devotionals/exodus/genesis-chapter-1', { maxRedirects: 0 });
  expect(moved.status()).toBe(301);
  expect(moved.headers()['location']).toBe('/devotionals/genesis/genesis-chapter-1');
  expect((await page.request.get('/lets-gather/genesis-chapter-1', { maxRedirects: 0 })).status()).toBe(301);

  // A second chapter links back and forth with the first.
  await createBlankStudy(page, 'Devotionals');
  await page.getByLabel('Title', { exact: true }).fill('Genesis Chapter 2');
  await page.getByLabel('Scripture references').fill('Genesis 2');
  await page.getByLabel('Question', { exact: true }).fill('Why did God rest?');
  await page.getByLabel('Answer', { exact: true }).fill('To bless the seventh day.');
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('The study is now published')).toBeVisible();
  await page.goto('/devotionals/genesis/genesis-chapter-1');
  const pager = page.getByRole('navigation', { name: 'Devotionals in Bible order' });
  await expect(pager.getByRole('link')).toHaveText(['Next Genesis Chapter 2']);
  await pager.getByRole('link').click();
  await expect(page).toHaveURL('/devotionals/genesis/genesis-chapter-2');
  await expect(pager.getByRole('link')).toHaveText(['Previous Genesis Chapter 1']);

  // On phones the key verses are open when the page loads, unlike leading questions.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/devotionals/genesis/genesis-chapter-1');
  await expect(page.locator('details.questions')).toHaveAttribute('open', '');
  await page.goto('/lets-gather/the-name-of-jesus-held-high');
  await expect(page.locator('details.questions')).not.toHaveAttribute('open');
});

test('Scripture search finds matching studies and explains invalid references', async ({ page }) => {
  await page.goto('/');
  // A passage covered by one study opens that study straight away.
  await page.getByLabel('Scripture reference or word').fill('Acts 19:15');
  await page.getByRole('main').getByRole('button', { name: 'Search' }).click();
  await expect(page).toHaveURL('/lets-gather/the-name-of-jesus-held-high');

  // A verse opens the devotional at the answer that explains it.
  await page.goto('/search?q=Gen%201:27');
  await expect(page).toHaveURL('/devotionals/genesis/genesis-chapter-1#p1-q1');
  await expect(page.locator('#p1-q1')).toBeInViewport();

  // Several studies are listed, each pointing at the section that covers the passage.
  await page.goto('/search?q=Genesis');
  await expect(page.getByText('Studies covering Genesis: 2 results')).toBeVisible();
  await expect(page.getByRole('link', { name: /^Genesis Chapter 1/ })).toHaveAttribute('href', '/devotionals/genesis/genesis-chapter-1');

  await page.goto('/search?q=Acts%2020');
  await expect(page.getByText('No published study covers this passage yet.')).toBeVisible();

  await page.goto('/search?q=Acts%2099');
  await expect(page.getByRole('paragraph').filter({ hasText: 'Acts has 28 chapters' })).toBeVisible();

  await page.goto('/search?q=scrolls');
  await expect(page.getByText('Studies mentioning “scrolls”: 1 result')).toBeVisible();
});

test('the contact form validates, thanks the visitor and reaches the admin inbox', async ({ page }) => {
  await page.goto('/contact');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Please check the highlighted fields.')).toBeVisible();
  await expect(page.getByLabel('Your name')).toHaveAttribute('aria-invalid', 'true');

  await page.getByLabel('A prayer request').check();
  await page.getByLabel('Your name').fill('Ruth');
  await page.getByLabel('Your email').fill('ruth@example.com');
  await page.getByLabel('Your message').fill('Please pray for my family this week.');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Your prayer request has been received.')).toBeVisible();

  await signIn(page);
  await expect(page.getByRole('link', { name: 'Messages 1 new' })).toBeVisible();
  await page.getByRole('link', { name: 'Messages 1 new' }).click();
  await expect(page.getByText('Please pray for my family this week.')).toBeVisible();
  await page.getByRole('button', { name: 'Mark as read' }).click();
  await expect(page.getByRole('link', { name: 'Messages', exact: true })).toBeVisible();
});

test('site details appear in the footer and on the contact page', async ({ page }) => {
  await signIn(page);
  await page.getByRole('link', { name: 'Content Manager' }).click();
  await page.getByRole('navigation', { name: 'Parts of the website' }).getByRole('link', { name: 'Site details' }).click();
  await page.getByLabel('Let’s Gather email').fill('hello@example.org');
  await page.getByLabel('Prayer request email').fill('not-an-email');
  await page.getByRole('button', { name: 'Save site details' }).click();
  await expect(page.getByText('Enter a valid email address.')).toBeVisible();
  await page.getByLabel('Prayer request email').fill('prayer@example.org');
  await page.getByLabel('Social media links').fill('https://www.instagram.com/letsgather');
  await page.getByRole('button', { name: 'Save site details' }).click();
  await expect(page.getByText('The site details have been saved.')).toBeVisible();

  // The wording of the pages is edited in the same Content Manager, one piece at a time, starting from what is on the site.
  await page.getByRole('navigation', { name: 'Parts of the website' }).getByRole('link', { name: 'About' }).click();
  await page.locator('#about summary').click();
  await expect(page.getByRole('textbox', { name: 'Main text' })).toHaveValue(/^Let’s Gather Bible Study shares/);
  await page.getByRole('textbox', { name: 'Main text' }).fill('## Our story\n\nWe gather weekly.');
  await page.locator('#about').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved. The change is live on the website.')).toBeVisible();
  await page.locator('#aboutTitle summary').click();
  await page.getByRole('textbox', { name: 'Heading' }).fill('We *gather* weekly');
  await page.locator('#aboutTitle').getByLabel('Text size').selectOption('large');
  await page.locator('#aboutTitle').getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('#aboutTitle')).toContainText('Large size');

  await page.getByRole('navigation', { name: 'Parts of the website' }).getByRole('link', { name: 'Footer' }).click();
  await page.locator('#footerAbout summary').click();
  await page.getByRole('textbox', { name: 'Description' }).fill('We read the Bible together every week.');
  await page.locator('#footerAbout').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved. The change is live on the website.')).toBeVisible();

  await page.goto('/contact');
  await expect(page.getByRole('link', { name: 'prayer@example.org' }).first()).toBeVisible();
  await expect(page.locator('footer').getByRole('link', { name: 'Instagram' })).toHaveAttribute('href', 'https://www.instagram.com/letsgather');
  await expect(page.locator('footer')).toContainText('We read the Bible together every week.');
  await page.goto('/about');
  await expect(page.getByRole('heading', { name: 'Our story' })).toBeVisible();
  const heading = page.getByRole('heading', { level: 1, name: 'We gather weekly' });
  await expect(heading).toHaveAttribute('data-size', 'large');
  await expect(heading.locator('em')).toHaveText('gather');

  // Restoring brings back the standard wording and size.
  await page.goto('/admin/content?group=about');
  await page.locator('#aboutTitle summary').click();
  await page.locator('#aboutTitle').getByRole('button', { name: 'Restore standard wording' }).click();
  await expect(page.getByText('The standard wording is back on the website.')).toBeVisible();
  await page.goto('/about');
  await expect(page.getByRole('heading', { level: 1, name: 'Read, discuss and pray through the Bible together.' })).not.toHaveAttribute('data-size');
});

test('the owner uploads a logo, sees it across the site, and goes back to the standard mark', async ({ page }) => {
  // A one-pixel PNG.
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
  await signIn(page);
  await page.getByRole('link', { name: 'Content Manager' }).click();
  await page.getByRole('navigation', { name: 'Parts of the website' }).getByRole('link', { name: 'Logo' }).click();
  await page.getByLabel('Upload a logo').setInputFiles({ name: 'logo.txt', mimeType: 'text/plain', buffer: Buffer.from('not an image') });
  await page.getByRole('button', { name: 'Upload logo' }).click();
  await expect(page.getByText('Upload a PNG, JPG, WebP or SVG image.')).toBeVisible();
  await page.getByLabel('Upload a logo').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: png });
  await page.getByRole('button', { name: 'Upload logo' }).click();
  await expect(page.getByText('The new logo is live on the website.')).toBeVisible();

  await page.goto('/');
  for (const place of [page.locator('.site-header .brand img'), page.locator('footer .brand img')]) {
    await expect(place).toHaveAttribute('src', /^\/logo\?v=/);
  }
  const logo = await page.request.get((await page.locator('.site-header .brand img').getAttribute('src'))!);
  expect(logo.headers()['content-type']).toBe('image/png');
  // The browser tab and home-screen icons follow the logo.
  const tabIcon = page.locator('link[rel="icon"]');
  await expect(tabIcon).toHaveAttribute('href', /^\/favicon\.png\?v=/);
  expect((await page.request.get((await tabIcon.getAttribute('href'))!)).headers()['content-type']).toBe('image/png');
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', /^\/apple-touch-icon\.png\?v=/);

  await page.goto('/admin/logo');
  await page.getByRole('button', { name: 'Use the standard mark' }).click();
  await expect(page.getByText('The standard Let’s Gather mark is back on the website.')).toBeVisible();
  await page.goto('/');
  await expect(page.locator('.site-header .brand img')).toHaveCount(0);
  await expect(page.locator('.site-header .brand svg')).toHaveCount(1);
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', '/favicon.svg');
  expect((await page.request.get('/favicon.png')).status()).toBe(404);
});

test('the owner searches the studies list, switches its view and sees each study’s kind', async ({ page }) => {
  await signIn(page);
  const studies = page.locator('.studies li');
  // In the list of all studies each one is labelled Commentary or Devotional.
  await expect(studies.filter({ hasText: 'The Name of Jesus Held High' }).locator('.kind')).toHaveText('Commentary');
  await expect(studies.filter({ hasText: 'Genesis Chapter 1' }).locator('.kind')).toHaveText('Devotional');

  await page.getByLabel('Search studies').fill('genesis');
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page).toHaveURL(/q=genesis/);
  await expect(page.getByRole('status')).toContainText('match “genesis”');
  await expect(studies.first()).toContainText('Genesis');
  await page.getByRole('link', { name: 'Devotionals' }).click();
  await expect(page).toHaveURL(/section=devotion/);
  await expect(page).toHaveURL(/q=genesis/);
  await expect(page.locator('.kind')).toHaveCount(0);
  await page.getByRole('link', { name: 'Clear search' }).click();

  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-admin-view', 'list');
  await page.getByRole('button', { name: 'Grid' }).click();
  await expect(root).toHaveAttribute('data-admin-view', 'grid');
  await page.reload();
  await expect(root).toHaveAttribute('data-admin-view', 'grid');
  await page.getByRole('button', { name: 'List' }).click();

  // Paging: ten to a page, with 50 and 100 as choices.
  await page.goto('/admin');
  const pages = page.getByRole('navigation', { name: 'Pages of studies' });
  const total = Number((await pages.locator('.range').textContent())!.match(/of (\d+)/)![1]);
  await expect(studies).toHaveCount(Math.min(total, 10));
  await expect(pages.getByRole('link', { name: '10 per page' })).toHaveAttribute('aria-current', 'true');
  await pages.getByRole('link', { name: '50 per page' }).click();
  await expect(page).toHaveURL(/per=50/);
  await expect(studies).toHaveCount(Math.min(total, 50));
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(results.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
});

test('the owner edits, unpublishes and deletes a study', async ({ page }) => {
  await signIn(page);
  await page.getByRole('link', { name: 'The Name of Jesus Held High' }).click();
  await page.getByLabel('Title', { exact: true }).fill('The Name of Jesus');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Your changes have been saved.')).toBeVisible();
  await page.goto('/lets-gather/the-name-of-jesus-held-high');
  await expect(page.getByRole('heading', { name: 'The Name of Jesus', level: 1 })).toBeVisible();

  await page.goBack();
  await page.goto('/admin');
  await page.getByRole('link', { name: 'The Name of Jesus', exact: true }).click();
  await page.getByLabel('Title', { exact: true }).fill('');
  await page.getByRole('button', { name: 'Unpublish' }).click();
  await expect(page.getByRole('alert')).toContainText('Nothing has been saved yet.');
  expect((await page.request.get('/lets-gather/the-name-of-jesus-held-high')).status()).toBe(200);
  await page.getByLabel('Title', { exact: true }).fill('The Name of Jesus');
  await page.getByRole('button', { name: 'Unpublish' }).click();
  await expect(page.getByText('The study has been unpublished.')).toBeVisible();
  expect((await page.request.get('/lets-gather/the-name-of-jesus-held-high')).status()).toBe(404);

  await page.getByRole('link', { name: 'Delete study…' }).click();
  await expect(page.getByRole('heading', { name: 'Delete “The Name of Jesus”?' })).toBeVisible();
  await expect(page.getByText('and its document will be removed permanently')).toBeVisible();
  await page.getByRole('button', { name: 'Delete permanently' }).click();
  await expect(page.getByText('The study has been deleted.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'The Name of Jesus', exact: true })).toHaveCount(0);

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL('/admin/login');
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/admin\/login/);
});

test('the hamburger menu opens, closes and leads to each section', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const menuButton = page.getByRole('button', { name: 'Menu', exact: true });
  const menu = page.getByRole('dialog', { name: 'Menu' });
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden();
  await expect(menu).toBeHidden();

  await menuButton.click();
  await expect(menu).toBeVisible();
  await expect(menuButton).toHaveAttribute('aria-expanded', 'true');
  const openMenu = await new AxeBuilder({ page }).include('#site-menu').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(openMenu.violations.map((v) => v.id)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(menuButton).toHaveAttribute('aria-expanded', 'false');
  await expect(menuButton).toBeFocused();

  await menuButton.click();
  await page.getByRole('button', { name: 'Close menu' }).click();
  await expect(menu).toBeHidden();

  await menuButton.click();
  await menu.getByRole('link', { name: 'Devotionals' }).click();
  await expect(page).toHaveURL('/devotionals');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Let’s Gather Devotionals');

  await menuButton.click();
  await menu.getByLabel('Search the studies').fill('scrolls');
  await menu.getByRole('button', { name: 'Search' }).click();
  await expect(page).toHaveURL(/\/search\?q=scrolls/);
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(390);
});

test('the admin sidebar collapses to icons and remembers the choice', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page);
  const sidebar = page.locator('#sidebar');
  await expect(sidebar).toHaveCSS('width', '264px');
  await page.getByRole('button', { name: 'Collapse sidebar' }).click();
  await expect(sidebar).toHaveCSS('width', '72px');
  await expect(page.getByRole('navigation', { name: 'Admin' }).getByRole('link', { name: 'Messages' })).toBeVisible();
  await page.reload();
  await expect(sidebar).toHaveCSS('width', '72px');
  await page.getByRole('button', { name: 'Expand sidebar' }).click();
  await expect(sidebar).toHaveCSS('width', '264px');
});

test('Baby Blue is the main theme, the switch offers Warm and Dark too, and the choice is remembered', async ({ page }) => {
  await page.goto('/devotionals/genesis/genesis-chapter-1');
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-theme', 'blue');
  await expect(page.getByRole('button', { name: 'White theme' })).toHaveCount(0);
  // Study pages read on white in Baby Blue.
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  for (const [label, theme] of [
    ['Warm theme', 'warm'],
    ['Dark theme', 'dark'],
    ['Baby Blue theme', 'blue'],
  ] as const) {
    await page.getByRole('button', { name: label }).click();
    await expect(root).toHaveAttribute('data-theme', theme);
    await expect(page.getByRole('button', { name: label })).toHaveAttribute('aria-pressed', 'true');
    const results = await new AxeBuilder({ page }).withTags(['wcag2aa']).analyze();
    expect(results.violations.map((v) => `${theme}: ${v.id} ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
  }
  await page.getByRole('button', { name: 'Warm theme' }).click();
  await page.reload();
  await expect(root).toHaveAttribute('data-theme', 'warm');
  // The chosen theme follows the visitor to other pages.
  await page.goto('/');
  await expect(root).toHaveAttribute('data-theme', 'warm');
  // A visitor who had chosen the old White theme now gets Baby Blue.
  await page.evaluate(() => localStorage.setItem('lg-theme', 'white'));
  await page.reload();
  await expect(root).toHaveAttribute('data-theme', 'blue');
  await page.getByRole('button', { name: 'Baby Blue theme' }).click();
});

test('the Baby Blue theme passes accessibility checks on every main page and in the admin area', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lg-theme', 'blue'));
  const check = async (label: string) => {
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'blue');
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(results.violations.map((v) => `${label}: ${v.id} ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
  };
  for (const path of ['/', '/lets-gather', '/devotionals', '/devotionals/genesis/genesis-chapter-1', '/search?q=Genesis', '/about', '/contact', '/no-such-page']) {
    await page.goto(path);
    await check(path);
  }
  // A Let’s Gather study, whichever is published at this point.
  await page.goto('/lets-gather');
  const study = page.getByRole('main').locator('.mini-cards a').first();
  if (await study.count()) {
    await study.click();
    await check(page.url());
  }
  await signIn(page);
  await check('/admin');
  await page.goto('/admin/messages');
  await check('/admin/messages');
  await page.goto('/admin/settings');
  await check('/admin/settings');
  await page.goto('/admin/content?group=about');
  await page.locator('#about summary').click();
  await check('/admin/content');
  await page.goto('/admin/logo');
  await check('/admin/logo');
});

test('on desktop everything is in the header, and on phones everything is in the menu', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const header = page.locator('.site-header');
  await expect(page.getByRole('button', { name: 'Menu', exact: true })).toBeHidden();
  for (const name of ['Let’s Gather', 'Devotionals', 'About', 'Contact']) {
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name })).toBeVisible();
  }
  await expect(header.getByRole('button', { name: 'Dark theme' })).toBeVisible();
  await header.getByLabel('Search the studies').fill('scrolls');
  await header.getByRole('button', { name: 'Search' }).click();
  await expect(page).toHaveURL(/\/search\?q=scrolls/);
  await expect(header.getByLabel('Search the studies')).toHaveValue('scrolls');

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden();
  await expect(header.getByLabel('Search the studies')).toBeHidden();
  await expect(header.getByRole('button', { name: 'Dark theme' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Menu', exact: true })).toBeVisible();
});

test('unknown pages return a helpful 404', async ({ page }) => {
  const response = await page.goto('/no-such-page');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'This page could not be found.' })).toBeVisible();
  expect((await page.request.get('/devotionals/not-a-book')).status()).toBe(404);
  expect((await page.request.get('/files/999/missing.pdf')).status()).toBe(404);
});

test('the health check reports that the site and its database answer', async ({ request }) => {
  const response = await request.get('/healthz');
  expect(response.status()).toBe(200);
  expect(response.headers()['cache-control']).toBe('no-store');
  expect(await response.json()).toMatchObject({ status: 'ok' });
});

test('the status page shows that the website and database are working', async ({ page }) => {
  const response = await page.goto('/status');
  expect(response?.status()).toBe(200);
  expect(response?.headers()['cache-control']).toBe('no-store');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Everything is working.');
  await expect(page.locator('.checks li')).toHaveCount(2);
  await expect(page.locator('.checks .state')).toHaveText(['Working', 'Working']);
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(results.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
});

test('public pages pass accessibility checks, link only to working pages and send security headers', async ({ page }) => {
  const pages = ['/', '/lets-gather', '/devotionals', '/devotionals/genesis', '/devotionals/genesis/genesis-chapter-1', '/search?q=Genesis%201', '/about', '/contact', '/no-such-page'];
  const links = new Set<string>();
  for (const path of pages) {
    const response = await page.goto(path);
    if (path !== '/no-such-page') {
      expect(response?.headers()['x-content-type-options']).toBe('nosniff');
      expect(response?.headers()['x-frame-options']).toBe('DENY');
      expect(response?.headers()['content-security-policy']).toContain("default-src 'self'");
    }
    await expect(page.locator('h1')).toHaveCount(1);
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(results.violations.map((v) => `${path}: ${v.id} ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
    for (const href of await page.locator('a[href^="/"]').evaluateAll((as) => as.map((a) => a.getAttribute('href')!))) links.add(href.split('#')[0]);
  }
  for (const href of links) {
    expect((await page.request.get(href)).status(), href).toBe(200);
  }
});

test('search engines get a sitemap of every public page, crawl rules, and a description of each study', async ({ page, request }) => {
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toContain('Disallow: /admin');
  expect(robots).toMatch(/^Sitemap: https?:\/\/[^\s]+\/sitemap\.xml$/m);

  const sitemap = await request.get('/sitemap.xml');
  expect(sitemap.headers()['content-type']).toContain('application/xml');
  const locations = [...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  expect(locations).toEqual(expect.arrayContaining(['/', '/lets-gather', '/devotionals', '/about', '/contact', '/devotionals/genesis/genesis-chapter-1']));
  // Only published studies: every listed page opens.
  for (const path of locations) expect((await request.get(path)).status(), path).toBe(200);

  expect(await (await request.get('/indexnow.txt')).text()).toMatch(/^[0-9a-f]{32}$/);

  await page.goto('/devotionals/genesis/genesis-chapter-1');
  await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'article');
  const data = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const [article, breadcrumbs] = data['@graph'];
  expect(article['@type']).toBe('Article');
  expect(article.description).toBe(await page.locator('meta[name="description"]').getAttribute('content'));
  expect(breadcrumbs.itemListElement.map((item: { name: string }) => item.name)).toEqual(['Home', 'Devotionals', 'Genesis', await page.locator('h1').textContent()]);

  await page.goto('/');
  await expect(page).toHaveTitle('Let’s Gather Bible Study: Bible commentaries and devotionals');
  expect(JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!)['@graph'][1]['@type']).toBe('WebSite');
});

test('no browser errors were logged', () => {
  expect(consoleErrors).toEqual([]);
});
