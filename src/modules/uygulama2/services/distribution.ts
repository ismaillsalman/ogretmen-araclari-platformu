/**
 * Toplam puan doğrulama ve 6 ölçüt arasında gerçekçi rastgele dağıtım algoritması.
 * Saf ve yan etkisiz fonksiyonlardan oluşur.
 */

export const DEFAULT_COUNT = 6;
export const DEFAULT_MIN = 1;
export const DEFAULT_MAX = 3;

export interface ValidationResult {
  valid: boolean;
  value: number | null;
  error: string | null;
}

export interface DistributeScoreOptions {
  count?: number;
  min?: number;
  max?: number;
  previous?: number[] | null;
  alpha?: number;
  rng?: () => number;
}

export function validateTotalScore(
  rawValue: unknown,
  count: number = DEFAULT_COUNT,
  min: number = DEFAULT_MIN,
  max: number = DEFAULT_MAX
): ValidationResult {
  const minTotal = count * min;
  const maxTotal = count * max;
  const errMsg = `Toplam puan ${minTotal} ile ${maxTotal} arasında olmalı`;

  if (rawValue === null || rawValue === undefined || typeof rawValue === 'boolean') {
    return { valid: false, value: null, error: errMsg };
  }

  let parsed: number;
  if (typeof rawValue === 'number') {
    if (!Number.isInteger(rawValue)) {
      return { valid: false, value: null, error: errMsg };
    }
    parsed = rawValue;
  } else if (typeof rawValue === 'string') {
    const trimmed = rawValue.trim();
    if (!/^-?\d+$/.test(trimmed)) {
      return { valid: false, value: null, error: errMsg };
    }
    parsed = Number(trimmed);
  } else {
    return { valid: false, value: null, error: errMsg };
  }

  if (!Number.isInteger(parsed) || parsed < minTotal || parsed > maxTotal) {
    return { valid: false, value: null, error: errMsg };
  }

  return { valid: true, value: parsed, error: null };
}

export function getAllValidDistributions(
  total: number,
  count: number = DEFAULT_COUNT,
  min: number = DEFAULT_MIN,
  max: number = DEFAULT_MAX
): number[][] {
  if (!Number.isInteger(total) || total < count * min || total > count * max) {
    return [];
  }

  const results: number[][] = [];
  const current = new Array<number>(count);

  function backtrack(index: number, remaining: number): void {
    if (index === count) {
      if (remaining === 0) {
        results.push(current.slice());
      }
      return;
    }

    const leftSlots = count - index - 1;
    const minPossible = Math.max(min, remaining - leftSlots * max);
    const maxPossible = Math.min(max, remaining - leftSlots * min);

    for (let val = minPossible; val <= maxPossible; val++) {
      current[index] = val;
      backtrack(index + 1, remaining - val);
    }
  }

  backtrack(0, total);
  return results;
}

function arraysEqual(a: number[] | null | undefined, b: number[] | null | undefined): boolean {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
    return false;
  }
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function distributeScore(
  total: number | string,
  options: DistributeScoreOptions = {}
): number[] {
  const count = typeof options.count === 'number' ? options.count : DEFAULT_COUNT;
  const min = typeof options.min === 'number' ? options.min : DEFAULT_MIN;
  const max = typeof options.max === 'number' ? options.max : DEFAULT_MAX;
  const previous = options.previous || null;
  const alpha = typeof options.alpha === 'number' ? options.alpha : 0.45;
  const rng = typeof options.rng === 'function' ? options.rng : Math.random;

  const check = validateTotalScore(total, count, min, max);
  if (!check.valid || check.value === null) {
    throw new RangeError(check.error || 'Geçersiz toplam puan');
  }

  const target = check.value;

  if (target === count * min) {
    return new Array<number>(count).fill(min);
  }
  if (target === count * max) {
    return new Array<number>(count).fill(max);
  }

  if (count <= 8 && max - min + 1 <= 5) {
    let candidates = getAllValidDistributions(target, count, min, max);
    if (Array.isArray(previous) && previous.length === count && candidates.length > 1) {
      const filtered = candidates.filter((tuple) => !arraysEqual(tuple, previous));
      if (filtered.length > 0) {
        candidates = filtered;
      }
    }

    const mean = target / count;
    const weights = new Array<number>(candidates.length);
    let totalWeight = 0;

    for (let i = 0; i < candidates.length; i++) {
      const tuple = candidates[i];
      let ssd = 0;
      for (let j = 0; j < count; j++) {
        const diff = tuple[j] - mean;
        ssd += diff * diff;
      }
      const w = Math.exp(-alpha * ssd);
      weights[i] = w;
      totalWeight += w;
    }

    const r = rng() * totalWeight;
    let cumulative = 0;
    for (let k = 0; k < candidates.length; k++) {
      cumulative += weights[k];
      if (r <= cumulative) {
        return candidates[k].slice();
      }
    }
    return candidates[candidates.length - 1].slice();
  }

  const arr = new Array<number>(count).fill(min);
  let rem = target - count * min;
  while (rem > 0) {
    const idx = Math.floor(rng() * count);
    if (arr[idx] < max) {
      arr[idx]++;
      rem--;
    }
  }
  return arr;
}

export function sumScores(scores: Array<number | null | undefined> | null | undefined): {
  sum: number | null;
  filledCount: number;
  isComplete: boolean;
} {
  if (!Array.isArray(scores)) {
    return { sum: null, filledCount: 0, isComplete: false };
  }
  let sum = 0;
  let filledCount = 0;
  for (let i = 0; i < scores.length; i++) {
    const v = scores[i];
    if (typeof v === 'number' && Number.isFinite(v)) {
      sum += v;
      filledCount++;
    }
  }
  return {
    sum: filledCount > 0 ? sum : null,
    filledCount,
    isComplete: filledCount === scores.length && scores.length > 0,
  };
}
