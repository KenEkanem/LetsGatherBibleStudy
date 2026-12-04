import type { Part, Section, StudyInput } from './studies.ts';

const text = (form: FormData, name: string) => String(form.get(name) ?? '').replace(/\r\n/g, '\n');

/**
 * Reads the study editor. Repeating fields are named like parts[0][questions][1][answer];
 * the editor renumbers them in page order before submitting.
 */
export function parseStudyForm(form: FormData): StudyInput {
  const parts: Part[] = [];
  for (const key of form.keys()) {
    const match = /^parts\[(\d+)\]/.exec(key);
    if (!match) continue;
    const p = Number(match[1]);
    if (p > 50 || parts[p]) continue;
    const prefix = `parts[${p}]`;
    const questions = [];
    for (let q = 0; form.has(`${prefix}[questions][${q}][question]`) && q < 200; q++) {
      questions.push({
        verses: text(form, `${prefix}[questions][${q}][verses]`),
        question: text(form, `${prefix}[questions][${q}][question]`),
        answer: text(form, `${prefix}[questions][${q}][answer]`),
      });
    }
    parts[p] = { title: text(form, `${prefix}[title]`), scripture: text(form, `${prefix}[scripture]`), intro: text(form, `${prefix}[intro]`), context: text(form, `${prefix}[context]`), questions };
  }

  return {
    section: text(form, 'section') as Section,
    topic: text(form, 'topic'),
    // Ticked existing categories, plus any new ones typed in, separated by commas.
    categories: [...form.getAll('categories').map(String), ...text(form, 'newCategories').split(/[,\n]/)].slice(0, 30),
    title: text(form, 'title'),
    summary: text(form, 'summary'),
    sessionDate: text(form, 'sessionDate') || null,
    references: text(form, 'references')
      .split(/\n|;/)
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 30),
    intro: text(form, 'intro'),
    parts: parts.filter(Boolean),
    conclusion: text(form, 'conclusion'),
  };
}

/** Reads a submitted form, or returns null when the body is not a valid form (e.g. sent by a bot). */
export async function readForm(request: Request): Promise<FormData | null> {
  try {
    return await request.formData();
  } catch {
    return null;
  }
}

export const badRequest = () => new Response('Bad request', { status: 400, headers: { 'Content-Type': 'text/plain' } });
