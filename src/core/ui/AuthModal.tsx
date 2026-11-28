import React, { useState } from 'react';
import { Cloud, CloudOff, LogIn, LogOut, RefreshCw, Download } from 'lucide-react';
import { getSupabaseClient } from '../db/supabaseClient';
import { useWorkspace } from '../context/WorkspaceContext';
import { Modal } from './Modal';
import { useToast } from './ToastProvider';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose }) => {
  const { user, cloudConfigured, syncPush, syncPull, signOut, syncStatus } = useWorkspace();
  const { showToast } = useToast();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setLoading(true);
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        showToast('Giriş yapıldı! Verilerinizi buluttan çekebilir veya gönderebilirsiniz.', 'success');
        onClose();
      } else {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        showToast('Kayıt oluşturuldu. E-posta doğrulaması gerekebilir.', 'success');
        setMode('login');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Kimlik doğrulama hatası', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handlePush = async () => {
    const res = await syncPush();
    if (res.ok) {
      showToast('Tüm yerel veriler buluta başarıyla aktarıldı.', 'success');
    } else {
      showToast(res.error || 'Senkronizasyon hatası', 'error');
    }
  };

  const handlePull = async () => {
    const res = await syncPull();
    if (res.ok) {
      if (res.emptyCloud) {
        showToast(
          'Bulutta henüz kayıtlı veri yok. Önce "Yereli Buluta Gönder" ile verilerinizi yükleyebilirsiniz.',
          'info'
        );
      } else {
        showToast('Bulut verileri cihaza indirildi.', 'success');
      }
    } else {
      showToast(res.error || 'Veri çekme hatası', 'error');
    }
  };

  return (
    <Modal open={open} title="Hesap & Bulut Senkronizasyonu" onClose={onClose}>
      {!cloudConfigured ? (
        <div className="space-y-3">
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
            <CloudOff className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <div className="font-semibold">Yerel / Misafir Modu Aktif</div>
              <p className="mt-1 text-xs leading-relaxed text-amber-800">
                <code>.env</code> dosyasında <code>VITE_SUPABASE_URL</code> ve{' '}
                <code>VITE_SUPABASE_ANON_KEY</code> tanımlanmadığı için veriler yalnızca bu tarayıcıdaki
                IndexedDB veritabanında saklanıyor. Çevrimiçi senkronizasyon için Supabase anahtarlarını
                ekleyip <code>supabase/migrations/0001_initial_schema.sql</code> dosyasını çalıştırın.
              </p>
            </div>
          </div>
        </div>
      ) : user ? (
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <Cloud className="h-5 w-5 text-emerald-600" />
            <div className="flex-1">
              <div className="text-xs font-medium text-emerald-700">Bağlı Hesap</div>
              <div className="font-semibold text-emerald-950">{user.email}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              disabled={syncStatus === 'syncing'}
              onClick={() => void handlePush()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
              Yereli Buluta Gönder
            </button>
            <button
              type="button"
              disabled={syncStatus === 'syncing'}
              onClick={() => void handlePull()}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              Buluttan İndir
            </button>
          </div>

          <div className="border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={() => {
                void signOut();
                onClose();
              }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-100"
            >
              <LogOut className="h-4 w-4" />
              Çıkış Yap (Yerel Moda Geç)
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="flex rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${
                mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Giriş Yap
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${
                mode === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Kayıt Ol
            </button>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">E-posta</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ogretmen@okul.edu.tr"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Şifre</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="En az 6 karakter"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
          >
            <LogIn className="h-4 w-4" />
            {loading ? 'İşleniyor...' : mode === 'login' ? 'Giriş Yap' : 'Hesap Oluştur'}
          </button>
        </form>
      )}
    </Modal>
  );
};
