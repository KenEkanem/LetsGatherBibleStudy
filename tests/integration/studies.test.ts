import { describe, expect, it } from 'vitest';
import { parseReference } from '../../src/lib/scripture.ts';
import {
  answerForVerses,
  createStudy,
  knownCategories,
  listCategories,
  studiesInCategory,
  deleteStudy,
  devotionsByBook,
  getPublishedStudy,
  gatheringsByTopic,
  getStudy,
  listGatherings,
  listStudies,
  publishStudy,
  searchByReference,
  saveStudy,
  searchByText,
  studyPath,
  unpublishStudy,
  updateStudy,
} from '../../src/lib/studies.ts';
import { studyInput, useTestDatabase } from './setup.ts';

useTestDatabase();

function create(overrides = {}) {
  const { id, errors } = createStudy(studyInput(overrides));
  expect(errors).toEqual({});
  return id!;
}

const search = (text: string) => {
  const result = parseReference(text);
  if (!result.ok) throw new Error(result.error);
  return searchByReference(result.ref).map((s) => s.title);
};

describe('creating and editing studies', () => {
  it('saves a draft with its parts, questions and references', () => {
    const id = create();
    const study = getStudy(id)!;
    expect(study.status).toBe('draft');
    expect(study.slug).toBe('the-name-of-jesus-held-high');
    expect(study.parts[0].questions).toHaveLength(2);
    expect(study.references).toEqual([{ book: 'acts', startChapter: 19, startVerse: 13, endChapter: 19, endVerse: 20 }]);
  });

  it('gives each study a unique web address', () => {
    create();
    const second = create();
    expect(getStudy(second)!.slug).toBe('the-name-of-jesus-held-high-2');
  });

  it('rejects invalid input without saving', () => {
    const { id, errors } = createStudy(studyInput({ title: ' ', references: ['Acts 99'], sessionDate: 'tomorrow' }));
    expect(id).toBeUndefined();
    expect(errors.title).toBeDefined();
    expect(errors['references.0']).toMatch(/28 chapters/);
    expect(errors.sessionDate).toBeDefined();
    expect(listStudies()).toHaveLength(0);
  });

  it('drops empty questions and updates the address of a renamed draft', () => {
    const id = create();
    const input = studyInput({ title: 'A New Title' });
    input.parts[0].questions.push({ verses: '', question: '  ', answer: '' });
    expect(updateStudy(id, input).errors).toEqual({});
    const study = getStudy(id)!;
    expect(study.slug).toBe('a-new-title');
    expect(study.parts[0].questions).toHaveLength(2);
  });

  it('keeps the address of a published study when it is renamed, so shared links keep working', () => {
    const id = create();
    publishStudy(id);
    updateStudy(id, studyInput({ title: 'Renamed' }));
    expect(getStudy(id)!.slug).toBe('the-name-of-jesus-held-high');
  });
});

describe('publishing', () => {
  it('hides drafts from visitors until published, and again after unpublishing', () => {
    const id = create();
    expect(getPublishedStudy('the-name-of-jesus-held-high')).toBeUndefined();
    expect(listGatherings()).toHaveLength(0);

    expect(publishStudy(id).errors).toEqual({});
    expect(getPublishedStudy('the-name-of-jesus-held-high')?.id).toBe(id);
    expect(getStudy(id)!.publishedAt).not.toBeNull();

    unpublishStudy(id);
    expect(getPublishedStudy('the-name-of-jesus-held-high')).toBeUndefined();
    expect(search('Acts 19')).toEqual([]);
  });

  it('will not publish a study without questions', () => {
    const id = create({ parts: [] });
    expect(publishStudy(id).errors.parts).toBeDefined();
    expect(getStudy(id)!.status).toBe('draft');
  });

  it('will not publish a devotional without a Bible book', () => {
    const id = create({ section: 'devotion', references: [] });
    expect(publishStudy(id).errors.references).toMatch(/book/);
  });

  it('applies the publishing rules to edits of a published study', () => {
    const id = create();
    publishStudy(id);
    const { errors } = updateStudy(id, studyInput({ parts: [] }));
    expect(errors.parts).toBeDefined();
    expect(getStudy(id)!.parts[0].questions).toHaveLength(2);
  });

  it('changes nothing, including the status, when a save fails', () => {
    const id = create();
    publishStudy(id);
    const { errors } = saveStudy(id, studyInput({ title: '' }), 'draft');
    expect(errors.title).toBeDefined();
    expect(getStudy(id)!.status).toBe('published');

    const draft = create({ title: 'Draft' });
    expect(saveStudy(draft, studyInput({ title: 'Draft', parts: [] }), 'published').errors.parts).toBeDefined();
    expect(getStudy(draft)!.status).toBe('draft');
  });

  it('rejects dates that do not exist and unknown sections', () => {
    expect(createStudy(studyInput({ sessionDate: '2024-13-01' })).errors.sessionDate).toBeDefined();
    expect(createStudy(studyInput({ sessionDate: '2024-02-30' })).errors.sessionDate).toBeDefined();
    expect(createStudy(studyInput({ sessionDate: '2024-02-29' })).errors).toEqual({});
    expect(createStudy(studyInput({ section: 'constructor' as 'gathering' })).errors.section).toBeDefined();
  });

  it('keeps the address once a study has been published, even after unpublishing and renaming', () => {
    const id = create();
    publishStudy(id);
    unpublishStudy(id);
    updateStudy(id, studyInput({ title: 'Completely Different' }));
    expect(getStudy(id)!.slug).toBe('the-name-of-jesus-held-high');
  });

  it('drops parts left completely empty', () => {
    const input = studyInput();
    input.parts.push({ title: '', scripture: '', intro: '', context: '', questions: [{ verses: '', question: '', answer: '' }] });
    const { id } = createStudy(input);
    expect(getStudy(id!)!.parts).toHaveLength(1);
  });

  it('allows reflection questions without an answer', () => {
    const input = studyInput();
    input.parts[0].questions.push({ verses: '', question: 'How does this apply to you?', answer: '' });
    const { id } = createStudy(input);
    expect(publishStudy(id!).errors).toEqual({});
  });

  it('deletes a study and reports its stored files', () => {
    const id = create();
    expect(deleteStudy(id)).toEqual([]);
    expect(getStudy(id)).toBeUndefined();
  });
});

describe('listing', () => {
  it('groups devotions by book in Bible order and links them under their book', () => {
    for (const [title, ref] of [
      ['Matthew 5', 'Matthew 5'],
      ['Genesis 3', 'Genesis 3'],
      ['Genesis 1', 'Genesis 1'],
    ]) {
      publishStudy(create({ section: 'devotion', title, references: [ref] }));
    }
    const groups = devotionsByBook();
    expect(groups.map((g) => g.book)).toEqual(['genesis', 'matthew']);
    expect(groups[0].studies.map((s) => s.title)).toEqual(['Genesis 1', 'Genesis 3']);
    expect(studyPath(groups[0].studies[0])).toBe('/devotionals/genesis/genesis-1');
  });

  it('groups Let’s Gather studies A to Z by topic, using the title when no topic is given', () => {
    publishStudy(create({ title: 'Heaviness of Heart', topic: 'Anxiety' }));
    publishStudy(create({ title: 'Divine Direction' }));
    publishStudy(create({ title: 'Peace in the Storm', topic: 'anxiety' }));
    publishStudy(create({ section: 'devotion', title: 'Genesis 1', references: ['Genesis 1'], topic: 'Ignored' }));
    const topics = gatheringsByTopic();
    expect(topics.map((t) => t.topic)).toEqual(['Anxiety', 'Divine Direction']);
    expect(topics[0].studies.map((s) => s.title).sort()).toEqual(['Heaviness of Heart', 'Peace in the Storm']);
  });

  it('keeps the key verses each question explains', () => {
    const input = studyInput();
    input.parts[0].questions[0].verses = 'Verses 13–16';
    const { id } = createStudy(input);
    expect(getStudy(id!)!.parts[0].questions[0].verses).toBe('Verses 13–16');
  });

  it('lists Let’s Gather studies newest session first', () => {
    publishStudy(create({ title: 'Older', sessionDate: '2025-10-30' }));
    publishStudy(create({ title: 'Newer', sessionDate: '2026-07-08' }));
    expect(listGatherings().map((s) => s.title)).toEqual(['Newer', 'Older']);
  });
});

describe('Scripture search', () => {
  it('matches overlapping passages and ranks the closest fit first', () => {
    publishStudy(create({ title: 'Whole chapter', references: ['Genesis 3'] }));
    publishStudy(create({ title: 'Seed of the woman', references: ['Genesis 3:14-15'] }));
    publishStudy(create({ title: 'Cain and Abel', references: ['Genesis 4'] }));
    publishStudy(create({ title: 'Across chapters', references: ['Genesis 3:20-4:7'] }));

    expect(search('Genesis 3:15')).toEqual(['Seed of the woman', 'Whole chapter']);
    expect(search('Genesis 3')).toEqual(['Seed of the woman', 'Across chapters', 'Whole chapter']);
    expect(search('Genesis 4:3')).toEqual(['Across chapters', 'Cain and Abel']);
    expect(search('Genesis 4:8')).toEqual(['Cain and Abel']);
    expect(search('Gen 3:1-13')).toEqual(['Whole chapter']);
    expect(search('Exodus 3')).toEqual([]);
  });

  it('searches every reference of a study, not only the first', () => {
    publishStudy(create({ references: ['1 Kings 19:1-5', '1 Samuel 17'] }));
    expect(search('1 Samuel 17:45')).toHaveLength(1);
  });

  it('finds studies by words in any part of the study, only when published', () => {
    const draft = create({ title: 'Draft about witchcraft' });
    publishStudy(create());
    expect(searchByText('witchcraft').map((s) => s.title)).toEqual(['The Name of Jesus Held High']);
    expect(searchByText('JESUS afraid')).toHaveLength(1);
    expect(searchByText('100%')).toEqual([]);
    // Words that only appear in how studies are stored must not match every study.
    expect(searchByText('answer')).toEqual([]);
    expect(searchByText('scripture context')).toEqual([]);
    expect(getStudy(draft)!.status).toBe('draft');
  });
});

describe('opening the answer for a searched verse', () => {
  const genesis = () => {
    const input = studyInput({ section: 'devotion', title: 'Genesis Chapter 1', references: ['Genesis 1'] });
    input.parts[0].questions = [
      { verses: 'Verses 1–2', question: 'In the beginning?', answer: 'God created.' },
      { verses: 'Verses 26–28', question: 'Made in His image?', answer: 'Rulers over the earth.' },
      { verses: 'Verse 31', question: 'Very good?', answer: '' },
    ];
    return getStudy(create(input))!;
  };
  const ref = (text: string) => {
    const result = parseReference(text);
    if (!result.ok) throw new Error(result.error);
    return result.ref;
  };

  it('finds the answer whose verses cover the search', () => {
    const study = genesis();
    expect(answerForVerses(study, ref('Genesis 1:27'))).toEqual({ id: 'p1-q2', verses: 'Verses 26–28' });
    expect(answerForVerses(study, ref('Genesis 1:2-4'))).toEqual({ id: 'p1-q1', verses: 'Verses 1–2' });
  });

  it('finds nothing for whole chapters, other chapters, uncovered verses or answers not written yet', () => {
    const study = genesis();
    expect(answerForVerses(study, ref('Genesis 1'))).toBeNull();
    expect(answerForVerses(study, ref('Genesis 2:1'))).toBeNull();
    expect(answerForVerses(study, ref('Genesis 1:10'))).toBeNull();
    expect(answerForVerses(study, ref('Genesis 1:31'))).toBeNull();
  });
});

describe('categories', () => {
  it('saves categories without blanks or repeats in different capitals', () => {
    const id = create({ categories: [' Faith ', 'prayer', 'faith', '', 'Prayer'] });
    expect(getStudy(id)!.categories).toEqual(['Faith', 'prayer']);
  });

  it('limits how many categories a study has and how long each one is', () => {
    expect(createStudy(studyInput({ categories: ['x'.repeat(41)] })).errors.categories).toMatch(/under 40 characters/);
    expect(createStudy(studyInput({ categories: Array.from({ length: 9 }, (_, i) => `Category ${i}`) })).errors.categories).toMatch(/up to 8/);
  });

  it('lists categories of published studies with counts, and the studies in each, Let’s Gather first', () => {
    publishStudy(create({ title: 'Heaviness of Heart', categories: ['Prayer', 'Faith'] }));
    publishStudy(create({ section: 'devotion', title: 'Genesis Chapter 1', references: ['Genesis 1'], categories: ['Faith'] }));
    create({ title: 'Draft study', categories: ['Hope'] });
    expect(listCategories()).toEqual([
      { name: 'Faith', slug: 'faith', count: 2 },
      { name: 'Prayer', slug: 'prayer', count: 1 },
    ]);
    expect(studiesInCategory('faith').map((s) => s.title)).toEqual(['Heaviness of Heart', 'Genesis Chapter 1']);
    expect(knownCategories()).toEqual(['Faith', 'Hope', 'Prayer']);
  });

  it('lets word search find studies by category', () => {
    publishStudy(create({ title: 'Heaviness of Heart', categories: ['Spiritual Growth'] }));
    expect(searchByText('spiritual growth').map((s) => s.title)).toEqual(['Heaviness of Heart']);
  });
});
