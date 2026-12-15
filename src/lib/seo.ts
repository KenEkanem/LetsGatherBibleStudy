/**
 * What search engines read about the site: page descriptions, structured data (schema.org) and
 * IndexNow notices, which tell Bing and other engines straight away when a study changes.
 */
import { createHash } from 'node:crypto';
import { formatReference } from './scripture.ts';
import { excerpt } from './text.ts';
import type { Study } from './studies.ts';

export const SITE_NAME = 'Let’s Gather Bible Study';

/**
 * The text under a study's title in search results. The owner's summary when there is one;
 * otherwise a description built from the study, as its opening lines are often a greeting.
 */
export function studyDescription(study: Pick<Study, 'section' | 'summary' | 'references' | 'parts'>): string {
  if (study.summary.trim()) return excerpt(study.summary.trim(), 200);
  const refs = study.references.map(formatReference).join(', ');
  const questions = study.parts.flatMap((part) => part.questions).filter((q) => q.question.trim());
  const kind = study.section === 'devotion' ? 'A devotional' : 'A Let’s Gather Bible commentary';
  const count = questions.length ? `, with ${questions.length} leading question${questions.length === 1 ? '' : 's'} and full answers` : '';
  const base = `${kind}${refs ? ` on ${refs}` : ''}${count}.`;
  return excerpt(questions.length ? `${base} ${questions[0].question.trim()}` : base, 200);
}

/** Structured data as a script element's text; "<" is escaped so the text cannot close the element. */
export const jsonLd = (data: object) => JSON.stringify(data).replace(/</g, '\\u003c');

const organization = (site: URL, sameAs: string[] = []) => ({
  '@type': 'Organization',
  '@id': new URL('/#organization', site).href,
  name: SITE_NAME,
  url: site.href,
  ...(sameAs.length && { sameAs }),
});

/** For the home page: the website and who runs it, with its social media profiles. */
export function siteStructuredData(site: URL, socialUrls: string[]): object {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      organization(site, socialUrls),
      { '@type': 'WebSite', '@id': new URL('/#website', site).href, name: SITE_NAME, url: site.href, inLanguage: 'en-GB', publisher: { '@id': new URL('/#organization', site).href } },
    ],
  };
}

/** For a study page: the study as an article, and the breadcrumb trail above it. */
export function studyStructuredData(
  study: Pick<Study, 'title' | 'section' | 'summary' | 'references' | 'parts' | 'sessionDate' | 'publishedAt' | 'updatedAt'>,
  url: URL,
  crumbs: { href: string; label: string }[],
): object {
  const site = new URL('/', url);
  const trail = [{ href: '/', label: 'Home' }, ...crumbs, { href: url.pathname, label: study.title }];
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        headline: study.title.slice(0, 110),
        description: studyDescription(study),
        url: url.href,
        mainEntityOfPage: url.href,
        image: new URL('/images/share.jpg', site).href,
        inLanguage: 'en-GB',
        datePublished: study.sessionDate ?? study.publishedAt ?? undefined,
        dateModified: study.updatedAt,
        author: organization(site),
        publisher: organization(site),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: trail.map((crumb, i) => ({ '@type': 'ListItem', position: i + 1, name: crumb.label, item: new URL(crumb.href, site).href })),
      },
    ],
  };
}

/** The live site's address, or undefined for a local copy, which search engines must not be told about. */
function liveSite(): URL | undefined {
  const site = import.meta.env.SITE;
  if (!import.meta.env.PROD || !site) return undefined;
  const url = new URL(site);
  return url.hostname === 'localhost' || url.hostname === '127.0.0.1' ? undefined : url;
}

/** The IndexNow key: not a secret (it is published at /indexnow.txt), just the same for every deploy. */
export const indexNowKey = (host: string) => createHash('sha256').update(`indexnow:${host}`).digest('hex').slice(0, 32);

/**
 * Tells Bing and the other IndexNow search engines that these pages changed, so they visit them soon.
 * Runs in the background and never holds up or breaks a save; problems are only logged.
 */
export function notifySearchEngines(paths: string[]): void {
  const site = liveSite();
  if (!site || !paths.length) return;
  const key = indexNowKey(site.host);
  const urlList = [...new Set(paths)].map((path) => new URL(path, site).href);
  fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: site.host, key, keyLocation: new URL('/indexnow.txt', site).href, urlList }),
    signal: AbortSignal.timeout(15_000),
  })
    .then((res) => {
      if (!res.ok) console.warn(`IndexNow answered ${res.status} for ${urlList.join(', ')}.`);
    })
    .catch((error: unknown) => console.warn('Could not reach IndexNow.', error));
}
