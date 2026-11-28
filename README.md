# Öğretmen Araçları Platformu (`son/`)

Bu proje, `1/` (Sınav Analizim) ve `2/` (Maarif Değerlendirme Ölçekleri) uygulamalarının **Vite + React 19 + TypeScript + Tailwind CSS v4 + Supabase (PostgreSQL/Auth) + Dexie.js (Yerel Hibrit IndexedDB)** altyapısı altında birleştirilmiş modern web sürümüdür.

## Kurulum

```bash
npm install
```

### Çevresel Değişkenler (`.env`)

`.env.example` dosyasını `.env` olarak kopyalayıp kendi Supabase bilgilerinizi girin:

```env
VITE_SUPABASE_URL="https://YOUR_PROJECT.supabase.co"
VITE_SUPABASE_ANON_KEY="YOUR_ANON_KEY"
```

> `VITE_SUPABASE_URL` ve `VITE_SUPABASE_ANON_KEY` boş bırakılırsa uygulama **Yerel / Misafir Modunda (IndexedDB)** tam özellikli çalışmaya devam eder. Şablon 3. modülü gizlemek için `VITE_ENABLE_APP3="false"` ayarlayabilirsiniz.

### Veritabanı Kurulumu (Supabase)

- **Yeni kurulum:** `supabase/migrations/0001_initial_schema.sql` dosyasını Supabase Dashboard -> **SQL Editor** üzerinden çalıştırın.
- **Mevcut kurulumdan yükseltme:** Daha önce eski `0001_initial_schema.sql` çalıştırıldıysa çoklu kullanıcı PK çakışmalarını önlemek için `supabase/migrations/0002_user_scoped_primary_keys.sql` dosyasını çalıştırın.

### Yayınlama (Deploy) ve PWA

- SPA alt rotalarının (ör. `/uygulama1/analiz`, `/uygulama2/tablo`) doğrudan yenilenebilmesi için Vercel (`vercel.json`) ve Netlify / Cloudflare Pages (`public/_redirects`) yönlendirme kuralları eklenmiştir.
- Üretim derlemesinde (`npm run build`) Web App Manifest (`public/manifest.webmanifest`) ve çevrimdışı önbellekleme için Service Worker (`public/sw.js`) otomatik etkinleşir.

## Komutlar

- `npm run dev` — Geliştirme sunucusu
- `npm run test` — Vitest test paketi
- `npm run build` — TypeScript kontrolü (`tsc -b`) + Vite production build
