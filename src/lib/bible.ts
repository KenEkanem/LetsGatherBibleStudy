export type Testament = 'old' | 'new';

export interface Book {
  id: string;
  name: string;
  chapters: number;
  testament: Testament;
  aliases: string[];
}

const OLD: [string, string, number, string[]][] = [
  ['genesis', 'Genesis', 50, ['gen', 'ge', 'gn']],
  ['exodus', 'Exodus', 40, ['exod', 'exo', 'ex']],
  ['leviticus', 'Leviticus', 27, ['lev', 'le', 'lv']],
  ['numbers', 'Numbers', 36, ['num', 'nu', 'nm', 'nb']],
  ['deuteronomy', 'Deuteronomy', 34, ['deut', 'deu', 'dt']],
  ['joshua', 'Joshua', 24, ['josh', 'jos', 'jsh']],
  ['judges', 'Judges', 21, ['judg', 'jdg', 'jg', 'jdgs']],
  ['ruth', 'Ruth', 4, ['rth', 'ru']],
  ['1-samuel', '1 Samuel', 31, ['1sam', '1sa', '1sm']],
  ['2-samuel', '2 Samuel', 24, ['2sam', '2sa', '2sm']],
  ['1-kings', '1 Kings', 22, ['1kgs', '1ki', '1kg', '1kin']],
  ['2-kings', '2 Kings', 25, ['2kgs', '2ki', '2kg', '2kin']],
  ['1-chronicles', '1 Chronicles', 29, ['1chron', '1chr', '1ch']],
  ['2-chronicles', '2 Chronicles', 36, ['2chron', '2chr', '2ch']],
  ['ezra', 'Ezra', 10, ['ezr']],
  ['nehemiah', 'Nehemiah', 13, ['neh', 'ne']],
  ['esther', 'Esther', 10, ['esth', 'est', 'es']],
  ['job', 'Job', 42, ['jb']],
  ['psalms', 'Psalms', 150, ['psalm', 'ps', 'psa', 'pss', 'psm']],
  ['proverbs', 'Proverbs', 31, ['prov', 'pro', 'prv', 'pr']],
  ['ecclesiastes', 'Ecclesiastes', 12, ['eccles', 'eccl', 'ecc', 'ec', 'qoheleth']],
  ['song-of-solomon', 'Song of Solomon', 8, ['songofsongs', 'song', 'sos', 'canticles', 'so']],
  ['isaiah', 'Isaiah', 66, ['isa', 'is']],
  ['jeremiah', 'Jeremiah', 52, ['jer', 'je', 'jr']],
  ['lamentations', 'Lamentations', 5, ['lam', 'la']],
  ['ezekiel', 'Ezekiel', 48, ['ezek', 'eze', 'ezk']],
  ['daniel', 'Daniel', 12, ['dan', 'da', 'dn']],
  ['hosea', 'Hosea', 14, ['hos', 'ho']],
  ['joel', 'Joel', 3, ['jl']],
  ['amos', 'Amos', 9, ['am']],
  ['obadiah', 'Obadiah', 1, ['obad', 'ob']],
  ['jonah', 'Jonah', 4, ['jon', 'jnh']],
  ['micah', 'Micah', 7, ['mic', 'mc']],
  ['nahum', 'Nahum', 3, ['nah', 'na']],
  ['habakkuk', 'Habakkuk', 3, ['hab', 'hb']],
  ['zephaniah', 'Zephaniah', 3, ['zeph', 'zep', 'zp']],
  ['haggai', 'Haggai', 2, ['hag', 'hg']],
  ['zechariah', 'Zechariah', 14, ['zech', 'zec', 'zc']],
  ['malachi', 'Malachi', 4, ['mal', 'ml']],
];

const NEW: [string, string, number, string[]][] = [
  ['matthew', 'Matthew', 28, ['matt', 'mat', 'mt']],
  ['mark', 'Mark', 16, ['mrk', 'mar', 'mk', 'mr']],
  ['luke', 'Luke', 24, ['luk', 'lk']],
  ['john', 'John', 21, ['joh', 'jhn', 'jn']],
  ['acts', 'Acts', 28, ['act', 'ac']],
  ['romans', 'Romans', 16, ['rom', 'ro', 'rm']],
  ['1-corinthians', '1 Corinthians', 16, ['1cor', '1co']],
  ['2-corinthians', '2 Corinthians', 13, ['2cor', '2co']],
  ['galatians', 'Galatians', 6, ['gal', 'ga']],
  ['ephesians', 'Ephesians', 6, ['eph', 'ephes']],
  ['philippians', 'Philippians', 4, ['phil', 'php', 'pp']],
  ['colossians', 'Colossians', 4, ['col', 'co']],
  ['1-thessalonians', '1 Thessalonians', 5, ['1thess', '1thes', '1th']],
  ['2-thessalonians', '2 Thessalonians', 3, ['2thess', '2thes', '2th']],
  ['1-timothy', '1 Timothy', 6, ['1tim', '1ti']],
  ['2-timothy', '2 Timothy', 4, ['2tim', '2ti']],
  ['titus', 'Titus', 3, ['tit', 'ti']],
  ['philemon', 'Philemon', 1, ['philem', 'phm', 'pm']],
  ['hebrews', 'Hebrews', 13, ['heb']],
  ['james', 'James', 5, ['jas', 'jm']],
  ['1-peter', '1 Peter', 5, ['1pet', '1pe', '1pt']],
  ['2-peter', '2 Peter', 3, ['2pet', '2pe', '2pt']],
  ['1-john', '1 John', 5, ['1jn', '1jhn', '1jo']],
  ['2-john', '2 John', 1, ['2jn', '2jhn', '2jo']],
  ['3-john', '3 John', 1, ['3jn', '3jhn', '3jo']],
  ['jude', 'Jude', 1, ['jud', 'jd']],
  ['revelation', 'Revelation', 22, ['rev', 're', 'revelations', 'apocalypse']],
];

const toBook = (testament: Testament) => ([id, name, chapters, aliases]: [string, string, number, string[]]): Book => ({
  id,
  name,
  chapters,
  testament,
  aliases,
});

export const BOOKS: readonly Book[] = [...OLD.map(toBook('old')), ...NEW.map(toBook('new'))];

const BY_ID = new Map(BOOKS.map((book) => [book.id, book]));

/** Lowercases, turns ordinal prefixes into digits and drops spaces and periods: "First John" -> "1john". */
export function normalizeBookName(input: string): string {
  return input
    .toLowerCase()
    .replace(/\./g, ' ')
    .trim()
    .replace(/^(iii|3rd|third)\s+/, '3')
    .replace(/^(ii|2nd|second)\s+/, '2')
    .replace(/^(i|1st|first)\s+/, '1')
    .replace(/\s+/g, '');
}

const BY_NAME = new Map<string, Book>();
for (const book of BOOKS) {
  for (const key of [book.id, book.name, ...book.aliases]) BY_NAME.set(normalizeBookName(key.replace(/-/g, ' ')), book);
}

export function findBook(name: string): Book | undefined {
  return BY_NAME.get(normalizeBookName(name));
}

export function getBook(id: string): Book | undefined {
  return BY_ID.get(id);
}

export function bookOrder(id: string): number {
  return BOOKS.findIndex((book) => book.id === id);
}

/** The traditional groups of the books of the Bible, each running from its first to its last book. */
export const BOOK_GROUPS: { name: string; testament: Testament; first: string; last: string }[] = [
  { name: 'The Law', testament: 'old', first: 'genesis', last: 'deuteronomy' },
  { name: 'History', testament: 'old', first: 'joshua', last: 'esther' },
  { name: 'Poetry and Wisdom', testament: 'old', first: 'job', last: 'song-of-solomon' },
  { name: 'Prophets', testament: 'old', first: 'isaiah', last: 'malachi' },
  { name: 'Gospels and Acts', testament: 'new', first: 'matthew', last: 'acts' },
  { name: 'Letters', testament: 'new', first: 'romans', last: 'jude' },
  { name: 'Prophecy', testament: 'new', first: 'revelation', last: 'revelation' },
];

/** The books of each group, in Bible order. */
export function booksByGroup(): { name: string; testament: Testament; books: Book[] }[] {
  return BOOK_GROUPS.map((group) => ({
    ...group,
    books: BOOKS.slice(BOOKS.findIndex((b) => b.id === group.first), BOOKS.findIndex((b) => b.id === group.last) + 1),
  }));
}
