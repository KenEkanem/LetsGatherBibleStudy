import { findBook, getBook, type Book } from './bible.ts';

/** Psalm 119 has 176 verses, the most of any chapter. */
export const MAX_VERSE = 176;

export interface ScriptureRef {
  book: string;
  startChapter: number;
  startVerse: number | null;
  endChapter: number;
  endVerse: number | null;
}

/** Why a reference failed: no input, no recognisable book, an unreadable format, or numbers outside the book. */
export type ParseFailure = 'empty' | 'book' | 'format' | 'range';

export type ParseResult = { ok: true; ref: ScriptureRef } | { ok: false; reason: ParseFailure; error: string };

const fail = (reason: ParseFailure, error: string): ParseResult => ({ ok: false, reason, error });

const BOOK_AND_REST = /^((?:[1-3]|i{1,3}|first|second|third|1st|2nd|3rd)?\s*[a-z][a-z\s.]*?)\s*(\d[\d\s:.\-]*)?$/;
const NUMBERS = /^(\d+)(?:[:.](\d+))?(?:-(\d+)(?:[:.](\d+))?)?$/;

/**
 * Parses references such as "Genesis", "Gen 3", "Genesis 3:1", "Genesis 3:1-15",
 * "Genesis 3:20-4:7", "Genesis 3-4" and "Jude 5" (verse 5 of a single-chapter book).
 */
export function parseReference(input: string): ParseResult {
  const text = input.trim().toLowerCase().replace(/[‐-―]/g, '-').replace(/\s+/g, ' ');
  if (!text) return fail('empty', 'Enter a Scripture reference, for example Genesis 3:1-15.');

  const match = BOOK_AND_REST.exec(text);
  if (!match) return fail('book', `"${input.trim()}" is not a Scripture reference. Try a format like Matthew 5:1-12.`);

  const book = findBook(match[1]);
  if (!book) return fail('book', `"${match[1].trim()}" is not a book of the Bible we recognise.`);

  const rest = match[2]?.replace(/\s+/g, '');
  if (!rest) return { ok: true, ref: { book: book.id, startChapter: 1, startVerse: null, endChapter: book.chapters, endVerse: null } };

  const numbers = NUMBERS.exec(rest);
  if (!numbers) return fail('format', `"${input.trim()}" is not a format we recognise. Try a format like ${book.name} 3:1-15.`);

  const [a, b, c, d] = numbers.slice(1).map((n) => (n === undefined ? null : Number(n)));
  let ref: ScriptureRef;

  if (book.chapters === 1 && a === 1 && b === null && c === null && d === null) {
    // "Jude 1" means the whole of Jude, since it has a single chapter.
    ref = { book: book.id, startChapter: 1, startVerse: null, endChapter: 1, endVerse: null };
  } else if (book.chapters === 1 && b === null && d === null) {
    ref = { book: book.id, startChapter: 1, startVerse: a, endChapter: 1, endVerse: c ?? a };
  } else if (b === null) {
    ref = { book: book.id, startChapter: a!, startVerse: null, endChapter: c ?? a!, endVerse: d };
  } else if (d === null) {
    ref = { book: book.id, startChapter: a!, startVerse: b, endChapter: a!, endVerse: c ?? b };
  } else {
    ref = { book: book.id, startChapter: a!, startVerse: b, endChapter: c!, endVerse: d };
  }

  const error = validateReference(ref);
  return error ? fail('range', error) : { ok: true, ref };
}

/** Returns a message describing what is wrong with the reference, or null if it is valid. */
export function validateReference(ref: ScriptureRef): string | null {
  const book = getBook(ref.book);
  if (!book) return 'Choose a book of the Bible.';
  for (const chapter of [ref.startChapter, ref.endChapter]) {
    if (!Number.isInteger(chapter) || chapter < 1 || chapter > book.chapters) {
      return book.chapters === 1
        ? `${book.name} has only one chapter.`
        : `${book.name} has ${book.chapters} chapters, so chapter ${chapter} does not exist.`;
    }
  }
  for (const verse of [ref.startVerse, ref.endVerse]) {
    if (verse !== null && (!Number.isInteger(verse) || verse < 1 || verse > MAX_VERSE)) {
      return `Verse ${verse} is not a valid verse number.`;
    }
  }
  if (rangeKeys(ref).start > rangeKeys(ref).end) return 'The reference ends before it starts.';
  return null;
}

/**
 * Turns a reference into two comparable integers (chapter * 1000 + verse).
 * A missing start verse means the start of the chapter, and a missing end verse means its end.
 */
export function rangeKeys(ref: ScriptureRef): { start: number; end: number } {
  return {
    start: ref.startChapter * 1000 + (ref.startVerse ?? 0),
    end: ref.endChapter * 1000 + (ref.endVerse ?? 999),
  };
}

export function overlaps(a: ScriptureRef, b: ScriptureRef): boolean {
  if (a.book !== b.book) return false;
  const ka = rangeKeys(a);
  const kb = rangeKeys(b);
  return ka.start <= kb.end && ka.end >= kb.start;
}

function bookLabel(book: Book, singleChapter: boolean): string {
  return book.id === 'psalms' && singleChapter ? 'Psalm' : book.name;
}

export function formatReference(ref: ScriptureRef): string {
  const book = getBook(ref.book);
  if (!book) return '';
  const { startChapter: sc, startVerse: sv, endChapter: ec, endVerse: ev } = ref;
  const wholeBook = sc === 1 && sv === null && ec === book.chapters && ev === null;
  if (wholeBook) return book.name;

  const label = bookLabel(book, sc === ec);
  if (book.chapters === 1 && sv !== null) return `${label} ${sv === ev ? sv : `${sv}-${ev}`}`;
  if (sv === null && ev === null) return `${label} ${sc === ec ? sc : `${sc}-${ec}`}`;

  const start = sv === null ? `${sc}` : `${sc}:${sv}`;
  if (sc === ec && sv !== null) return `${label} ${start}${ev === sv ? '' : `-${ev}`}`;
  return `${label} ${start}-${ec}${ev === null ? '' : `:${ev}`}`;
}

/**
 * Reads the verse numbers in a free-text label such as "Verses 1–2", "Verse 5" or
 * "Verses 11–12 and verse 28", as [first, last] pairs. A chapter written before a colon is ignored.
 */
export function versesInLabel(label: string): [number, number][] {
  const text = label.replace(/\d+\s*:\s*(?=\d)/g, '');
  return [...text.matchAll(/(\d+)(?:\s*[-‐-―]\s*(\d+))?/g)]
    .map((m): [number, number] => [Number(m[1]), Number(m[2] ?? m[1])])
    .filter(([a, b]) => a >= 1 && b >= a && b <= MAX_VERSE);
}
