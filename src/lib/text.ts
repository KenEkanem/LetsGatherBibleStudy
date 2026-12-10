import { marked } from 'marked';
import sanitizeHtml from 'sanitize-html';
import type { StudyInput } from './studies.ts';

export function slugify(text: string): string {
  return (
    text
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/['’]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'study'
  );
}

const SMALL_WORDS = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'vs', 'with']);

/** Converts ALL-CAPS headings from the documents into title case. Mixed-case text is left as written. */
export function titleCase(text: string): string {
  const trimmed = text.trim().replace(/\s+/g, ' ');
  const letters = trimmed.replace(/\([^)]*\)/g, '').replace(/[^\p{L}]/gu, '');
  if (!letters || letters !== letters.toUpperCase()) return trimmed;
  return trimmed
    .replace(/[^()]+(?=\(|$)/g, (outside) => outside.toLowerCase())
    .replace(/[\p{L}'’]+/gu, (word, offset: number) =>
      offset > 0 && SMALL_WORDS.has(word) && !/[:–-]\s*$/.test(trimmed.slice(0, offset))
        ? word
        : word.charAt(0).toUpperCase() + word.slice(1),
    );
}

const ALLOWED = {
  allowedTags: ['h2', 'h3', 'h4', 'p', 'br', 'hr', 'strong', 'em', 'u', 'blockquote', 'ul', 'ol', 'li', 'a', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'div'],
  allowedAttributes: { a: ['href', 'rel', 'target'], ol: ['start'], div: ['class'] },
  allowedClasses: { div: ['align-left', 'align-center', 'align-right', 'align-justify'] },
  allowedSchemes: ['http', 'https', 'mailto'],
  transformTags: {
    h1: 'h2',
    a: (tagName: string, attribs: Record<string, string>) => ({
      tagName,
      attribs: /^https?:/i.test(attribs.href ?? '') ? { ...attribs, rel: 'noopener noreferrer', target: '_blank' } : attribs,
    }),
  },
};

/** Renders the owner's formatted text (Markdown) to HTML that is safe to place on a page. */
export function renderMarkdown(markdown: string): string {
  if (!markdown.trim()) return '';
  const blocks: { alignment: string; html: string }[] = [];
  const withAlignmentBlocks = markdown.replace(/^:::align-(left|center|right|justify)\s*\n([\s\S]*?)\n:::\s*$/gm, (_match, alignment: string, content: string) => {
    const token = `ALIGNMENTBLOCKTOKEN${blocks.length}END`;
    blocks.push({ alignment, html: marked.parse(content, { async: false, gfm: true, breaks: false }) });
    return `\n\n${token}\n\n`;
  });
  let html = marked.parse(withAlignmentBlocks, { async: false, gfm: true, breaks: false });
  blocks.forEach((block, index) => {
    html = html.replace(`<p>ALIGNMENTBLOCKTOKEN${index}END</p>`, `<div class="align-${block.alignment}">${block.html}</div>`);
  });
  return sanitizeHtml(html, ALLOWED);
}

/** Page wording as HTML: everything escaped, and words wrapped in *asterisks* emphasised. */
export function emphasis(text: string): string {
  const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  return escaped.replace(/\*([^*]+)\*/g, '<em>$1</em>');
}

export function plainText(markdown: string): string {
  return sanitizeHtml(marked.parse(markdown, { async: false }), { allowedTags: [], allowedAttributes: {} })
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function excerpt(text: string, length = 220): string {
  if (text.length <= length) return text;
  const cut = text.slice(0, length);
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:.\s]+$/, '')}…`;
}

const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** True for a real calendar date written as YYYY-MM-DD, so 2024-02-31 and 2024-13-01 are rejected. */
export function isValidDate(isoDate: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false;
  const date = new Date(`${isoDate}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(isoDate);
}

export function formatDate(isoDate: string | null): string {
  const day = isoDate?.slice(0, 10) ?? '';
  return isValidDate(day) ? DATE_FORMAT.format(new Date(`${day}T00:00:00Z`)) : '';
}

/** Minutes to read a study at 200 words a minute, rounded up, and never less than one. */
export function readingMinutes(study: Pick<StudyInput, 'topic' | 'title' | 'summary' | 'intro' | 'parts' | 'conclusion'>): number {
  const words = searchText(study).split(' ').filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

/** Lower-case plain text of everything a visitor can read in a study, and its categories, stored for word search. */
export function searchText(study: Pick<StudyInput, 'topic' | 'title' | 'summary' | 'intro' | 'parts' | 'conclusion'> & { categories?: string[] }): string {
  const parts = study.parts.flatMap((p) => [p.title, p.scripture, p.intro, p.context, ...p.questions.flatMap((q) => [q.verses ?? '', q.question, q.answer])]);
  return plainText([study.topic, ...(study.categories ?? []), study.title, study.summary, study.intro, ...parts, study.conclusion].join('\n\n')).toLowerCase();
}
