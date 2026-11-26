import { describe, expect, it } from 'vitest';
import { BOOKS, findBook, normalizeBookName } from '../../src/lib/bible.ts';
import { formatReference, overlaps, parseReference, rangeKeys, versesInLabel, type ScriptureRef } from '../../src/lib/scripture.ts';

function parse(input: string): ScriptureRef {
  const result = parseReference(input);
  if (!result.ok) throw new Error(`Expected "${input}" to parse: ${result.error}`);
  return result.ref;
}

function parseError(input: string): string {
  const result = parseReference(input);
  if (result.ok) throw new Error(`Expected "${input}" to fail`);
  return result.error;
}

describe('book data', () => {
  it('has the 66 books with the standard chapter totals', () => {
    expect(BOOKS).toHaveLength(66);
    const total = (testament: string) =>
      BOOKS.filter((b) => b.testament === testament).reduce((sum, b) => sum + b.chapters, 0);
    expect(total('old')).toBe(929);
    expect(total('new')).toBe(260);
  });

  it('never maps one name or abbreviation to two books', () => {
    const seen = new Map<string, string>();
    for (const book of BOOKS) {
      for (const name of new Set([book.id.replace(/-/g, ' '), book.name, ...book.aliases].map(normalizeBookName))) {
        expect(seen.get(name), `${name} is used by ${seen.get(name)} and ${book.id}`).toBeUndefined();
        seen.set(name, book.id);
      }
    }
  });

  it.each([
    ['Gen', 'genesis'],
    ['gn', 'genesis'],
    ['Mt', 'matthew'],
    ['Matt.', 'matthew'],
    ['1 Cor', '1-corinthians'],
    ['1Co', '1-corinthians'],
    ['I Corinthians', '1-corinthians'],
    ['First John', '1-john'],
    ['III John', '3-john'],
    ['2nd Kings', '2-kings'],
    ['Song of Songs', 'song-of-solomon'],
    ['Psalm', 'psalms'],
    ['Isaiah', 'isaiah'],
    ['Philemon', 'philemon'],
    ['Phil', 'philippians'],
  ])('recognises %s', (name, id) => {
    expect(findBook(name)?.id).toBe(id);
  });
});

describe('parseReference', () => {
  it.each<[string, ScriptureRef]>([
    ['Genesis', { book: 'genesis', startChapter: 1, startVerse: null, endChapter: 50, endVerse: null }],
    ['Genesis 3', { book: 'genesis', startChapter: 3, startVerse: null, endChapter: 3, endVerse: null }],
    ['Genesis 3:1', { book: 'genesis', startChapter: 3, startVerse: 1, endChapter: 3, endVerse: 1 }],
    ['Genesis 3:1-15', { book: 'genesis', startChapter: 3, startVerse: 1, endChapter: 3, endVerse: 15 }],
    ['Jeremiah 33', { book: 'jeremiah', startChapter: 33, startVerse: null, endChapter: 33, endVerse: null }],
    ['Matthew 5:1-12', { book: 'matthew', startChapter: 5, startVerse: 1, endChapter: 5, endVerse: 12 }],
    ['Genesis 3:20-4:7', { book: 'genesis', startChapter: 3, startVerse: 20, endChapter: 4, endVerse: 7 }],
    ['Genesis 3-4', { book: 'genesis', startChapter: 3, startVerse: null, endChapter: 4, endVerse: null }],
    ['Jude 5', { book: 'jude', startChapter: 1, startVerse: 5, endChapter: 1, endVerse: 5 }],
    ['Jude 3-7', { book: 'jude', startChapter: 1, startVerse: 3, endChapter: 1, endVerse: 7 }],
    ['Jude 1:3', { book: 'jude', startChapter: 1, startVerse: 3, endChapter: 1, endVerse: 3 }],
    ['Jude 1', { book: 'jude', startChapter: 1, startVerse: null, endChapter: 1, endVerse: null }],
  ])('parses %s', (input, expected) => {
    expect(parse(input)).toEqual(expected);
  });

  it('accepts abbreviations, en dashes, periods and loose spacing', () => {
    const expected = parse('Matthew 5:1-12');
    for (const input of ['matt 5:1-12', 'Mt 5:1–12', 'Mt. 5.1 - 12', '  MATTHEW   5 : 1-12 ', 'Matthew5:1-12']) {
      expect(parse(input)).toEqual(expected);
    }
    expect(parse('1 John 4:8').book).toBe('1-john');
    expect(parse('1john 4:8').book).toBe('1-john');
    expect(parse('Song of Songs 2:4').book).toBe('song-of-solomon');
    expect(parse('Psalm 23').startChapter).toBe(23);
  });

  it.each([
    ['', /Enter a Scripture reference/],
    ['grace', /not a book of the Bible/],
    ['Hezekiah 3', /not a book of the Bible/],
    ['Genesis 51', /50 chapters/],
    ['Genesis 0', /chapter 0 does not exist/],
    ['Genesis 3:0', /not a valid verse/],
    ['Genesis 3:200', /not a valid verse/],
    ['Genesis 3:15-1', /ends before it starts/],
    ['Genesis 4-3', /ends before it starts/],
    ['Jude 2:1', /only one chapter/],
    ['Genesis 3:1-2-3', /not a format we recognise/],
    ['Genesis 3:1, 5', /not a/],
  ])('rejects %j', (input, message) => {
    expect(parseError(input)).toMatch(message);
  });
});

describe('matching', () => {
  it('builds keys covering whole chapters when verses are missing', () => {
    expect(rangeKeys(parse('Genesis 3'))).toEqual({ start: 3000, end: 3999 });
    expect(rangeKeys(parse('Genesis 3:1-15'))).toEqual({ start: 3001, end: 3015 });
  });

  it.each([
    ['Genesis 3', 'Genesis 3:1-15', true],
    ['Genesis 3:1', 'Genesis 3:1-15', true],
    ['Genesis 3:15', 'Genesis 3:1-15', true],
    ['Genesis 3:16', 'Genesis 3:1-15', false],
    ['Genesis 4', 'Genesis 3:20-4:7', true],
    ['Genesis 4:8', 'Genesis 3:20-4:7', false],
    ['Genesis', 'Genesis 50:26', true],
    ['Exodus 3', 'Genesis 3', false],
    ['Matthew 5:3', 'Matthew 5:1-12', true],
    ['Matthew 6', 'Matthew 5:1-12', false],
  ])('%s against a study on %s: %s', (query, study, expected) => {
    expect(overlaps(parse(query), parse(study))).toBe(expected);
  });
});

describe('formatReference', () => {
  it.each([
    'Genesis',
    'Genesis 3',
    'Genesis 3:1',
    'Genesis 3:1-15',
    'Genesis 3:20-4:7',
    'Genesis 3-4',
    'Jude 5',
    'Jude 3-7',
    '1 John 4:8',
    'Psalm 23',
    'Psalms',
  ])('round-trips %s', (text) => {
    expect(formatReference(parse(text))).toBe(text);
  });
});

describe('versesInLabel', () => {
  it('reads the verses in the labels written above devotional answers', () => {
    expect(versesInLabel('Verses 26–28')).toEqual([[26, 28]]);
    expect(versesInLabel('Verse 5')).toEqual([[5, 5]]);
    expect(versesInLabel('Verses 11–12 and verse 28')).toEqual([[11, 12], [28, 28]]);
    expect(versesInLabel('vv. 3-4, 7')).toEqual([[3, 4], [7, 7]]);
    expect(versesInLabel('Genesis 1:26-28')).toEqual([[26, 28]]);
  });

  it('ignores labels without verse numbers and ranges that run backwards', () => {
    expect(versesInLabel('Introduction')).toEqual([]);
    expect(versesInLabel('Verses 9–3')).toEqual([]);
  });
});
