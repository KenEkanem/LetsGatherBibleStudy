import { getBook } from './bible.ts';
import { formatReference } from './scripture.ts';
import { chapterLabel, questionCount, studyPath, type Study } from './studies.ts';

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
