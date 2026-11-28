import { describe, expect, it } from 'vitest';
import {
  calculateTymmLevel,
  computeExamAnalysis,
  distributeExamScores,
  distributeRubricCriteriaScores,
  getPassThreshold,
} from '../modules/uygulama1/services/examCalculations';

describe('App 1 exam calculations', () => {
  it('detects 70 pass threshold for Türkçe courses and 50 for others', () => {
    expect(getPassThreshold('Türkçe')).toBe(70);
    expect(getPassThreshold('8. Sınıf Turkce')).toBe(70);
    expect(getPassThreshold('Fen Bilimleri')).toBe(50);
    expect(getPassThreshold('Matematik')).toBe(50);
  });

  it('computes summary stats, question averages and distribution buckets accurately', () => {
    const questions = [
      { questionIndex: 0, maxScore: 50, outcomeText: 'Kazanım 1' },
      { questionIndex: 1, maxScore: 50, outcomeText: 'Kazanım 2' },
    ];
    const students = [
      { studentId: 's1', studentNo: '101', fullName: 'Ali', scores: [45, 45], totalScore: 90, isAbsent: false },
      { studentId: 's2', studentNo: '102', fullName: 'Ayşe', scores: [20, 20], totalScore: 40, isAbsent: false },
      { studentId: 's3', studentNo: '103', fullName: 'Can', scores: [0, 0], totalScore: 0, isAbsent: true },
    ];

    const res = computeExamAnalysis(students, questions, 'Fen Bilimleri');
    expect(res.totalStudents).toBe(3);
    expect(res.attendingCount).toBe(2);
    expect(res.absentCount).toBe(1);
    expect(res.passThreshold).toBe(50);
    expect(res.averageScore).toBe(65);
    expect(res.successCount).toBe(1);
    expect(res.successPercentage).toBe(50);
    expect(res.minScore).toBe(40);
    expect(res.maxScore).toBe(90);
    expect(res.questionStats[0].average).toBe(32.5);
    expect(res.questionStats[0].percentage).toBe(65);
    expect(res.distributionBuckets.counts).toEqual([1, 0, 0, 1]);
  });

  it('calculates TYMM 1..4 levels properly', () => {
    expect(calculateTymmLevel(10, 50)).toBe(1); // 20%
    expect(calculateTymmLevel(20, 50)).toBe(2); // 40%
    expect(calculateTymmLevel(30, 50)).toBe(3); // 60%
    expect(calculateTymmLevel(40, 50)).toBe(4); // 80%
    expect(calculateTymmLevel(10, 0)).toBe('-');
  });

  it('distributes exam scores within question max bounds and sums to target', () => {
    const maxes = [20, 20, 30, 30];
    const scores = distributeExamScores(76, maxes);
    expect(scores).toHaveLength(4);
    expect(scores.reduce((a, b) => a + b, 0)).toBe(76);
    scores.forEach((sc, i) => {
      expect(sc).toBeGreaterThanOrEqual(0);
      expect(sc).toBeLessThanOrEqual(maxes[i]);
    });
  });

  it('distributes weighted performance rubric scores respecting 40-point criterion limits', () => {
    const limits = [10, 10, 10, 10, 10, 40, 10];
    const scores = distributeRubricCriteriaScores(84, limits, true);
    expect(scores).toHaveLength(7);
    expect(scores.reduce((a, b) => a + b, 0)).toBe(84);
    scores.forEach((sc, i) => {
      expect(sc).toBeGreaterThanOrEqual(0);
      expect(sc).toBeLessThanOrEqual(limits[i]);
    });
  });
});
