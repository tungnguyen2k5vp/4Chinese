import { afterEach, expect, it, vi } from 'vitest';

import { exportLocalBackup, importLocalBackup } from './backup-repository';
import { createLegacyDatabase, expoAdapter } from './fixtures/legacy_database';
import { migrateDatabaseSchema } from './migrations';
import {
  completeInitialLearning,
  enrollKnownWordForReview,
  getProgress,
  getSettings,
  reviewWord,
  saveReviewSchedule,
  saveSettings,
  setKnown,
} from './repository';

import type { ReviewSchedule } from '@/services/srs/review-schedule';

const schedule: ReviewSchedule = {
  intervalMinutes: [45, 90, 180, 360, 720, 1440, 2880, 5760, 11520, 23040],
};

afterEach(() => vi.useRealTimers());

it('round-trips the schedule in settings and backups and falls back for invalid stored values', async () => {
  const sqlite = createLegacyDatabase();
  try {
    const db = expoAdapter(sqlite);
    await migrateDatabaseSchema(db);
    const legacy = await getSettings(db);
    expect(legacy).toMatchObject({ dailyNewWordGoal: 20, reviewSchedule: null });

    const invalid: ReviewSchedule = { intervalMinutes: [0, 90, 180, 360, 720, 1440, 2880, 5760, 11520, 23040] };
    sqlite.prepare('UPDATE user_settings SET value=? WHERE id=1')
      .run(JSON.stringify({ dailyNewWordGoal: 20, reviewSchedule: invalid }));
    expect(await getSettings(db)).toEqual(legacy);

    const custom = { ...legacy, reviewSchedule: schedule };
    await saveSettings(db, custom);
    const saved = sqlite.prepare('SELECT * FROM user_settings WHERE id=1').get();
    await expect(saveSettings(db, { ...custom, reviewSchedule: invalid })).rejects.toThrow('INVALID_REVIEW_SCHEDULE');
    expect(sqlite.prepare('SELECT * FROM user_settings WHERE id=1').get()).toEqual(saved);
    expect(await getSettings(db)).toEqual(custom);

    const backup = await exportLocalBackup(db, 'test');
    await saveSettings(db, { ...custom, dailyNewWordGoal: 25 });
    expect(await saveReviewSchedule(db, null)).toEqual({ ...legacy, dailyNewWordGoal: 25 });
    await importLocalBackup(db, backup);
    expect(await getSettings(db)).toEqual(custom);
  } finally {
    sqlite.close();
  }
});

it('applies schedule edits only to future Chinese learning and review writes', async () => {
  const sqlite = createLegacyDatabase();
  try {
    const db = expoAdapter(sqlite);
    await migrateDatabaseSchema(db);
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-10T12:00:00.000Z'));

    const defaults = await getSettings(db);
    await saveSettings(db, { ...defaults, reviewSchedule: schedule });
    await completeInitialLearning(db, 'hsk-1-ni');
    await setKnown(db, 'custom-1', true);
    expect(await getProgress(db, 'custom-1')).toMatchObject({
      status: 'KNOWN', memoryLevel: 0, nextReviewAt: '2026-12-24T12:00:00.000Z',
    });
    await enrollKnownWordForReview(db, 'custom-1');
    const dueAt = '2026-12-10T12:45:00.000Z';
    for (const wordId of ['hsk-1-ni', 'custom-1']) {
      expect(await getProgress(db, wordId)).toMatchObject({ status: 'LEARNING', memoryLevel: 1, nextReviewAt: dueAt });
    }

    const tables = ['user_vocabulary_progress', 'review_log', 'daily_stats', 'xp_events'];
    const snapshot = () => tables.map(table => sqlite.prepare(`SELECT * FROM ${table}`).all());
    const existingRecords = snapshot();
    const [, , ...laterIntervals] = schedule.intervalMinutes;
    const updated: ReviewSchedule = { intervalMinutes: [60, 120, ...laterIntervals] };
    await saveReviewSchedule(db, updated);
    expect(snapshot()).toEqual(existingRecords);

    vi.setSystemTime(new Date(dueAt));
    const answer = { correct: true, responseTimeMs: 6000 };
    const nextReviewAt = '2026-12-10T14:45:00.000Z';
    expect(await reviewWord(db, 'hsk-1-ni', answer)).toMatchObject({ memoryLevel: 2, nextReviewAt });
    expect(await getProgress(db, 'hsk-1-ni')).toMatchObject({ memoryLevel: 2, nextReviewAt });
    expect(sqlite.prepare('SELECT next_review_at FROM review_log WHERE vocabulary_id=?').get('hsk-1-ni'))
      .toEqual({ next_review_at: nextReviewAt });

    const reviewedRecords = snapshot();
    await saveReviewSchedule(db, null);
    expect(snapshot()).toEqual(reviewedRecords);
    expect(await reviewWord(db, 'custom-1', answer)).toMatchObject({
      memoryLevel: 2, nextReviewAt: '2026-12-11T12:45:00.000Z',
    });
  } finally {
    sqlite.close();
  }
});
