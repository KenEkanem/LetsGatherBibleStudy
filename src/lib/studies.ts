import { db, now, transaction } from './db.ts';
import { bookOrder, getBook } from './bible.ts';
import { formatReference, parseReference, rangeKeys, type ScriptureRef } from './scripture.ts';
import { isValidDate, searchText, slugify } from './text.ts';

export type Section = 'gathering' | 'devotion';
export type Status = 'draft' | 'published';

export const SECTIONS: Record<Section, { name: string; path: string }> = {
  gathering: { name: 'Let’s Gather', path: '/lets-gather' },
  devotion: { name: 'Personal Devotion', path: '/devotion' },
};

export interface Question {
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

const LIMITS = { title: 200, summary: 600, scripture: 300, question: 2000, text: 200_000 };

export function emptyPart(): Part {
  return { title: '', scripture: '', intro: '', questions: [{ question: '', answer: '' }], context: '' };
}

/** Checks a study for saving as a draft, or for publishing when `forPublish` is set. */
export function validateStudy(input: StudyInput, forPublish: boolean): { refs: ScriptureRef[]; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const refs: ScriptureRef[] = [];

  if (!Object.hasOwn(SECTIONS, input.section)) errors.section = 'Choose a section.';
  if (!input.title.trim()) errors.title = 'Give the study a title.';
  else if (input.title.length > LIMITS.title) errors.title = `Keep the title under ${LIMITS.title} characters.`;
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
      if (forPublish && !q.question.trim()) errors[`parts.${p}.questions.${i}.question`] = 'Write the question or remove it.';
    });
  });

  if (forPublish && !input.parts.some((p) => p.questions.some((q) => q.question.trim()))) {
    errors.parts = 'Add at least one question before publishing.';
  }

  return { refs, errors };
}

function uniqueSlug(title: string, excludeId?: number): string {
  const base = slugify(title);
  const taken = new Set(
    (db().prepare('SELECT slug FROM studies WHERE (slug = ? OR slug LIKE ?) AND id IS NOT ?').all(base, `${base}-%`, excludeId ?? null) as { slug: string }[]).map((r) => r.slug),
  );
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
  return slug;
}

function cleanParts(parts: Part[]): Part[] {
  return parts
    .map((part) => ({
      title: part.title.trim(),
      scripture: part.scripture.trim(),
      intro: part.intro.trim(),
      context: part.context.trim(),
      questions: part.questions
        .map((q) => ({ question: q.question.trim(), answer: q.answer.trim() }))
        .filter((q) => q.question || q.answer),
    }))
    .filter((part) => part.title || part.scripture || part.intro || part.context || part.questions.length);
}

function saveRefs(studyId: number, refs: ScriptureRef[]): void {
  db().prepare('DELETE FROM study_refs WHERE study_id = ?').run(studyId);
  const insert = db().prepare(
    `INSERT INTO study_refs (study_id, position, book, start_chapter, start_verse, end_chapter, end_verse, start_key, end_key)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  refs.forEach((ref, i) => {
    const keys = rangeKeys(ref);
    insert.run(studyId, i, ref.book, ref.startChapter, ref.startVerse, ref.endChapter, ref.endVerse, keys.start, keys.end);
  });
}

export function createStudy(input: StudyInput): { id?: number; errors: FieldErrors } {
  const { refs, errors } = validateStudy(input, false);
  if (Object.keys(errors).length) return { errors };
  const parts = cleanParts(input.parts);
  const id = transaction(() => {
    const time = now();
    const result = db()
      .prepare(
        `INSERT INTO studies (section, slug, title, summary, session_date, intro, parts, conclusion, search_text, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(input.section, uniqueSlug(input.title), input.title.trim(), input.summary.trim(), input.sessionDate, input.intro.trim(), JSON.stringify(parts), input.conclusion.trim(), searchText({ ...input, parts }), time, time);
    const studyId = Number(result.lastInsertRowid);
    saveRefs(studyId, refs);
    return studyId;
  });
  return { id, errors: {} };
}

/**
 * Saves the study and sets its status in one step. Nothing is saved unless the content meets the rules
 * for the status it ends up with, so a published study never goes live half finished and a failed
 * save never changes whether the study is public.
 */
export function saveStudy(id: number, input: StudyInput, status: Status): { errors: FieldErrors } {
  const existing = getStudy(id);
  if (!existing) return { errors: { study: 'This study no longer exists.' } };
  const { refs, errors } = validateStudy(input, status === 'published');
  if (Object.keys(errors).length) return { errors };
  const parts = cleanParts(input.parts);
  transaction(() => {
    // Once a study has been published its address stays the same, so shared links keep working.
    const slug = !existing.publishedAt && existing.title !== input.title.trim() ? uniqueSlug(input.title, id) : existing.slug;
    const time = now();
    db()
      .prepare(
        `UPDATE studies SET section = ?, slug = ?, title = ?, summary = ?, session_date = ?, intro = ?, parts = ?, conclusion = ?,
         search_text = ?, status = ?, published_at = CASE WHEN ? = 'published' THEN COALESCE(published_at, ?) ELSE published_at END, updated_at = ?
         WHERE id = ?`,
      )
      .run(input.section, slug, input.title.trim(), input.summary.trim(), input.sessionDate, input.intro.trim(), JSON.stringify(parts), input.conclusion.trim(), searchText({ ...input, parts }), status, status, time, time, id);
    saveRefs(id, refs);
  });
  return { errors: {} };
}

/** Saves changes and keeps the current status. */
export function updateStudy(id: number, input: StudyInput): { errors: FieldErrors } {
  const existing = getStudy(id);
  if (!existing) return { errors: { study: 'This study no longer exists.' } };
  return saveStudy(id, input, existing.status);
}

/** Publishes the study as it is currently saved. */
export function publishStudy(id: number): { errors: FieldErrors } {
  const study = getStudy(id);
  if (!study) return { errors: { study: 'This study no longer exists.' } };
  return saveStudy(id, { ...study, references: study.references.map(formatReference) }, 'published');
}

export function unpublishStudy(id: number): void {
  db().prepare(`UPDATE studies SET status = 'draft', updated_at = ? WHERE id = ?`).run(now(), id);
}

/** Removes the study and returns the stored file names of its documents so the caller can delete the files. */
export function deleteStudy(id: number): string[] {
  return transaction(() => {
    const files = (db().prepare('SELECT stored_name FROM documents WHERE study_id = ?').all(id) as { stored_name: string }[]).map((r) => r.stored_name);
    db().prepare('DELETE FROM studies WHERE id = ?').run(id);
    return files;
  });
}

interface StudyRow {
  id: number;
  section: Section;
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

function hydrate(rows: StudyRow[]): Study[] {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const refRows = db()
    .prepare(`SELECT * FROM study_refs WHERE study_id IN (${ids.map(() => '?').join(',')}) ORDER BY position`)
    .all(...ids) as unknown as RefRow[];
  return rows.map((row) => ({
    id: row.id,
    section: row.section,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    sessionDate: row.session_date,
    intro: row.intro,
    parts: JSON.parse(row.parts) as Part[],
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

const all = (sql: string, ...params: (string | number | null)[]) => hydrate(db().prepare(sql).all(...params) as unknown as StudyRow[]);

export function getStudy(id: number): Study | undefined {
  return all('SELECT * FROM studies WHERE id = ?', id)[0];
}

/** A published study by its address. Pages redirect when the section or book in the link is out of date. */
export function getPublishedStudy(slug: string): Study | undefined {
  return all(`SELECT * FROM studies WHERE slug = ? AND status = 'published'`, slug)[0];
}

export function listStudies(filter: { section?: Section; status?: Status } = {}): Study[] {
  return all(
    `SELECT * FROM studies WHERE (?1 IS NULL OR section = ?1) AND (?2 IS NULL OR status = ?2) ORDER BY updated_at DESC`,
    filter.section ?? null,
    filter.status ?? null,
  );
}

/** Published Let's Gather studies, newest session first. */
export function listGatherings(): Study[] {
  return all(`SELECT * FROM studies WHERE section = 'gathering' AND status = 'published' ORDER BY COALESCE(session_date, published_at) DESC, id DESC`);
}

export function latestStudies(limit: number): Study[] {
  return all(`SELECT * FROM studies WHERE status = 'published' ORDER BY published_at DESC, id DESC LIMIT ?`, limit);
}

/** The book a devotion study is filed under: the book of its first Scripture reference. */
export const studyBook = (study: Study) => study.references[0]?.book;

/** Published devotion studies grouped by Bible book in canonical order, each book's studies in passage order. */
export function devotionsByBook(): { book: string; studies: Study[] }[] {
  const studies = all(`SELECT * FROM studies WHERE section = 'devotion' AND status = 'published'`);
  const groups = new Map<string, Study[]>();
  for (const study of studies) {
    const book = studyBook(study);
    if (book) groups.set(book, [...(groups.get(book) ?? []), study]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => bookOrder(a) - bookOrder(b))
    .map(([book, list]) => ({ book, studies: list.sort((a, b) => rangeKeys(a.references[0]).start - rangeKeys(b.references[0]).start) }));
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

export function searchByReference(query: ScriptureRef): Study[] {
  const { start, end } = rangeKeys(query);
  return all(
    `SELECT s.* FROM studies s
     JOIN (SELECT study_id, MIN(end_key - start_key) AS span FROM study_refs
           WHERE book = ? AND start_key <= ? AND end_key >= ? GROUP BY study_id) m ON m.study_id = s.id
     WHERE s.status = 'published'
     ORDER BY m.span ASC, s.published_at DESC`,
    query.book,
    end,
    start,
  );
}

/** Finds published studies containing every word of the query. */
export function searchByText(query: string): Study[] {
  const words = query.toLowerCase().split(/\s+/).filter((w) => w.length > 1).slice(0, 8);
  if (!words.length) return [];
  const candidates = all(
    `SELECT * FROM studies WHERE status = 'published' AND ${words.map(() => `search_text LIKE ? ESCAPE '\\'`).join(' AND ')}`,
    ...words.map((w) => `%${w.replace(/[\\%_]/g, '\\$&')}%`),
  );
  const inTitle = (s: Study) => words.filter((w) => s.title.toLowerCase().includes(w)).length;
  return candidates.sort((a, b) => inTitle(b) - inTitle(a));
}
