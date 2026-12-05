import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach } from 'vitest';
import { closeDatabase, openDatabase, useDatabase } from '../../src/lib/db.ts';
import type { StudyInput } from '../../src/lib/studies.ts';

/** Gives each test a fresh in-memory PostgreSQL database (PGlite) and an empty data folder. */
export function useTestDatabase(): void {
  let dir = '';
  beforeEach(async () => {
    dir = mkdtempSync(path.join(tmpdir(), 'lg-test-'));
    process.env.DATA_DIR = dir;
    useDatabase(await openDatabase('memory://'));
  });
  afterEach(async () => {
    await closeDatabase();
    rmSync(dir, { recursive: true, force: true });
  });
}

export function studyInput(overrides: Partial<StudyInput> = {}): StudyInput {
  return {
    section: 'gathering',
    topic: '',
    title: 'The Name of Jesus Held High',
    summary: 'What the name of Jesus represents.',
    sessionDate: '2026-02-11',
    references: ['Acts 19:13-20'],
    intro: 'Welcome to another session.',
    parts: [
      {
        title: '',
        scripture: 'Acts 19:13-20',
        intro: '',
        context: '',
        questions: [
          { verses: '', question: 'Why were the people afraid?', answer: 'Because the demon named Jesus.' },
          { verses: '', question: 'How was the name of Jesus held high?', answer: 'They turned from witchcraft.' },
        ],
      },
    ],
    conclusion: '',
    categories: [],
    ...overrides,
  };
}
