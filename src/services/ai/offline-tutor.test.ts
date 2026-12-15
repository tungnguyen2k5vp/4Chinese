import { describe, expect, it } from 'vitest';

import { findTutorNote } from './offline-tutor';

describe('offline Chinese tutor', () => {
  it('distinguishes comparison, vocabulary, grammar and missing material', () => {
    expect(findTutorNote('Phân biệt 再 và 又')?.detail).toContain('yòu');
    expect(findTutorNote('ca phe')?.example).toContain('咖啡');
    expect(findTutorNote('Dùng 吗 thế nào?')?.example).toContain('吗');
    expect(findTutorNote('không có mục tương ứng')).toBeNull();
  });
});
