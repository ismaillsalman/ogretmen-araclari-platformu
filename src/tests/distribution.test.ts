import { describe, expect, it } from 'vitest';
import {
  distributeScore,
  sumScores,
  validateTotalScore,
} from '../modules/uygulama2/services/distribution';

describe('Maarif distribution', () => {
  it('accepts integers 6..18 and rejects out-of-range or non-integers', () => {
    for (let n = 6; n <= 18; n++) {
      const res = validateTotalScore(n);
      expect(res.valid).toBe(true);
      expect(res.value).toBe(n);
      expect(res.error).toBeNull();

      const strRes = validateTotalScore(` ${n} `);
      expect(strRes.valid).toBe(true);
      expect(strRes.value).toBe(n);
    }

    const invalidCases = [
      5,
      19,
      0,
      -3,
      12.5,
      NaN,
      Infinity,
      '',
      '  ',
      'abc',
      '15.0',
      '15a',
      null,
      undefined,
      true,
    ];
    for (const bad of invalidCases) {
      const res = validateTotalScore(bad);
      expect(res.valid).toBe(false);
      expect(res.error).toBe('Toplam puan 6 ile 18 arasında olmalı');
    }
  });

  it('produces exact mathematical results for edge totals 6, 7, 17, 18', () => {
    expect(distributeScore(6)).toEqual([1, 1, 1, 1, 1, 1]);
    expect(distributeScore(18)).toEqual([3, 3, 3, 3, 3, 3]);

    for (let i = 0; i < 60; i++) {
      const seven = distributeScore(7);
      expect(seven).toHaveLength(6);
      expect(seven.reduce((a, b) => a + b, 0)).toBe(7);
      expect(seven.filter((x) => x === 2)).toHaveLength(1);
      expect(seven.filter((x) => x === 1)).toHaveLength(5);

      const seventeen = distributeScore(17);
      expect(seventeen).toHaveLength(6);
      expect(seventeen.reduce((a, b) => a + b, 0)).toBe(17);
      expect(seventeen.filter((x) => x === 2)).toHaveLength(1);
      expect(seventeen.filter((x) => x === 3)).toHaveLength(5);
    }
  });

  it('returns 6 integers in [1,3] summing to target across all totals 6..18', () => {
    for (let total = 6; total <= 18; total++) {
      for (let run = 0; run < 80; run++) {
        const scores = distributeScore(total);
        expect(scores).toHaveLength(6);
        let sum = 0;
        for (const s of scores) {
          expect(Number.isInteger(s)).toBe(true);
          expect(s >= 1 && s <= 3).toBe(true);
          sum += s;
        }
        expect(sum).toBe(total);
      }
    }
  });

  it('avoids repeating previous distribution and shows variety for intermediate totals', () => {
    for (let total = 7; total <= 17; total++) {
      const first = distributeScore(total);
      const seen = new Set([first.join(',')]);
      let prev = first;
      for (let i = 0; i < 25; i++) {
        const next = distributeScore(total, { previous: prev });
        expect(next).not.toEqual(prev);
        seen.add(next.join(','));
        prev = next;
      }
      expect(seen.size).toBeGreaterThanOrEqual(4);
    }
  });

  it('throws RangeError for invalid totals', () => {
    expect(() => distributeScore(5)).toThrow(RangeError);
    expect(() => distributeScore(20)).toThrow(RangeError);
  });

  it('computes partial and complete sums accurately', () => {
    expect(sumScores([null, null, null, null, null, null])).toEqual({
      sum: null,
      filledCount: 0,
      isComplete: false,
    });
    expect(sumScores([3, null, 2, null, null, null])).toEqual({
      sum: 5,
      filledCount: 2,
      isComplete: false,
    });
    expect(sumScores([3, 2, 3, 2, 1, 3])).toEqual({
      sum: 14,
      filledCount: 6,
      isComplete: true,
    });
  });
});
