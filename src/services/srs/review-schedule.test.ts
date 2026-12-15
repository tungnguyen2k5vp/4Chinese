import { describe, expect, it } from "vitest";

import { DEFAULT_REVIEW_SCHEDULE, normalizeReviewSchedule } from "./review-schedule";

describe("review schedule validation", () => {
  const defaults = [30, 1440, 2880, 4320, 7200, 11520, 23040, 43200, 86400, 172800];

  it("keeps the existing defaults and accepts equal intervals and both bounds", () => {
    expect(DEFAULT_REVIEW_SCHEDULE.intervalMinutes).toEqual(defaults);
    const intervalMinutes = [1, 1, ...defaults.slice(2, 9), 525_600];
    expect(normalizeReviewSchedule({ intervalMinutes })).toEqual({ intervalMinutes });
  });

  it.each([
    null,
    {},
    { intervalMinutes: defaults.slice(0, -1) },
    { intervalMinutes: [...defaults, 200_000] },
    { intervalMinutes: Array(10) },
    ...[0, 1.5, "30", Number.POSITIVE_INFINITY, 525_601, 60].map((invalid) => ({
      intervalMinutes: [...defaults.slice(0, -1), invalid],
    })),
  ])("rejects the entire invalid schedule %#", (value) => {
    expect(normalizeReviewSchedule(value)).toBeNull();
  });
});
