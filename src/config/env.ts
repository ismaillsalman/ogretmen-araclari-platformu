export const env = {
  appName: import.meta.env.VITE_APP_NAME || 'Öğretmen Araçları Platformu',
  appUrl: import.meta.env.VITE_APP_URL || 'http://localhost:5173',
  appEnv: import.meta.env.VITE_APP_ENV || 'development',
  enableApp1: (import.meta.env.VITE_ENABLE_APP1 ?? 'true') !== 'false',
  enableApp2: (import.meta.env.VITE_ENABLE_APP2 ?? 'true') !== 'false',
  enableApp3: (import.meta.env.VITE_ENABLE_APP3 ?? 'false') === 'true',
  supabaseUrl: (import.meta.env.VITE_SUPABASE_URL || '').trim(),
  supabaseAnonKey: (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim(),
  localDbName: import.meta.env.VITE_LOCAL_DB_NAME || 'birlesme_unified_db',
  localDbVersion: Number(import.meta.env.VITE_LOCAL_DB_VERSION || '1') || 1,
  gaMeasurementId: (import.meta.env.VITE_GA_MEASUREMENT_ID || '').trim(),
  guideYoutubeUrl:
    (import.meta.env.VITE_GUIDE_YOUTUBE_URL || '').trim() ||
    'https://www.youtube.com/embed/qDWnNBiQn4g',
} as const;

export const isCloudConfigured = Boolean(env.supabaseUrl && env.supabaseAnonKey);
