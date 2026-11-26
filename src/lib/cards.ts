import { getBook } from './bible.ts';
import { formatReference } from './scripture.ts';
import { chapterLabel, keyVerses, questionCount, SECTIONS, studyPath, type Study } from './studies.ts';

/** A small card: a heading with an initial, an optional subtitle and a few short lines of detail. */
export interface MiniCard {
  href: string;
  heading: string;
  subtitle?: string;
  meta: string[];
}

const questions = (study: Study) => {
  const count = questionCount(study);
  return `${count} ${count === 1 ? 'question' : 'questions'}`;
};

/** One card per Let’s Gather study. A topic with several studies shows each study title under the topic. */
export function topicCards(topics: { topic: string; studies: Study[] }[]): MiniCard[] {
  return topics.flatMap(({ topic, studies }) =>
    studies.map((study) => ({
      href: studyPath(study),
      heading: topic,
      subtitle: studies.length > 1 || study.title !== topic ? study.title : undefined,
      meta: [study.references[0] ? formatReference(study.references[0]) : '', questions(study)].filter(Boolean),
    })),
  );
}

/** One card per Bible book with devotionals. */
export function bookCards(books: { book: string; studies: Study[] }[]): MiniCard[] {
  return books.map(({ book, studies }) => ({
    href: `/devotionals/${book}`,
    heading: getBook(book)?.name ?? book,
    meta: [studies.map(chapterLabel).join(', '), `${studies.length} ${studies.length === 1 ? 'devotional' : 'devotionals'}`],
  }));
}

/** Other published studies to read next: the same book for a devotional, otherwise the latest Let’s Gather studies. */
export function relatedCards(study: Study, all: { gatherings: Study[]; devotions: { book: string; studies: Study[] }[] }, limit = 4): MiniCard[] {
  if (study.section === 'devotion') {
    const book = all.devotions.find((g) => g.book === study.references[0]?.book);
    const others = [...(book?.studies ?? []), ...all.devotions.flatMap((g) => g.studies)].filter((s, i, list) => s.id !== study.id && list.indexOf(s) === i);
    return others.slice(0, limit).map((s) => ({ href: studyPath(s), heading: s.title, meta: [s.references[0] ? formatReference(s.references[0]) : '', questions(s)].filter(Boolean) }));
  }
  return topicCards(all.gatherings.filter((s) => s.id !== study.id).map((s) => ({ topic: s.topic, studies: [s] }))).slice(0, limit);
}

/** One card per devotional chapter, named by its chapter, with its key verses. */
export function chapterCards(studies: Study[]): MiniCard[] {
  return studies.map((study) => {
    const verses = keyVerses(study);
    return {
      href: studyPath(study),
      heading: chapterLabel(study),
      subtitle: study.title,
      meta: [verses.length ? verses.join(', ') : questions(study)],
    };
  });
}

/** Search results from either section, labelled with where they come from. */
export function resultCards(studies: Study[]): MiniCard[] {
  return studies.map((study) => ({
    href: studyPath(study),
    heading: study.title,
    subtitle: study.section === 'devotion' ? `${SECTIONS.devotion.name}, ${chapterLabel(study)}` : `${SECTIONS.gathering.name}, ${study.topic}`,
    meta: [study.references[0] ? formatReference(study.references[0]) : '', questions(study)].filter(Boolean),
  }));
}
