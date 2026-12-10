import { describe, expect, it } from 'vitest';
import { emphasis, excerpt, formatDate, plainText, readingMinutes, renderMarkdown, slugify, titleCase } from '../../src/lib/text.ts';
import { parseStudyForm } from '../../src/lib/forms.ts';

describe('slugify', () => {
  it('makes readable web addresses', () => {
    expect(slugify('The Name of Jesus Held High')).toBe('the-name-of-jesus-held-high');
    expect(slugify('Heaviness of Heart: Depression, Anxiety and Hopelessness')).toBe('heaviness-of-heart-depression-anxiety-and-hopelessness');
    expect(slugify('Let’s Gather')).toBe('lets-gather');
    expect(slugify('Évangile')).toBe('evangile');
    expect(slugify('!!!')).toBe('study');
  });
});

describe('titleCase', () => {
  it('converts all-capital titles from the documents', () => {
    expect(titleCase('THE NAME OF JESUS HELD HIGH')).toBe('The Name of Jesus Held High');
    expect(titleCase('HEAVINESS OF HEART: DEPRESSION, ANXIETY AND HOPELESSNESS')).toBe('Heaviness of Heart: Depression, Anxiety and Hopelessness');
    expect(titleCase('CONVICTION VS CONDEMNATION')).toBe('Conviction vs Condemnation');
    expect(titleCase('UNDERSTANDING THE PURPOSE OF THE HOLY SPIRIT (Isaiah 11:2-3)')).toBe('Understanding the Purpose of the Holy Spirit (Isaiah 11:2-3)');
  });

  it('leaves titles the author has already cased alone', () => {
    expect(titleCase('Becoming a Wife')).toBe('Becoming a Wife');
  });
});

describe('renderMarkdown', () => {
  it('keeps the formatting the studies use', () => {
    const html = renderMarkdown('### Verses 1–2\n\n*“In the beginning”*\n\n- **The Land** = heart\n\n1. First\n\n> Quote');
    expect(html).toContain('<h3>Verses 1–2</h3>');
    expect(html).toContain('<em>“In the beginning”</em>');
    expect(html).toContain('<strong>The Land</strong>');
    expect(html).toContain('<ol>');
    expect(html).toContain('<blockquote>');
  });

  it('removes scripts, event handlers and unsafe links', () => {
    const html = renderMarkdown('<script>alert(1)</script><img src=x onerror=alert(1)> <a href="https://example.com" onclick="x()">ok</a>\n\n[x](javascript:alert)');
    expect(html).not.toMatch(/<script|onerror|onclick|href="javascript|<img/i);
    expect(html).toContain('<a>x</a>');
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it('demotes top-level headings so the page keeps one title', () => {
    expect(renderMarkdown('# Big').trim()).toBe('<h2>Big</h2>');
  });
});

describe('text helpers', () => {
  it('extracts plain text and shortens it on a word boundary', () => {
    expect(plainText('**Hello** *there* & welcome')).toBe('Hello there & welcome');
    expect(excerpt('one two three four five', 12)).toBe('one two…');
    expect(excerpt('short', 12)).toBe('short');
  });

  it('formats dates in British style', () => {
    expect(formatDate('2026-02-11')).toBe('11 February 2026');
    expect(formatDate(null)).toBe('');
    expect(formatDate('2024-13-01')).toBe('');
  });
});

describe('parseStudyForm', () => {
  it('reads nested parts and questions in order', () => {
    const form = new FormData();
    form.set('section', 'gathering');
    form.set('topic', 'Authority');
    form.set('title', 'Title');
    form.set('summary', '');
    form.set('sessionDate', '2026-02-11');
    form.set('references', 'Acts 19:13-20\r\n\r\nGenesis 1; John 3');
    form.set('intro', 'Intro\r\nline');
    form.set('conclusion', '');
    for (const [p, title] of [[0, 'One'], [1, 'Two']] as const) {
      form.set(`parts[${p}][title]`, title);
      form.set(`parts[${p}][scripture]`, '');
      form.set(`parts[${p}][intro]`, '');
      form.set(`parts[${p}][context]`, '');
      form.set(`parts[${p}][questions][0][question]`, `${title} Q1`);
      form.set(`parts[${p}][questions][0][answer]`, `${title} A1`);
    }
    form.set('parts[1][questions][1][question]', 'Two Q2');
    form.set('parts[1][questions][1][answer]', '');

    const study = parseStudyForm(form);
    expect(study.topic).toBe('Authority');
    expect(study.references).toEqual(['Acts 19:13-20', 'Genesis 1', 'John 3']);
    expect(study.intro).toBe('Intro\nline');
    expect(study.parts.map((p) => p.title)).toEqual(['One', 'Two']);
    expect(study.parts[1].questions).toEqual([
      { verses: '', question: 'Two Q1', answer: 'Two A1' },
      { verses: '', question: 'Two Q2', answer: '' },
    ]);
  });
});

describe('readingMinutes', () => {
  const study = (answer: string) => ({ topic: '', title: 'Title', summary: '', intro: '', conclusion: '', parts: [{ title: '', scripture: '', intro: '', context: '', questions: [{ verses: '', question: 'Why?', answer }] }] });

  it('counts everything a visitor reads at 200 words a minute, rounded up', () => {
    expect(readingMinutes(study('word '.repeat(198)))).toBe(1);
    expect(readingMinutes(study('word '.repeat(199)))).toBe(2);
    expect(readingMinutes(study('word '.repeat(1598)))).toBe(8);
  });

  it('never shows less than a minute, and ignores formatting', () => {
    expect(readingMinutes(study(''))).toBe(1);
    expect(readingMinutes(study('**bold** _words_ [a link](https://example.org)'))).toBe(1);
  });
});

describe('emphasis', () => {
  it('puts words in asterisks in emphasis and escapes everything else', () => {
    expect(emphasis('Where the *living Word* of God')).toBe('Where the <em>living Word</em> of God');
    expect(emphasis('<script>alert(1)</script> & *"you"*')).toBe('&lt;script&gt;alert(1)&lt;/script&gt; &amp; <em>&quot;you&quot;</em>');
    expect(emphasis('A lone * stays')).toBe('A lone * stays');
  });
});
