export type ReviewSchedule = {
  intervalMinutes: readonly [number, number, number, number, number, number, number, number, number, number];
};

export const DEFAULT_REVIEW_SCHEDULE: ReviewSchedule = {
  intervalMinutes: [30, 1440, 2880, 4320, 7200, 11520, 23040, 43200, 86400, 172800],
};

export const MAX_REVIEW_INTERVAL_MINUTES = 525_600;

export function isReviewSchedule(value: unknown): value is ReviewSchedule {
  if (
    !value || typeof value !== "object" || !("intervalMinutes" in value) ||
    !Array.isArray(value.intervalMinutes) ||
    value.intervalMinutes.length !== DEFAULT_REVIEW_SCHEDULE.intervalMinutes.length
  ) return false;

  let previous = 1;
  for (const minutes of value.intervalMinutes) {
    if (!Number.isInteger(minutes) || minutes < previous || minutes > MAX_REVIEW_INTERVAL_MINUTES) return false;
    previous = minutes;
  }
  return true;
}

export function normalizeReviewSchedule(value: unknown): ReviewSchedule | null {
  return isReviewSchedule(value) ? { intervalMinutes: [...value.intervalMinutes] } : null;
}
