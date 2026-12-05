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

async function create(overrides = {}) {
  const { id, errors } = await createStudy(studyInput(overrides));
  expect(errors).toEqual({});
  return id!;
}

const search = async (text: string) => {
  const result = parseReference(text);
  if (!result.ok) throw new Error(result.error);
  return (await searchByReference(result.ref)).map((s) => s.title);
};

describe('creating and editing studies', () => {
  it('saves a draft with its parts, questions and references', async () => {
    const id = await create();
    const study = (await getStudy(id))!;
    expect(study.status).toBe('draft');
    expect(study.slug).toBe('the-name-of-jesus-held-high');
    expect(study.parts[0].questions).toHaveLength(2);
    expect(study.references).toEqual([{ book: 'acts', startChapter: 19, startVerse: 13, endChapter: 19, endVerse: 20 }]);
  });

  it('gives each study a unique web address', async () => {
    await create();
    const second = await create();
    expect((await getStudy(second))!.slug).toBe('the-name-of-jesus-held-high-2');
  });

  it('rejects invalid input without saving', async () => {
    const { id, errors } = await createStudy(studyInput({ title: ' ', references: ['Acts 99'], sessionDate: 'tomorrow' }));
    expect(id).toBeUndefined();
    expect(errors.title).toBeDefined();
    expect(errors['references.0']).toMatch(/28 chapters/);
    expect(errors.sessionDate).toBeDefined();
    expect(await listStudies()).toHaveLength(0);
  });

  it('drops empty questions and updates the address of a renamed draft', async () => {
    const id = await create();
    const input = studyInput({ title: 'A New Title' });
    input.parts[0].questions.push({ verses: '', question: '  ', answer: '' });
    expect((await updateStudy(id, input)).errors).toEqual({});
    const study = (await getStudy(id))!;
    expect(study.slug).toBe('a-new-title');
    expect(study.parts[0].questions).toHaveLength(2);
  });

  it('keeps the address of a published study when it is renamed, so shared links keep working', async () => {
    const id = await create();
    await publishStudy(id);
    await updateStudy(id, studyInput({ title: 'Renamed' }));
    expect((await getStudy(id))!.slug).toBe('the-name-of-jesus-held-high');
  });
});

describe('publishing', () => {
  it('hides drafts from visitors until published, and again after unpublishing', async () => {
    const id = await create();
    expect(await getPublishedStudy('the-name-of-jesus-held-high')).toBeUndefined();
    expect(await listGatherings()).toHaveLength(0);

    expect((await publishStudy(id)).errors).toEqual({});
    expect((await getPublishedStudy('the-name-of-jesus-held-high'))?.id).toBe(id);
    expect((await getStudy(id))!.publishedAt).not.toBeNull();

    await unpublishStudy(id);
    expect(await getPublishedStudy('the-name-of-jesus-held-high')).toBeUndefined();
    expect(await search('Acts 19')).toEqual([]);
  });

  it('will not publish a study without questions', async () => {
    const id = await create({ parts: [] });
    expect((await publishStudy(id)).errors.parts).toBeDefined();
    expect((await getStudy(id))!.status).toBe('draft');
  });

  it('will not publish a devotional without a Bible book', async () => {
    const id = await create({ section: 'devotion', references: [] });
    expect((await publishStudy(id)).errors.references).toMatch(/book/);
  });

  it('applies the publishing rules to edits of a published study', async () => {
    const id = await create();
    await publishStudy(id);
    const { errors } = await updateStudy(id, studyInput({ parts: [] }));
    expect(errors.parts).toBeDefined();
    expect((await getStudy(id))!.parts[0].questions).toHaveLength(2);
  });

  it('changes nothing, including the status, when a save fails', async () => {
    const id = await create();
    await publishStudy(id);
    const { errors } = await saveStudy(id, studyInput({ title: '' }), 'draft');
    expect(errors.title).toBeDefined();
    expect((await getStudy(id))!.status).toBe('published');

    const draft = await create({ title: 'Draft' });
    expect((await saveStudy(draft, studyInput({ title: 'Draft', parts: [] }), 'published')).errors.parts).toBeDefined();
    expect((await getStudy(draft))!.status).toBe('draft');
  });

  it('rejects dates that do not exist and unknown sections', async () => {
    expect((await createStudy(studyInput({ sessionDate: '2024-13-01' }))).errors.sessionDate).toBeDefined();
    expect((await createStudy(studyInput({ sessionDate: '2024-02-30' }))).errors.sessionDate).toBeDefined();
    expect((await createStudy(studyInput({ sessionDate: '2024-02-29' }))).errors).toEqual({});
    expect((await createStudy(studyInput({ section: 'constructor' as 'gathering' }))).errors.section).toBeDefined();
  });

  it('keeps the address once a study has been published, even after unpublishing and renaming', async () => {
    const id = await create();
    await publishStudy(id);
    await unpublishStudy(id);
    await updateStudy(id, studyInput({ title: 'Completely Different' }));
    expect((await getStudy(id))!.slug).toBe('the-name-of-jesus-held-high');
  });

  it('drops parts left completely empty', async () => {
    const input = studyInput();
    input.parts.push({ title: '', scripture: '', intro: '', context: '', questions: [{ verses: '', question: '', answer: '' }] });
    const { id } = await createStudy(input);
    expect((await getStudy(id!))!.parts).toHaveLength(1);
  });

  it('allows reflection questions without an answer', async () => {
    const input = studyInput();
    input.parts[0].questions.push({ verses: '', question: 'How does this apply to you?', answer: '' });
    const { id } = await createStudy(input);
    expect((await publishStudy(id!)).errors).toEqual({});
  });

  it('deletes a study', async () => {
    const id = await create();
    await deleteStudy(id);
    expect(await getStudy(id)).toBeUndefined();
  });
});

describe('listing', () => {
  it('groups devotions by book in Bible order and links them under their book', async () => {
    for (const [title, ref] of [
      ['Matthew 5', 'Matthew 5'],
      ['Genesis 3', 'Genesis 3'],
      ['Genesis 1', 'Genesis 1'],
    ]) {
      await publishStudy(await create({ section: 'devotion', title, references: [ref] }));
    }
    const groups = await devotionsByBook();
    expect(groups.map((g) => g.book)).toEqual(['genesis', 'matthew']);
    expect(groups[0].studies.map((s) => s.title)).toEqual(['Genesis 1', 'Genesis 3']);
    expect(studyPath(groups[0].studies[0])).toBe('/devotionals/genesis/genesis-1');
  });

  it('groups Let’s Gather studies A to Z by topic, using the title when no topic is given', async () => {
    await publishStudy(await create({ title: 'Heaviness of Heart', topic: 'Anxiety' }));
    await publishStudy(await create({ title: 'Divine Direction' }));
    await publishStudy(await create({ title: 'Peace in the Storm', topic: 'anxiety' }));
    await publishStudy(await create({ section: 'devotion', title: 'Genesis 1', references: ['Genesis 1'], topic: 'Ignored' }));
    const topics = await gatheringsByTopic();
    expect(topics.map((t) => t.topic)).toEqual(['Anxiety', 'Divine Direction']);
    expect(topics[0].studies.map((s) => s.title).sort()).toEqual(['Heaviness of Heart', 'Peace in the Storm']);
  });

  it('keeps the key verses each question explains', async () => {
    const input = studyInput();
    input.parts[0].questions[0].verses = 'Verses 13–16';
    const { id } = await createStudy(input);
    expect((await getStudy(id!))!.parts[0].questions[0].verses).toBe('Verses 13–16');
  });

  it('lists Let’s Gather studies newest session first', async () => {
    await publishStudy(await create({ title: 'Older', sessionDate: '2025-10-30' }));
    await publishStudy(await create({ title: 'Newer', sessionDate: '2026-07-08' }));
    expect((await listGatherings()).map((s) => s.title)).toEqual(['Newer', 'Older']);
  });
});

describe('Scripture search', () => {
  it('matches overlapping passages and ranks the closest fit first', async () => {
    await publishStudy(await create({ title: 'Whole chapter', references: ['Genesis 3'] }));
    await publishStudy(await create({ title: 'Seed of the woman', references: ['Genesis 3:14-15'] }));
    await publishStudy(await create({ title: 'Cain and Abel', references: ['Genesis 4'] }));
    await publishStudy(await create({ title: 'Across chapters', references: ['Genesis 3:20-4:7'] }));

    expect(await search('Genesis 3:15')).toEqual(['Seed of the woman', 'Whole chapter']);
    expect(await search('Genesis 3')).toEqual(['Seed of the woman', 'Across chapters', 'Whole chapter']);
    expect(await search('Genesis 4:3')).toEqual(['Across chapters', 'Cain and Abel']);
    expect(await search('Genesis 4:8')).toEqual(['Cain and Abel']);
    expect(await search('Gen 3:1-13')).toEqual(['Whole chapter']);
    expect(await search('Exodus 3')).toEqual([]);
  });

  it('searches every reference of a study, not only the first', async () => {
    await publishStudy(await create({ references: ['1 Kings 19:1-5', '1 Samuel 17'] }));
    expect(await search('1 Samuel 17:45')).toHaveLength(1);
  });

  it('finds studies by words in any part of the study, only when published', async () => {
    const draft = await create({ title: 'Draft about witchcraft' });
    await publishStudy(await create());
    expect((await searchByText('witchcraft')).map((s) => s.title)).toEqual(['The Name of Jesus Held High']);
    expect(await searchByText('JESUS afraid')).toHaveLength(1);
    expect(await searchByText('100%')).toEqual([]);
    // Words that only appear in how studies are stored must not match every study.
    expect(await searchByText('answer')).toEqual([]);
    expect(await searchByText('scripture context')).toEqual([]);
    expect((await getStudy(draft))!.status).toBe('draft');
  });
});

describe('opening the answer for a searched verse', () => {
  const genesis = async () => {
    const input = studyInput({ section: 'devotion', title: 'Genesis Chapter 1', references: ['Genesis 1'] });
    input.parts[0].questions = [
      { verses: 'Verses 1–2', question: 'In the beginning?', answer: 'God created.' },
      { verses: 'Verses 26–28', question: 'Made in His image?', answer: 'Rulers over the earth.' },
      { verses: 'Verse 31', question: 'Very good?', answer: '' },
    ];
    return (await getStudy(await create(input)))!;
  };
  const ref = (text: string) => {
    const result = parseReference(text);
    if (!result.ok) throw new Error(result.error);
    return result.ref;
  };

  it('finds the answer whose verses cover the search', async () => {
    const study = await genesis();
    expect(answerForVerses(study, ref('Genesis 1:27'))).toEqual({ id: 'p1-q2', verses: 'Verses 26–28' });
    expect(answerForVerses(study, ref('Genesis 1:2-4'))).toEqual({ id: 'p1-q1', verses: 'Verses 1–2' });
  });

  it('finds nothing for whole chapters, other chapters, uncovered verses or answers not written yet', async () => {
    const study = await genesis();
    expect(answerForVerses(study, ref('Genesis 1'))).toBeNull();
    expect(answerForVerses(study, ref('Genesis 2:1'))).toBeNull();
    expect(answerForVerses(study, ref('Genesis 1:10'))).toBeNull();
    expect(answerForVerses(study, ref('Genesis 1:31'))).toBeNull();
  });
});

describe('categories', () => {
  it('saves categories without blanks or repeats in different capitals', async () => {
    const id = await create({ categories: [' Faith ', 'prayer', 'faith', '', 'Prayer'] });
    expect((await getStudy(id))!.categories).toEqual(['Faith', 'prayer']);
  });

  it('limits how many categories a study has and how long each one is', async () => {
    expect((await createStudy(studyInput({ categories: ['x'.repeat(41)] }))).errors.categories).toMatch(/under 40 characters/);
    expect((await createStudy(studyInput({ categories: Array.from({ length: 9 }, (_, i) => `Category ${i}`) }))).errors.categories).toMatch(/up to 8/);
  });

  it('lists categories of published studies with counts, and the studies in each, Let’s Gather first', async () => {
    await publishStudy(await create({ title: 'Heaviness of Heart', categories: ['Prayer', 'Faith'] }));
    await publishStudy(await create({ section: 'devotion', title: 'Genesis Chapter 1', references: ['Genesis 1'], categories: ['Faith'] }));
    await create({ title: 'Draft study', categories: ['Hope'] });
    expect(await listCategories()).toEqual([
      { name: 'Faith', slug: 'faith', count: 2 },
      { name: 'Prayer', slug: 'prayer', count: 1 },
    ]);
    expect((await studiesInCategory('faith')).map((s) => s.title)).toEqual(['Heaviness of Heart', 'Genesis Chapter 1']);
    expect(await knownCategories()).toEqual(['Faith', 'Hope', 'Prayer']);
  });

  it('lets word search find studies by category', async () => {
    await publishStudy(await create({ title: 'Heaviness of Heart', categories: ['Spiritual Growth'] }));
    expect((await searchByText('spiritual growth')).map((s) => s.title)).toEqual(['Heaviness of Heart']);
  });
});
