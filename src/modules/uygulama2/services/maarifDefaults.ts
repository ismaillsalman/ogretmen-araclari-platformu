import type {
  AnalyticRubric,
  HolisticRubric,
  MaarifEvaluationRecord,
  MaarifScaleClassSettingRecord,
  MaarifScaleRecord,
  MaarifScaleType,
  StudentRecord,
} from '../../../core/db/types';

export const DEFAULT_SCHOOL_ID = 'sch_default';
export const DEFAULT_SCHOOL_NAME = 'Varsayılan Okul';
export const DEFAULT_CLASS_ID = 'cls_6a';
export const DEFAULT_SCALE_ID = 'scale_tasarim_istasyonu';
export const DEFAULT_SCALE_NAME = 'Tasarım İstasyonu Süreç Değerlendirme';
export const HOLISTIC_SCALE_ID = 'scale_dinamometre_butuncul';
export const HOLISTIC_SCALE_NAME = 'Kendi Dinamometremizi Yapıyoruz';

export const EXCEL_COLORS = {
  titleBg: 'FF1F497D',
  titleText: 'FFFFFFFF',
  rubricHeaderBg: 'FFDCE6F1',
  tableHeaderBg: 'FF4F81BD',
  tableHeaderText: 'FFFFFFFF',
  level1Bg: 'FFF2DCDB',
  level2Bg: 'FFFFF2CC',
  level3Bg: 'FFE2EFDA',
  holistic5Bg: 'FFE2EFDA',
  holistic4Bg: 'FFEDF7ED',
  holistic3Bg: 'FFFFF2CC',
  holistic2Bg: 'FFFCE4D6',
  holistic1Bg: 'FFF2DCDB',
  black: 'FF000000',
} as const;

export const DEFAULT_RUBRIC: AnalyticRubric = {
  criteriaHeader: 'ÖLÇÜTLER',
  levelsHeader: 'Puan Kademeleri\nve\nAçıklamaları',
  levels: [
    { score: 1, label: 'Yetersiz (1 Puan)' },
    { score: 2, label: 'Geliştirilmeli (2 Puan)' },
    { score: 3, label: 'Yeterli (3 Puan)' },
  ],
  criteria: [
    {
      id: 'malzeme',
      name: 'Malzeme',
      descriptions: {
        1: 'Modeli oluşturmak için tamamen hatalı malzemeler seçilmiş.',
        2: 'Seçilen malzemeler modeli tasarlamak için yeterli değildir.',
        3: 'Seçilen malzemeler ile model eksiksiz ve doğru bir şekilde tasarlanmış.',
      },
    },
    {
      id: 'cizim',
      name: 'Çizim',
      descriptions: {
        1: 'Model oluşturmak için çizilen tasarım tamamen hatalıdır.',
        2: 'Model oluşturmak için çizilen tasarım da eksiklikler vardır.',
        3: 'Model oluşturmak için çizilen tasarım eksiksiz ve doğrudur.',
      },
    },
    {
      id: 'yapim_asamasi',
      name: 'Yapım Aşaması',
      descriptions: {
        1: 'Model çizim planına göre uygun bir şekilde oluşturulmamıştır.',
        2: 'Model ile çizim arasındaki eksik noktalar vardır.',
        3: 'Model ile çizim birbiriyle uyumludur.',
      },
    },
    {
      id: 'tasarim_dogrulugu',
      name: 'Tasarım Doğruluğu',
      descriptions: {
        1: 'Oluşturulan model gerçek duruma göre hatalıdır.',
        2: 'Oluşturulan modelin gerçek duruma göre eksiklikleri vardır.',
        3: 'Oluşturulan model, gerçek durumu eksiksiz ve doğru bir şekilde yansıtmaktadır.',
      },
    },
    {
      id: 'estetik',
      name: 'Estetik',
      descriptions: {
        1: 'Modelin görselliği gelişigüzel hazırlanmıştır.',
        2: 'Modelin görseli genel hatlarıyla güzel hazırlanmıştır.',
        3: 'Modelin görseli en ince ayrıntıları yansıtacak şekilde hazırlanmıştır.',
      },
    },
    {
      id: 'ozgunluk',
      name: 'Özgünlük',
      descriptions: {
        1: 'Modelin tasarımı bir kaynaktan kopyalanmıştır.',
        2: 'Modelin tasarımı sıradandır.',
        3: 'Model tasarımında özgün öğeler bulunmaktadır.',
      },
    },
  ],
};

export const DEFAULT_HOLISTIC_RUBRIC: HolisticRubric = {
  criteriaHeader: 'Ölçütler',
  scoreHeader: 'Alınan Puan',
  levels: [
    {
      score: 5,
      label: 'Çok iyi (5 puan)',
      items: [
        'Model için problem durumu eksiksiz ve doğru belirtilmiştir.',
        'Model ile ilgili alan yazın taraması eksiksiz ve doğru yapılmıştır.',
        'Gerekli veriler titizlikle toplanmıştır.',
        'Model yeterince özgündür.',
        'Modelin sunumu eksiksiz ve doğru yapılmıştır.',
        'Poster bilimsel ölçütlere uygun hazırlanmıştır.',
      ],
    },
    {
      score: 4,
      label: 'İyi (4 puan)',
      items: [
        'Model için problem durumu iyi bir şekilde belirtilmiştir.',
        'Model ile ilgili alan yazın taraması doğrudur ancak eksiklikler vardır.',
        'Gerekli veriler toplanmıştır.',
        'Model yeterince özgün değildir.',
        'Modelin sunumu yeterince iyidir.',
        'Modelde bazı eksiklikler vardır ancak model hatalı değildir.',
      ],
    },
    {
      score: 3,
      label: 'Yeterli (3 puan)',
      items: [
        'Model için problem durumu yeterli düzeyde vardır.',
        'Model ile ilgili alan yazın taramasında eksiklikler ve hatalar vardır.',
        'Veriler toplanırken yeterli önem gösterilmemiştir.',
        'Model sıradandır.',
        'Model sunumunda eksiklikler vardır.',
        'Modelde birçok eksiklik vardır.',
      ],
    },
    {
      score: 2,
      label: 'Geliştirilmeli (2 puan)',
      items: [
        'Model için problem durumu vardır ancak net olarak anlaşılamamaktadır.',
        'Model ile ilgili alan yazın taraması genel ağ adreslerinden kopyalanan bilgiler şeklindendir.',
        'Veriler toplanırken titiz davranılmamıştır.',
        'Model yetersizdir.',
        'Model sunumunda eksiklikler ve hatalar vardır.',
        'Hazırlanan modelde birçok eksiklik ve bilimsel hata vardır.',
      ],
    },
    {
      score: 1,
      label: 'Yetersiz (1 puan)',
      items: [
        'Model için problem durumu tam olarak belirtilmemiştir.',
        'Model ile ilgili alan yazın taraması yoktur.',
        'Uydurma veriler kullanılmıştır.',
        'Model sunumu yapılmamıştır.',
        'Model hazırlanmamıştır.',
      ],
    },
  ],
};

export function cloneDeep<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function getSchoolTitlePrefix(schoolName?: string, upperCase = false): string {
  const cleanSchool = String(schoolName || '').trim();
  if (!cleanSchool || cleanSchool === DEFAULT_SCHOOL_NAME) {
    return '';
  }
  const formatted = upperCase ? cleanSchool.toLocaleUpperCase('tr-TR') : cleanSchool;
  return `${formatted} — `;
}

export function buildDefaultTitle(className?: string, schoolName?: string): string {
  const cleanName = String(className || '').trim();
  const prefix = getSchoolTitlePrefix(schoolName, true);
  if (!cleanName) {
    return `${prefix}TASARIM İSTASYONU SÜREÇ DEĞERLENDİRME ÖLÇEĞİ GÜNEŞ SİSTEMİ MODELİ`;
  }
  return `${prefix}TASARIM İSTASYONU SÜREÇ DEĞERLENDİRME ÖLÇEĞİ ${cleanName} GÜNEŞ SİSTEMİ MODELİ`;
}

export function buildHolisticDefaultTitle(className?: string, schoolName?: string): string {
  const cleanName = String(className || '').trim();
  const prefix = getSchoolTitlePrefix(schoolName, false);
  const base = '5. SINIF 2. ÜNİTE — Kendi Dinamometremizi Yapıyoruz Bütüncül Puanlama Anahtarı';
  return prefix + (cleanName ? `${base} (${cleanName})` : base);
}

export function buildScaleDefaultTitle(
  scaleName?: string,
  className?: string,
  scaleType: MaarifScaleType = 'analytic_6x3',
  schoolName?: string
): string {
  const cleanScale = String(scaleName || '').trim();
  const cleanClass = String(className || '').trim();
  if (!cleanScale || cleanScale === DEFAULT_SCALE_NAME) {
    return buildDefaultTitle(cleanClass, schoolName);
  }
  if (cleanScale === HOLISTIC_SCALE_NAME) {
    return buildHolisticDefaultTitle(cleanClass, schoolName);
  }
  if (scaleType === 'holistic_5') {
    const hPrefix = getSchoolTitlePrefix(schoolName, false);
    return (
      hPrefix +
      (cleanClass
        ? `${cleanScale} Bütüncül Puanlama Anahtarı (${cleanClass})`
        : `${cleanScale} Bütüncül Puanlama Anahtarı`)
    );
  }
  const aPrefix = getSchoolTitlePrefix(schoolName, true);
  const upper = cleanScale.toLocaleUpperCase('tr-TR');
  return aPrefix + (cleanClass ? `${upper} — ${cleanClass}` : upper);
}

export function createMaarifScale(options: {
  id?: string;
  name?: string;
  subtitle?: string;
  scaleType?: MaarifScaleType;
  rubricJson?: AnalyticRubric | HolisticRubric;
  sortOrder?: number;
}): MaarifScaleRecord {
  const type: MaarifScaleType = options.scaleType === 'holistic_5' ? 'holistic_5' : 'analytic_6x3';
  const defaultSub = type === 'holistic_5' ? 'Bütüncül · 1–5 Puan' : '6 Ölçüt · 1–3 Puan';
  const defaultRubric = type === 'holistic_5' ? DEFAULT_HOLISTIC_RUBRIC : DEFAULT_RUBRIC;
  return {
    id: options.id || generateId('scale'),
    name: String(options.name || 'Yeni Ölçek').trim() || 'Yeni Ölçek',
    subtitle: (options.subtitle !== undefined ? String(options.subtitle).trim() : '') || defaultSub,
    scaleType: type,
    rubricJson: cloneDeep(options.rubricJson || defaultRubric),
    sortOrder: options.sortOrder ?? 0,
    updatedAt: new Date().toISOString(),
  };
}

export function createDefaultMaarifSeed(): {
  scales: MaarifScaleRecord[];
  classSettings: MaarifScaleClassSettingRecord[];
  evaluations: MaarifEvaluationRecord[];
  sampleStudents: Omit<StudentRecord, 'createdAt' | 'updatedAt'>[];
} {
  const now = new Date().toISOString();
  const sampleStudents = [
    { id: 'stu_sample_1', classId: DEFAULT_CLASS_ID, studentNo: '104', fullName: 'Ayşe Yılmaz', sortOrder: 0 },
    { id: 'stu_sample_2', classId: DEFAULT_CLASS_ID, studentNo: '108', fullName: 'Mehmet Kaya', sortOrder: 1 },
    { id: 'stu_sample_3', classId: DEFAULT_CLASS_ID, studentNo: '112', fullName: 'Zeynep Şahin', sortOrder: 2 },
    { id: 'stu_sample_4', classId: DEFAULT_CLASS_ID, studentNo: '115', fullName: 'Emirhan Çelik', sortOrder: 3 },
    { id: 'stu_sample_5', classId: DEFAULT_CLASS_ID, studentNo: '119', fullName: 'Elif Güneş', sortOrder: 4 },
    { id: 'stu_sample_6', classId: DEFAULT_CLASS_ID, studentNo: '124', fullName: 'İbrahim Öztürk', sortOrder: 5 },
    { id: 'stu_sample_7', classId: DEFAULT_CLASS_ID, studentNo: '129', fullName: 'Yağmur Aydın', sortOrder: 6 },
    { id: 'stu_sample_8', classId: DEFAULT_CLASS_ID, studentNo: '133', fullName: 'Kerem Işık', sortOrder: 7 },
  ];

  const defaultScale = createMaarifScale({
    id: DEFAULT_SCALE_ID,
    name: DEFAULT_SCALE_NAME,
    subtitle: '6 Ölçüt · 1–3 Puan',
    scaleType: 'analytic_6x3',
    rubricJson: DEFAULT_RUBRIC,
    sortOrder: 0,
  });

  const holisticScale = createMaarifScale({
    id: HOLISTIC_SCALE_ID,
    name: HOLISTIC_SCALE_NAME,
    subtitle: 'Bütüncül · 1–5 Puan',
    scaleType: 'holistic_5',
    rubricJson: DEFAULT_HOLISTIC_RUBRIC,
    sortOrder: 1,
  });

  const sampleScores: Record<string, (number | null)[]> = {
    stu_sample_1: [3, 3, 3, 3, 3, 3],
    stu_sample_2: [3, 3, 2, 3, 3, 2],
    stu_sample_3: [3, 2, 3, 2, 3, 2],
    stu_sample_4: [2, 2, 3, 2, 2, 2],
    stu_sample_5: [2, 2, 2, 2, 2, 2],
    stu_sample_6: [1, 2, 1, 2, 1, 1],
    stu_sample_7: [null, null, null, null, null, null],
    stu_sample_8: [null, null, null, null, null, null],
  };

  const evaluations: MaarifEvaluationRecord[] = sampleStudents.map((st) => ({
    id: `${DEFAULT_SCALE_ID}__${DEFAULT_CLASS_ID}__${st.id}`,
    scaleId: DEFAULT_SCALE_ID,
    classId: DEFAULT_CLASS_ID,
    studentId: st.id,
    scores: sampleScores[st.id],
    holisticScore: null,
    isLocked: false,
    updatedAt: now,
  }));

  const classSettings: MaarifScaleClassSettingRecord[] = [
    {
      id: `${DEFAULT_SCALE_ID}__${DEFAULT_CLASS_ID}`,
      scaleId: DEFAULT_SCALE_ID,
      classId: DEFAULT_CLASS_ID,
      customTitle: buildDefaultTitle('6-A', DEFAULT_SCHOOL_NAME),
      updatedAt: now,
    },
  ];

  return {
    scales: [defaultScale, holisticScale],
    classSettings,
    evaluations,
    sampleStudents,
  };
}
