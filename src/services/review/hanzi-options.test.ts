import { describe, expect, it } from 'vitest';

import { buildReviewHanziOptions, reviewMeaningPrompt, type ReviewHanziCandidate } from './hanzi-options';

const word = (id: string, simplified: string, primaryMeaningVi: string, traditional = simplified, hskBand: 1 | 2 = 1): ReviewHanziCandidate => ({ id, simplified, traditional, primaryMeaningVi, hskBand });
const target = word('target', '好', 'tốt; tốt lành');
const safe = [word('book', '书', 'sách', '書'), word('water', '水', 'nước'), word('cat', '猫', 'mèo', '貓')];

describe('meaning-to-Hanzi recognition choices', () => {
  it('fills one-word decks with permitted real catalog distractors, without pinyin or meanings', () => {
    const options = buildReviewHanziOptions(target, [target, target], safe);
    expect(options).toHaveLength(4);
    expect(new Set(options)).toEqual(new Set(['好', '书', '水', '猫']));
    expect(options.every(option => /^\p{Script=Han}+$/u.test(option))).toBe(true);
  });
  it('excludes duplicate scripts and synonyms, including conflicting alternate catalog records', () => {
    const ambiguous = [word('synonym', '良', 'TỐT'), word('same-script', '好', 'ưa thích'), word('polyphone', '行', 'tốt lành'), word('duplicate', '良', 'lương thiện')];
    expect(buildReviewHanziOptions(target, ambiguous, safe)).toEqual(buildReviewHanziOptions(target, [], safe));
  });
  it('uses traditional choices and other bands only when necessary', () => {
    const options = buildReviewHanziOptions(target, [], [...safe.slice(0, 2), word('cat', '猫', 'mèo', '貓', 2)], true);
    expect(new Set(options)).toEqual(new Set(['好', '書', '水', '貓']));
  });
  it('accepts valid simplified distractors without optional traditional metadata', () => {
    expect(buildReviewHanziOptions({ ...target, traditional: '' }, [], safe.map(row => ({ ...row, traditional: undefined })))).toHaveLength(4);
  });
  it('refuses incomplete or invalid questions rather than inventing choices', () => {
    expect(buildReviewHanziOptions(target, [], safe.slice(0, 2))).toEqual([]);
    expect(buildReviewHanziOptions(word('bad', '好 hǎo', 'tốt'), [], safe)).toEqual([]);
    expect(buildReviewHanziOptions(word('empty', '好', '好'), [], safe)).toEqual([]);
  });
  it('removes embedded Hanzi from the Vietnamese prompt', () => {
    expect(reviewMeaningPrompt('tốt (好)')).toBe('tốt');
  });
});
