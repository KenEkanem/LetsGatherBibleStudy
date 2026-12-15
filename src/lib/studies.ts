import { now, query, queryOne, transaction, type Param } from './db.ts';
import { bookOrder, getBook } from './bible.ts';
import { formatReference, parseReference, rangeKeys, versesInLabel, type ScriptureRef } from './scripture.ts';
import { isValidDate, searchText, slugify } from './text.ts';
import { notifySearchEngines } from './seo.ts';

export type Section = 'gathering' | 'devotion';
export type Status = 'draft' | 'published';

export const SECTIONS: Record<Section, { name: string; path: string }> = {
  gathering: { name: 'Let’s Gather', path: '/lets-gather' },
  devotion: { name: 'Devotionals', path: '/devotionals' },
};

export interface Question {
  /** The verses this question explains, e.g. "Verses 11–12". Devotionals are led by these. */
  verses: string;
  question: string;
  answer: string;
}

export interface Part {
  title: string;
  scripture: string;
  intro: string;
  questions: Question[];
  context: string;
}

export interface StudyInput {
  section: Section;
  /** Let’s Gather studies are listed under a short topic, e.g. "Anxiety". */
  topic: string;
  /** Broad categories shared by many studies, e.g. Faith, Prayer or Salvation. */
  categories: string[];
  title: string;
  summary: string;
  sessionDate: string | null;
  references: string[];
  intro: string;
  parts: Part[];
  conclusion: string;
}

export interface Study extends Omit<StudyInput, 'references'> {
  id: number;
  slug: string;
  status: Status;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  references: ScriptureRef[];
}

export type FieldErrors = Record<string, string>;

const LIMITS = { categories: 8, category: 40, title: 200, topic: 80, verses: 100, summary: 600, scripture: 300, question: 2000, text: 200_000 };

export function emptyPart(): Part {
  return { title: '', scripture: '', intro: '', questions: [{ verses: '', question: '', answer: '' }], context: '' };
}

/** Checks a study for saving as a draft, or for publishing when `forPublish` is set. */
export function validateStudy(input: StudyInput, forPublish: boolean): { refs: ScriptureRef[]; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const refs: ScriptureRef[] = [];

  if (!Object.hasOwn(SECTIONS, input.section)) errors.section = 'Choose a section.';
  if (!input.title.trim()) errors.title = 'Give the study a title.';
  else if (input.title.length > LIMITS.title) errors.title = `Keep the title under ${LIMITS.title} characters.`;
  if (input.topic.length > LIMITS.topic) errors.topic = `Keep the topic under ${LIMITS.topic} characters.`;
  const categories = cleanCategories(input.categories);
  if (categories.some((c) => c.length > LIMITS.category)) errors.categories = `Keep each category under ${LIMITS.category} characters.`;
  else if (categories.length > LIMITS.categories) errors.categories = `Choose up to ${LIMITS.categories} categories.`;
  if (input.summary.length > LIMITS.summary) errors.summary = `Keep the summary under ${LIMITS.summary} characters.`;
  if (input.sessionDate && !isValidDate(input.sessionDate)) errors.sessionDate = 'Enter a real date, for example 11/02/2026.';

  input.references.forEach((line, i) => {
    const result = parseReference(line);
    if (result.ok) refs.push(result.ref);
    else errors[`references.${i}`] = result.error;
  });
  if (forPublish && input.section === 'devotion' && refs.length === 0 && !Object.keys(errors).some((k) => k.startsWith('references'))) {
    errors.references = 'Add the Bible passage this study covers, for example Genesis 1. It decides which book the study is listed under.';
  }

  const long = [input.intro, input.conclusion, ...input.parts.flatMap((p) => [p.intro, p.context, ...p.questions.map((q) => q.answer)])];
  if (long.some((text) => text.length > LIMITS.text)) errors.body = 'One of the text sections is too long.';

  input.parts.forEach((part, p) => {
    if (part.title.length > LIMITS.title) errors[`parts.${p}.title`] = `Keep the part title under ${LIMITS.title} characters.`;
    if (part.scripture.length > LIMITS.scripture) errors[`parts.${p}.scripture`] = 'This is too long.';
    part.questions.forEach((q, i) => {
      if (q.question.length > LIMITS.question) errors[`parts.${p}.questions.${i}.question`] = 'This question is too long.';
      if (q.verses.length > LIMITS.verses) errors[`parts.${p}.questions.${i}.verses`] = 'Keep the key verses short, for example Verses 11–12.';
      if (forPublish && !q.question.trim()) errors[`parts.${p}.questions.${i}.question`] = 'Write the question or remove it.';
    });
  });

  if (forPublish && !input.parts.some((p) => p.questions.some((q) => q.question.trim()))) {
    errors.parts = 'Add at least one question before publishing.';
  }

  return { refs, errors };
}

async function uniqueSlug(title: string, excludeId?: number): Promise<string> {
  const base = slugify(title);
  const rows = await query<{ slug: string }>('SELECT slug FROM studies WHERE (slug = $1 OR slug LIKE $2) AND id IS DISTINCT FROM $3::int', [
    base,
    `${base}-%`,
    excludeId ?? null,
  ]);
  const taken = new Set(rows.map((r) => r.slug));
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
  return slug;
}

/** Trims category names and drops empty ones and repeats, whatever their capitals. */
export function cleanCategories(names: string[]): string[] {
  const seen = new Set<string>();
  return names
    .map((name) => name.trim().replace(/\s+/g, ' '))
    .filter((name) => {
      const key = name.toLocaleLowerCase('en-GB');
      if (!name || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

/** Let’s Gather studies without a topic are listed under their title. Devotionals are listed by book instead. */
const topicFor = (input: StudyInput) => (input.section === 'gathering' ? input.topic.trim() || input.title.trim() : '');

function cleanParts(parts: Part[]): Part[] {
  return parts
    .map((part) => ({
      title: part.title.trim(),
      scripture: part.scripture.trim(),
      intro: part.intro.trim(),
      context: part.context.trim(),
      questions: part.questions
        .map((q) => ({ verses: q.verses.trim(), question: q.question.trim(), answer: q.answer.trim() }))
        .filter((q) => q.verses || q.question || q.answer),
    }))
    .filter((part) => part.title || part.scripture || part.intro || part.context || part.questions.length);
}

async function saveRefs(studyId: number, refs: ScriptureRef[]): Promise<void> {
  await query('DELETE FROM study_refs WHERE study_id = $1', [studyId]);
  for (const [i, ref] of refs.entries()) {
    const keys = rangeKeys(ref);
    await query(
      `INSERT INTO study_refs (study_id, position, book, start_chapter, start_verse, end_chapter, end_verse, start_key, end_key)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [studyId, i, ref.book, ref.startChapter, ref.startVerse, ref.endChapter, ref.endVerse, keys.start, keys.end],
    );
  }
}

export async function createStudy(input: StudyInput): Promise<{ id?: number; errors: FieldErrors }> {
  const { refs, errors } = validateStudy(input, false);
  if (Object.keys(errors).length) return { errors };
  const parts = cleanParts(input.parts);
  const id = await transaction(async () => {
    const time = now();
    const row = await queryOne<{ id: number }>(
      `INSERT INTO studies (section, topic, categories, slug, title, summary, session_date, intro, parts, conclusion, search_text, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING id`,
      [
        input.section,
        topicFor(input),
        JSON.stringify(cleanCategories(input.categories)),
        await uniqueSlug(input.title),
        input.title.trim(),
        input.summary.trim(),
        input.sessionDate,
        input.intro.trim(),
        JSON.stringify(parts),
        input.conclusion.trim(),
        searchText({ ...input, parts }),
        time,
        time,
      ],
    );
    await saveRefs(row!.id, refs);
    return row!.id;
  });
  return { id, errors: {} };
}

/**
 * Saves the study and sets its status in one step. Nothing is saved unless the content meets the rules
 * for the status it ends up with, so a published study never goes live half finished and a failed
 * save never changes whether the study is public.
 */
export async function saveStudy(id: number, input: StudyInput, status: Status): Promise<{ errors: FieldErrors }> {
  const existing = await getStudy(id);
  if (!existing) return { errors: { study: 'This study no longer exists.' } };
  const { refs, errors } = validateStudy(input, status === 'published');
  if (Object.keys(errors).length) return { errors };
  const parts = cleanParts(input.parts);
  await transaction(async () => {
    // Once a study has been published its address stays the same, so shared links keep working.
    const slug = !existing.publishedAt && existing.title !== input.title.trim() ? await uniqueSlug(input.title, id) : existing.slug;
    const time = now();
    await query(
      `UPDATE studies SET section = $1, topic = $2, categories = $3, slug = $4, title = $5, summary = $6, session_date = $7, intro = $8, parts = $9,
       conclusion = $10, search_text = $11, status = $12,
       published_at = CASE WHEN $12 = 'published' THEN COALESCE(published_at, $13) ELSE published_at END, updated_at = $13
       WHERE id = $14`,
      [
        input.section,
        topicFor(input),
        JSON.stringify(cleanCategories(input.categories)),
        slug,
        input.title.trim(),
        input.summary.trim(),
        input.sessionDate,
        input.intro.trim(),
        JSON.stringify(parts),
        input.conclusion.trim(),
        searchText({ ...input, parts }),
        status,
        time,
        id,
      ],
    );
    await saveRefs(id, refs);
  });
  if (status === 'published' || existing.status === 'published') announceChange(existing, await getStudy(id));
  return { errors: {} };
}

/**
 * Tells search engines about a public study that changed: its page (old and new address, if it
 * moved) and the pages that list studies.
 */
function announceChange(before: Study | undefined, after: Study | undefined): void {
  const pages = [before, after].filter((s): s is Study => !!s);
  notifySearchEngines(['/', ...pages.flatMap((s) => [studyPath(s), SECTIONS[s.section].path])]);
}

/** Saves changes and keeps the current status. */
export async function updateStudy(id: number, input: StudyInput): Promise<{ errors: FieldErrors }> {
  const existing = await getStudy(id);
  if (!existing) return { errors: { study: 'This study no longer exists.' } };
  return saveStudy(id, input, existing.status);
}

/** Publishes the study as it is currently saved. */
export async function publishStudy(id: number): Promise<{ errors: FieldErrors }> {
  const study = await getStudy(id);
  if (!study) return { errors: { study: 'This study no longer exists.' } };
  return saveStudy(id, { ...study, references: study.references.map(formatReference) }, 'published');
}

export async function unpublishStudy(id: number): Promise<void> {
  const study = await getStudy(id);
  await query(`UPDATE studies SET status = 'draft', updated_at = $1 WHERE id = $2`, [now(), id]);
  if (study?.status === 'published') announceChange(study, undefined);
}

/** Removes the study, with its references and documents. */
export async function deleteStudy(id: number): Promise<void> {
  const study = await getStudy(id);
  await query('DELETE FROM studies WHERE id = $1', [id]);
  if (study?.status === 'published') announceChange(study, undefined);
}

interface StudyRow {
  id: number;
  section: Section;
  topic: string;
  categories: string;
  slug: string;
  title: string;
  summary: string;
  session_date: string | null;
  intro: string;
  parts: string;
  conclusion: string;
  status: Status;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

interface RefRow {
  study_id: number;
  book: string;
  start_chapter: number;
  start_verse: number | null;
  end_chapter: number;
  end_verse: number | null;
}

async function hydrate(rows: StudyRow[]): Promise<Study[]> {
  if (!rows.length) return [];
  const refRows = await query<RefRow>('SELECT * FROM study_refs WHERE study_id = ANY($1::int[]) ORDER BY position', [rows.map((r) => r.id)]);
  return rows.map((row) => ({
    id: row.id,
    section: row.section,
    topic: row.topic,
    categories: JSON.parse(row.categories) as string[],
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    sessionDate: row.session_date,
    intro: row.intro,
    // Questions saved before key verses existed have no `verses` field.
    parts: (JSON.parse(row.parts) as Part[]).map((part) => ({ ...part, questions: part.questions.map((q) => ({ ...q, verses: q.verses ?? '' })) })),
    conclusion: row.conclusion,
    status: row.status,
    publishedAt: row.published_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    references: refRows
      .filter((r) => r.study_id === row.id)
      .map((r) => ({ book: r.book, startChapter: r.start_chapter, startVerse: r.start_verse, endChapter: r.end_chapter, endVerse: r.end_verse })),
  }));
}

const all = async (sql: string, ...params: Param[]) => hydrate(await query<StudyRow>(sql, params));

export async function getStudy(id: number): Promise<Study | undefined> {
  return (await all('SELECT * FROM studies WHERE id = $1', id))[0];
}

/** A published study by its address. Pages redirect when the section or book in the link is out of date. */
export async function getPublishedStudy(slug: string): Promise<Study | undefined> {
  return (await all(`SELECT * FROM studies WHERE slug = $1 AND status = 'published'`, slug))[0];
}

export async function listStudies(filter: { section?: Section; status?: Status } = {}): Promise<Study[]> {
  return all(
    `SELECT * FROM studies WHERE ($1::text IS NULL OR section = $1) AND ($2::text IS NULL OR status = $2) ORDER BY updated_at DESC, id DESC`,
    filter.section ?? null,
    filter.status ?? null,
  );
}

/** Published Let's Gather studies, newest session first. */
export async function listGatherings(): Promise<Study[]> {
  return all(`SELECT * FROM studies WHERE section = 'gathering' AND status = 'published' ORDER BY COALESCE(session_date, published_at) DESC, id DESC`);
}

/** Published Let’s Gather studies grouped by topic, A to Z, each topic's studies newest first. */
export async function gatheringsByTopic(): Promise<{ topic: string; studies: Study[] }[]> {
  const groups = new Map<string, { topic: string; studies: Study[] }>();
  for (const study of await listGatherings()) {
    const key = study.topic.toLocaleLowerCase('en-GB');
    const group = groups.get(key) ?? { topic: study.topic, studies: [] };
    // When the same topic was typed with different capitals, show the capitalised spelling.
    if (/^\p{Lu}/u.test(study.topic) && !/^\p{Lu}/u.test(group.topic)) group.topic = study.topic;
    group.studies.push(study);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => a.topic.localeCompare(b.topic, 'en-GB', { sensitivity: 'base' }));
}

/** URL-friendly form of a category name, e.g. "Identity in Christ" becomes "identity-in-christ". */
export const categorySlug = (name: string) => slugify(name);

/** Every category name in use, including on drafts, A to Z. Offered as choices in the study editor. */
export async function knownCategories(): Promise<string[]> {
  const names = (await all('SELECT * FROM studies')).flatMap((study) => study.categories);
  return cleanCategories(names).sort((a, b) => a.localeCompare(b, 'en-GB', { sensitivity: 'base' }));
}

/** Categories used by published studies, A to Z, with how many studies each has. */
export async function listCategories(): Promise<{ name: string; slug: string; count: number }[]> {
  const groups = new Map<string, { name: string; slug: string; count: number }>();
  for (const study of await all(`SELECT * FROM studies WHERE status = 'published'`)) {
    for (const name of study.categories) {
      const slug = categorySlug(name);
      const group = groups.get(slug) ?? { name, slug, count: 0 };
      group.count += 1;
      groups.set(slug, group);
    }
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, 'en-GB', { sensitivity: 'base' }));
}

/** Published studies in a category, Let’s Gather first, each section newest first. */
export async function studiesInCategory(slug: string): Promise<Study[]> {
  const studies = await all(`SELECT * FROM studies WHERE status = 'published' ORDER BY section DESC, COALESCE(session_date, published_at) DESC, id DESC`);
  return studies.filter((study) => study.categories.some((name) => categorySlug(name) === slug));
}

export async function latestStudies(limit: number): Promise<Study[]> {
  return all(`SELECT * FROM studies WHERE status = 'published' ORDER BY published_at DESC, id DESC LIMIT $1`, limit);
}

/** The book a devotion study is filed under: the book of its first Scripture reference. */
export const studyBook = (study: Study) => study.references[0]?.book;

/** Published devotion studies grouped by Bible book in canonical order, each book's studies in passage order. */
export async function devotionsByBook(): Promise<{ book: string; studies: Study[] }[]> {
  const studies = await all(`SELECT * FROM studies WHERE section = 'devotion' AND status = 'published'`);
  const groups = new Map<string, Study[]>();
  for (const study of studies) {
    const book = studyBook(study);
    if (book) groups.set(book, [...(groups.get(book) ?? []), study]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => bookOrder(a) - bookOrder(b))
    .map(([book, list]) => ({ book, studies: list.sort((a, b) => rangeKeys(a.references[0]).start - rangeKeys(b.references[0]).start) }));
}

/** "Chapter 1" or "Chapters 3–4" for a devotional, from its first reference. */
export function chapterLabel(study: Pick<Study, 'references'>): string {
  const ref = study.references[0];
  if (!ref) return '';
  return ref.startChapter === ref.endChapter ? `Chapter ${ref.startChapter}` : `Chapters ${ref.startChapter}–${ref.endChapter}`;
}

/** The key verses a study explains, in order, e.g. ["Verses 1–2", "Verses 11–12"]. */
export function keyVerses(study: Pick<Study, 'parts'>): string[] {
  return study.parts.flatMap((part) => part.questions.map((q) => q.verses)).filter(Boolean);
}

export function questionCount(study: Pick<Study, 'parts'>): number {
  return study.parts.reduce((sum, part) => sum + part.questions.length, 0);
}

export function studyPath(study: Pick<Study, 'section' | 'slug' | 'references'>): string {
  if (study.section === 'devotion') {
    const book = study.references[0] ? getBook(study.references[0].book) : undefined;
    if (book) return `${SECTIONS.devotion.path}/${book.id}/${study.slug}`;
  }
  return `${SECTIONS.gathering.path}/${study.slug}`;
}

/** The Devotionals page with a book already chosen in the book dropdown. */
export const bookPath = (bookId: string) => `${SECTIONS.devotion.path}?book=${bookId}`;

/** The page anchor of an answer, e.g. "p1-q3" for the third question of the first part. */
export const answerId = (part: number, question: number) => `p${part + 1}-q${question + 1}`;

/**
 * The answer in a devotional that explains the verses searched for, e.g. "Verses 26–28" for Genesis 1:27.
 * Only single-chapter searches with verses, on a study of that same chapter, can point to an answer.
 */
export function answerForVerses(study: Pick<Study, 'parts' | 'references'>, query: ScriptureRef): { id: string; verses: string } | null {
  const main = study.references[0];
  if (query.startVerse === null || query.startChapter !== query.endChapter || !main) return null;
  if (main.book !== query.book || main.startChapter !== query.startChapter || main.endChapter !== query.startChapter) return null;
  const first = query.startVerse;
  const last = query.endVerse ?? first;
  for (const [p, part] of study.parts.entries()) {
    for (const [q, question] of part.questions.entries()) {
      if (!question.answer || !question.verses) continue;
      if (versesInLabel(question.verses).some(([a, b]) => a <= last && b >= first)) return { id: answerId(p, q), verses: question.verses };
    }
  }
  return null;
}

export async function searchByReference(ref: ScriptureRef): Promise<Study[]> {
  const { start, end } = rangeKeys(ref);
  return all(
    `SELECT s.* FROM studies s
     JOIN (SELECT study_id, MIN(end_key - start_key) AS span FROM study_refs
           WHERE book = $1 AND start_key <= $2 AND end_key >= $3 GROUP BY study_id) m ON m.study_id = s.id
     WHERE s.status = 'published'
     ORDER BY m.span ASC, s.published_at DESC`,
    ref.book,
    end,
    start,
  );
}

/** Finds published studies containing every word of the query. */
export async function searchByText(text: string): Promise<Study[]> {
  const words = text.toLowerCase().split(/\s+/).filter((w) => w.length > 1).slice(0, 8);
  if (!words.length) return [];
  const candidates = await all(
    `SELECT * FROM studies WHERE status = 'published' AND ${words.map((_, i) => `search_text LIKE $${i + 1} ESCAPE '\\'`).join(' AND ')}`,
    ...words.map((w) => `%${w.replace(/[\\%_]/g, '\\$&')}%`),
  );
  const inTitle = (s: Study) => words.filter((w) => s.title.toLowerCase().includes(w)).length;
  return candidates.sort((a, b) => inTitle(b) - inTitle(a));
}
