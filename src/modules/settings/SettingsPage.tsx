import React, { useEffect, useRef, useState } from 'react';
import { Cloud, Download, Moon, RefreshCw, RotateCcw, Save, Sun, Upload } from 'lucide-react';
import { useWorkspace } from '../../core/context/WorkspaceContext';
import { exportUnifiedBackupJson, importBackupJson } from '../../core/db/backupService';
import { useToast } from '../../core/ui/ToastProvider';

export const SettingsPage: React.FC = () => {
  const {
    settings,
    updateSettings,
    user,
    cloudConfigured,
    syncPush,
    syncPull,
    syncStatus,
    refreshWorkspace,
    markLocalDirty,
    resetWorkspace,
  } = useWorkspace();
  const { showToast } = useToast();

  const [teacherName, setTeacherName] = useState(settings.teacherName);
  const [schoolManager, setSchoolManager] = useState(settings.schoolManager);
  const [educationYear, setEducationYear] = useState(settings.educationYear);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setTeacherName(settings.teacherName);
    setSchoolManager(settings.schoolManager);
    setEducationYear(settings.educationYear);
  }, [settings.teacherName, settings.schoolManager, settings.educationYear]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings({
      teacherName: teacherName.trim(),
      schoolManager: schoolManager.trim(),
      educationYear: educationYear.trim() || '2025-2026',
    });
    showToast('Ortak öğretmen ve dönem bilgileri kaydedildi.', 'success');
  };

  const handleExportBackup = async () => {
    const json = await exportUnifiedBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Birlesme_Platform_Yedek_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Birleşik JSON yedeği indirildi.', 'success');
  };

  const handleImportBackup = async (file: File) => {
    const text = await file.text();
    const res = await importBackupJson(text);
    if (!res.ok) {
      showToast(res.error || 'Yedek geri yüklenemedi.', 'error');
      return;
    }
    await refreshWorkspace();
    markLocalDirty();
    const label =
      res.sourceFormat === 'app1-legacy'
        ? 'Eski Sınav Analizim yedeği içe aktarıldı'
        : res.sourceFormat === 'app2-legacy'
          ? 'Eski Maarif Değerlendirme yedeği içe aktarıldı'
          : 'Birleşik yedek geri yüklendi';
    showToast(`${label} (${res.stats?.students || 0} öğrenci).`, 'success');
  };

  const handleFactoryReset = async () => {
    if (
      !window.confirm(
        'Yerel veritabanındaki tüm okullar, sınıflar, sınav analizleri ve ölçekler sıfırlanacak. Emin misiniz?'
      )
    ) {
      return;
    }
    await resetWorkspace();
    showToast('Tüm yerel veriler başlangıç durumuna sıfırlandı.', 'info');
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Sistem Ayarları & Yedekleme</h1>
        <p className="mt-1 text-sm text-slate-500">
          Tüm modüller tarafından paylaşılan profil bilgileri, bulut senkronizasyonu ve JSON yedekleme.
        </p>
      </div>

      {/* Ortak Bilgiler */}
      <form
        onSubmit={(e) => void handleSaveProfile(e)}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
      >
        <h2 className="text-base font-bold text-slate-900">Ortak Rapor & İmza Bilgileri</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Eğitim Öğretim Yılı
            </label>
            <input
              type="text"
              value={educationYear}
              onChange={(e) => setEducationYear(e.target.value)}
              placeholder="2025-2026"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Öğretmen Adı Soyadı
            </label>
            <input
              type="text"
              value={teacherName}
              onChange={(e) => setTeacherName(e.target.value)}
              placeholder="Ad Soyad"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Okul Müdürü</label>
            <input
              type="text"
              value={schoolManager}
              onChange={(e) => setSchoolManager(e.target.value)}
              placeholder="Müdür Adı Soyadı"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <Save className="h-4 w-4" /> Kaydet
          </button>
        </div>
      </form>

      {/* Görünüm / Tema */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">Görünüm Teması</h2>
          <p className="text-xs text-slate-500">
            Arayüz temasını Açık veya Koyu mod arasında değiştirin (yazdırma çıktıları her zaman
            beyaz arka planda alınır).
          </p>
        </div>
        <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1">
          <button
            type="button"
            onClick={() => void updateSettings({ theme: 'light' })}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              settings.theme === 'light'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sun className="h-3.5 w-3.5 text-amber-500" /> Açık Tema
          </button>
          <button
            type="button"
            onClick={() => void updateSettings({ theme: 'dark' })}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              settings.theme === 'dark'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Moon className="h-3.5 w-3.5" /> Koyu Tema
          </button>
        </div>
      </div>

      {/* Bulut Senkronizasyon */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
        <div className="flex items-center gap-2">
          <Cloud className="h-5 w-5 text-indigo-600" />
          <h2 className="text-base font-bold text-slate-900">Supabase Bulut Senkronizasyonu</h2>
        </div>
        {!cloudConfigured ? (
          <p className="text-xs text-slate-500">
            <code>.env</code> dosyasında Supabase URL/Anahtarı henüz tanımlı değil. Şu an yalnızca
            tarayıcı IndexedDB veritabanı aktif.
          </p>
        ) : !user ? (
          <p className="text-xs text-slate-500">
            Bulut senkronizasyonu için sağ üstteki <strong>Giriş Yap / Senkronize Et</strong>{' '}
            butonundan hesabınıza giriş yapın.
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={syncStatus === 'syncing'}
              onClick={async () => {
                const res = await syncPush();
                showToast(
                  res.ok ? 'Yerel veriler buluta gönderildi.' : res.error || 'Hata',
                  res.ok ? 'success' : 'error'
                );
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Buluta Gönder
            </button>
            <button
              type="button"
              disabled={syncStatus === 'syncing'}
              onClick={async () => {
                const res = await syncPull();
                if (!res.ok) {
                  showToast(res.error || 'Hata', 'error');
                } else if (res.emptyCloud) {
                  showToast(
                    'Bulutta henüz kayıtlı veri yok. Önce "Buluta Gönder" ile yerel verilerinizi yükleyebilirsiniz.',
                    'info'
                  );
                } else {
                  showToast('Bulut verileri indirildi.', 'success');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" /> Buluttan Çek
            </button>
          </div>
        )}
      </div>

      {/* Yedekleme & Eski Yedek İçe Aktarma */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
        <h2 className="text-base font-bold text-slate-900">Yedekleme, Geri Yükleme & Göç</h2>
        <p className="text-xs text-slate-500">
          Hem yeni birleşik <code>.json</code> yedeğini hem de eski <strong>Sınav Analizim</strong>{' '}
          veya <strong>Maarif Değerlendirme (v1–v4)</strong> yedek dosyalarını otomatik tanıyıp
          sisteminize aktarır.
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={() => void handleExportBackup()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Download className="h-4 w-4" /> Tüm Verileri Yedekle (.json)
          </button>

          <input
            ref={restoreInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImportBackup(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => restoreInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Upload className="h-4 w-4" /> Yedekten Geri Yükle (.json)
          </button>

          <button
            type="button"
            onClick={() => void handleFactoryReset()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 ml-auto"
          >
            <RotateCcw className="h-4 w-4" /> Tüm Verileri Sıfırla
          </button>
        </div>
      </div>
    </div>
  );
};
