/**
 * SM-2 Spaced Repetition Algorithm
 * Ratings:
 *  - quality = 1 ("Needs Revision" / আবার পড়তে হবে) -> resets repetitions, interval = 1 day
 *  - quality = 3 ("Hard / Familiar") -> modest interval growth
 *  - quality = 5 ("Known" / ভালোভাবে জানা) -> standard SM-2 expansion
 */
export interface SRState {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  nextReviewAt: string;
}

export function calculateNextReview(
  current: Pick<SRState, 'easeFactor' | 'intervalDays' | 'repetitions'>,
  quality: 1 | 3 | 4 | 5,
  now: Date = new Date()
): SRState {
  let easeFactor = Number.isFinite(current.easeFactor) ? current.easeFactor : 2.5;
  let intervalDays = Number.isFinite(current.intervalDays) ? current.intervalDays : 0;
  let repetitions = Number.isFinite(current.repetitions) ? current.repetitions : 0;

  if (quality < 3) {
    repetitions = 0;
    intervalDays = 1;
  } else {
    if (repetitions === 0) {
      intervalDays = 1;
    } else if (repetitions === 1) {
      intervalDays = 6;
    } else {
      intervalDays = Math.round(intervalDays * easeFactor);
    }
    repetitions += 1;
  }

  easeFactor = easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  if (easeFactor < 1.3) easeFactor = 1.3;
  if (easeFactor > 4.0) easeFactor = 4.0;
  easeFactor = Math.round(easeFactor * 100) / 100;

  const next = new Date(now.getTime() + intervalDays * 24 * 60 * 60 * 1000);
  return {
    easeFactor,
    intervalDays,
    repetitions,
    nextReviewAt: next.toISOString(),
  };
}

export function isDueForReview(nextReviewAt: string, now: Date = new Date()): boolean {
  const ts = Date.parse(nextReviewAt);
  if (Number.isNaN(ts)) return true;
  return ts <= now.getTime();
}
