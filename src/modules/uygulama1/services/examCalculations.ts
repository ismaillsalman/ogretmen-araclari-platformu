export interface ExamQuestionInput {
  questionIndex: number;
  maxScore: number;
  outcomeText: string;
}

export interface ExamStudentInput {
  studentId: string;
  studentNo: string;
  fullName: string;
  scores: number[];
  totalScore: number;
  isAbsent: boolean;
}

export interface QuestionAnalysisStat {
  questionIndex: number;
  maxScore: number;
  outcomeText: string;
  average: number;
  percentage: number;
}

export interface ExamAnalysisSummary {
  totalStudents: number;
  attendingCount: number;
  absentCount: number;
  passThreshold: 50 | 70;
  maxTotalScore: number;
  averageScore: number;
  averagePercentage: number;
  minScore: number;
  maxScore: number;
  successCount: number;
  successPercentage: number;
  questionStats: QuestionAnalysisStat[];
  distributionBuckets: {
    labels: string[];
    counts: number[];
    colors: string[];
  };
}

export function getPassThreshold(courseName: string): 50 | 70 {
  return /türkçe|turkce/i.test(courseName || '') ? 70 : 50;
}

export function computeExamAnalysis(
  students: ExamStudentInput[],
  questions: ExamQuestionInput[],
  courseName: string
): ExamAnalysisSummary {
  const passThreshold = getPassThreshold(courseName);
  const attending = students.filter((s) => !s.isAbsent);
  const maxTotalScore = questions.reduce((sum, q) => sum + (Number(q.maxScore) || 0), 0);

  if (attending.length === 0) {
    return {
      totalStudents: students.length,
      attendingCount: 0,
      absentCount: students.length,
      passThreshold,
      maxTotalScore,
      averageScore: 0,
      averagePercentage: 0,
      minScore: 0,
      maxScore: 0,
      successCount: 0,
      successPercentage: 0,
      questionStats: questions.map((q) => ({
        questionIndex: q.questionIndex,
        maxScore: q.maxScore,
        outcomeText: q.outcomeText,
        average: 0,
        percentage: 0,
      })),
      distributionBuckets: {
        labels: [],
        counts: [],
        colors: [],
      },
    };
  }

  const totals = attending.map((s) => s.totalScore);
  const averageScore = totals.reduce((a, b) => a + b, 0) / attending.length;
  const averagePercentage = maxTotalScore > 0 ? (averageScore / maxTotalScore) * 100 : 0;
  const maxScore = Math.max(...totals);
  const minScore = Math.min(...totals);
  const successCount = attending.filter(
    (s) => (maxTotalScore > 0 ? (s.totalScore / maxTotalScore) * 100 : 0) >= passThreshold
  ).length;
  const successPercentage = (successCount / attending.length) * 100;

  const questionStats: QuestionAnalysisStat[] = questions.map((q) => {
    const qMax = Number(q.maxScore) || 0;
    const qTotal = attending.reduce((sum, s) => sum + (s.scores[q.questionIndex] || 0), 0);
    const average = qTotal / attending.length;
    const percentage = qMax > 0 ? (average / qMax) * 100 : 0;
    return {
      questionIndex: q.questionIndex,
      maxScore: qMax,
      outcomeText: q.outcomeText,
      average,
      percentage,
    };
  });

  const isHighPass = passThreshold === 70;
  const labels = isHighPass
    ? ['0-69 (Başarısız)', '70-84 (Başarılı)', '85-100 (Üstün)']
    : ['0-49 (Kaldı)', '50-69 (Orta)', '70-84 (İyi)', '85-100 (Pekiyi)'];
  const counts = isHighPass ? [0, 0, 0] : [0, 0, 0, 0];
  const colors = isHighPass
    ? ['#ef4444', '#8b5cf6', '#10b981']
    : ['#ef4444', '#f59e0b', '#8b5cf6', '#10b981'];

  for (const s of attending) {
    const p = maxTotalScore > 0 ? (s.totalScore / maxTotalScore) * 100 : 0;
    if (isHighPass) {
      if (p < 70) counts[0]++;
      else if (p < 85) counts[1]++;
      else counts[2]++;
    } else {
      if (p < 50) counts[0]++;
      else if (p < 70) counts[1]++;
      else if (p < 85) counts[2]++;
      else counts[3]++;
    }
  }

  return {
    totalStudents: students.length,
    attendingCount: attending.length,
    absentCount: students.length - attending.length,
    passThreshold,
    maxTotalScore,
    averageScore,
    averagePercentage,
    minScore,
    maxScore,
    successCount,
    successPercentage,
    questionStats,
    distributionBuckets: { labels, counts, colors },
  };
}

export function calculateTymmLevel(val: number, max: number): 1 | 2 | 3 | 4 | '-' {
  if (max <= 0) return '-';
  const percent = (val / max) * 100;
  if (percent < 25) return 1;
  if (percent < 50) return 2;
  if (percent < 75) return 3;
  return 4;
}

export function distributeExamScores(
  targetTotal: number,
  maxScores: number[],
  rng: () => number = Math.random
): number[] {
  const totalMax = maxScores.reduce((a, b) => a + b, 0);
  const clampedTarget = Math.max(0, Math.min(Math.round(targetTotal), totalMax));
  const scores = new Array<number>(maxScores.length).fill(0);
  if (maxScores.length === 0 || clampedTarget === 0) return scores;

  let currentTotal = 0;
  let attempts = 0;
  while (currentTotal < clampedTarget && attempts < 10000) {
    const idx = Math.floor(rng() * maxScores.length);
    if (scores[idx] < maxScores[idx]) {
      scores[idx]++;
      currentTotal++;
    }
    attempts++;
  }

  if (currentTotal < clampedTarget) {
    for (let i = 0; i < maxScores.length && currentTotal < clampedTarget; i++) {
      while (scores[i] < maxScores[i] && currentTotal < clampedTarget) {
        scores[i]++;
        currentTotal++;
      }
    }
  }

  return scores;
}

export function distributeRubricCriteriaScores(
  targetTotal: number,
  limits: number[],
  weightedWithFloor = false,
  rng: () => number = Math.random
): number[] {
  const totalLimit = limits.reduce((a, b) => a + b, 0);
  const target = Math.max(0, Math.min(Math.round(targetTotal), totalLimit));
  const count = limits.length;
  if (count === 0 || target === 0) {
    return new Array<number>(count).fill(0);
  }

  let scores = new Array<number>(count).fill(0);
  let currentSum = 0;

  if (weightedWithFloor) {
    for (let i = 0; i < count; i++) {
      const minVal = Math.floor(limits[i] * 0.25);
      scores[i] = minVal;
      currentSum += minVal;
    }
    if (currentSum > target) {
      scores = new Array<number>(count).fill(0);
      currentSum = 0;
    }

    let attempts = 0;
    while (currentSum < target && attempts < 10000) {
      const rand = Math.floor(rng() * totalLimit);
      let cumulative = 0;
      let chosen = 0;
      for (let i = 0; i < count; i++) {
        cumulative += limits[i];
        if (rand < cumulative) {
          chosen = i;
          break;
        }
      }
      if (scores[chosen] < limits[chosen]) {
        scores[chosen]++;
        currentSum++;
      }
      attempts++;
    }
  } else {
    let attempts = 0;
    while (currentSum < target && attempts < 5000) {
      const r = Math.floor(rng() * count);
      if (scores[r] < limits[r]) {
        scores[r]++;
        currentSum++;
      }
      attempts++;
    }
  }

  if (currentSum < target) {
    for (let i = 0; i < count && currentSum < target; i++) {
      while (scores[i] < limits[i] && currentSum < target) {
        scores[i]++;
        currentSum++;
      }
    }
  }

  return scores;
}

export const PARTICIPATION_CRITERIA_GROUPS = [
  {
    group: 'DERSE HAZIRLIK',
    items: [
      'Kaynak bilgisi sorgulama',
      'Bilgi kaynaklarını kendisi bulur',
      'Bilgiyi nereden edineceğini bilir',
      'Derse araç-gereçleriyle gelir',
      'Derse hazırlıklı gelir',
    ],
  },
  {
    group: 'ET. KATILIM',
    items: [
      'Kendiliğinden söz alır',
      'Sorulduğunda konuşur',
      'Görüşleri özgündür',
      'Yeni sorular sorar',
      'Dinlediğini belli eder',
    ],
  },
  {
    group: 'ARAŞTIRMA',
    items: [
      'Çeşitli kaynaklara başvurur',
      'Farklı kaynakları araştırır',
      'Ödevlerine özenir',
      'Mantıklı çıkarım yapar',
      'Araştırmada genellemeye varır',
    ],
  },
  {
    group: 'UYGULAMA',
    items: [
      'Verilenlerden grafik/çizelgeler oluşturur',
      'Yönteme uygun deney yapar',
      'Derslere zamanında girer',
      'Dersin akışını bozmaz',
      'Ödevlerini zamanında hazırlar/sunar',
    ],
  },
];

export const PERFORMANCE_MODES = {
  mode5: {
    label: 'Ders İçi Katılım / Performans (5×20p)',
    headers: [
      'Ödevlerini zamanında yapma',
      'Ders içi etkinliklere katılım',
      'Dersteki tutum ve davranışları',
      'Ders araç ve gereçlerini yanında bulundurma',
      'Kurallara uyar ve olumlu davranış sergiler',
    ],
    limits: [20, 20, 20, 20, 20],
  },
  mode7: {
    label: 'Performans Görevi (6×10p + 1×40p)',
    headers: [
      'Ödeve uygun plan yapma / grup içinde uygun görev dağılımı yapma',
      'Ödev hazırlarken çeşitli kaynaklardan yararlanma',
      'Performans ödevi konusunun amaca uygun hazırlanması, toplanan bilgilerin analizi ve düzenlenmesi',
      'Ödev sunumunda eleştirel düşünce, akıcılık ve öz güven sergileme',
      'Raporun anlaşılır biçimde yazılması, yazım kuralları, içerik ve sayfa temizliği',
      'Performans ödevi konusunun materyalle desteklenmesi ve amacına uygun olması',
      'Ödev ile ilgili sorulara cevap verebilme',
    ],
    limits: [10, 10, 10, 10, 10, 40, 10],
  },
};

export const PROJECT_GROUPS = [
  {
    group: 'HAZIRLAMA SÜRECİ',
    fill: 'E0E7FF',
    items: ['Projenin amacını belirleme', 'Projeyi plana göre yapma', 'Kaynak taraması yapma'],
  },
  {
    group: 'İÇERİK',
    fill: 'E5E7EB',
    items: [
      'Araç gereçleri belirleme',
      'Bilgilerin doğruluğu',
      'Yöntem teknik uygunluğu',
      'Sonuçların değerlendirilmesi',
    ],
  },
  {
    group: 'SUNUM',
    fill: 'E0E7FF',
    items: [
      'Türkçeyi doğru kullanma',
      'Sorulara cevap verebilme',
      'Sunum materyali hazırlama',
    ],
  },
];

export const LISTENING_SPEAKING_CRITERIA = {
  listening: [
    'Dinlemeye/izlemeye hazırlık yapar',
    'Dinleme/izleme sürecinde dikkatini konuya yoğunlaştırarak ilgisini canlı tutabilir.',
    'Başkalarını rahatsız etmeden dinler/izler.',
    'Dinlediklerinin/izlediklerinin ana fikrini belirler.',
    'Dinlediklerinde/izlediklerinde ortaya konulan sorunları tespit eder.',
    'Dinlediklerinde/izlediklerinde tutarlılığı sorgular.',
    'Dinlediklerinde/izlediklerinde hareketle sorulan sorulara cevap verir.',
    'Amacına uygun doğru dinleme tekniklerini kullanır.',
    'Dinlediklerini / izlediklerini özetler.',
    'Dinlediklerini / izlediklerini değerlendirir.',
  ],
  speaking: [
    'Konuşmaya hazırlık yapar.',
    'Konuşma stratejilerini uygular.',
    'Kelime ve kavramları konu bağlamına uygun kullanır.',
    'Beden dilini etkili bir şekilde kullanır.',
    'Konuşmasında tonlama, vurgulama ve telaffuza dikkat eder.',
    'Akıcı ve anlaşılır bir dille konuşur.',
    'Konuşmasında konu bütünlüğünü sağlar.',
    'Dinleyicilerle göz teması kurar.',
    'Konuşma süresini verimli kullanır.',
    'Konuşmasını değerlendirir.',
  ],
};
