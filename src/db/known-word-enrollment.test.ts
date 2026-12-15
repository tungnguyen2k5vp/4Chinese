import { afterEach, describe, expect, it, vi } from 'vitest';

import { createLegacyDatabase, expoAdapter } from './fixtures/legacy_database';
import { migrateDatabaseSchema } from './migrations';
import { enrollKnownWordForReview, getDueVocabulary, getProgress, reviewWord, setKnown } from './repository';

import { emptyWordReviewState, interleavedReviewInput, recordReviewAttempt } from '@/services/review/interleaved-session';

const selectedAt = new Date('2026-11-30T12:00:00.000Z');
const dueAt = new Date('2026-11-30T12:30:00.000Z');
async function fixture() {
  const sqlite = createLegacyDatabase();
  const db = expoAdapter(sqlite);
  await migrateDatabaseSchema(db);
  vi.useFakeTimers();
  vi.setSystemTime(selectedAt);
  return { sqlite, db };
}
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

describe('known selection in the new-word flow', () => {
  it('enrolls a new word at level 1, becomes due at 30 minutes, and advances through normal review', async () => {
    const { sqlite, db } = await fixture();
    try {
      const stats = sqlite.prepare('SELECT * FROM daily_stats').all();
      const xp = sqlite.prepare('SELECT * FROM xp_events').all();
      await enrollKnownWordForReview(db, 'hsk-1-ni');
      expect(await getProgress(db, 'hsk-1-ni')).toMatchObject({
        status: 'LEARNING', studied: true, memoryLevel: 1, deepMemoryStage: 0,
        isKnown: false, isSuspended: false, nextReviewAt: dueAt.toISOString(), reviewCount: 0,
      });
      expect(sqlite.prepare('SELECT * FROM daily_stats').all()).toEqual(stats);
      expect(sqlite.prepare('SELECT * FROM xp_events').all()).toEqual(xp);
      expect(sqlite.prepare('SELECT COUNT(*) n FROM review_log').get()).toEqual({ n: 1 });
      vi.setSystemTime(dueAt.getTime() - 1);
      expect((await getDueVocabulary(db)).some(word => word.id === 'hsk-1-ni')).toBe(false);
      expect(await reviewWord(db, 'hsk-1-ni', { correct: true, responseTimeMs: 1000 })).toBeNull();
      vi.setSystemTime(dueAt);
      expect((await getDueVocabulary(db)).some(word => word.id === 'hsk-1-ni')).toBe(true);
      expect(await reviewWord(db, 'hsk-1-ni', { correct: true, responseTimeMs: 1000 })).toMatchObject({ memoryLevel: 2 });
    } finally { sqlite.close(); }
  });

  it('only reenrolls an explicitly selected legacy KNOWN row and preserves its history', async () => {
    const { sqlite, db } = await fixture();
    try {
      await setKnown(db, 'custom-1', true);
      await setKnown(db, 'hsk-1-ni', true);
      sqlite.exec("UPDATE user_vocabulary_progress SET review_count=5,correct_count=3,wrong_count=2,lapse_count=1,last_review='2025-01-02',reps=5,lapses=1 WHERE vocabulary_id='custom-1'");
      const other = sqlite.prepare("SELECT * FROM user_vocabulary_progress WHERE vocabulary_id='hsk-1-ni'").get();
      const history = sqlite.prepare('SELECT * FROM review_log').all();
      await enrollKnownWordForReview(db, 'custom-1');
      expect(await getProgress(db, 'custom-1')).toMatchObject({ status: 'LEARNING', memoryLevel: 1,
        nextReviewAt: dueAt.toISOString(), isKnown: false, isFavorite: true, reviewCount: 5,
        correctCount: 3, wrongCount: 2, lapseCount: 1 });
      expect(sqlite.prepare("SELECT last_review,reps,lapses,notes FROM user_vocabulary_progress WHERE vocabulary_id='custom-1'").get())
        .toEqual({ last_review: '2025-01-02', reps: 5, lapses: 1, notes: 'Ghi chú không được mất' });
      expect(sqlite.prepare('SELECT * FROM review_log').all()).toEqual(history);
      expect(sqlite.prepare("SELECT * FROM user_vocabulary_progress WHERE vocabulary_id='hsk-1-ni'").get()).toEqual(other);
    } finally { sqlite.close(); }
  });

  it('does not reset existing learning progress or extend the due time on repeated selections', async () => {
    const { sqlite, db } = await fixture();
    try {
      const existing = sqlite.prepare("SELECT * FROM user_vocabulary_progress WHERE vocabulary_id='custom-1'").get();
      await enrollKnownWordForReview(db, 'custom-1');
      expect(sqlite.prepare("SELECT * FROM user_vocabulary_progress WHERE vocabulary_id='custom-1'").get()).toEqual(existing);
      await Promise.all([enrollKnownWordForReview(db, 'hsk-1-ni'), enrollKnownWordForReview(db, 'hsk-1-ni')]);
      const first = sqlite.prepare("SELECT * FROM user_vocabulary_progress WHERE vocabulary_id='hsk-1-ni'").get();
      vi.setSystemTime(selectedAt.getTime() + 60_000);
      await enrollKnownWordForReview(db, 'hsk-1-ni');
      expect(sqlite.prepare("SELECT * FROM user_vocabulary_progress WHERE vocabulary_id='hsk-1-ni'").get()).toEqual(first);
    } finally { sqlite.close(); }
  });

  it('leaves no partial enrollment on a rejected write and safely retries', async () => {
    const { sqlite, db } = await fixture();
    try {
      sqlite.exec("CREATE TRIGGER reject_enrollment BEFORE INSERT ON user_vocabulary_progress WHEN NEW.vocabulary_id='hsk-1-ni' BEGIN SELECT RAISE(ABORT,'fixture write failure'); END;");
      await expect(enrollKnownWordForReview(db, 'hsk-1-ni')).rejects.toThrow('fixture write failure');
      expect(await getProgress(db, 'hsk-1-ni')).toBeNull();
      sqlite.exec('DROP TRIGGER reject_enrollment');
      await enrollKnownWordForReview(db, 'hsk-1-ni');
      expect(await getProgress(db, 'hsk-1-ni')).toMatchObject({ memoryLevel: 1, nextReviewAt: dueAt.toISOString() });
    } finally { sqlite.close(); }
  });

  it('saves the new recognition mode once after three passes using the existing skill schema', async () => {
    const { sqlite, db } = await fixture();
    try {
      await enrollKnownWordForReview(db, 'hsk-1-ni');
      vi.setSystemTime(dueAt);
      const before = sqlite.prepare('SELECT COUNT(*) n FROM review_log').get() as { n: number };
      let state = emptyWordReviewState();
      for (let pass = 1; pass <= 3; pass++) {
        state = recordReviewAttempt(state, true, 1000);
        if (pass < 3) {
          expect((await getProgress(db, 'hsk-1-ni'))?.memoryLevel).toBe(1);
        } else {
          const input = interleavedReviewInput(state, 'good');
          expect(await reviewWord(db, 'hsk-1-ni', input, 'meaning-hanzi-choice')).toMatchObject({ memoryLevel: 2 });
          expect(await reviewWord(db, 'hsk-1-ni', input, 'meaning-hanzi-choice')).toBeNull();
        }
      }
      expect(sqlite.prepare('SELECT COUNT(*) n FROM review_log').get()).toEqual({ n: before.n + 1 });
      expect(sqlite.prepare("SELECT mode,exercise_type FROM review_log WHERE vocabulary_id='hsk-1-ni'").get())
        .toEqual({ mode: 'meaning-hanzi-choice', exercise_type: 'meaning_to_hanzi' });
      expect((await getProgress(db, 'hsk-1-ni'))?.reviewCount).toBe(1);
    } finally { sqlite.close(); }
  });
});
