export type UploadFormat =
  | 'ortaokul'
  | 'tr_ing_orta'
  | 'lise'
  | 'tr_ing_lise'
  | 'sadece_isim';

export type RubricFormType =
  | 'participation'
  | 'performance_high'
  | 'project'
  | 'listening';

export type MaarifScaleType = 'analytic_6x3' | 'holistic_5';

export interface UserSettingsRecord {
  id: string; // 'local_settings'
  theme: 'light' | 'dark';
  activeSchoolId: string;
  activeClassId: string;
  activeMaarifScaleId: string;
  activeExamSessionId: string;
  teacherName: string;
  schoolManager: string;
  educationYear: string;
  dismissedAnnouncements: string[];
  uiPrefs: {
    rubricCollapsed?: boolean;
    maarifSidebarCollapsed?: boolean;
    shellSidebarCollapsed?: boolean;
  };
  updatedAt: string;
}

export interface SchoolRecord {
  id: string;
  name: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface ClassRecord {
  id: string;
  schoolId: string;
  name: string;
  gradeLevel?: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface StudentRecord {
  id: string;
  classId: string;
  studentNo: string;
  fullName: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface ExamSessionRecord {
  id: string;
  classId: string;
  courseName: string;
  term: string;
  examNo: string;
  uploadFormat: UploadFormat;
  importedHeaders: string[];
  questionCount: number;
  showManagerSign: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ExamQuestionRecord {
  id: string;
  examSessionId: string;
  questionIndex: number;
  maxScore: number;
  outcomeText: string;
}

export interface ExamStudentScoreRecord {
  id: string;
  examSessionId: string;
  studentId: string;
  scores: number[];
  totalScore: number;
  isAbsent: boolean;
  rawScores: Record<string, string>;
  updatedAt: string;
}

export interface ExamRubricFormRecord {
  id: string;
  classId: string;
  formType: RubricFormType;
  mode: string;
  headerMeta: {
    schoolYearTitle?: string;
    courseInfoTitle?: string;
    teacherSign?: string;
    managerSign?: string;
  };
  criteriaJson: string[];
  scoresJson: Record<string, { criteriaScores: number[]; totalScore: number }>;
  updatedAt: string;
}

export interface ExamOutcomePoolRecord {
  id: string;
  courseName: string;
  outcomes: string[];
  updatedAt: string;
}

export interface AnalyticCriterion {
  id: string;
  name: string;
  descriptions: Record<1 | 2 | 3, string>;
}

export interface AnalyticRubric {
  criteriaHeader: string;
  levelsHeader: string;
  levels: Array<{ score: 1 | 2 | 3; label: string }>;
  criteria: AnalyticCriterion[];
}

export interface HolisticLevel {
  score: 1 | 2 | 3 | 4 | 5;
  label: string;
  items: string[];
}

export interface HolisticRubric {
  criteriaHeader: string;
  scoreHeader: string;
  levels: HolisticLevel[];
}

export interface MaarifScaleRecord {
  id: string;
  name: string;
  subtitle: string;
  scaleType: MaarifScaleType;
  rubricJson: AnalyticRubric | HolisticRubric;
  sortOrder: number;
  updatedAt: string;
}

export interface MaarifScaleClassSettingRecord {
  id: string;
  scaleId: string;
  classId: string;
  customTitle: string;
  updatedAt: string;
}

export interface MaarifEvaluationRecord {
  id: string;
  scaleId: string;
  classId: string;
  studentId: string;
  scores: (number | null)[] | null;
  holisticScore: number | null;
  isLocked: boolean;
  updatedAt: string;
}

export interface AppStatRecord {
  id: string;
  moduleKey: string;
  metricName: string;
  count: number;
  updatedAt: string;
}

export interface ContactMessageRecord {
  id: string;
  senderName: string;
  contactInfo: string;
  message: string;
  userAgent: string;
  createdAt: string;
}
