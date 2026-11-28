import { env } from './env';

export interface AppModuleDefinition {
  id: 'uygulama1' | 'uygulama2' | 'uygulama3';
  path: string;
  title: string;
  shortTitle: string;
  description: string;
  dbPrefix: string;
  accentColor: 'violet' | 'blue' | 'emerald';
  enabled: boolean;
  badge?: string;
}

export const MODULE_REGISTRY: AppModuleDefinition[] = [
  {
    id: 'uygulama1',
    path: '/uygulama1',
    title: 'Sınav Analizim',
    shortTitle: 'Sınav Analizi',
    description:
      'e-Okul uyumlu yazılı analizi, kazanım raporları (TYMM), PDF/Word çıktıları ve ders içi/proje/performans/dinleme ölçekleri.',
    dbPrefix: 'exam_',
    accentColor: 'violet',
    enabled: env.enableApp1,
    badge: 'Modül 1',
  },
  {
    id: 'uygulama2',
    path: '/uygulama2',
    title: 'Maarif Değerlendirme Ölçekleri',
    shortTitle: 'Maarif Ölçekleri',
    description:
      '6×3 analitik ve 1–5 bütüncül süreç değerlendirme ölçekleri, akıllı puan dağıtımı ve biçimli Excel (.xlsx) çıktıları.',
    dbPrefix: 'maarif_',
    accentColor: 'blue',
    enabled: env.enableApp2,
    badge: 'Modül 2',
  },
  {
    id: 'uygulama3',
    path: '/uygulama3',
    title: 'Yeni Modül Şablonu',
    shortTitle: 'Uygulama 3',
    description:
      'Ortak okul, sınıf ve öğrenci havuzuna bağlı 3. uygulama için hazır modüler genişletme alanı (app3_*).',
    dbPrefix: 'app3_',
    accentColor: 'emerald',
    enabled: env.enableApp3,
    badge: 'Hazır Slot',
  },
];

export function getEnabledModules(): AppModuleDefinition[] {
  return MODULE_REGISTRY.filter((m) => m.enabled);
}
