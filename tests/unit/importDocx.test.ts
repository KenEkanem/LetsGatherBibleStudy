import { describe, expect, it } from 'vitest';
import { parseStudyHtml, referencesIn, topLevelElements } from '../../src/lib/importDocx.ts';

describe('topLevelElements', () => {
  it('keeps nested lists inside their parent element', () => {
    const elements = topLevelElements('<p>A<br />b</p><ol><li>One<ul><li>x</li></ul></li><li>Two</li></ol><h3>Head</h3>');
    expect(elements.map((e) => e.tag)).toEqual(['p', 'ol', 'h3']);
  });
});

describe('referencesIn', () => {
  it('finds references in the way the documents write them', () => {
    expect(referencesIn('1st Kings 19: 1-5')).toEqual(['1 Kings 19:1-5']);
    expect(referencesIn('1st Kings 18 & 1st Samuel 17')).toEqual(['1 Kings 18', '1 Samuel 17']);
    expect(referencesIn('Proverbs 18:1-4 (I recommend reading the Amplified version)')).toEqual(['Proverbs 18:1-4']);
    expect(referencesIn('Mark 14:32 - 42')).toEqual(['Mark 14:32-42']);
    expect(referencesIn('2 Samuel, chapters 11 & 12')).toEqual([]);
  });
});

const header = '<p><strong>THE NAME OF JESUS HELD HIGH</strong></p><p>11. 02.2026</p><p><strong>LET’S GATHER BIBLE STUDY:</strong></p>';

describe('parseStudyHtml', () => {
  it('reads the title, date, main Scripture and questions, and matches repeated questions to answers', () => {
    const { study, report } = parseStudyHtml(
      `${header}
      <p>Hello everyone, welcome.</p>
      <p>Main scripture: <strong>Acts 19:13-20</strong></p>
      <p>Leading questions:</p>
      <ol><li>Why do you think the people were afraid after verse 16?</li><li>How was the name of the Lord Jesus held high in honour?</li><li>What does this mean for you personally?</li></ol>
      <p><strong>Historical background:</strong></p>
      <p>Ephesus was a stronghold.</p>
      <p><em>Why do you think the people were afraid after verse 16?</em></p>
      <p>Answer one.</p>
      <p><em>How was the name of the Lord Jesus held high in honour by the Ephesians?</em></p>
      <p>Answer two.</p>
      <ul><li>Point</li></ul>
      <p>Conclusion</p>
      <p>The end.</p>`,
      'gathering',
    );

    expect(study.title).toBe('The Name of Jesus Held High');
    expect(study.sessionDate).toBe('2026-02-11');
    expect(study.references).toEqual(['Acts 19:13-20']);
    expect(study.intro).toBe('Hello everyone, welcome.');
    expect(study.parts).toHaveLength(1);
    const [part] = study.parts;
    expect(part.scripture).toBe('Acts 19:13-20');
    expect(part.context).toContain('Ephesus was a stronghold.');
    expect(part.questions.map((q) => q.answer)).toEqual(['Answer one.', 'Answer two.\n\n- Point', '']);
    expect(study.conclusion).toBe('The end.');
    expect(report).toEqual({ questions: 3, answered: 2, parts: 1 });
  });

  it('starts a new part at each PART heading and finds unlabelled question lists', () => {
    const { study } = parseStudyHtml(
      `${header}
      <p>PART 1: WHO IS NOT A WIFE</p>
      <p>Main scripture : Proverbs 18:1-4</p>
      <p>Other relevant scripture: 2 Samuel 6:16-23</p>
      <ol><li>What three characteristics describe this person?</li><li>How is this shown in Michal?</li></ol>
      <p>What three characteristics describe this person?</p><p>Answer.</p>
      <p>PART 2</p>
      <p>Main scripture: Genesis 24:12-27</p>
      <p>Leading questions:</p>
      <ol><li>Why did Rebekah address him as my lord?</li></ol>
      <ol><li>Why did Rebekah address him as my lord?</li></ol><p>Because of humility.</p>`,
      'gathering',
    );
    expect(study.parts.map((p) => p.title)).toEqual(['Who Is Not a Wife', 'Part 2']);
    expect(study.parts[0].scripture).toBe('Proverbs 18:1-4\nOther relevant Scripture: 2 Samuel 6:16-23');
    expect(study.parts[0].questions.map((q) => q.answer)).toEqual(['Answer.', '']);
    expect(study.parts[1].questions).toEqual([{ verses: '', question: 'Why did Rebekah address him as my lord?', answer: 'Because of humility.' }]);
    expect(study.references).toEqual(['Proverbs 18:1-4', '2 Samuel 6:16-23', 'Genesis 24:12-27']);
  });

  it('takes the key verses of each question from verse headings, as in the Genesis devotional', () => {
    const { study } = parseStudyHtml(
      `<h1>GENESIS CHAPTER 1</h1>
      <h3>Leading questions</h3>
      <ol><li>How can verses 1 and 2 relate to our lives?</li><li>What image can we see in verses 11–12?</li></ol>
      <h3>Verses 1–2</h3><p>First answer.</p>
      <h3>Verses 11–12</h3><p>Second answer.</p>`,
      'devotion',
    );
    expect(study.references).toEqual(['Genesis 1']);
    expect(study.parts[0].questions.map((q) => [q.verses, q.answer])).toEqual([
      ['Verses 1–2', 'First answer.'],
      ['Verses 11–12', 'Second answer.'],
    ]);
  });

  it('reuses parts listed in a question overview when their headings appear again above the answers', () => {
    const { study } = parseStudyHtml(
      `<p>THE MISUSE OF RUACH HAKODESH</p>
      <p>Main Scripture: John 16:1-15</p>
      <h2>Leading Questions</h2>
      <h3>PART 1 - UNDERSTANDING THE PERSON OF THE HOLY SPIRIT</h3>
      <ol><li>What is your understanding of the Holy Spirit?</li></ol>
      <h3>PART 2 - UNDERSTANDING THE PURPOSE OF THE HOLY SPIRIT</h3>
      <ol><li>How is the Holy Spirit portrayed in the Old Testament?</li></ol>
      <p>I will now talk about the responses.</p>
      <p>PART 1 - UNDERSTANDING THE PERSON OF THE HOLY SPIRIT</p>
      <h2>What is your understanding of the Holy Spirit?</h2><p>A1</p>
      <p>PART 2 - UNDERSTANDING THE PURPOSE OF THE HOLY SPIRIT</p>
      <h2>How is the Holy Spirit portrayed in the Old Testament?</h2><p>A2</p>`,
      'gathering',
    );
    expect(study.parts).toHaveLength(2);
    expect(study.parts[0].scripture).toBe('John 16:1-15');
    expect(study.parts.flatMap((p) => p.questions.map((q) => q.answer))).toEqual(['A1', 'A2']);
  });
});

describe('import edge cases', () => {
  it('ignores dates that do not exist', () => {
    expect(parseStudyHtml('<p>TITLE</p><p>31.02.2024</p>', 'gathering').study.sessionDate).toBeNull();
  });

  it('does not use a long opening paragraph as the title', () => {
    const paragraph = 'Hello everyone. '.repeat(20);
    const { study } = parseStudyHtml(`<p>${paragraph}</p>`, 'gathering');
    expect(study.title).toBe('Untitled study');
    expect(study.intro).toContain('Hello everyone.');
  });
});
