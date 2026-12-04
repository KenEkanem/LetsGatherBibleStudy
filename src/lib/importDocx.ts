import mammoth from 'mammoth';
import TurndownService from 'turndown';
import { findBook } from './bible.ts';
import { formatReference, parseReference } from './scripture.ts';
import type { Part, Section, StudyInput } from './studies.ts';
import { isValidDate, titleCase } from './text.ts';

interface Block {
  tag: string;
  html: string;
  text: string;
  items: string[];
}

export interface ImportResult {
  study: StudyInput;
  report: { questions: number; answered: number; parts: number };
}

const VOID = new Set(['br', 'img', 'hr']);

/** Splits mammoth's HTML into its top-level elements (paragraphs, headings, lists, tables). */
export function topLevelElements(html: string): { tag: string; html: string }[] {
  const elements: { tag: string; html: string }[] = [];
  const tagPattern = /<(\/?)([a-z0-9]+)\b[^>]*?(\/?)>/gi;
  let depth = 0;
  let start = 0;
  let tag = '';
  for (let match = tagPattern.exec(html); match; match = tagPattern.exec(html)) {
    const [, closing, name, selfClosing] = match;
    if (VOID.has(name.toLowerCase()) || selfClosing) continue;
    if (!closing) {
      if (depth === 0) {
        start = match.index;
        tag = name.toLowerCase();
      }
      depth++;
    } else if (--depth === 0) {
      elements.push({ tag, html: html.slice(start, tagPattern.lastIndex) });
    }
  }
  return elements;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' };

export function htmlText(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (entity, code: string) =>
      code.startsWith('#x') ? String.fromCodePoint(parseInt(code.slice(2), 16)) : code.startsWith('#') && code !== '#39' ? String.fromCodePoint(Number(code.slice(1))) : (ENTITIES[code] ?? entity),
    )
    .replace(/\s+/g, ' ')
    .trim();
}

function toBlock({ tag, html }: { tag: string; html: string }): Block {
  const items =
    tag === 'ol' || tag === 'ul'
      ? topLevelElements(html.replace(/^<[^>]+>|<\/[^>]+>$/g, ''))
          .filter((li) => li.tag === 'li')
          .map((li) => htmlText(li.html.replace(/<(ol|ul)\b[\s\S]*<\/\1>/gi, '')))
      : [];
  return { tag, html, text: htmlText(html), items };
}

const turndown = new TurndownService({ headingStyle: 'atx', bulletListMarker: '-', emDelimiter: '*', strongDelimiter: '**' });
turndown.addRule('emptyAnchors', { filter: (node) => node.nodeName === 'A' && !node.textContent, replacement: () => '' });

const toMarkdown = (blocks: Block[]) =>
  turndown
    .turndown(blocks.map((b) => b.html).join('\n'))
    .replace(/^(#+ )\*\*(.+)\*\*$/gm, '$1$2')
    .replace(/^(\s*)([-*]|\d+\.)\s{2,}/gm, '$1$2 ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const normalise = (text: string) => text.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim();

const words = (text: string) => new Set(normalise(text).split(' ').filter(Boolean));

/** True when a block restates the question, as the documents do above each answer, allowing for small wording changes. */
function repeatsQuestion(block: Block, question: string): boolean {
  const bText = normalise(block.text);
  const qText = normalise(question);
  if (bText.length < 15 || qText.length < 15 || bText.length > qText.length * 1.6 + 40) return false;
  if (bText.startsWith(qText.slice(0, 40)) || qText.startsWith(bText.slice(0, 40))) return true;
  const b = words(block.text);
  const q = words(question);
  const shared = [...q].filter((w) => b.has(w)).length;
  return shared / q.size >= 0.6 && shared / b.size >= 0.6;
}

function numbersIn(text: string): Set<number> {
  const numbers = new Set<number>();
  for (const [, from, to] of text.matchAll(/(\d+)(?:\s*[–-]\s*(\d+))?/g)) {
    const a = Number(from);
    const b = to ? Number(to) : a;
    for (let n = a; n <= Math.min(b, a + 50); n++) numbers.add(n);
  }
  return numbers;
}

/** A short heading such as "Verses 11–12" that introduces the answer to a question about those verses. */
function versesHeadingMatches(block: Block, question: string): boolean {
  if (!/^verses?\s+\d/i.test(block.text) || block.text.length > 60) return false;
  const verses = numbersIn(block.text);
  return [...numbersIn(question)].some((n) => verses.has(n));
}

const DATE = /^(\d{1,2})\s*\.\s*(\d{1,2})\s*[.\s]+(\d{4}|\d{2})$/;
const LABEL = /^let['’]?s gather bible study:?$/i;
const PART = /^part\s+(\d+|[ivx]+)\b\s*[:.–-]?\s*(.*)$/i;
const MAIN_SCRIPTURE = /^main scriptures?\s*:?\s*(.*)$/i;
const OTHER_SCRIPTURE = /^other relevant scriptures?\s*:?\s*(.*)$/i;
const LEADING_QUESTIONS = /^leading questions\s*:?$/i;
const CONCLUSION = /^conclusion\s*:?$/i;
const REFERENCE = /(?:\b[1-3](?:st|nd|rd)?\s*)?[A-Za-z]+(?:\s+of\s+[A-Za-z]+)?\.?\s*\d+(?:\s*:\s*\d+)?(?:\s*[–-]\s*\d+(?:\s*:\s*\d+)?)?/g;

function parseDate(text: string): string | null {
  const match = DATE.exec(text.trim());
  if (!match) return null;
  const [day, month] = [Number(match[1]), Number(match[2])];
  const year = match[3].length === 2 ? 2000 + Number(match[3]) : Number(match[3]);
  const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return isValidDate(date) ? date : null;
}

/** Picks out every valid Scripture reference mentioned in a line such as "1st Kings 19: 1-5 & 1st Samuel 17". */
export function referencesIn(text: string): string[] {
  const found = new Set<string>();
  for (const [candidate] of text.replace(/\([^)]*\)/g, ' ').matchAll(REFERENCE)) {
    const bookName = candidate.replace(/[\d:\s–.-]+$/, '');
    if (!findBook(bookName)) continue;
    const result = parseReference(candidate);
    if (result.ok) found.add(formatReference(result.ref));
  }
  return [...found];
}

export function parseStudyHtml(html: string, section: Section): ImportResult {
  const blocks = topLevelElements(html)
    .map(toBlock)
    .filter((b) => b.text);

  // The first line is the title, unless the document opens straight into a paragraph.
  const title = blocks[0] && blocks[0].text.length <= 150 ? titleCase(blocks.shift()!.text) : 'Untitled study';
  let sessionDate: string | null = null;
  for (let i = 0; i < Math.min(3, blocks.length); i++) {
    const date = parseDate(blocks[i].text);
    if (date || LABEL.test(blocks[i].text)) {
      sessionDate ??= date;
      blocks.splice(i--, 1);
    }
  }

  const intro: Block[] = [];
  const conclusion: Block[] = [];
  const references = new Set<string>();
  type DraftPart = { title: string; scripture: string; intro: Block[]; context: Block[]; questions: { verses: string; question: string; answer: Block[] }[] };
  const parts: DraftPart[] = [];
  let mode: 'intro' | 'questions' | 'answers' | 'conclusion' = 'intro';
  let partIndex = -1;
  let current = -1;

  const newPart = (title: string) => {
    parts.push({ title, scripture: '', intro: [], context: [], questions: [] });
    partIndex = parts.length - 1;
    return parts[partIndex];
  };
  const part = () => parts[partIndex] ?? newPart('');
  const addQuestions = (questions: string[]) =>
    part().questions.push(...questions.map((q) => ({ verses: '', question: q.replace(/^\d+[.)]\s+/, ''), answer: [] })));
  const addScripture = (text: string, label = '') => {
    if (!text) return;
    const target = part();
    target.scripture = [target.scripture, label + text.trim()].filter(Boolean).join('\n');
    referencesIn(text).forEach((ref) => references.add(ref));
  };

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    const text = block.text;
    const partMatch = text.length < 120 ? PART.exec(text) : null;
    const scriptureMatch = text.length < 300 ? MAIN_SCRIPTURE.exec(text) ?? OTHER_SCRIPTURE.exec(text) : null;

    if (partMatch) {
      const title = titleCase(partMatch[2].replace(/^[:.–-]\s*/, '')) || `Part ${partMatch[1]}`;
      const existing = parts.findIndex((p) => normalise(p.title) === normalise(title));
      if (existing >= 0) {
        // The part heading appears again above the answers after an overview of all the questions.
        partIndex = existing;
        mode = 'answers';
      } else {
        newPart(title);
        if (mode !== 'questions') mode = 'intro';
      }
      current = -1;
      continue;
    }
    if (scriptureMatch) {
      const label = OTHER_SCRIPTURE.test(text) ? 'Other relevant Scripture: ' : '';
      const next = blocks[i + 1];
      if (scriptureMatch[1]) addScripture(scriptureMatch[1], label);
      else if (next && (next.items.length || next.text.length < 200)) {
        addScripture(next.items.length ? next.items.join('; ') : next.text, label);
        i++;
      }
      continue;
    }
    if (LEADING_QUESTIONS.test(text)) {
      part();
      mode = 'questions';
      continue;
    }
    if (CONCLUSION.test(text)) {
      mode = 'conclusion';
      continue;
    }

    if (mode === 'conclusion') {
      conclusion.push(block);
      continue;
    }
    if (mode === 'questions') {
      const repeatsListed = part().questions.some((q) => repeatsQuestion(block, q.question));
      if (block.items.length && !repeatsListed) addQuestions(block.items);
      else if (repeatsListed) {
        mode = 'answers';
        current = -1;
      } else if (/^\d+[.)]\s+/.test(text) || (text.endsWith('?') && text.length < 300)) addQuestions([text]);
      else if (!/[a-z]/.test(text) && text.length < 60) {
        // A group label inside the question list, such as "WISDOM".
      } else {
        mode = 'answers';
        current = -1;
      }
      if (mode === 'questions') continue;
    }
    if (mode === 'intro' && parts.length && block.items.length && block.items.filter((q) => q.includes('?')).length * 2 >= block.items.length) {
      addQuestions(block.items);
      mode = 'questions';
      continue;
    }

    if (mode === 'answers') {
      const questions = part().questions;
      const next = current + 1;
      let match = -1;
      if (questions[next] && (repeatsQuestion(block, questions[next].question) || versesHeadingMatches(block, questions[next].question))) match = next;
      else match = questions.findIndex((q, n) => n > next && !q.answer.length && repeatsQuestion(block, q.question));

      if (match >= 0) {
        current = match;
        // A heading such as "Verses 11–12" names the key verses the answer explains.
        if (!repeatsQuestion(block, questions[match].question)) questions[match].verses = block.text;
      } else if (block.items.length === 1 && text.endsWith('?')) {
        questions.push({ verses: '', question: block.items[0], answer: [] });
        current = questions.length - 1;
      } else if (current >= 0) {
        questions[current].answer.push(block);
      } else {
        part().context.push(block);
      }
    } else if (parts.length) {
      part().intro.push(block);
    } else {
      intro.push(block);
    }
  }

  if (!references.size) referencesIn(title.replace(/chapters?/i, '')).forEach((ref) => references.add(ref));

  // A part holding only the main Scripture (written before the first "PART" heading) belongs with the next part.
  for (let i = parts.length - 2; i >= 0; i--) {
    const p = parts[i];
    if (!p.title && !p.questions.length && !p.intro.length && !p.context.length) {
      parts[i + 1].scripture = [p.scripture, parts[i + 1].scripture].filter(Boolean).join('\n');
      parts.splice(i, 1);
    }
  }

  const studyParts: Part[] = parts.map((p) => ({
    title: p.title,
    scripture: p.scripture,
    intro: toMarkdown(p.intro),
    context: toMarkdown(p.context),
    questions: p.questions.map((q) => ({ verses: q.verses, question: q.question, answer: toMarkdown(q.answer) })),
  }));
  const questions = studyParts.flatMap((p) => p.questions);

  return {
    study: {
      section,
      topic: '',
      categories: [],
      title,
      summary: '',
      sessionDate,
      references: [...references],
      intro: toMarkdown(intro),
      parts: studyParts,
      conclusion: toMarkdown(conclusion),
    },
    report: { questions: questions.length, answered: questions.filter((q) => q.answer).length, parts: studyParts.length },
  };
}

export async function importDocx(bytes: Uint8Array, section: Section): Promise<ImportResult> {
  const { value } = await mammoth.convertToHtml({ buffer: Buffer.from(bytes) }, { convertImage: mammoth.images.imgElement(async () => ({ src: '' })) });
  return parseStudyHtml(value.replace(/<img[^>]*>/g, ''), section);
}
