import { describe, expect, it } from 'vitest';
import { indexNowKey, jsonLd, studyDescription } from '../../src/lib/seo.ts';
import { parseReference } from '../../src/lib/scripture.ts';

const ref = (text: string) => {
  const result = parseReference(text);
  if (!result.ok) throw new Error(text);
  return result.ref;
};
const question = (text: string) => ({ verses: '', question: text, answer: '' });

describe('study descriptions for search results', () => {
  it('uses the summary the owner wrote', () => {
    expect(studyDescription({ section: 'gathering', summary: '  Trusting God’s lead.  ', references: [], parts: [] })).toBe('Trusting God’s lead.');
  });

  it('otherwise describes the study from its Scripture and questions, not its opening greeting', () => {
    const study = { section: 'gathering' as const, summary: '', references: [ref('2 Samuel 21:1-10')], parts: [{ title: '', scripture: '', intro: '', context: '', questions: [question('Why did David seek the Lord?'), question('What changed?')] }] };
    expect(studyDescription(study)).toBe('A Let’s Gather Bible commentary on 2 Samuel 21:1-10, with 2 leading questions and full answers. Why did David seek the Lord?');
    expect(studyDescription({ ...study, section: 'devotion', parts: [] })).toBe('A devotional on 2 Samuel 21:1-10.');
  });
});

describe('structured data', () => {
  it('cannot close its script element early', () => {
    expect(jsonLd({ headline: '</script><script>alert(1)</script>' })).not.toContain('</script>');
    expect(JSON.parse(jsonLd({ headline: '</script>' })).headline).toBe('</script>');
  });
});

describe('IndexNow key', () => {
  it('is the same on every deploy and differs between sites', () => {
    expect(indexNowKey('www.letsgatherbiblestudy.com')).toMatch(/^[0-9a-f]{32}$/);
    expect(indexNowKey('www.letsgatherbiblestudy.com')).toBe(indexNowKey('www.letsgatherbiblestudy.com'));
    expect(indexNowKey('example.com')).not.toBe(indexNowKey('www.letsgatherbiblestudy.com'));
  });
});
