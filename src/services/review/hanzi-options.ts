import type { Vocabulary } from '@/types/models';

export type ReviewHanziCandidate = Pick<Vocabulary, 'id' | 'primaryMeaningVi' | 'hskBand'> & Partial<Pick<Vocabulary, 'simplified' | 'traditional'>>;
const normalize = (value: string) => value.normalize('NFKC').trim().toLocaleLowerCase('vi').replace(/\s+/gu, ' ');
const script = (value = '') => value.normalize('NFKC').replace(/\s/gu, '');
const meaningParts = (value: string) => normalize(value).split(/[,;／/|，；]/u).map(part => part.trim()).filter(Boolean);

/** The prompt never displays embedded Chinese supplied in an imported meaning. */
export const reviewMeaningPrompt = (value: string) => value.replace(/\p{Script=Han}+/gu, '').replace(/[()（）]\s*[()（）]/gu, '').trim();

/** Conservative four-choice recognition: shared meaning senses and either script are never distractors. */
export function buildReviewHanziOptions(target: ReviewHanziCandidate, session: ReviewHanziCandidate[], catalog: ReviewHanziCandidate[], traditional = false): string[] {
  const display = (row: ReviewHanziCandidate) => script(traditional ? row.traditional || row.simplified : row.simplified);
  const correct = display(target);
  if (!/^[\p{Script=Han}·]+$/u.test(correct) || !/[\p{Script=Latin}]/u.test(reviewMeaningPrompt(target.primaryMeaningVi))) return [];
  const meanings = new Set(meaningParts(reviewMeaningPrompt(target.primaryMeaningVi)));
  const all = [...session, ...catalog];
  const forbidden = new Set([script(target.simplified), script(target.traditional)].filter(Boolean));
  for (const row of all) {
    if (row.id === target.id || meaningParts(reviewMeaningPrompt(row.primaryMeaningVi)).some(part => meanings.has(part))) {
      for (const value of [script(row.simplified), script(row.traditional)]) if (value) forbidden.add(value);
    }
  }
  const choices = [correct];
  const seen = new Set(forbidden);
  const usedMeanings = new Set(meanings);
  for (const sameBand of [true, false]) {
    for (const row of all) {
      if (sameBand && String(row.hskBand) !== String(target.hskBand)) continue;
      const value = display(row);
      const senses = meaningParts(reviewMeaningPrompt(row.primaryMeaningVi));
      if (!row.primaryMeaningVi.trim() || !/^[\p{Script=Han}·]+$/u.test(value) || seen.has(value)
        || forbidden.has(script(row.simplified)) || forbidden.has(script(row.traditional))
        || senses.some(part => usedMeanings.has(part))) continue;
      senses.forEach(part => usedMeanings.add(part));
      seen.add(value); choices.push(value);
      if (choices.length === 4) {
        const offset = Array.from(target.id).reduce((sum, char) => sum + char.codePointAt(0)!, 0) % 4;
        return [...choices.slice(offset), ...choices.slice(0, offset)];
      }
    }
  }
  return [];
}
